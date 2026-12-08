/* ==========================================================================
   AgroGuide – Part 4: Market Intelligence, Risk, Forecast & Profit Logic
   Pure, documented functions with zero fabricated prices or crops.
   ========================================================================== */

export const DEFAULT_MARKET_CONFIG = {
  suitabilityThreshold: {
    minSuitableScore: 55,
    maxDisplayedTopCrops: 3
  },
  riskThresholds: {
    lowMaxCvPercent: 10,
    mediumMaxCvPercent: 20,
    minYearsRequired: 3
  },
  forecastMethod: {
    minHistoryMonthsForChart: 3,
    minYearsForForecast: 2,
    minYearsForBacktest: 4,
    maxTrendAdjustmentPct: 20
  }
};

function mean(values) {
  if (!values || values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function stdDev(values) {
  if (!values || values.length === 0) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Parses common Agmarknet / CEDA date formats into { year, month (1..12), day }.
 */
export function parseMarketDate(rawDate) {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const clean = rawDate.trim();

  let m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(clean);
  if (m) {
    return {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3] || 1)
    };
  }

  m = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(clean);
  if (m) {
    return {
      year: Number(m[3]),
      month: Number(m[2]),
      day: Number(m[1])
    };
  }

  return null;
}

/**
 * Filter scored crops strictly by suitability first so unsuitable high-price
 * crops are never promoted into recommendations.
 */
export function filterSuitableCrops(scoredCrops, minSuitableScore = 55) {
  const sorted = [...(scoredCrops || [])].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.rainfallDistance !== b.rainfallDistance) return a.rainfallDistance - b.rainfallDistance;
    return a.waterDiff - b.waterDiff;
  });

  const suitable = [];
  const excluded = [];
  for (const item of sorted) {
    if (item.score >= minSuitableScore) {
      suitable.push(item);
    } else {
      excluded.push(item);
    }
  }
  return { suitable, excluded };
}

/**
 * Computes expected harvest month using sowingDate + midpoint of crop durationDays.
 */
export function estimateHarvestMonth(sowingDateISO, durationDays) {
  const minD = Number(durationDays && durationDays.min) || 90;
  const maxD = Number(durationDays && durationDays.max) || minD;
  const midpointDays = Math.round((minD + maxD) / 2);

  let baseDate = new Date();
  if (sowingDateISO && /^\d{4}-\d{2}-\d{2}$/.test(sowingDateISO)) {
    const [y, m, d] = sowingDateISO.split('-').map(Number);
    baseDate = new Date(Date.UTC(y, m - 1, d));
  } else {
    baseDate = new Date(Date.UTC(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()));
  }

  const harvestDate = new Date(baseDate.getTime() + midpointDays * 86400000);
  const harvestYear = harvestDate.getUTCFullYear();
  const harvestMonth = harvestDate.getUTCMonth() + 1;
  const mm = String(harvestMonth).padStart(2, '0');
  const dd = String(harvestDate.getUTCDate()).padStart(2, '0');

  return {
    midpointDays,
    harvestDateISO: `${harvestYear}-${mm}-${dd}`,
    harvestYear,
    harvestMonth
  };
}

/**
 * Aggregates historical records into sorted monthly averages, YoY delta, and coverage.
 */
