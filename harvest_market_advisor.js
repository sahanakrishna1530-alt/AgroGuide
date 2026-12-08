/* ==========================================================================
   AgroGuide – From Seed to Sale | Stage 3 & Stage 4 Pure Advisors
   Stage 3: Harvest Readiness & Nearby APMC vs MSP Comparison
   Stage 4: Net Sale Proceeds Calculator & Government Schemes Filter
   Zero fabricated market prices, yields, or transport rates.
   ========================================================================== */

const DAY_MS = 86400000;

function parseISODateUTC(isoStr) {
  if (typeof isoStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) {
    return null;
  }
  const [y, m, d] = isoStr.split('-').map(Number);
  const ts = Date.UTC(y, m - 1, d);
  const check = new Date(ts);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return ts;
}

export function addDaysISO(isoStr, days) {
  const baseTs = parseISODateUTC(isoStr);
  if (baseTs === null || !Number.isFinite(Number(days))) return '';
  return new Date(baseTs + Math.round(Number(days)) * DAY_MS).toISOString().slice(0, 10);
}

export function evaluateHarvestReadiness({
  crop = null,
  sowingDateISO = '',
  weatherForecast = null,
  weatherMode = 'unavailable',
  referenceDateISO = null
} = {}) {
  const todayISO =
    referenceDateISO && parseISODateUTC(referenceDateISO) !== null
      ? referenceDateISO
      : new Date().toISOString().slice(0, 10);
  const safeSowISO =
    sowingDateISO && parseISODateUTC(sowingDateISO) !== null ? sowingDateISO : todayISO;

  const minDays = Number(crop && crop.durationDays && crop.durationDays.min) || 95;
  const maxDays = Number(crop && crop.durationDays && crop.durationDays.max) || minDays;
  const midpointDays = Math.round((minDays + maxDays) / 2);

  const refTs = parseISODateUTC(todayISO);
  const sowTs = parseISODateUTC(safeSowISO);
  const daysSinceSowing = Math.round((refTs - sowTs) / DAY_MS);

  const windowStartISO = addDaysISO(safeSowISO, minDays);
  const expectedISO = addDaysISO(safeSowISO, midpointDays);
  const windowEndISO = addDaysISO(safeSowISO, maxDays);
  const daysToWindowStart = minDays - daysSinceSowing;
  const daysToExpected = midpointDays - daysSinceSowing;

  let readinessStatus = 'growing';
  if (daysSinceSowing < 0) {
    readinessStatus = 'not_sown_yet';
  } else if (daysSinceSowing > maxDays) {
    readinessStatus = 'overdue_check';
  } else if (daysSinceSowing >= minDays) {
    readinessStatus = 'in_harvest_window';
  } else if (daysToWindowStart <= 14) {
    readinessStatus = 'approaching_window';
  }

  let weatherStatus = 'weather_unavailable';
  let totalRain7d = null;
  let maxDailyRain = null;
  let maxTemp7d = null;

  if (weatherForecast && weatherMode !== 'unavailable') {
    totalRain7d = Number(weatherForecast.totalRain7d ?? 0);
    maxDailyRain = Number(weatherForecast.maxDailyRain ?? 0);
    maxTemp7d = Number(weatherForecast.maxTemp7d ?? 0);

    if (maxDailyRain >= 15 || totalRain7d >= 25) {
      weatherStatus = 'rain_delay_risk';
    } else if (totalRain7d < 10) {
      weatherStatus = 'dry_favorable';
    } else {
      weatherStatus = 'moderate_watch';
    }
  }

  return {
    cropId: (crop && crop.id) || '',
    sowingDateISO: safeSowISO,
    referenceDateISO: todayISO,
    daysSinceSowing,
    minDays,
    maxDays,
    midpointDays,
    windowStartISO,
    expectedISO,
    windowEndISO,
    daysToWindowStart,
    daysToExpected,
    readinessStatus,
    weatherStatus,
    weatherMode,
    totalRain7d,
    maxDailyRain,
    maxTemp7d
  };
}

