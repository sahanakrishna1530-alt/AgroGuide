# Harvest Price Estimation & Backtest Report (`docs/backtest.md`)

**Project:** AgroGuide – From Seed to Sale  
**Thresholds Config:** [data/market_config.json](../data/market_config.json)  
**Frontend Module:** [market_intel.js](../market_intel.js)  
**Last Verified:** 2026-12-07  

---

## 1. Harvest Price Estimation Method

1. **Estimated Harvest Month:**  
   Computed from `Planned Sowing Date + round((durationDays.min + durationDays.max) / 2)` for each crop that first passes the suitability threshold (`score >= 55 / 100`).
2. **Baseline:**  
   Arithmetic mean of historical monthly modal prices (`₹/quintal`) for that exact harvest month across available years (with an explicit fallback note only if `< 2` years exist and adjacent `±1` months are available).
3. **Trend Adjustment:**  
   Adjusted by the observed Year-over-Year (`YoY`) change for the latest month (or damped `0.5 × recent 3-month trend` when YoY is missing), strictly clamped to **±20%** (`maxTrendAdjustmentPct = 20` in `data/market_config.json`).
4. **Uncertainty Band & Price Risk (CV Rule):**  
   - Uncertainty range `[Low, High]` uses `expected ± max(stdDev, 8% of expected)`.  
   - **Risk classification** computes Coefficient of Variation `CV = (Standard Deviation / Mean) × 100` for historical harvest-month modal prices across distinct years:  
     - `CV < 10%` → **Low risk**  
     - `10% <= CV <= 20%` → **Medium risk**  
     - `CV > 20%` → **High risk**  
     - Fewer than `3` distinct years → **"Not enough data"** (`insufficient`).

---

## 2. Rolling Walk-Forward Backtest Design

For every crop with at least **4 distinct years** (`minYearsForBacktest = 4`) of harvest-month CEDA monthly modal prices:

1. Sort available years chronologically `Y_0, Y_1, ..., Y_{n-1}`.
2. For each test year `i >= 2`, compute a prediction using **strictly earlier years** `Y_0 ... Y_{i-1}` (baseline mean adjusted by clamped step trend).
3. Compute absolute percentage error `|Predicted - Actual| / Actual × 100`.
4. Report mean absolute percentage error (`MAPE`) in the app as:  
   *"In past years this estimate was off by about X% (N yrs tested)."*

---

## 3. Empirical Backtest Results (Current Workspace State)

At the time of this report (`2026-12-07`), the server cache (`server/.cache/ceda_history_*.json`) contains **0 cached multi-year CEDA series** because `CEDA_API_KEY` requires user email-OTP registration at `https://api.ceda.ashoka.edu.in/` and is not yet configured in `server/.env`.

In accordance with AgroGuide's strict no-fabrication policy, historical monthly series are **never fabricated**:

| Crop (`data/crops.json`) | CEDA History Cached | Empirical Backtest Result | UI Status Shown |
| --- | --- | --- | --- |
| Rice | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹2,441/qtl`) |
| Wheat | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹2,585/qtl`) |
| Maize | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹2,410/qtl`) |
| Cotton | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹8,267/qtl`) |
| Sugarcane | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified FRP (`₹365/qtl`) |
| Groundnut | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹7,517/qtl`) |
| Ragi | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹5,205/qtl`) |
| Chickpea | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹5,875/qtl`) |
| Soybean | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` + Verified MSP (`₹5,708/qtl`) |
| Watermelon | 0 years | Not enough historical data (`CEDA_API_KEY` required) | Honest `Unavailable` (`No statutory MSP`) |

### Automated Verification of Algorithm Math
While empirical live runs await `CEDA_API_KEY`, the walk-forward backtest (`runWalkForwardBacktest`), CV risk classification (`calculateCvRisk`), harvest estimation (`calculateHarvestEstimate`), suitability filtering (`filterSuitableCrops`), and profit ranking (`rankSuitableCrops`) are mathematically verified using deterministic multi-year test fixtures during Part 4 automated verification (`verify_part4.py`) without storing or exposing fake market data to end users.
