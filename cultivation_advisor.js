/* ==========================================================================
   AgroGuide – From Seed to Sale | Stage 2: During Cultivation Advisor
   Pure functions for Growth Calendar, Weather-Aware Irrigation & Safe Symptoms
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

export function addDaysToISO(isoStr, days) {
  const baseTs = parseISODateUTC(isoStr);
  if (baseTs === null || !Number.isFinite(Number(days))) return '';
  return new Date(baseTs + Math.round(Number(days)) * DAY_MS).toISOString().slice(0, 10);
}

export function computeGrowthCalendar(cropId, sowingDateISO, calendarData, referenceDateISO = null) {
  const todayISO =
    referenceDateISO && parseISODateUTC(referenceDateISO) !== null
      ? referenceDateISO
      : new Date().toISOString().slice(0, 10);
  const safeSowISO =
    sowingDateISO && parseISODateUTC(sowingDateISO) !== null ? sowingDateISO : todayISO;

  const refTs = parseISODateUTC(todayISO);
  const sowTs = parseISODateUTC(safeSowISO);
  const daysSinceSowing = Math.round((refTs - sowTs) / DAY_MS);

  const cropSpecific =
    calendarData && calendarData.crops && Array.isArray(calendarData.crops[cropId])
      ? calendarData.crops[cropId]
      : null;
  const rawStages =
    cropSpecific ||
    (calendarData && Array.isArray(calendarData.defaultStages) ? calendarData.defaultStages : []);

  const firstStart = rawStages.length ? Number(rawStages[0].startDay ?? 0) : 0;
  const lastEnd = rawStages.length ? Number(rawStages[rawStages.length - 1].endDay ?? 110) : 110;

  let phaseStatus = 'in_season';
  if (daysSinceSowing < firstStart) {
    phaseStatus = 'pre_sowing';
  } else if (daysSinceSowing > lastEnd) {
    phaseStatus = 'harvest_window';
  }

  let currentStageIndex = -1;
  let nextStageIndex = -1;

  const stages = rawStages.map((st, idx) => {
    const startDay = Number(st.startDay ?? 0);
    const endDay = Number(st.endDay ?? startDay);
    let status = 'upcoming';

    if (daysSinceSowing > endDay) {
      status = 'done';
    } else if (daysSinceSowing >= startDay && daysSinceSowing <= endDay) {
      status = 'current';
      if (currentStageIndex === -1) currentStageIndex = idx;
    } else if (nextStageIndex === -1) {
      nextStageIndex = idx;
    }

    return {
      stage: st.stage || `stage_${idx + 1}`,
      startDay,
      endDay,
      startDateISO: addDaysToISO(safeSowISO, startDay),
      endDateISO: addDaysToISO(safeSowISO, endDay),
      title: st.title || st.stage || '',
      status
    };
  });

  const progressSpan = Math.max(1, lastEnd);
  const progressPct = Math.max(0, Math.min(100, Math.round((daysSinceSowing / progressSpan) * 100)));

  return {
    cropId,
    sowingDateISO: safeSowISO,
    referenceDateISO: todayISO,
    daysSinceSowing,
    phaseStatus,
    currentStageIndex,
    currentStage: currentStageIndex >= 0 ? stages[currentStageIndex] : null,
    nextStage: nextStageIndex >= 0 ? stages[nextStageIndex] : null,
    stages,
    progressPct,
    isFallbackSchedule: !Boolean(cropSpecific),
    dataStatus: (calendarData && calendarData.dataStatus) || 'SAMPLE'
  };
}

export function evaluateIrrigationAdvice({
  crop = null,
  irrigationData = null,
  irrigationMethod = '',
  soilType = '',
  daysSinceSowing = 0,
  weatherForecast = null,
  weatherMode = 'unavailable'
} = {}) {
  const thresholdMm = Number(irrigationData && irrigationData.rainReductionThresholdMm) || 20;
  const cropId = crop && crop.id ? crop.id : '';
  const cropEntry =
    irrigationData && irrigationData.crops && cropId ? irrigationData.crops[cropId] || null : null;

  const avgDuration =
    crop && crop.durationDays && crop.durationDays.max
      ? Math.round(((crop.durationDays.min || crop.durationDays.max) + crop.durationDays.max) / 2)
      : 110;

  let irrigationStage = 'germination';
  if (daysSinceSowing > Math.round(avgDuration * 0.8)) {
    irrigationStage = 'maturity';
  } else if (daysSinceSowing > Math.round(avgDuration * 0.45)) {
    irrigationStage = 'flowering';
  } else if (daysSinceSowing > 12) {
    irrigationStage = 'vegetative';
  }

  let weatherAction = 'weather_unavailable';
  let totalRain7d = null;
  let maxDailyRain = null;
  let maxTemp7d = null;

  if (weatherForecast && weatherMode !== 'unavailable') {
    totalRain7d = Number(weatherForecast.totalRain7d ?? 0);
    maxDailyRain = Number(weatherForecast.maxDailyRain ?? 0);
    maxTemp7d = Number(weatherForecast.maxTemp7d ?? 0);

    if (totalRain7d >= thresholdMm || maxDailyRain >= thresholdMm) {
      weatherAction = 'hold_rain_expected';
    } else if (totalRain7d < 5) {
      weatherAction = 'irrigate_dry_spell';
    } else {
      weatherAction = 'monitor_normal';
    }
  }

  let soilRetentionType = 'balanced';
  if (soilType === 'black' || soilType === 'clay_loam') {
    soilRetentionType = 'high_retention';
  } else if (soilType === 'sandy' || soilType === 'red' || soilType === 'laterite') {
    soilRetentionType = 'fast_draining';
  }

  let dripStatus = 'unknown';
  if (cropEntry) {
    dripStatus = cropEntry.dripSuitable ? 'suitable' : 'basin_preferred';
  }
  const dripMethodMismatch =
    irrigationMethod === 'drip_sprinkler' && cropEntry && cropEntry.dripSuitable === false;

  const stageNoteEn =
    cropEntry && cropEntry.stages && cropEntry.stages[irrigationStage]
      ? cropEntry.stages[irrigationStage]
      : '';

  return {
    cropId,
    irrigationStage,
    thresholdMm,
    weatherAction,
    weatherMode,
    totalRain7d,
    maxDailyRain,
    maxTemp7d,
    highHeatStress: maxTemp7d !== null && maxTemp7d >= 38,
    soilRetentionType,
    dripStatus,
    dripMethodMismatch,
    hasCropSpecificGuide: Boolean(cropEntry),
    stageNoteEn,
    stages: (cropEntry && cropEntry.stages) || null,
    waterSavingPractices: (cropEntry && cropEntry.waterSavingPractices) || []
  };
}

export const SYMPTOM_OPTION_KEYS = [
  'leaf_spot',
  'yellowing_chlorosis',
  'wilting_stress',
  'chewing_curling'
];

export function evaluateSymptomChecklist(
  selectedSymptoms = [],
  diseasesData = null,
  soilHealthReport = null
) {
  const selected = Array.isArray(selectedSymptoms)
    ? selectedSymptoms.filter((id) => SYMPTOM_OPTION_KEYS.includes(id))
    : [];

  const conditions =
    diseasesData && Array.isArray(diseasesData.conditions) ? diseasesData.conditions : [];
  const leafCond = conditions.find((c) => c.id === 'leaf_spot_sample') || null;
  const yellowCond = conditions.find((c) => c.id === 'nutrient_yellowing_sample') || null;

  const shcMetrics = (soilHealthReport && soilHealthReport.metrics) || {};
  const hasLowN = Boolean(shcMetrics.n && shcMetrics.n.level === 'low');
  const hasLowOC = Boolean(shcMetrics.oc && shcMetrics.oc.level === 'low');
  const hasPhIssue = Boolean(
    shcMetrics.ph &&
      (shcMetrics.ph.level === 'strongly_acidic' || shcMetrics.ph.level === 'alkaline')
  );

  const findings = selected.map((symptomId) => {
    if (symptomId === 'leaf_spot') {
      return {
        symptomId,
        conditionId: leafCond ? leafCond.id : 'leaf_spot_sample',
        dataStatus: (leafCond && leafCond.dataStatus) || 'SAMPLE',
        fromDiseasesJson: Boolean(leafCond),
        soilCrossNote: null
      };
    }

    if (symptomId === 'yellowing_chlorosis') {
      let soilCrossNote = null;
      if (hasLowN || hasLowOC) {
        soilCrossNote = 'low_n_or_oc';
      } else if (hasPhIssue) {
        soilCrossNote = 'ph_imbalance';
      }
      return {
        symptomId,
        conditionId: yellowCond ? yellowCond.id : 'nutrient_yellowing_sample',
        dataStatus: (yellowCond && yellowCond.dataStatus) || 'SAMPLE',
        fromDiseasesJson: Boolean(yellowCond),
        soilCrossNote
      };
    }

    return {
      symptomId,
      conditionId: symptomId,
      dataStatus: 'SAMPLE',
      fromDiseasesJson: false,
      soilCrossNote: null
    };
  });

  return {
    selectedCount: selected.length,
    findings,
    isDiagnostic: false,
    requiresOfficerConfirmation: true,
    helpline: '1800-180-1551',
    safetyNoteEn:
      (diseasesData && diseasesData.safetyNote) ||
      'Illustrative guidance only. Never apply pesticides without confirming with your local agriculture office or Kisan Call Centre (1800-180-1551).'
  };
}
