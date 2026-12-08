"""Disk + memory cache and canonical market-price normalizer.

Ensures cached responses are clearly labelled 'cached' and never confused with 'live'.
"""

from __future__ import annotations

import hashlib
import json
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def parse_price(raw_val: Any) -> float | None:
    if raw_val is None or raw_val == "":
        return None
    try:
        num = float(str(raw_val).replace(",", "").strip())
        return round(num, 2) if num >= 0 else None
    except (ValueError, TypeError):
        return None


def normalize_market_record(
    *,
    commodity: str,
    variety: str | None,
    state: str,
    district: str,
    market: str,
    min_price: Any,
    max_price: Any,
    modal_price: Any,
    unit: str,
    reporting_date: str,
    source: str,
    retrieved_at: str,
    data_status: str,
) -> dict[str, Any]:
    """Produces one canonical market-price record used across all providers."""
    return {
        "commodity": (commodity or "").strip(),
        "variety": variety.strip() if isinstance(variety, str) and variety.strip() else None,
        "state": (state or "").strip(),
        "district": (district or "").strip(),
        "market": (market or "").strip(),
        "min_price": parse_price(min_price),
        "max_price": parse_price(max_price),
        "modal_price": parse_price(modal_price),
        "unit": unit,
        "reporting_date": (reporting_date or "").strip(),
        "source": source,
        "retrieved_at": retrieved_at,
        "data_status": data_status,
    }


class MarketCache:
    """Thread-safe JSON file cache with separate fresh-TTL and stale-fallback reads."""

    def __init__(self, cache_dir: Path) -> None:
        self.cache_dir = cache_dir
        self._lock = threading.Lock()
        self._memory: dict[str, dict[str, Any]] = {}
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def _make_key(namespace: str, params: dict[str, Any]) -> str:
        serialized = json.dumps(params, sort_keys=True, ensure_ascii=True)
        digest = hashlib.sha256(f"{namespace}:{serialized}".encode("utf-8")).hexdigest()[:24]
        return f"{namespace}_{digest}"

    def _path_for(self, key: str) -> Path:
        return self.cache_dir / f"{key}.json"

    def get(self, namespace: str, params: dict[str, Any], ttl_seconds: int, allow_stale: bool = False) -> dict[str, Any] | None:
        key = self._make_key(namespace, params)
        now = time.time()

        with self._lock:
            entry = self._memory.get(key)
            if entry is None:
                path = self._path_for(key)
                if path.is_file():
                    try:
                        entry = json.loads(path.read_text(encoding="utf-8"))
                        self._memory[key] = entry
                    except (OSError, json.JSONDecodeError):
                        return None
            if entry is None:
                return None

            age = now - float(entry.get("stored_epoch", 0))
            if age <= ttl_seconds or allow_stale:
                return entry
            return None

    def set(self, namespace: str, params: dict[str, Any], payload: dict[str, Any]) -> None:
        key = self._make_key(namespace, params)
        entry = {
            "stored_epoch": time.time(),
            "cached_at": utc_now_iso(),
            "payload": payload,
        }
        with self._lock:
            self._memory[key] = entry
            try:
                self._path_for(key).write_text(
                    json.dumps(entry, ensure_ascii=False, indent=2), encoding="utf-8"
                )
            except OSError:
                pass
