"""CEDA Ashoka Agri Market Historical API Adapter (server/services/ceda.py).

Verified facts from live endpoint inspection (2026-12-07):
- Base URL: https://api.ceda.ashoka.edu.in/v1
- Registration / OTP portal: https://api.ceda.ashoka.edu.in/
- Observed unauthenticated response on GET /v1/agmarknet/commodities:
  HTTP 401 {"status":"failure","message":"Unauthorised, no api key passed.","isAuthenticated":false}
- Public OpenAPI JSON paths (/v1/openapi.json, /v1/swagger.json) returned HTTP 404 without auth.

Because CEDA requires email-OTP registration to obtain CEDA_API_KEY and inspect the exact
authenticated POST /v1/agmarknet/prices payload schema, this module implements a cleanly
separated adapter interface. When CEDA_API_KEY is missing or the upstream response cannot
be verified, it returns an explicit 'unavailable' payload and never fabricates historical data.
"""

from __future__ import annotations

from typing import Any

import requests

from server.config import ServerConfig
from server.services.market_cache import MarketCache, normalize_market_record, utc_now_iso

CEDA_SOURCE = "CEDA Agri Market Data API (Ashoka University)"
CEDA_PORTAL_URL = "https://api.ceda.ashoka.edu.in/"


class CedaMarketAdapter:
    """Separated adapter interface for CEDA historical monthly market prices."""

    def __init__(self, config: ServerConfig, cache: MarketCache) -> None:
        self.config = config
        self.cache = cache

    def _headers(self) -> dict[str, str]:
        # CEDA portal accepts API key authentication; verify exact header name against portal docs with key
        return {
            "Content-Type": "application/json",
            "x-api-key": self.config.ceda_api_key,
            "Authorization": f"Bearer {self.config.ceda_api_key}",
        }

    def fetch_commodities(self, session: Any = None) -> dict[str, Any]:
        cache_params = {"endpoint": "ceda_commodities"}
        cached = self.cache.get(
            "ceda_meta", cache_params, ttl_seconds=self.config.historical_cache_ttl_seconds
        )
        if cached is not None:
            payload = dict(cached["payload"])
            payload["data_status"] = "cached"
            return payload

        if not self.config.ceda_api_key:
            return self._unavailable(
                "CEDA_API_KEY is not configured in server/.env. Register via email OTP at https://api.ceda.ashoka.edu.in/ to enable CEDA commodity and historical price queries."
            )

        http_client = session or requests
        try:
            resp = http_client.get(
                f"{self.config.ceda_base_url}/agmarknet/commodities",
                headers=self._headers(),
                timeout=self.config.request_timeout_seconds,
            )
        except requests.Timeout:
            return self._unavailable("CEDA API request timed out.")
        except requests.RequestException:
            return self._unavailable("Could not reach CEDA Agri Market API.")

        if resp.status_code in (401, 403):
            return self._unavailable(
                f"CEDA authentication failed (HTTP {resp.status_code}). Verify CEDA_API_KEY and required header format."
            )
        if resp.status_code >= 400:
            return self._unavailable(f"CEDA returned HTTP {resp.status_code}.")

        try:
            body = resp.json()
        except ValueError:
            return self._unavailable("CEDA returned invalid JSON.")

        items = body.get("data") if isinstance(body, dict) else body
        if not isinstance(items, list):
            return self._unavailable("Unexpected CEDA commodities response shape.")

        result = {
            "ok": True,
            "data_status": "historical",
            "source": CEDA_SOURCE,
            "source_url": CEDA_PORTAL_URL,
            "retrieved_at": utc_now_iso(),
            "commodities": items,
        }
        self.cache.set("ceda_meta", cache_params, result)
        return result

    def fetch_historical_prices(
        self,
        *,
        commodity: str,
        state: str | None = None,
        district: str | None = None,
        market: str | None = None,
        date_from: str | None = None,
        date_to: str | None = None,
        session: Any = None,
    ) -> dict[str, Any]:
        cache_params = {
            "commodity": commodity.strip().lower(),
            "state": (state or "").strip().lower(),
            "district": (district or "").strip().lower(),
            "market": (market or "").strip().lower(),
            "date_from": date_from or "",
            "date_to": date_to or "",
        }

        # Avoid fetching the same historical data repeatedly
        cached = self.cache.get(
            "ceda_history", cache_params, ttl_seconds=self.config.historical_cache_ttl_seconds
        )
        if cached is not None:
            payload = dict(cached["payload"])
            payload["data_status"] = "cached"
            payload["cached_at"] = cached.get("cached_at")
            payload["records"] = [{**r, "data_status": "cached"} for r in payload.get("records", [])]
            return payload

        if not self.config.ceda_api_key:
            return self._unavailable(
                "CEDA_API_KEY is missing. Register via email OTP at https://api.ceda.ashoka.edu.in/, verify the exact POST /v1/agmarknet/prices payload schema, and add CEDA_API_KEY to server/.env."
            )

        body_payload: dict[str, Any] = {"commodity": commodity.strip()}
        if state:
            body_payload["state"] = state.strip()
        if district:
            body_payload["district"] = district.strip()
        if market:
            body_payload["market"] = market.strip()
        if date_from:
            body_payload["from_date"] = date_from
        if date_to:
            body_payload["to_date"] = date_to

        http_client = session or requests
        try:
            resp = http_client.post(
                f"{self.config.ceda_base_url}/agmarknet/prices",
                json=body_payload,
                headers=self._headers(),
                timeout=self.config.request_timeout_seconds,
            )
        except requests.Timeout:
            return self._unavailable("CEDA historical price request timed out.")
        except requests.RequestException:
            return self._unavailable("Could not reach CEDA historical price endpoint.")

        if resp.status_code == 429:
            return self._unavailable("CEDA rate limit reached (HTTP 429).")
        if resp.status_code in (401, 403):
            return self._unavailable(
                f"CEDA authentication failed (HTTP {resp.status_code}). Check CEDA_API_KEY."
            )
        if resp.status_code >= 400:
            return self._unavailable(
                f"CEDA historical prices endpoint returned HTTP {resp.status_code}. Verify authenticated request field names against CEDA API documentation."
            )

        try:
            raw_json = resp.json()
        except ValueError:
            return self._unavailable("CEDA returned invalid JSON.")

        raw_rows = raw_json.get("data") if isinstance(raw_json, dict) else None
        if not isinstance(raw_rows, list):
            return self._unavailable("Unexpected CEDA prices response structure (missing data array).")

        retrieved_at = utc_now_iso()
        normalized: list[dict[str, Any]] = []
        for row in raw_rows:
            if not isinstance(row, dict):
                continue
            normalized.append(
                normalize_market_record(
                    commodity=str(row.get("commodity") or commodity),
                    variety=row.get("variety"),
                    state=str(row.get("state") or state or ""),
                    district=str(row.get("district") or district or ""),
                    market=str(row.get("market") or market or "Aggregated"),
                    min_price=row.get("min_price"),
                    max_price=row.get("max_price"),
                    modal_price=row.get("modal_price"),
                    unit="INR/quintal",
                    reporting_date=str(row.get("date") or row.get("arrival_date") or row.get("month") or ""),
                    source=CEDA_SOURCE,
                    retrieved_at=retrieved_at,
                    data_status="historical",
                )
            )

        dates = sorted({r["reporting_date"] for r in normalized if r["reporting_date"]})
        result = {
            "ok": True,
            "data_status": "historical" if normalized else "unavailable",
            "source": CEDA_SOURCE,
            "source_url": CEDA_PORTAL_URL,
            "reporting_date": dates[-1] if dates else None,
            "retrieved_at": retrieved_at,
            "unit": "INR/quintal",
            "count": len(normalized),
            "records": normalized,
        }
        self.cache.set("ceda_history", cache_params, result)
        return result

    @staticmethod
    def _unavailable(reason: str) -> dict[str, Any]:
        return {
            "ok": False,
            "data_status": "unavailable",
            "source": CEDA_SOURCE,
            "source_url": CEDA_PORTAL_URL,
            "reporting_date": None,
            "retrieved_at": utc_now_iso(),
            "unit": "INR/quintal",
            "count": 0,
            "records": [],
            "message": reason,
        }