export function summarizeNearbyMarketOptions({
  records = [],
  crop = null
} = {}) {
  const validRecords = Array.isArray(records)
    ? records.filter((r) => r && Number.isFinite(Number(r.modal_price)) && Number(r.modal_price) > 0)
    : [];

  const mspValue =
    crop && crop.mspINR && crop.mspINR.value !== null && crop.mspINR.value !== undefined
      ? Number(crop.mspINR.value)
      : null;
  const mspYear = (crop && crop.mspINR && crop.mspINR.year) || '';

  if (validRecords.length === 0) {
    return {
      hasMarketRecords: false,
      marketCount: 0,
      bestMarket: null,
      lowestMarket: null,
      spreadINR: 0,
      sortedMarkets: [],
      mspValue,
      mspYear,
      vsMspINR: null
    };
  }

  const byMarket = new Map();
  for (const r of validRecords) {
    const marketName = String(r.market || r.district || 'APMC').trim();
    const key = `${marketName.toLowerCase()}__${String(r.district || '').toLowerCase()}`;
    const modal = Number(r.modal_price);
    const existing = byMarket.get(key);
    if (!existing || modal > existing.modal_price) {
      byMarket.set(key, {
        market: marketName,
        district: r.district || '',
        variety: r.variety || '',
        reporting_date: r.reporting_date || '',
        min_price: r.min_price !== null && r.min_price !== undefined ? Number(r.min_price) : null,
        max_price: r.max_price !== null && r.max_price !== undefined ? Number(r.max_price) : null,
        modal_price: modal,
        source: r.source || 'Agmarknet',
        data_status: r.data_status || 'live',
        is_delayed: Boolean(r.is_delayed || r.data_status === 'delayed')
      });
    }
  }

  const sortedMarkets = Array.from(byMarket.values()).sort((a, b) => b.modal_price - a.modal_price);
  const bestMarket = sortedMarkets[0];
  const lowestMarket = sortedMarkets[sortedMarkets.length - 1];
  const spreadINR = Math.round(bestMarket.modal_price - lowestMarket.modal_price);
  const vsMspINR = mspValue && mspValue > 0 ? Math.round(bestMarket.modal_price - mspValue) : null;

  return {
    hasMarketRecords: true,
    marketCount: sortedMarkets.length,
    bestMarket,
    lowestMarket,
    spreadINR,
    sortedMarkets,
    mspValue,
    mspYear,
    vsMspINR
  };
}

export function calculateNetSaleComparison({
  quantityQtl = 0,
  pricePerQtl = 0,
  transportCostINR = 0,
  mandiFeeINR = 0,
  storageCostINR = 0,
  markets = []
} = {}) {
  const qty = Number(quantityQtl);
  const rate = Number(pricePerQtl);
  const transport = Math.max(0, Number(transportCostINR) || 0);
  const fees = Math.max(0, Number(mandiFeeINR) || 0);
  const storage = Math.max(0, Number(storageCostINR) || 0);
  const totalPostHarvestCostINR = Math.round(transport + fees + storage);

  const hasValidInputs = Number.isFinite(qty) && qty > 0 && Number.isFinite(rate) && rate > 0;
  const grossRevenueINR = hasValidInputs ? Math.round(qty * rate) : null;
  const netProceedsINR =
    grossRevenueINR !== null ? Math.round(grossRevenueINR - totalPostHarvestCostINR) : null;
  const netPerQtlINR =
    netProceedsINR !== null && qty > 0 ? Math.round(netProceedsINR / qty) : null;

  const marketComparisons =
    Number.isFinite(qty) && qty > 0 && Array.isArray(markets)
      ? markets
          .filter((m) => m && Number.isFinite(Number(m.modal_price)) && Number(m.modal_price) > 0)
          .slice(0, 5)
          .map((m) => {
            const mRate = Number(m.modal_price);
            const mGross = Math.round(qty * mRate);
            const mNet = Math.round(mGross - totalPostHarvestCostINR);
            return {
              market: m.market,
              district: m.district || '',
              reporting_date: m.reporting_date || '',
              is_delayed: Boolean(m.is_delayed),
              modal_price: mRate,
              grossRevenueINR: mGross,
              netProceedsINR: mNet,
              netPerQtlINR: Math.round(mNet / qty)
            };
          })
      : [];

  return {
    hasValidInputs,
    quantityQtl: Number.isFinite(qty) && qty > 0 ? qty : 0,
    pricePerQtl: Number.isFinite(rate) && rate > 0 ? rate : 0,
    totalPostHarvestCostINR,
    grossRevenueINR,
    netProceedsINR,
    netPerQtlINR,
    marketComparisons
  };
}

export function filterRelevantSchemes(
  schemesData = null,
  { stateKey = 'karnataka', farmerCategory = 'small' } = {}
) {
  const list =
    schemesData && Array.isArray(schemesData.schemes) ? schemesData.schemes : [];
  const normalizedState = String(stateKey || 'karnataka').toLowerCase();
  const normalizedCategory = String(farmerCategory || 'small').toLowerCase();

  const stateMatches = list.filter((item) => {
    if (!item || !Array.isArray(item.states)) return false;
    const statesLower = item.states.map((s) => String(s).toLowerCase());
    if (statesLower.includes('all india')) return true;
    if (normalizedState === 'karnataka' && statesLower.includes('karnataka')) return true;
    return statesLower.includes(normalizedState);
  });

  const matching = stateMatches.filter((item) => {
    if (!Array.isArray(item.categories) || item.categories.length === 0) return true;
    return item.categories.includes(normalizedCategory);
  });

  return {
    dataStatus: (schemesData && schemesData.dataStatus) || 'TO VERIFY',
    disclaimer:
      (schemesData && schemesData.disclaimer) ||
      'Eligibility is decided by the department. Check the official portal or your local agriculture office.',
    schemes: matching
  };
}
