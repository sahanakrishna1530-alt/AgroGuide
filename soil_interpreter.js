/* ==========================================================================
   AgroGuide – Phase 1: Soil Health Interpreter Module (soil_interpreter.js)
   Uses standard Indian ICAR / DAC&FW Soil Health Card rating thresholds.
   Zero fabricated chemical fertilizer doses; guides farmers to RSK / KVK.
   ========================================================================== */

export const SHC_THRESHOLDS = {
  ph: {
    stronglyAcidicMax: 5.5,
    slightlyAcidicMax: 6.5,
    neutralMax: 7.5,
    mildlyAlkalineMax: 8.5
  },
  oc: {
    lowMax: 0.5,
    mediumMax: 0.75
  },
  n: {
    lowMax: 280,
    mediumMax: 560
  },
  p: {
    lowMax: 10,
    mediumMax: 25
  },
  k: {
    lowMax: 108,
    mediumMax: 280
  }
};

export const CROP_SOIL_PROFILES = {
  rice: { phMin: 5.5, phMax: 7.5, nitrogenFixer: false, waterloggingTolerant: true },
  wheat: { phMin: 6.0, phMax: 7.8, nitrogenFixer: false, waterloggingTolerant: false },
  maize: { phMin: 5.8, phMax: 7.5, nitrogenFixer: false, waterloggingTolerant: false },
  cotton: { phMin: 6.0, phMax: 8.2, nitrogenFixer: false, waterloggingTolerant: false },
  sugarcane: { phMin: 6.0, phMax: 7.8, nitrogenFixer: false, waterloggingTolerant: false },
  groundnut: { phMin: 6.0, phMax: 7.5, nitrogenFixer: true, waterloggingTolerant: false },
  ragi: { phMin: 5.0, phMax: 7.5, nitrogenFixer: false, waterloggingTolerant: false },
  chickpea: { phMin: 6.0, phMax: 8.0, nitrogenFixer: true, waterloggingTolerant: false },
  soybean: { phMin: 6.0, phMax: 7.5, nitrogenFixer: true, waterloggingTolerant: false },
  watermelon: { phMin: 5.8, phMax: 7.2, nitrogenFixer: false, waterloggingTolerant: false }
};

function parseOptionalNumber(raw, min, max) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function classifySoilPh(phVal) {
  if (phVal === null) return null;
  if (phVal < SHC_THRESHOLDS.ph.stronglyAcidicMax) {
    return { level: 'strongly_acidic', severity: 'warning', value: phVal };
  }
  if (phVal < SHC_THRESHOLDS.ph.slightlyAcidicMax) {
    return { level: 'slightly_acidic', severity: 'info', value: phVal };
  }
  if (phVal <= SHC_THRESHOLDS.ph.neutralMax) {
    return { level: 'neutral', severity: 'ok', value: phVal };
  }
  if (phVal <= SHC_THRESHOLDS.ph.mildlyAlkalineMax) {
    return { level: 'mildly_alkaline', severity: 'info', value: phVal };
  }
  return { level: 'strongly_alkaline', severity: 'warning', value: phVal };
}

export function classifyBand(val, thresholds) {
  if (val === null) return null;
  if (val < thresholds.lowMax) return { level: 'low', severity: 'warning', value: val };
  if (val <= thresholds.mediumMax) return { level: 'medium', severity: 'ok', value: val };
  return { level: 'high', severity: 'info', value: val };
}

/**
 * Interprets farmer-entered Soil Health Card values using standard Indian SHC ranges.
 */
export function interpretSoilHealth(shc = {}, soilType = '') {
  const ph = parseOptionalNumber(shc.ph, 3.0, 10.5);
  const oc = parseOptionalNumber(shc.oc, 0, 10);
  const n = parseOptionalNumber(shc.n, 0, 2000);
  const p = parseOptionalNumber(shc.p, 0, 1000);
  const k = parseOptionalNumber(shc.k, 0, 2000);

  const phResult = classifySoilPh(ph);
  const ocResult = classifyBand(oc, SHC_THRESHOLDS.oc);
  const nResult = classifyBand(n, SHC_THRESHOLDS.n);
  const pResult = classifyBand(p, SHC_THRESHOLDS.p);
  const kResult = classifyBand(k, SHC_THRESHOLDS.k);

  const hasAnyInput = Boolean(phResult || ocResult || nResult || pResult || kResult);
  const expertNeeded = Boolean(
    (phResult && (phResult.level === 'strongly_acidic' || phResult.level === 'strongly_alkaline')) ||
    (ocResult && ocResult.level === 'low') ||
    (nResult && nResult.level === 'low') ||
    (pResult && pResult.level === 'low') ||
    (kResult && kResult.level === 'low')
  );

  return {
    hasAnyInput,
    soilType: soilType || '',
    metrics: {
      ph: phResult,
      oc: ocResult,
      n: nResult,
      p: pResult,
      k: kResult
    },
    expertNeeded
  };
}

/**
 * Evaluates crop-specific soil compatibility against optional Soil Health Card pH/N/OC.
 */
export function assessCropSoilCompatibility(cropId, shc = {}, soilType = '') {
  const profile = CROP_SOIL_PROFILES[cropId] || {
    phMin: 5.5,
    phMax: 7.8,
    nitrogenFixer: false,
    waterloggingTolerant: false
  };
  const interpreted = interpretSoilHealth(shc, soilType);
  const phVal = interpreted.metrics.ph ? interpreted.metrics.ph.value : null;

  let phStatus = 'unknown';
  if (phVal !== null) {
    if (phVal >= profile.phMin && phVal <= profile.phMax) {
      phStatus = 'favorable';
    } else if (phVal >= profile.phMin - 0.5 && phVal <= profile.phMax + 0.5) {
      phStatus = 'caution';
    } else {
      phStatus = 'mismatch';
    }
  }

  return {
    cropId,
    preferredPhRange: `${profile.phMin}–${profile.phMax}`,
    phStatus,
    phVal,
    nitrogenFixer: profile.nitrogenFixer,
    waterloggingTolerant: profile.waterloggingTolerant,
    lowNitrogen: Boolean(interpreted.metrics.n && interpreted.metrics.n.level === 'low'),
    lowOc: Boolean(interpreted.metrics.oc && interpreted.metrics.oc.level === 'low'),
    expertCheckRequired: phStatus === 'mismatch' || interpreted.expertNeeded
  };
}
