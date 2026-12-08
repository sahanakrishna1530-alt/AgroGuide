# Data Validation Report — AgroGuide

**Audit Date:** 2026-12-07  
**Project:** AgroGuide – From Seed to Sale  

This report separates verified live/published sources from cached data, starter datasets, unverified agronomic assumptions, and unbuilt roadmap features.

---

## 1. Real Data Sources Successfully Connected & Verified

1. **Open-Meteo Weather Forecast API (`https://api.open-meteo.com/v1/forecast`)**
   - Status: **Live verified** (HTTP 200 without API key, CC BY 4.0).
   - Provides: current temperature, 7-day min/max temperatures, daily precipitation sum, precipitation probability max, and local timezone reporting.
2. **Open-Meteo Geocoding API (`https://geocoding-api.open-meteo.com/v1/search`)**
   - Status: **Live verified** (`data/districts.json` coordinates resolved & live Indian village/town correction working, e.g., Maddur).
3. **Karnataka District Coordinates (`data/districts.json`)**
   - Status: **Verified coordinates** for 15 major Karnataka districts resolved via Open-Meteo Geocoding.
4. **Official Government of India 2026–27 MSP & FRP (`data/crops.json`)**
   - Status: **Verified from PIB / CCEA releases (`pib.gov.in`)**:
     - Rice (Common Paddy, KMS 2026-27): `₹2,441/qtl`
     - Wheat (RMS 2026-27): `₹2,585/qtl`
     - Maize (KMS 2026-27): `₹2,410/qtl`
     - Cotton (Medium Staple, KMS 2026-27): `₹8,267/qtl`
     - Sugarcane (FRP at 10.25% recovery, SS 2026-27): `₹365/qtl`
     - Groundnut (KMS 2026-27): `₹7,517/qtl`
     - Ragi (KMS 2026-27): `₹5,205/qtl`
     - Chickpea / Gram (RMS 2026-27): `₹5,875/qtl`
     - Soybean Yellow (KMS 2026-27): `₹5,708/qtl`
     - Watermelon: Verified `No statutory MSP` (perishable horticulture crop).

---

## 2. Sources Requiring Server API Keys / External Approval

1. **Agmarknet Daily Mandi Prices via `data.gov.in` (`server/services/agmarknet.py`)**
   - Resource ID verified (`9ef84268-d588-465a-a308-a864a43d0070`, GODL).
   - Requires `DATA_GOV_IN_API_KEY` in `server/.env`. Currently returns HTTP `503` / frontend `Unavailable` when unconfigured (zero fabricated prices).
2. **CEDA Historical Monthly Market Prices (`server/services/ceda.py`)**
   - Base URL `https://api.ceda.ashoka.edu.in/v1` inspected live (returns HTTP `401 Unauthorised` without `CEDA_API_KEY`).
   - Requires free email-OTP API key registration at `https://api.ceda.ashoka.edu.in/` to verify authenticated `POST /v1/agmarknet/prices` field payloads and populate historical trends & empirical walk-forward backtests.

---

## 3. Cached Data & Offline Persistence

- **Frontend Browser Storage (`localStorage`):**
  - `agroguide_lang`, `agroguide_profile_v1` (farm location, acres, sowing date, optional Soil Health Card), `agroguide_crop_assumptions_v1` (farmer yield/cost/price edits)
  - `agroguide_weather_cache_v1` (last successful Open-Meteo 7-day forecast, displayed cleanly with original timestamp and labelled **Cached** when offline)
  - `agroguide_market_cache_v1` (last successful backend market & history payload, labelled **Cached** when backend/network is offline)
  - `agroguide_data_*` (JSON data fallback copies)
- **Service Worker (`sw.js`, cache `agroguide-part5-v5`):** Caches static HTML/CSS/JS modules and `data/*.json` files for offline operation; excludes `/api/*` routes from SW caching so market cache freshness stays managed transparently.
- **Flask Server Cache (`server/.cache/`):** File + memory TTL caching (`agmarknet_daily_*.json`, `ceda_history_*.json`) labelled `'cached'` when served from disk/TTL.

---

## 4. Sample / Starter Data Still Present

- **Crop Suitability Parameters (`data/crops.json`):** `suitableSoils`, `seasons`, `rainfallRange`, `waterNeed`, and `durationDays` represent AgroGuide's starter 10-crop dataset powering the preserved 100-point scoring logic (`status: mixed`, chip `"Sample data"`).
- **Non-Karnataka State District Lists (`script.js` `DISTRICTS_BY_STATE`):** Sample district dropdown lists for Maharashtra, Andhra Pradesh, Telangana, Tamil Nadu, and Other State lack verified coordinates in `data/districts.json` and currently fall back cleanly if not resolved by village geocoding.
- **Phase 1 Unused Stage Foundation Files (`data/calendar.json`, `data/diseases.json`, `data/irrigation.json`, `data/prices.json`, `data/schemes.json`):** Retained in `data/` from Phase 1 groundwork; not surfaced as active tools in the UI until validated against verified agricultural extension sources.

---

## 5. Unverified Agricultural Recommendations & Assumptions

- **`yieldPerAcre` and `costPerAcreINR` (`data/crops.json`):** Kept strictly `status: "unverified"` (`value: null`) because regional yields and input costs differ sharply across taluks, rainfall regimes, and seed varieties. The Profit Calculator highlights `"Unverified assumption, edit it"` and accepts farmer-edited values.
- **General Cultivation Tips & Native Translations (`translations.js`):** Practical starter farmer tips and generated Kannada (`kn`) / Hindi (`hi`) agricultural terms are catalogued in `docs/translations-to-review.md` for native-speaker / Raitha Samparka Kendra review.

---

## 6. Features Intentionally Not Active Yet

- **Stage 2 – During Cultivation** (Crop calendar tasks, irrigation tracker, leaf symptom guide)
- **Stage 3 – Before Harvest** (Harvest readiness checklist, multi-mandi transport comparison)
- **Stage 4 – After Harvest** (Post-harvest storage & government scheme eligibility checker)

Per design rules, all three remain disabled/marked `"Coming soon"` in navigation and the dashboard so unfinished tools never appear active.
