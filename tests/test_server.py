"""Part 2 verification tests for AgroGuide Flask Market Data Backend."""

from __future__ import annotations

import os
from pathlib import Path
from unittest.mock import MagicMock

import pytest
import requests

from server.app import create_app
from server.config import PROJECT_ROOT, ServerConfig


def make_test_config(tmp_path: Path, **overrides) -> ServerConfig:
    defaults = dict(
        host="127.0.0.1",
        port=5000,
        debug=False,
        data_gov_in_api_key="test-secret-gov-key",
        data_gov_in_resource_id="9ef84268-d588-465a-a308-a864a43d0070",
        data_gov_in_base_url="https://api.data.gov.in/resource",
        ceda_api_key="test-secret-ceda-key",
        ceda_base_url="https://api.ceda.ashoka.edu.in/v1",
        request_timeout_seconds=2.0,
        daily_cache_ttl_seconds=3600,
        historical_cache_ttl_seconds=604800,
        cache_dir=tmp_path / "cache",
        allowed_origins="*",
    )
    defaults.update(overrides)
    return ServerConfig(**defaults)


def _mock_response(status_code: int, json_data: dict | None = None):
    resp = MagicMock()
    resp.status_code = status_code
    if json_data is not None:
        resp.json.return_value = json_data
    else:
        resp.json.side_effect = ValueError("Invalid JSON")
    return resp


def test_health_endpoint_does_not_leak_keys(tmp_path):
    cfg = make_test_config(tmp_path)
    app = create_app(cfg)
    client = app.test_client()

    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.get_json()
    assert body["status"] == "ok"
    assert body["providers"]["agmarknet_data_gov_in"]["configured"] is True
    assert body["providers"]["ceda_ashoka"]["configured"] is True
    assert "test-secret-gov-key" not in res.get_data(as_text=True)
    assert "test-secret-ceda-key" not in res.get_data(as_text=True)


def test_missing_api_keys_return_unavailable_never_fabricated(tmp_path):
    cfg = make_test_config(tmp_path, data_gov_in_api_key="", ceda_api_key="")
    app = create_app(cfg)
    client = app.test_client()

    r1 = client.get("/api/markets/prices?state=Karnataka&commodity=Ragi")
    assert r1.status_code == 503
    d1 = r1.get_json()
    assert d1["ok"] is False
    assert d1["data_status"] == "unavailable"
    assert d1["records"] == []
    assert "DATA_GOV_IN_API_KEY" in d1["message"]

    r2 = client.get("/api/markets/prices/history?commodity=Ragi")
    assert r2.status_code == 503
    d2 = r2.get_json()
    assert d2["ok"] is False
    assert d2["data_status"] == "unavailable"
    assert "CEDA_API_KEY" in d2["message"]


def test_valid_agmarknet_response_normalizes_and_caches(tmp_path):
    session = MagicMock()
    session.get.return_value = _mock_response(
        200,
        {
            "records": [
                {
                    "state": "Karnataka",
                    "district": "Mandya",
                    "market": "Mandya",
                    "commodity": "Ragi",
                    "variety": "Local",
                    "arrival_date": "05/12/2026",
                    "min_price": "3800",
                    "max_price": "4300",
                    "modal_price": "4100",
                    "unit": "Rs/Quintal",
                },
                {
                    "state": "Karnataka",
                    "district": "Mandya",
                    "market": "Mandya",
                    "commodity": "Ragi",
                    "arrival_date": "05/12/2026",
                    "modal_price": "42",
                    "unit": "Rs/Kg",
                },
            ]
        },
    )
    cfg = make_test_config(tmp_path)
    app = create_app(cfg, http_session=session)
    client = app.test_client()

    r1 = client.get("/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi")
    assert r1.status_code == 200
    d1 = r1.get_json()
    assert d1["ok"] is True
    assert d1["unit"] == "INR/quintal"
    assert d1["count"] == 1
    assert d1["skipped_incompatible_units"] == 1
    rec = d1["records"][0]
    assert rec["modal_price"] == 4100.0
    assert rec["unit"] == "INR/quintal"
    assert rec["reporting_date"] == "05/12/2026"
    assert session.get.call_count == 1

    # Second call hits cache and labels response 'cached'
    r2 = client.get("/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi")
    assert r2.status_code == 200
    d2 = r2.get_json()
    assert d2["data_status"] == "cached"
    assert d2["records"][0]["data_status"] == "cached"
    assert session.get.call_count == 1


