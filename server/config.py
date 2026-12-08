"""Configuration loader for AgroGuide market data backend.

Reads secrets and settings from environment variables / server/.env.
Never logs or exposes API keys in responses or errors.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent


def _load_dotenv_file(env_path: Path) -> None:
    """Loads key=value pairs from .env into os.environ if not already set."""
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


_load_dotenv_file(BASE_DIR / ".env")


@dataclass(frozen=True)
class ServerConfig:
    host: str
    port: int
    debug: bool
    data_gov_in_api_key: str
    data_gov_in_resource_id: str
    data_gov_in_base_url: str
    ceda_api_key: str
    ceda_base_url: str
    request_timeout_seconds: float
    daily_cache_ttl_seconds: int
    historical_cache_ttl_seconds: int
    cache_dir: Path
    allowed_origins: str


def get_config() -> ServerConfig:
    return ServerConfig(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true",
        data_gov_in_api_key=os.environ.get("DATA_GOV_IN_API_KEY", "").strip(),
        data_gov_in_resource_id=os.environ.get(
            "DATA_GOV_IN_RESOURCE_ID", "9ef84268-d588-465a-a308-a864a43d0070"
        ).strip(),
        data_gov_in_base_url="https://api.data.gov.in/resource",
        ceda_api_key=os.environ.get("CEDA_API_KEY", "").strip(),
        ceda_base_url=os.environ.get(
            "CEDA_BASE_URL", "https://api.ceda.ashoka.edu.in/v1"
        ).strip().rstrip("/"),
        request_timeout_seconds=float(os.environ.get("REQUEST_TIMEOUT_SECONDS", "8.0")),
        daily_cache_ttl_seconds=int(os.environ.get("DAILY_CACHE_TTL_SECONDS", "3600")),
        historical_cache_ttl_seconds=int(
            os.environ.get("HISTORICAL_CACHE_TTL_SECONDS", "604800")
        ),
        cache_dir=Path(os.environ.get("MARKET_CACHE_DIR", str(BASE_DIR / ".cache"))),
        allowed_origins=os.environ.get("ALLOWED_ORIGINS", "*"),
    )
