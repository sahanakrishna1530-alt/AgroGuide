"""AgroGuide Market Data Backend (Flask).

Serves verified API endpoints for daily Agmarknet prices, historical CEDA prices,
commodities, and locations, while also serving static frontend files if opened directly.

Start command from project root:
    python -m server.app
"""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, request, send_from_directory

from server.config import PROJECT_ROOT, ServerConfig, get_config
from server.services.agmarknet import AgmarknetService
from server.services.ceda import CedaMarketAdapter
from server.services.market_cache import MarketCache, utc_now_iso

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
SAFE_TEXT_RE = re.compile(r"^[A-Za-z0-9\s\-_().&/]{1,80}$")

# Canonical Karnataka districts reference (plus major sample states)
KNOWN_LOCATIONS: dict[str, list[str]] = {
    "Karnataka": [
        "Ballari",
        "Belagavi",
        "Bengaluru Rural",
        "Chikkamagaluru",
        "Dakshina Kannada",
        "Dharwad",
        "Hassan",
        "Kalaburagi",
        "Kolar",
        "Mandya",
        "Mysuru",
        "Raichur",
        "Shivamogga",
        "Tumakuru",
        "Udupi",
    ]
}


def _load_supported_commodities() -> list[dict[str, Any]]:
    crops_file = PROJECT_ROOT / "data" / "crops.json"
    if not crops_file.is_file():
        return []
    try:
        data = json.loads(crops_file.read_text(encoding="utf-8"))
        return [
            {
                "id": c.get("id"),
                "name": (c.get("names") or {}).get("en") or c.get("id"),
                "names": c.get("names") or {},
            }
            for c in data.get("crops", [])
            if isinstance(c, dict)
        ]
    except (OSError, json.JSONDecodeError):
        return []


def _validate_optional_text(val: str | None, field: str) -> tuple[str | None, str | None]:
    if not val:
        return None, None
    cleaned = val.strip()
    if not SAFE_TEXT_RE.match(cleaned):
        return None, f"Invalid characters or length in '{field}'."
    return cleaned, None


def _validate_optional_date(val: str | None, field: str) -> tuple[str | None, str | None]:
    if not val:
        return None, None
    cleaned = val.strip()
    if not DATE_RE.match(cleaned):
        return None, f"Invalid '{field}' format; expected YYYY-MM-DD."
    try:
        datetime.strptime(cleaned, "%Y-%m-%d")
    except ValueError:
        return None, f"Invalid calendar date in '{field}'."
    return cleaned, None