export function summarizeHistoricalPrices(records) {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      hasData: false,
      months: [],
      historicalAverage: null,
      recentTrendPct: null,
      yoyChangePct: null,
      yearsCount: 0,
      firstMonthKey: null,
      lastMonthKey: null
    };
  }

  const byMonth = new Map();
  for (const rec of records) {
    if (!rec || rec.modal_price === null || rec.modal_price === undefined) continue;
    const unit = String(rec.unit || 'INR/quintal').toLowerCase();
    if (!unit.includes('quintal')) continue;
    const modal = Number(rec.modal_price);
    if (!Number.isFinite(modal) || modal <= 0) continue;

    const parsed = parseMarketDate(rec.reporting_date || rec.arrival_date || rec.date);
    if (!parsed || parsed.month < 1 || parsed.month > 12) continue;

    const key = `${parsed.year}-${String(parsed.month).padStart(2, '0')}`;
    if (!byMonth.has(key)) {
      byMonth.set(key, {
        monthKey: key,
        year: parsed.year,
        month: parsed.month,
        modals: [],
        mins: [],
        maxs: []
      });
    }
    const bucket = byMonth.get(key);
    bucket.modals.push(modal);
    if (Number.isFinite(Number(rec.min_price))) bucket.mins.push(Number(rec.min_price));
    if (Number.isFinite(Number(rec.max_price))) bucket.maxs.push(Number(rec.max_price));
  }

  const months = Array.from(byMonth.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((b) => ({
      monthKey: b.monthKey,
      year: b.year,
      month: b.month,
      avgModal: Math.round(mean(b.modals)),
      minPrice: b.mins.length ? Math.round(Math.min(...b.mins)) : Math.round(Math.min(...b.modals)),
      maxPrice: b.maxs.length ? Math.round(Math.max(...b.maxs)) : Math.round(Math.max(...b.modals)),
      count: b.modals.length
    }));

  if (months.length === 0) {
    return {
      hasData: false,
      months: [],
      historicalAverage: null,
      recentTrendPct: null,
      yoyChangePct: null,
      yearsCount: 0,
      firstMonthKey: null,
      lastMonthKey: null
    };
  }

  const historicalAverage = Math.round(mean(months.map((m) => m.avgModal)));
  const latest = months[months.length - 1];

  let recentTrendPct = null;
  if (months.length >= 2) {
    const priorSlice = months.slice(Math.max(0, months.length - 4), months.length - 1);
    const priorAvg = mean(priorSlice.map((m) => m.avgModal));
    if (priorAvg > 0) {
      recentTrendPct = Number((((latest.avgModal - priorAvg) / priorAvg) * 100).toFixed(1));
    }
  }

  let yoyChangePct = null;
  const prevYearMatch = months.find(
    (m) => m.year === latest.year - 1 && m.month === latest.month
  );
  if (prevYearMatch && prevYearMatch.avgModal > 0) {
    yoyChangePct = Number(
      (((latest.avgModal - prevYearMatch.avgModal) / prevYearMatch.avgModal) * 100).toFixed(1)
    );
  }

  const distinctYears = new Set(months.map((m) => m.year));

  return {
    hasData: true,
    months,
    historicalAverage,
    recentTrendPct,
    yoyChangePct,
    yearsCount: distinctYears.size,
    firstMonthKey: months[0].monthKey,
    lastMonthKey: latest.monthKey
  };
}

/**
 * Estimates harvest-month price range from historical same-month prices + documented trend adjustment.
 */