def test_api_auth_error_and_timeout_handling(tmp_path):
    session = MagicMock()
    session.get.return_value = _mock_response(401, {"error": "Unauthorized"})
    cfg = make_test_config(tmp_path)
    app = create_app(cfg, http_session=session)
    client = app.test_client()

    r_auth = client.get("/api/markets/prices?commodity=Rice")
    assert r_auth.status_code == 503
    assert "HTTP 401" in r_auth.get_json()["message"]
    assert "test-secret-gov-key" not in r_auth.get_data(as_text=True)

    session.get.side_effect = requests.Timeout("timed out with ?api-key=test-secret-gov-key")
    r_timeout = client.get("/api/markets/prices?commodity=Wheat")
    assert r_timeout.status_code == 503
    assert r_timeout.get_json()["data_status"] == "unavailable"
    assert "test-secret-gov-key" not in r_timeout.get_data(as_text=True)


def test_invalid_commodity_and_validation(tmp_path):
    cfg = make_test_config(tmp_path)
    app = create_app(cfg)
    client = app.test_client()

    r_bad = client.get("/api/markets/prices?commodity=Rice;DROP TABLE")
    assert r_bad.status_code == 400

    r_strict = client.get("/api/markets/prices?commodity=UnicornFruit&strict_commodity=true")
    assert r_strict.status_code == 404


def test_ceda_historical_retrieval_and_cache(tmp_path):
    session = MagicMock()
    session.post.return_value = _mock_response(
        200,
        {
            "data": [
                {
                    "date": "2025-11-01",
                    "state": "Karnataka",
                    "district": "Mandya",
                    "market": "Mandya",
                    "commodity": "Ragi",
                    "min_price": 3600,
                    "max_price": 4100,
                    "modal_price": 3900,
                }
            ]
        },
    )
    cfg = make_test_config(tmp_path)
    app = create_app(cfg, http_session=session)
    client = app.test_client()

    r1 = client.get("/api/markets/prices/history?commodity=Ragi&state=Karnataka")
    assert r1.status_code == 200
    d1 = r1.get_json()
    assert d1["data_status"] == "historical"
    assert d1["records"][0]["modal_price"] == 3900.0
    assert session.post.call_count == 1

    r2 = client.get("/api/markets/prices/history?commodity=Ragi&state=Karnataka")
    assert r2.status_code == 200
    assert r2.get_json()["data_status"] == "cached"
    assert session.post.call_count == 1


def test_commodities_and_locations_endpoints(tmp_path):
    cfg = make_test_config(tmp_path, ceda_api_key="")
    app = create_app(cfg)
    client = app.test_client()

    rc = client.get("/api/markets/commodities")
    assert rc.status_code == 200
    assert len(rc.get_json()["local_crops"]) == 10

    rl = client.get("/api/markets/locations?state=Karnataka")
    assert rl.status_code == 200
    assert "Mandya" in rl.get_json()["states"]["Karnataka"]


def test_market_config_and_health_cache_flags(tmp_path):
    cfg = make_test_config(tmp_path, data_gov_in_api_key="", ceda_api_key="")
    app = create_app(cfg)
    client = app.test_client()

    rh = client.get("/api/health")
    assert rh.status_code == 200
    assert rh.get_json()["cache"] == {"has_daily": False, "has_history": False}

    rc = client.get("/api/markets/config")
    assert rc.status_code == 200
    body = rc.get_json()
    assert body["ok"] is True
    assert body["config"]["riskThresholds"]["lowMaxCvPercent"] == 10
    assert body["config"]["riskThresholds"]["mediumMaxCvPercent"] == 20
    assert body["config"]["riskThresholds"]["minYearsRequired"] == 3


def test_no_api_keys_exposed_in_frontend_files():
    frontend_files = ["index.html", "style.css", "script.js", "market_intel.js", "voice_assistant.js", "translations.js", "sw.js"]
    for rel in frontend_files:
        text = (PROJECT_ROOT / rel).read_text(encoding="utf-8")
        assert "DATA_GOV_IN_API_KEY" not in text
        assert "CEDA_API_KEY" not in text
        assert "api.data.gov.in" not in text
        assert "api.ceda.ashoka.edu.in" not in text
