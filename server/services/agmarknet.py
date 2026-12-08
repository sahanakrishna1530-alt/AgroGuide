"""Official data.gov.in Agmarknet daily wholesale mandi price connector.

Dataset: Current Daily Price of Various Commodities from Various Markets (Mandi)
Default Resource ID: 9ef84268-d588-465a-a308-a864a43d0070
Licence: Government Open Data License - India (GODL)
Note: Agmarknet reports daily mandi wholesale prices, not streaming real-time prices.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

import requests

from server.config import ServerConfig
from server.services.market_cache import MarketCache, normalize_market_record, utc_now_iso

AGMARKNET_SOURCE = "Agmarknet via data.gov.in"
AGMARKNET_LICENCE = "Government Open Data License - India (GODL)"
AGMARKNET_URL = "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi"


def _is_recent_reporting_date(raw_date: str) -> bool:
    """Only mark 'live' if reporting date parses and is within the last 3 days."""
    if not raw_date:
        return False
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            dt = datetime.strptime(raw_date.strip(), fmt).date()
            return abs((datetime.now().date() - dt).days) <= 3
        except ValueError:
            continue
    return False


def _matches_date_range(raw_date: str, date_from: str | None, date_to: str | None) -> bool:
    if not date_from and not date_to:
        return True
    parsed = None
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            parsed = datetime.strptime(raw_date.strip(), fmt).date()
            break
        except ValueError:
            continue
    if parsed is None:
        return False
    if date_from:
        try:
            if parsed < datetime.strptime(date_from, "%Y-%m-%d").date():
                return False
        except ValueError:
            return False
    if date_to:
        try:
            if parsed > datetime.strptime(date_to, "%Y-%m-%d").date():
                return False
        except ValueError:
            return False
    return True


class AgmarknetService:
    def __init__(self, config: ServerConfig, cache: MarketCache) -> None:
        self.config = config
        self.cache = cache

    def fetch_daily_prices(
        self,
        *,
        state: str | None = None,
        district: str | None = None,
        market: str | None = None,
        commodity: str | None = None,
        date_from: str | None = None,
        date_to: str | None = None,
        limit: int = 50,
        session: Any = None,
    ) -> dict[str, Any]:
        cache_params = {
            "resource_id": self.config.data_gov_in_resource_id,
            "state": (state or "").strip().lower(),
            "district": (district or "").strip().lower(),
            "market": (market or "").strip().lower(),
            "commodity": (commodity or "").strip().lower(),
            "date_from": date_from or "",
            "date_to": date_to or "",
            "limit": limit,
        }

        # 1. Return fresh cached data if within TTL (labelled 'cached')
        fresh_cache = self.cache.get(
            "agmarknet_daily", cache_params, ttl_seconds=self.config.daily_cache_ttl_seconds
        )
        if fresh_cache is not None:
            payload = dict(fresh_cache["payload"])
            payload["data_status"] = "cached"
            payload["cached_at"] = fresh_cache.get("cached_at")
            payload["records"] = [
                {**rec, "data_status": "cached"} for rec in payload.get("records", [])
            ]
            return payload

        # 2. Check API key configuration (never fabricate prices when missing)
        if not self.config.data_gov_in_api_key:
            stale = self.cache.get(
                "agmarknet_daily", cache_params, ttl_seconds=self.config.daily_cache_ttl_seconds, allow_stale=True
            )
            if stale is not None:
                payload = dict(stale["payload"])
                payload["data_status"] = "cached"
                payload["warning"] = "DATA_GOV_IN_API_KEY not configured; returning previously cached data."
                payload["records"] = [{**r, "data_status": "cached"} for r in payload.get("records", [])]
                return payload
            return self._unavailable_response(
                "DATA_GOV_IN_API_KEY is not configured in server/.env. Add a data.gov.in API key to fetch daily mandi prices."
            )

        # 3. Query official data.gov.in endpoint (never expose api-key in logs/errors)
        url = f"{self.config.data_gov_in_base_url}/{self.config.data_gov_in_resource_id}"
        query_params: dict[str, Any] = {
            "api-key": self.config.data_gov_in_api_key,
            "format": "json",
            "limit": limit,
        }
        if state:
            query_params["filters[state]"] = state.strip()
        if district:
            query_params["filters[district]"] = district.strip()
        if market:
            query_params["filters[market]"] = market.strip()
        if commodity:
            query_params["filters[commodity]"] = commodity.strip()

        http_client = session or requests
        try:
            resp = http_client.get(
                url, params=query_params, timeout=self.config.request_timeout_seconds
            )
        except requests.Timeout:
            return self._fallback_to_stale(
                cache_params, "data.gov.in request timed out."
            )
        except requests.RequestException:
            return self._fallback_to_stale(
                cache_params, "Could not reach data.gov.in Agmarknet API."
            )

        if resp.status_code == 429:
            return self._fallback_to_stale(
                cache_params, "data.gov.in API rate limit exceeded (HTTP 429)."
            )
        if resp.status_code in (401, 403):
            return self._unavailable_response(
                f"data.gov.in rejected authentication (HTTP {resp.status_code}). Check DATA_GOV_IN_API_KEY."
            )
        if resp.status_code >= 400:
            return self._fallback_to_stale(
                cache_params, f"data.gov.in returned HTTP {resp.status_code}."
            )

        try:
            raw_json = resp.json()
        except ValueError:
            return self._fallback_to_stale(
                cache_params, "data.gov.in returned invalid JSON."
            )

        raw_records = raw_json.get("records")
        if not isinstance(raw_records, list):
            return self._fallback_to_stale(
                cache_params, "Unexpected response structure from data.gov.in (missing records list)."
            )

        retrieved_at = utc_now_iso()
        normalized: list[dict[str, Any]] = []
        skipped_non_quintal = 0

        for item in raw_records:
            if not isinstance(item, dict):
                continue

            # Agmarknet dataset reports ₹ per Quintal by default; guard against mixed units
            raw_unit = str(item.get("unit") or item.get("price_unit") or "Rs/Quintal").strip()
            if "quintal" not in raw_unit.lower():
                skipped_non_quintal += 1
                continue

            rep_date = str(item.get("arrival_date") or item.get("reported_date") or "").strip()
            if not _matches_date_range(rep_date, date_from, date_to):
                continue

            rec_status = "live" if _is_recent_reporting_date(rep_date) else "historical"
            normalized.append(
                normalize_market_record(
                    commodity=str(item.get("commodity") or ""),
                    variety=item.get("variety"),
                    state=str(item.get("state") or ""),
                    district=str(item.get("district") or ""),
                    market=str(item.get("market") or ""),
                    min_price=item.get("min_price"),
                    max_price=item.get("max_price"),
                    modal_price=item.get("modal_price"),
                    unit="INR/quintal",
                    reporting_date=rep_date,
                    source=AGMARKNET_SOURCE,
                    retrieved_at=retrieved_at,
                    data_status=rec_status,
                )
            )

        # Preserve actual reporting dates returned by source
        reporting_dates = sorted({r["reporting_date"] for r in normalized if r["reporting_date"]})
        top_status = (
            "live"
            if normalized and any(r["data_status"] == "live" for r in normalized)
            else ("historical" if normalized else "unavailable")
        )

        result: dict[str, Any] = {
            "ok": True,
            "data_status": top_status,
            "source": AGMARKNET_SOURCE,
            "source_url": AGMARKNET_URL,
            "licence": AGMARKNET_LICENCE,
            "reporting_date": reporting_dates[-1] if reporting_dates else None,
            "retrieved_at": retrieved_at,
            "unit": "INR/quintal",
            "count": len(normalized),
            "records": normalized,
        }
        if skipped_non_quintal:
            result["skipped_incompatible_units"] = skipped_non_quintal
        if not normalized:
            result["message"] = "No matching mandi price records returned for the selected filters."

        self.cache.set("agmarknet_daily", cache_params, result)
        return result

    def _fallback_to_stale(self, cache_params: dict[str, Any], reason: str) -> dict[str, Any]:
        stale = self.cache.get(
            "agmarknet_daily",
            cache_params,
            ttl_seconds=self.config.daily_cache_ttl_seconds,
            allow_stale=True,
        )
        if stale is not None:
            payload = dict(stale["payload"])
            payload["data_status"] = "cached"
            payload["cached_at"] = stale.get("cached_at")
            payload["warning"] = f"{reason} Returning previously cached mandi prices."
            payload["records"] = [{**r, "data_status": "cached"} for r in payload.get("records", [])]
            return payload
        return self._unavailable_response(reason)

    @staticmethod
    def _unavailable_response(reason: str) -> dict[str, Any]:
        return {
            "ok": False,
            "data_status": "unavailable",
            "source": AGMARKNET_SOURCE,
            "source_url": AGMARKNET_URL,
            "licence": AGMARKNET_LICENCE,
            "reporting_date": None,
            "retrieved_at": utc_now_iso(),
            "unit": "INR/quintal",
            "count": 0,
            "records": [],
            "message": reason,
        }