export function calculateHarvestEstimate(summary, harvestMonth, config = DEFAULT_MARKET_CONFIG) {
  const fcCfg = (config && config.forecastMethod) || DEFAULT_MARKET_CONFIG.forecastMethod;
  if (!summary || !summary.hasData) {
    return { available: false, reasonKey: 'estimate_unavailable' };
  }

  let usedAdjacentMonths = false;
  let targetPoints = summary.months.filter((m) => m.month === harvestMonth);

  // Deduplicate/average per distinct year if needed
  const distinctTargetYears = new Set(targetPoints.map((p) => p.year));
  if (distinctTargetYears.size < (fcCfg.minYearsForForecast || 2)) {
    const prevM = harvestMonth === 1 ? 12 : harvestMonth - 1;
    const nextM = harvestMonth === 12 ? 1 : harvestMonth + 1;
    const expanded = summary.months.filter(
      (m) => m.month === harvestMonth || m.month === prevM || m.month === nextM
    );
    if (expanded.length >= 2) {
      targetPoints = expanded;
      usedAdjacentMonths = true;
    }
  }

  if (targetPoints.length < 2) {
    return { available: false, reasonKey: 'estimate_insufficient_history' };
  }

  const values = targetPoints.map((p) => p.avgModal);
  const baselineMean = mean(values);
  const maxAdj = fcCfg.maxTrendAdjustmentPct || 20;

  let rawTrend = 0;
  let methodKey = 'method_harvest_mean_only';
  if (summary.yoyChangePct !== null) {
    rawTrend = clamp(summary.yoyChangePct, -maxAdj, maxAdj);
    methodKey = 'method_harvest_yoy';
  } else if (summary.recentTrendPct !== null) {
    rawTrend = clamp(summary.recentTrendPct * 0.5, -maxAdj, maxAdj);
    methodKey = 'method_harvest_recent';
  }

  const expected = Math.round(baselineMean * (1 + rawTrend / 100));
  const rawSd = stdDev(values);
  const bandHalf = Math.max(rawSd, expected * 0.08);
  const low = Math.max(1, Math.round(expected - bandHalf));
  const high = Math.round(expected + bandHalf);

  return {
    available: true,
    low,
    expected,
    high,
    baselineMean: Math.round(baselineMean),
    trendAdjustmentPct: Number(rawTrend.toFixed(1)),
    methodKey,
    usedAdjacentMonths,
    periodLabel: `${summary.firstMonthKey} → ${summary.lastMonthKey}`,
    sampleCount: targetPoints.length,
    yearsCovered: summary.yearsCount
  };
}

/**
 * Applies the documented Coefficient of Variation (CV = SD / Mean) risk rule.
 * Thresholds are read strictly from market_config.json.
 */
export function calculateCvRisk(summary, harvestMonth, riskThresholds = DEFAULT_MARKET_CONFIG.riskThresholds) {
  const minYears = Number(riskThresholds && riskThresholds.minYearsRequired) || 3;
  const lowMax = Number(riskThresholds && riskThresholds.lowMaxCvPercent) || 10;
  const medMax = Number(riskThresholds && riskThresholds.mediumMaxCvPercent) || 20;

  if (!summary || !summary.hasData) {
    return { level: 'insufficient', cvPercent: null, yearsCount: 0, minYearsRequired: minYears };
  }

  const exactHarvestPoints = summary.months.filter((m) => m.month === harvestMonth);
  const byYear = new Map();
  for (const pt of exactHarvestPoints) {
    if (!byYear.has(pt.year)) byYear.set(pt.year, []);
    byYear.get(pt.year).push(pt.avgModal);
  }
  const yearlyPrices = Array.from(byYear.values()).map((arr) => mean(arr));

  if (yearlyPrices.length < minYears) {
    return {
      level: 'insufficient',
      cvPercent: null,
      yearsCount: yearlyPrices.length,
      minYearsRequired: minYears
    };
  }

  const avg = mean(yearlyPrices);
  const sd = stdDev(yearlyPrices);
  const cvPercent = avg > 0 ? Number(((sd / avg) * 100).toFixed(1)) : null;

  let level = 'insufficient';
  if (cvPercent !== null) {
    if (cvPercent < lowMax) level = 'low';
    else if (cvPercent <= medMax) level = 'medium';
    else level = 'high';
  }

  return {
    level,
    cvPercent,
    yearsCount: yearlyPrices.length,
    minYearsRequired: minYears
  };
}

/**
 * Walk-forward rolling backtest for the harvest month across past years.
 * Predicts year Y using only data from years < Y.
 */