def create_app(config: ServerConfig | None = None, http_session: Any = None) -> Flask:
    cfg = config or get_config()
    cache = MarketCache(cfg.cache_dir)
    agmarknet = AgmarknetService(cfg, cache)
    ceda = CedaMarketAdapter(cfg, cache)

    app = Flask(__name__, static_folder=None)

    @app.after_request
    def add_cors_headers(response):
        response.headers["Access-Control-Allow-Origin"] = cfg.allowed_origins
        response.headers["Access-Control-Allow-Methods"] = "GET, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        return response

    @app.get("/api/health")
    def health():
        daily_cached = any(cfg.cache_dir.glob("agmarknet_daily_*.json")) if cfg.cache_dir.exists() else False
        history_cached = any(cfg.cache_dir.glob("ceda_history_*.json")) if cfg.cache_dir.exists() else False
        return jsonify(
            {
                "status": "ok",
                "service": "AgroGuide Market Data Backend",
                "timestamp": utc_now_iso(),
                "cache": {
                    "has_daily": daily_cached,
                    "has_history": history_cached,
                },
                "providers": {
                    "agmarknet_data_gov_in": {
                        "configured": bool(cfg.data_gov_in_api_key),
                        "resource_id": cfg.data_gov_in_resource_id,
                    },
                    "ceda_ashoka": {
                        "configured": bool(cfg.ceda_api_key),
                        "base_url": cfg.ceda_base_url,
                    },
                },
            }
        )

    @app.get("/api/markets/prices")
    def get_market_prices():
        state, err = _validate_optional_text(request.args.get("state"), "state")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        district, err = _validate_optional_text(request.args.get("district"), "district")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        market, err = _validate_optional_text(request.args.get("market"), "market")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        commodity, err = _validate_optional_text(request.args.get("commodity"), "commodity")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        date_from, err = _validate_optional_date(request.args.get("date_from"), "date_from")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        date_to, err = _validate_optional_date(request.args.get("date_to"), "date_to")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400

        try:
            limit = int(request.args.get("limit", "50"))
            if limit < 1 or limit > 200:
                raise ValueError
        except ValueError:
            return jsonify(
                {"ok": False, "data_status": "unavailable", "message": "Invalid 'limit'; must be 1..200."}
            ), 400

        # Validate known crop list only if strictly invalid empty/punctuation; allow Agmarknet commodity names
        known = _load_supported_commodities()
        known_names = {c["name"].lower(): c["name"] for c in known if c.get("name")}
        known_ids = {str(c["id"]).lower(): c["name"] for c in known if c.get("id")}

        if commodity:
            low = commodity.lower()
            if low in known_ids:
                commodity = known_ids[low]
            elif low in known_names:
                commodity = known_names[low]
            elif request.args.get("strict_commodity") == "true":
                return jsonify(
                    {
                        "ok": False,
                        "data_status": "unavailable",
                        "message": f"Unsupported commodity '{commodity}'.",
                        "records": [],
                    }
                ), 404

        result = agmarknet.fetch_daily_prices(
            state=state,
            district=district,
            market=market,
            commodity=commodity,
            date_from=date_from,
            date_to=date_to,
            limit=limit,
            session=http_session,
        )
        status_code = 200 if result.get("data_status") != "unavailable" else 503
        return jsonify(result), status_code

    @app.get("/api/markets/prices/history")
    def get_market_price_history():
        commodity, err = _validate_optional_text(request.args.get("commodity"), "commodity")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        if not commodity:
            return jsonify(
                {"ok": False, "data_status": "unavailable", "message": "Query parameter 'commodity' is required."}
            ), 400

        state, err = _validate_optional_text(request.args.get("state"), "state")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        district, err = _validate_optional_text(request.args.get("district"), "district")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        market, err = _validate_optional_text(request.args.get("market"), "market")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        date_from, err = _validate_optional_date(request.args.get("date_from"), "date_from")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400
        date_to, err = _validate_optional_date(request.args.get("date_to"), "date_to")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400

        result = ceda.fetch_historical_prices(
            commodity=commodity,
            state=state,
            district=district,
            market=market,
            date_from=date_from,
            date_to=date_to,
            session=http_session,
        )
        status_code = 200 if result.get("data_status") != "unavailable" else 503
        return jsonify(result), status_code

    @app.get("/api/markets/commodities")
    def get_commodities():
        local_commodities = _load_supported_commodities()
        ceda_resp = ceda.fetch_commodities(session=http_session) if cfg.ceda_api_key else None
        if ceda_resp and ceda_resp.get("ok"):
            return jsonify(
                {
                    "ok": True,
                    "data_status": ceda_resp["data_status"],
                    "source": ceda_resp["source"],
                    "retrieved_at": ceda_resp["retrieved_at"],
                    "local_crops": local_commodities,
                    "provider_commodities": ceda_resp["commodities"],
                }
            )
        return jsonify(
            {
                "ok": True,
                "data_status": "sample",
                "source": "data/crops.json (Local starter crop list)",
                "retrieved_at": utc_now_iso(),
                "local_crops": local_commodities,
                "provider_commodities": [],
                "note": "Add CEDA_API_KEY in server/.env to fetch full CEDA Agmarknet commodity list.",
            }
        )

    @app.get("/api/markets/locations")
    def get_locations():
        state_filter, err = _validate_optional_text(request.args.get("state"), "state")
        if err:
            return jsonify({"ok": False, "data_status": "unavailable", "message": err}), 400

        if state_filter:
            matched = {
                k: v for k, v in KNOWN_LOCATIONS.items() if k.lower() == state_filter.lower()
            }
        else:
            matched = KNOWN_LOCATIONS

        return jsonify(
            {
                "ok": True,
                "data_status": "sample",
                "source": "AgroGuide local district list (to be backed by verified Karnataka districts file in Part 3)",
                "retrieved_at": utc_now_iso(),
                "states": matched,
            }
        )

    @app.get("/api/markets/config")
    def get_market_config():
        config_file = PROJECT_ROOT / "data" / "market_config.json"
        if not config_file.is_file():
            return jsonify(
                {"ok": False, "data_status": "unavailable", "message": "Market config file not found."}
            ), 404
        try:
            payload = json.loads(config_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return jsonify(
                {"ok": False, "data_status": "unavailable", "message": "Invalid market config JSON."}
            ), 500
        return jsonify({"ok": True, "data_status": "verified", "config": payload})

    # Optional static serving so users can open http://127.0.0.1:5000/ directly
    @app.get("/")
    def serve_index():
        return send_from_directory(PROJECT_ROOT, "index.html")

    @app.get("/<path:asset_path>")
    def serve_static(asset_path: str):
        # Block serving hidden dotfiles, server/, tests/, or .env
        first_part = Path(asset_path).parts[0] if Path(asset_path).parts else ""
        if first_part.startswith(".") or first_part in ("server", "tests", "docs"):
            return jsonify({"error": "Not found"}), 404
        target = PROJECT_ROOT / asset_path
        if not target.is_file():
            return jsonify({"error": "Not found"}), 404
        return send_from_directory(PROJECT_ROOT, asset_path)

    return app


if __name__ == "__main__":
    cfg = get_config()
    application = create_app(cfg)
    application.run(host=cfg.host, port=cfg.port, debug=cfg.debug)