export function runWalkForwardBacktest(summary, harvestMonth, minYearsRequired = 4) {
  if (!summary || !summary.hasData) {
    return { available: false, yearsAvailable: 0, minYearsRequired };
  }

  const byYear = new Map();
  for (const m of summary.months) {
    if (m.month !== harvestMonth) continue;
    if (!byYear.has(m.year)) byYear.set(m.year, []);
    byYear.get(m.year).push(m.avgModal);
  }

  const yearly = Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, vals]) => ({ year, price: mean(vals) }));

  if (yearly.length < minYearsRequired) {
    return {
      available: false,
      yearsAvailable: yearly.length,
      minYearsRequired
    };
  }

  const details = [];
  for (let i = 2; i < yearly.length; i++) {
    const history = yearly.slice(0, i);
    const baseline = mean(history.map((h) => h.price));
    let stepTrendPct = 0;
    if (history.length >= 2 && history[history.length - 2].price > 0) {
      const prev = history[history.length - 2].price;
      const last = history[history.length - 1].price;
      stepTrendPct = clamp(((last - prev) / prev) * 100, -20, 20);
    }
    const predicted = Math.round(baseline * (1 + stepTrendPct / 100));
    const actual = Math.round(yearly[i].price);
    const absErrorPct = actual > 0 ? (Math.abs(predicted - actual) / actual) * 100 : 0;
    details.push({
      year: yearly[i].year,
      predicted,
      actual,
      absErrorPct: Number(absErrorPct.toFixed(1))
    });
  }

  const meanAbsErrorPct = details.length
    ? Number(mean(details.map((d) => d.absErrorPct)).toFixed(1))
    : null;

  return {
    available: details.length > 0,
    yearsAvailable: yearly.length,
    minYearsRequired,
    testedYears: details.length,
    meanAbsErrorPct,
    details
  };
}

/**
 * Pure transparent profit formula using farmer/estimated assumptions.
 */
export function calculateProfitEstimate({ yieldPerAcre, costPerAcreINR, expectedPricePerQtl, landSizeAcres }) {
  const y = Number(yieldPerAcre);
  const c = Number(costPerAcreINR);
  const p = Number(expectedPricePerQtl);
  const a = Number(landSizeAcres);

  if (
    !Number.isFinite(y) || y <= 0 ||
    !Number.isFinite(c) || c < 0 ||
    !Number.isFinite(p) || p <= 0 ||
    !Number.isFinite(a) || a <= 0
  ) {
    return { complete: false, revenuePerAcre: null, profitPerAcre: null, totalProfit: null };
  }

  const revenuePerAcre = Math.round(y * p);
  const profitPerAcre = Math.round(revenuePerAcre - c);
  const totalProfit = Math.round(profitPerAcre * a);

  return {
    complete: true,
    revenuePerAcre,
    profitPerAcre,
    totalProfit
  };
}

/**
 * Ranks suitable crops by estimated total profit ONLY after suitability filtering.
 * Preserves crops without complete profit estimates sorted by suitability score.
 */
export function rankSuitableCrops(evaluatedSuitableItems) {
  return [...(evaluatedSuitableItems || [])].sort((a, b) => {
    const aHasProfit = Boolean(a.profit && a.profit.complete);
    const bHasProfit = Boolean(b.profit && b.profit.complete);
    if (aHasProfit && bHasProfit) {
      if (b.profit.totalProfit !== a.profit.totalProfit) {
        return b.profit.totalProfit - a.profit.totalProfit;
      }
      return b.score - a.score;
    }
    if (aHasProfit !== bHasProfit) {
      return aHasProfit ? -1 : 1;
    }
    if (b.score !== a.score) return b.score - a.score;
    if (a.rainfallDistance !== b.rainfallDistance) return a.rainfallDistance - b.rainfallDistance;
    return a.waterDiff - b.waterDiff;
  });
}

/**
 * Explains transparently why cropA ranks above cropB without inventing metrics.
 */
export function compareRankReasons(itemA, itemB) {
  if (!itemA || !itemB) return null;

  const profitA = Boolean(itemA.profit && itemA.profit.complete);
  const profitB = Boolean(itemB.profit && itemB.profit.complete);
  if (profitA && profitB && itemA.profit.totalProfit !== itemB.profit.totalProfit) {
    return {
      reasonType: 'higher_estimated_profit',
      profitDiffINR: Math.round(itemA.profit.totalProfit - itemB.profit.totalProfit),
      scoreDiff: itemA.score - itemB.score
    };
  }
  if (profitA && !profitB) {
    return {
      reasonType: 'complete_profit_first',
      scoreDiff: itemA.score - itemB.score
    };
  }
  if (itemA.score !== itemB.score) {
    return {
      reasonType: 'higher_suitability',
      scoreDiff: itemA.score - itemB.score
    };
  }
  if (itemA.rainfallDistance !== itemB.rainfallDistance) {
    return {
      reasonType: 'closer_rainfall',
      rainGapDiffMm: Math.round(itemB.rainfallDistance - itemA.rainfallDistance)
    };
  }
  return {
    reasonType: 'closer_water_match',
    waterDiffGap: (itemB.waterDiff || 0) - (itemA.waterDiff || 0)
  };
}

/**
 * Collects grounded potential crop risks and transparent missing-information flags.
 */
export function buildCropConfidenceAndRisks(
  item,
  {
    soilCompat = null,
    weatherForecast = null,
    weatherMode = 'unavailable',
    irrigationMethod = ''
  } = {}
) {
  const risks = [];
  const verifiedSignals = ['suitability_rules'];
  const missingInfo = [];

  if (!item) {
    return { confidenceLevel: 'partial', verifiedSignals, missingInfo, risks };
  }

  const m = item.metrics || {};
  const crop = item.crop || {};

  if (!m.soilExact) risks.push({ code: 'soil_mismatch' });
  if (m.rainfallDistance > 0) risks.push({ code: 'rainfall_gap', mm: Math.round(m.rainfallDistance) });
  if ((m.waterDiff || 0) > 0 && crop.waterNeed >= 3) {
    risks.push({ code: 'high_water_demand' });
  }
  if (irrigationMethod === 'rainfed' && crop.waterNeed >= 3) {
    risks.push({ code: 'rainfed_water_risk' });
  }
  if (soilCompat && (soilCompat.phStatus === 'mismatch' || soilCompat.phStatus === 'caution')) {
    risks.push({ code: 'soil_ph_caution', range: soilCompat.preferredPhRange });
  }

  if (weatherForecast && weatherMode !== 'unavailable') {
    verifiedSignals.push('weather_7d');
    if (weatherForecast.maxDailyRain >= 64.5 && soilCompat && !soilCompat.waterloggingTolerant) {
      risks.push({ code: 'heavy_rain_waterlogging' });
    }
    if (weatherForecast.maxTemp7d >= 40) {
      risks.push({ code: 'heat_stress' });
    }
    if (weatherForecast.totalRain7d < 5 && irrigationMethod === 'rainfed') {
      risks.push({ code: 'dry_spell_rainfed' });
    }
  } else {
    missingInfo.push('weather_forecast');
  }

  if (soilCompat && soilCompat.phVal !== null) {
    verifiedSignals.push('soil_health_ph');
  } else {
    missingInfo.push('soil_health_card');
  }

  if (item.dailyRecords && item.dailyRecords.length > 0) {
    verifiedSignals.push('apmc_price');
  } else {
    missingInfo.push('apmc_daily_price');
  }

  if (item.riskInfo && (item.riskInfo.level === 'medium' || item.riskInfo.level === 'high')) {
    risks.push({ code: 'market_price_volatility', level: item.riskInfo.level, cv: item.riskInfo.cvPercent });
  }
  if (!item.histSummary || !item.histSummary.hasData || item.riskInfo?.level === 'insufficient') {
    missingInfo.push('historical_price_trend');
  }

  const hasYield = item.assumption && Number(item.assumption.yieldPerAcre) > 0;
  const hasCost = item.assumption && item.assumption.costPerAcreINR !== '' && Number(item.assumption.costPerAcreINR) >= 0;
  if (!hasYield || !hasCost) {
    missingInfo.push('local_yield_cost');
  } else {
    verifiedSignals.push('farmer_yield_cost');
  }

  let confidenceLevel = 'basic';
  if (verifiedSignals.length >= 4) confidenceLevel = 'high';
  else if (verifiedSignals.length >= 2) confidenceLevel = 'moderate';

  return {
    confidenceLevel,
    verifiedSignals,
    missingInfo,
    risks
  };
}

