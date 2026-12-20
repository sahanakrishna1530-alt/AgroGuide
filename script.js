/* ==========================================================================
   AgroGuide – From Seed to Sale | Application Script (script.js)
   Parts 1, 3, 4 & 5 – Farmer Profile, Weather & Sowing Advisor, Market
   Intelligence, Suitability-First Ranking, Risk/Backtest, Charts, Profit & Voice
   ========================================================================== */

import {
  DEFAULT_MARKET_CONFIG,
  filterSuitableCrops,
  estimateHarvestMonth,
  summarizeHistoricalPrices,
  calculateHarvestEstimate,
  calculateCvRisk,
  runWalkForwardBacktest,
  calculateProfitEstimate,
  rankSuitableCrops,
  compareRankReasons,
  buildCropConfidenceAndRisks
} from './market_intel.js';

import {
  interpretSoilHealth,
  assessCropSoilCompatibility
} from './soil_interpreter.js';

import {
  matchVoiceIntent,
  buildVoiceAssistantAnswer
} from './voice_assistant.js';

import {
  computeGrowthCalendar,
  evaluateIrrigationAdvice,
  evaluateSymptomChecklist
} from './cultivation_advisor.js';

import {
  evaluateHarvestReadiness,
  summarizeNearbyMarketOptions,
  calculateNetSaleComparison,
  filterRelevantSchemes
} from './harvest_market_advisor.js';

const LANG_STORAGE_KEY = 'agroguide_lang';
const PROFILE_STORAGE_KEY = 'agroguide_profile_v1';
const ASSUMPTIONS_STORAGE_KEY = 'agroguide_crop_assumptions_v1';
const DATA_CACHE_PREFIX = 'agroguide_data_';
const WEATHER_CACHE_KEY = 'agroguide_weather_cache_v1';
const MARKET_CACHE_KEY = 'agroguide_market_cache_v1';
const MANDI_BOARD_CACHE_KEY = 'agroguide_mandi_board_cache_v1';
const API_BASE_STORAGE_KEY = 'agroguide_api_base_v1';
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
const APP_BASE_URL = new URL('./', import.meta.url);

function resolveAppUrl(relativePath) {
  const cleaned = String(relativePath || '').replace(/^\/+/, '');
  return new URL(cleaned, APP_BASE_URL).toString();
}

function getAppBasePath() {
  return APP_BASE_URL.pathname || '/';
}

function isGitHubPagesHost() {
  if (typeof window === 'undefined' || !window.location) return false;
  if (window.location.protocol === 'file:') return true;
  const host = String(window.location.hostname || '').toLowerCase();
  return host === 'github.io' || host.endsWith('.github.io');
}

function normalizeExternalApiOrigin(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
  } catch (_) {
    return '';
  }
}

function getConfiguredApiOrigin() {
  if (typeof window === 'undefined' || !window.location) return '';
  try {
    let queryApi = new URLSearchParams(window.location.search || '').get('api');
    if (queryApi === null && window.location.hash && window.location.hash.includes('?')) {
      const hashQ = window.location.hash.slice(window.location.hash.indexOf('?') + 1);
      queryApi = new URLSearchParams(hashQ).get('api');
    }
    if (queryApi !== null) {
      const low = String(queryApi).trim().toLowerCase();
      if (low === 'off' || low === 'clear' || low === 'none' || low === '') {
        window.localStorage.removeItem(API_BASE_STORAGE_KEY);
        return '';
      }
      const validFromQuery = normalizeExternalApiOrigin(queryApi);
      if (validFromQuery) {
        window.localStorage.setItem(API_BASE_STORAGE_KEY, validFromQuery);
        return validFromQuery;
      }
    }
  } catch (_) {}

  if (typeof window.AGROGUIDE_API_BASE === 'string') {
    const validGlobal = normalizeExternalApiOrigin(window.AGROGUIDE_API_BASE);
    if (validGlobal) return validGlobal;
  }

  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    const meta = document.querySelector('meta[name="agroguide-api-base"]');
    const validMeta = normalizeExternalApiOrigin(meta ? meta.getAttribute('content') : '');
    if (validMeta) return validMeta;
  }

  try {
    const saved = window.localStorage.getItem(API_BASE_STORAGE_KEY);
    const validSaved = normalizeExternalApiOrigin(saved);
    if (validSaved) return validSaved;
  } catch (_) {}

  return '';
}

function resolveApiUrl(apiPath) {
  const cleaned = String(apiPath || '').replace(/^\/+/, '');
  const configuredOrigin = getConfiguredApiOrigin();
  if (configuredOrigin) {
    return `${configuredOrigin}/${cleaned}`;
  }
  if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
    return new URL(cleaned, APP_BASE_URL).toString();
  }
  return `/${cleaned}`;
}

let VERIFIED_DISTRICTS = {};
let LOCATION_HIERARCHY = null;
let MARKET_CONFIG = DEFAULT_MARKET_CONFIG;
let REFERENCE_PRICES_DATA = null;
let CALENDAR_DATA = null;
let IRRIGATION_DATA = null;
let DISEASES_DATA = null;
let SCHEMES_DATA = null;
const chartInstances = new Map();
let activeCropDetailId = null;
let activeDetailChart = null;
let currentPageKey = 'home';

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DISTRICTS_BY_STATE = {
  karnataka: [
    'Bengaluru Rural',
    'Mandya',
    'Mysuru',
    'Hassan',
    'Tumakuru',
    'Belagavi',
    'Dharwad',
    'Kalaburagi',
    'Raichur',
    'Shivamogga',
    'Ballari',
    'Kolar',
    'Chikkamagaluru',
    'Dakshina Kannada',
    'Udupi',
    'Other'
  ],
  maharashtra: ['Pune', 'Nashik', 'Nagpur', 'Kolhapur', 'Solapur', 'Satara', 'Other'],
  andhra_pradesh: ['Guntur', 'Krishna', 'Kurnool', 'Anantapur', 'East Godavari', 'Other'],
  telangana: ['Nizamabad', 'Warangal', 'Karimnagar', 'Nalgonda', 'Khammam', 'Other'],
  tamil_nadu: ['Thanjavur', 'Coimbatore', 'Erode', 'Madurai', 'Salem', 'Other'],
  other: ['Local District']
};

/* ==========================================================================
   1. INDIAN NUMBER & CURRENCY FORMATTERS + SAFE STORAGE
   ========================================================================== */
function formatIndianNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? '');
  return new Intl.NumberFormat('en-IN').format(num);
}

function formatINR(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(num))}`;
}

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readStorageJSON(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeStorageJSON(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (_) {
    return false;
  }
}

let inMemorySessionToken = '';

function getSessionToken() {
  return inMemorySessionToken || '';
}

function setSessionToken(token) {
  inMemorySessionToken = token ? String(token) : '';
}

async function apiFetch(url, options = {}) {
  const token = getSessionToken();
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const targetUrl = String(url || '').startsWith('api/') || String(url || '').startsWith('/api/')
    ? resolveApiUrl(url)
    : url;
  let isCrossOrigin = false;
  if (typeof window !== 'undefined' && window.location && /^https?:/i.test(String(targetUrl))) {
    try {
      isCrossOrigin = new URL(targetUrl).origin !== window.location.origin;
    } catch (_) {}
  }
  return fetch(targetUrl, {
    credentials: isCrossOrigin ? 'omit' : 'same-origin',
    ...options,
    headers
  });
}

/* ==========================================================================
   2. DATA LOADING & HONEST SOURCE METADATA TRACKING
   ========================================================================== */
let CROPS = [];

const SOURCE_DATASET_ORDER = [
  'market',
  'calendar',
  'irrigation',
  'diseases',
  'schemes',
  'weather',
  'crops'
];

const SOURCE_DATASET_LABEL_KEYS = {
  crops: 'source_dataset_crops',
  weather: 'source_dataset_weather',
  market: 'source_dataset_market',
  calendar: 'source_dataset_calendar',
  irrigation: 'source_dataset_irrigation',
  diseases: 'source_dataset_diseases',
  schemes: 'source_dataset_schemes'
};

const sourceRegistry = {
  crops: {
    statusKey: 'status_reference',
    chipKey: 'source_chip_reference',
    sourceName: 'AgroGuide Crop Suitability Library (data/crops.json)',
    sourceUrl: '',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'Agronomic reference parameters compiled from ICAR & state farming guides'
  },
  weather: {
    statusKey: 'status_unavailable',
    chipKey: 'source_chip_unavailable',
    sourceName: 'Open-Meteo Weather Forecast API',
    sourceUrl: 'https://open-meteo.com/',
    reportingDate: '',
    retrievedAt: '',
    licence: 'CC BY 4.0 (Creative Commons Attribution 4.0)'
  },
  market: {
    statusKey: 'status_unavailable',
    chipKey: 'source_chip_unavailable',
    sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets',
    sourceUrl: 'https://data.gov.in/',
    reportingDate: '',
    retrievedAt: '',
    licence: 'Government Open Data License - India (GODL) & CEDA Terms'
  },
  calendar: {
    statusKey: 'status_reference',
    chipKey: 'source_chip_reference',
    sourceName: 'AgroGuide Crop Stage Calendar (data/calendar.json)',
    sourceUrl: '',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'Reference stage schedule — confirm local sowing window with KVK / RSK'
  },
  irrigation: {
    statusKey: 'status_reference',
    chipKey: 'source_chip_reference',
    sourceName: 'AgroGuide Irrigation Watering Guide (data/irrigation.json)',
    sourceUrl: '',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'General irrigation schedule — adjust according to field soil and rain'
  },
  diseases: {
    statusKey: 'status_reference',
    chipKey: 'source_chip_reference',
    sourceName: 'AgroGuide Crop Symptom & Pest Checklist (data/diseases.json)',
    sourceUrl: '',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'Educational symptom guidance only — confirm treatment with KVK / RSK'
  },
  schemes: {
    statusKey: 'status_reference',
    chipKey: 'source_chip_reference',
    sourceName: 'Central & Karnataka State Farmer Portals (data/schemes.json)',
    sourceUrl: 'https://pmkisan.gov.in/',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'Official farmer scheme directory — confirm eligibility on official portal or RSK'
  }
};

async function loadCropsData() {
  const cacheKey = `${DATA_CACHE_PREFIX}crops_v2`;
  try {
    const response = await fetch(resolveAppUrl('data/crops.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const retrievedAt = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    writeStorageJSON(cacheKey, { payload, retrievedAt });

    if (payload && Array.isArray(payload.crops)) {
      CROPS = payload.crops;
    }

    sourceRegistry.crops = {
      statusKey: 'status_reference',
      chipKey: 'source_chip_reference',
      sourceName: 'AgroGuide Crop Suitability Library (data/crops.json)',
      sourceUrl: payload.sourceUrl || '',
      reportingDate: payload.reportingDate || '2026-12-01',
      retrievedAt,
      licence:
        payload.licence ||
        'Agronomic reference parameters compiled from ICAR & state farming guides'
    };
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached && cached.payload && Array.isArray(cached.payload.crops)) {
      CROPS = cached.payload.crops;
      sourceRegistry.crops = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: 'AgroGuide Crop Suitability Library (data/crops.json)',
        sourceUrl: cached.payload.sourceUrl || '',
        reportingDate: cached.payload.reportingDate || '2026-12-01',
        retrievedAt: cached.retrievedAt || '',
        licence:
          cached.payload.licence ||
          'Agronomic reference parameters compiled from ICAR & state farming guides'
      };
    }
  }
}

async function loadDistrictsData() {
  const cacheKey = `${DATA_CACHE_PREFIX}districts_v1`;
  try {
    const response = await fetch(resolveAppUrl('data/districts.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    writeStorageJSON(cacheKey, payload);
    if (payload && payload.districts) {
      VERIFIED_DISTRICTS = payload.districts;
    }
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached && cached.districts) {
      VERIFIED_DISTRICTS = cached.districts;
    }
  }
}

async function loadMarketConfig() {
  const cacheKey = `${DATA_CACHE_PREFIX}market_config_v1`;
  try {
    const response = await fetch(resolveAppUrl('data/market_config.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    writeStorageJSON(cacheKey, payload);
    if (payload && payload.riskThresholds && payload.suitabilityThreshold) {
      MARKET_CONFIG = payload;
    }
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached && cached.riskThresholds) {
      MARKET_CONFIG = cached;
    }
  }
}

async function loadPricesData() {
  const cacheKey = `${DATA_CACHE_PREFIX}reference_prices_v1`;
  try {
    const response = await fetch(resolveAppUrl('data/prices.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload && payload.crops && typeof payload.crops === 'object') {
      REFERENCE_PRICES_DATA = payload;
      writeStorageJSON(cacheKey, payload);
      return;
    }
  } catch (_) {}
  const cached = readStorageJSON(cacheKey, null);
  if (cached && cached.crops && typeof cached.crops === 'object') {
    REFERENCE_PRICES_DATA = cached;
  }
}

function formatRetrievedTimestamp() {
  return new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

async function loadCalendarData() {
  const cacheKey = `${DATA_CACHE_PREFIX}calendar_v2`;
  try {
    const response = await fetch(resolveAppUrl('data/calendar.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const retrievedAt = formatRetrievedTimestamp();
    writeStorageJSON(cacheKey, { payload, retrievedAt });
    if (payload) CALENDAR_DATA = payload;
    sourceRegistry.calendar = {
      statusKey: 'status_reference',
      chipKey: 'source_chip_reference',
      sourceName: 'AgroGuide Crop Stage Calendar (data/calendar.json)',
      sourceUrl: '',
      reportingDate: (payload && payload.lastUpdated) || '2026-12-01',
      retrievedAt,
      licence:
        (payload && payload.disclaimer) ||
        'Reference stage schedule — confirm local sowing window with KVK / RSK'
    };
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    const payload = cached && (cached.payload || cached);
    if (payload && (payload.crops || payload.defaultStages)) {
      CALENDAR_DATA = payload;
      sourceRegistry.calendar = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: 'AgroGuide Crop Stage Calendar (data/calendar.json)',
        sourceUrl: '',
        reportingDate: payload.lastUpdated || '2026-12-01',
        retrievedAt: (cached && cached.retrievedAt) || '',
        licence:
          payload.disclaimer ||
          'Reference stage schedule — confirm local sowing window with KVK / RSK'
      };
    }
  }
}

async function loadIrrigationData() {
  const cacheKey = `${DATA_CACHE_PREFIX}irrigation_v2`;
  try {
    const response = await fetch(resolveAppUrl('data/irrigation.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const retrievedAt = formatRetrievedTimestamp();
    writeStorageJSON(cacheKey, { payload, retrievedAt });
    if (payload) IRRIGATION_DATA = payload;
    sourceRegistry.irrigation = {
      statusKey: 'status_reference',
      chipKey: 'source_chip_reference',
      sourceName: 'AgroGuide Irrigation Watering Guide (data/irrigation.json)',
      sourceUrl: '',
      reportingDate: (payload && payload.lastUpdated) || '2026-12-01',
      retrievedAt,
      licence:
        (payload && payload.disclaimer) ||
        'General irrigation schedule — adjust according to field soil and rain'
    };
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    const payload = cached && (cached.payload || cached);
    if (payload && (payload.crops || payload.rainCheckGuidance)) {
      IRRIGATION_DATA = payload;
      sourceRegistry.irrigation = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: 'AgroGuide Irrigation Watering Guide (data/irrigation.json)',
        sourceUrl: '',
        reportingDate: payload.lastUpdated || '2026-12-01',
        retrievedAt: (cached && cached.retrievedAt) || '',
        licence:
          payload.disclaimer ||
          'General irrigation schedule — adjust according to field soil and rain'
      };
    }
  }
}

async function loadDiseasesData() {
  const cacheKey = `${DATA_CACHE_PREFIX}diseases_v2`;
  try {
    const response = await fetch(resolveAppUrl('data/diseases.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const retrievedAt = formatRetrievedTimestamp();
    writeStorageJSON(cacheKey, { payload, retrievedAt });
    if (payload) DISEASES_DATA = payload;
    sourceRegistry.diseases = {
      statusKey: 'status_reference',
      chipKey: 'source_chip_reference',
      sourceName: 'AgroGuide Crop Symptom & Pest Checklist (data/diseases.json)',
      sourceUrl: '',
      reportingDate: (payload && payload.lastUpdated) || '2026-12-01',
      retrievedAt,
      licence:
        (payload && payload.safetyNote) ||
        'Educational symptom guidance only — confirm treatment with KVK / RSK'
    };
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    const payload = cached && (cached.payload || cached);
    if (payload && Array.isArray(payload.conditions)) {
      DISEASES_DATA = payload;
      sourceRegistry.diseases = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: 'AgroGuide Crop Symptom & Pest Checklist (data/diseases.json)',
        sourceUrl: '',
        reportingDate: payload.lastUpdated || '2026-12-01',
        retrievedAt: (cached && cached.retrievedAt) || '',
        licence:
          payload.safetyNote ||
          'Educational symptom guidance only — confirm treatment with KVK / RSK'
      };
    }
  }
}

async function loadSchemesData() {
  const cacheKey = `${DATA_CACHE_PREFIX}schemes_v2`;
  try {
    const response = await fetch(resolveAppUrl('data/schemes.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const retrievedAt = formatRetrievedTimestamp();
    writeStorageJSON(cacheKey, { payload, retrievedAt });
    if (payload) SCHEMES_DATA = payload;
    sourceRegistry.schemes = {
      statusKey: 'status_reference',
      chipKey: 'source_chip_reference',
      sourceName: 'Central & Karnataka State Farmer Portals (data/schemes.json)',
      sourceUrl: 'https://pmkisan.gov.in/',
      reportingDate: (payload && payload.lastUpdated) || '2026-12-01',
      retrievedAt,
      licence:
        (payload && payload.disclaimer) ||
        'Official farmer scheme directory — confirm eligibility on official portal or RSK'
    };
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    const payload = cached && (cached.payload || cached);
    if (payload && Array.isArray(payload.schemes)) {
      SCHEMES_DATA = payload;
      sourceRegistry.schemes = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: 'Central & Karnataka State Farmer Portals (data/schemes.json)',
        sourceUrl: 'https://pmkisan.gov.in/',
        reportingDate: payload.lastUpdated || '2026-12-01',
        retrievedAt: (cached && cached.retrievedAt) || '',
        licence:
          payload.disclaimer ||
          'Official farmer scheme directory — confirm eligibility on official portal or RSK'
      };
    }
  }
}

/* ==========================================================================
   3. TRANSLATION HELPERS
   ========================================================================== */
function getTranslationsMap() {
  return typeof window !== 'undefined' && window.TRANSLATIONS ? window.TRANSLATIONS : {};
}

function getLangPack(lang = appState.lang) {
  const map = getTranslationsMap();
  return map[lang] || map.en || null;
}

function formatTemplate(template, vars) {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : ''
  );
}

function getNestedValue(obj, dotPath) {
  return dotPath
    .split('.')
    .reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

/* ==========================================================================
   4. PRESERVED 100-POINT CROP SCORING LOGIC (Uses Stable Internal IDs)
   - Soil match      : 30 points
   - Season match    : 30 points
   - Rainfall fit    : 25 points
   - Water-need fit  : 15 points
   ========================================================================== */
function buildLocalizedReason(crop, input, metrics, lang = appState.lang) {
  const t = getLangPack(lang);
  if (!t) return '';

  const { soilExact, seasonExact, rainfallDistance, waterDiff } = metrics;
  const { min, max } = crop.rainfallRange;
  const soilLabel = (t.soils && t.soils[input.soil]) || input.soil;
  const seasonLabel = (t.seasons && t.seasons[input.season]) || input.season;
  const waterLabel = (t.water_levels && t.water_levels[input.water]) || String(input.water);
  const unit = t.unit_mm || 'mm';

  const parts = [];

  if (soilExact) {
    parts.push(formatTemplate(t.reason_soil_exact, { soil: soilLabel }));
  } else {
    const preferredSoils = crop.suitableSoils
      .slice(0, 2)
      .map((sId) => (t.soils && t.soils[sId]) || sId)
      .join(t.reason_or || ' / ');
    parts.push(formatTemplate(t.reason_soil_other, { soils: preferredSoils }));
  }

  if (seasonExact) {
    parts.push(formatTemplate(t.reason_season_exact, { season: seasonLabel }));
  } else {
    const typicalSeasons = crop.seasons
      .map((seId) => (t.seasons && t.seasons[seId]) || seId)
      .join(t.reason_slash || ' / ');
    parts.push(formatTemplate(t.reason_season_other, { seasons: typicalSeasons }));
  }

  if (rainfallDistance === 0) {
    parts.push(formatTemplate(t.reason_rain_ideal, { rainfall: input.rainfall, min, max, unit }));
  } else if (input.rainfall < min) {
    parts.push(formatTemplate(t.reason_rain_low, { rainfall: input.rainfall, min, max, unit }));
  } else {
    parts.push(formatTemplate(t.reason_rain_high, { rainfall: input.rainfall, min, max, unit }));
  }

  if (waterDiff === 0) {
    parts.push(formatTemplate(t.reason_water_exact, { water: waterLabel }));
  }

  const joined = parts.join(t.reason_comma || ', ') + (t.reason_period || '.');
  return lang === 'en' ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined;
}

function scoreCrop(crop, input) {
  const soilExact = crop.suitableSoils.includes(input.soil);
  const soilScore = soilExact ? 30 : 0;

  const seasonExact = crop.seasons.includes(input.season);
  const seasonScore = seasonExact ? 30 : 0;

  const { min, max } = crop.rainfallRange;
  let rainfallDistance = 0;
  if (input.rainfall < min) rainfallDistance = min - input.rainfall;
  else if (input.rainfall > max) rainfallDistance = input.rainfall - max;

  const rainfallScore =
    rainfallDistance === 0
      ? 25
      : Math.max(0, Math.round(25 - (rainfallDistance / 550) * 25));

  const waterDiff = Math.abs(crop.waterNeed - input.water);
  let waterScore = 0;
  if (waterDiff === 0) waterScore = 15;
  else if (waterDiff === 1) waterScore = 8;

  const totalScore = soilScore + seasonScore + rainfallScore + waterScore;
  const metrics = { soilExact, seasonExact, rainfallDistance, waterDiff };

  return {
    crop,
    score: totalScore,
    rainfallDistance,
    waterDiff,
    metrics,
    breakdown: { soilScore, seasonScore, rainfallScore, waterScore },
    reason: buildLocalizedReason(crop, input, metrics)
  };
}

function getTopRecommendations(input) {
  return CROPS.map((crop) => scoreCrop(crop, input))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.rainfallDistance !== b.rainfallDistance) {
        return a.rainfallDistance - b.rainfallDistance;
      }
      return a.waterDiff - b.waterDiff;
    })
    .slice(0, 3);
}

/* ==========================================================================
   5. APPLICATION STATE & LOCALSTORAGE PROFILE
   ========================================================================== */
const appState = {
  lang: 'en',
  state: 'karnataka',
  detectedStateName: '',
  district: 'Mandya',
  taluk: 'Mandya',
  village: 'Mandya',
  customLocation: null,
  pendingGpsLocation: null,
  landSize: 2,
  soil: 'alluvial',
  season: 'kharif',
  rainfall: 1200,
  water: 2,
  irrigationMethod: '',
  sowingDate: getTodayISO(),
  soilHealthCard: { n: '', p: '', k: '', ph: '', oc: '' },
  cropAssumptions: {},
  speakingCropId: null,
  activeSpeechKey: null,
  recommendations: [],
  excludedRecommendations: [],
  marketDataByCrop: {},
  marketMode: 'unavailable', // 'live' | 'delayed' | 'historical' | 'cached' | 'unavailable'
  marketUpdatedAt: '',
  weatherForecast: null,
  weatherMode: 'unavailable', // 'live' | 'cached' | 'unavailable'
  weatherLoading: false,
  backendChecked: false,
  backendAvailable: !isGitHubPagesHost() || Boolean(getConfiguredApiOrigin()),
  isStaticHost: isGitHubPagesHost() && !getConfiguredApiOrigin(),
  backendHealth: null,
  authFarmer: null,
  chat: {
    statusLoaded: false,
    geminiConfigured: false,
    offlineKnowledgeAvailable: true,
    conversations: [],
    activeConvId: null,
    messages: [],
    pendingUserMessage: null,
    lastFailedPrompt: '',
    lastFailedSpeak: false,
    drawerOpen: false,
    loading: false
  },
  mandiBoard: {
    commodity: 'Ragi',
    state: 'Karnataka',
    district: 'Mandya',
    market: '',
    date: '',
    cedaGeographies: null,
    records: [],
    historyRecords: [],
    dailyStatus: 'unavailable',
    historyStatus: 'unavailable',
    reportingDate: '',
    source: '',
    sourceUrl: '',
    lastCheckedAt: '',
    lastQueryKey: '',
    isDelayed: false,
    staticUnavailable: false,
    message: '',
    historyMessage: '',
    loading: false,
    compareNearby: false
  },
  stage2: {
    cropId: '',
    selectedSymptoms: []
  },
  stage4: {
    qtyQtl: 20,
    priceQtl: '',
    transportINR: 0,
    feesINR: 0,
    storageINR: 0,
    farmerCategory: 'small'
  }
};

function loadSavedLanguage() {
  const map = getTranslationsMap();
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && map[saved]) return saved;
  } catch (_) {}
  return 'en';
}

function saveLanguage(lang) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch (_) {}
}

function loadSavedProfile() {
  const saved = readStorageJSON(PROFILE_STORAGE_KEY, null);
  if (!saved) return;

  if (saved.state && DISTRICTS_BY_STATE[saved.state]) appState.state = saved.state;
  if (typeof saved.detectedStateName === 'string') appState.detectedStateName = saved.detectedStateName;
  if (typeof saved.district === 'string') appState.district = saved.district;
  if (typeof saved.taluk === 'string') appState.taluk = saved.taluk;
  if (typeof saved.village === 'string') appState.village = saved.village;
  if (
    saved.customLocation &&
    !String(saved.customLocation.source || '').startsWith('gps') &&
    typeof saved.customLocation.lat === 'number' &&
    typeof saved.customLocation.lon === 'number'
  ) {
    appState.customLocation = saved.customLocation;
  }
  if (Number(saved.landSize) > 0) appState.landSize = Number(saved.landSize);
  if (typeof saved.soil === 'string') appState.soil = saved.soil;
  if (typeof saved.season === 'string') appState.season = saved.season;
  if (Number(saved.rainfall) >= 200 && Number(saved.rainfall) <= 2500) {
    appState.rainfall = Number(saved.rainfall);
  }
  if ([1, 2, 3].includes(Number(saved.water))) appState.water = Number(saved.water);
  if (typeof saved.irrigationMethod === 'string') appState.irrigationMethod = saved.irrigationMethod;
  if (typeof saved.sowingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.sowingDate)) {
    appState.sowingDate = saved.sowingDate;
  }
  if (saved.soilHealthCard && typeof saved.soilHealthCard === 'object') {
    appState.soilHealthCard = {
      n: saved.soilHealthCard.n ?? '',
      p: saved.soilHealthCard.p ?? '',
      k: saved.soilHealthCard.k ?? '',
      ph: saved.soilHealthCard.ph ?? '',
      oc: saved.soilHealthCard.oc ?? ''
    };
  }
  if (typeof saved.stage2CropId === 'string') {
    appState.stage2.cropId = saved.stage2CropId;
  }
  if (Array.isArray(saved.selectedSymptoms)) {
    appState.stage2.selectedSymptoms = saved.selectedSymptoms.filter((s) => typeof s === 'string');
  }
  if (saved.stage4 && typeof saved.stage4 === 'object') {
    if (Number(saved.stage4.qtyQtl) > 0) appState.stage4.qtyQtl = Number(saved.stage4.qtyQtl);
    if (saved.stage4.priceQtl !== undefined) appState.stage4.priceQtl = saved.stage4.priceQtl;
    if (Number(saved.stage4.transportINR) >= 0) appState.stage4.transportINR = Number(saved.stage4.transportINR);
    if (Number(saved.stage4.feesINR) >= 0) appState.stage4.feesINR = Number(saved.stage4.feesINR);
    if (Number(saved.stage4.storageINR) >= 0) appState.stage4.storageINR = Number(saved.stage4.storageINR);
    if (typeof saved.stage4.farmerCategory === 'string') appState.stage4.farmerCategory = saved.stage4.farmerCategory;
  }
}

function loadSavedAssumptions() {
  const saved = readStorageJSON(ASSUMPTIONS_STORAGE_KEY, {});
  if (saved && typeof saved === 'object') {
    appState.cropAssumptions = saved;
  }
}

function saveCropAssumptions() {
  writeStorageJSON(ASSUMPTIONS_STORAGE_KEY, appState.cropAssumptions);
}

function saveFarmerProfile() {
  const persistableCustomLocation =
    appState.customLocation && !String(appState.customLocation.source || '').startsWith('gps')
      ? appState.customLocation
      : null;
  writeStorageJSON(PROFILE_STORAGE_KEY, {
    state: appState.state,
    detectedStateName: appState.detectedStateName || '',
    district: appState.district,
    taluk: appState.taluk,
    village: appState.village,
    customLocation: persistableCustomLocation,
    landSize: appState.landSize,
    soil: appState.soil,
    season: appState.season,
    rainfall: appState.rainfall,
    water: appState.water,
    irrigationMethod: appState.irrigationMethod,
    sowingDate: appState.sowingDate,
    soilHealthCard: appState.soilHealthCard,
    stage2CropId: appState.stage2.cropId,
    selectedSymptoms: appState.stage2.selectedSymptoms,
    stage4: appState.stage4,
    lang: appState.lang
  });
}

/* ==========================================================================
   6. SPEECH SYNTHESIS (LISTEN / READ ALOUD) & DYNAMIC DOM EXTRACTION
   ========================================================================== */
let lastVoiceRetryPayload = null;
let activeTtsAudio = null;
let activeTtsAudioUrl = '';
let activeTtsRequestId = 0;

function normalizeSpeechSourceKey(sourceId) {
  if (!sourceId) return null;
  const raw = String(sourceId).trim();
  if (!raw) return null;
  if (raw.startsWith('section:') || raw.startsWith('crop:') || raw.startsWith('chat-')) {
    return raw;
  }
  return `crop:${raw}`;
}

function setActiveSpeechState(sourceId) {
  const normalized = normalizeSpeechSourceKey(sourceId);
  appState.activeSpeechKey = normalized;
  appState.speakingCropId =
    normalized && normalized.startsWith('crop:') ? normalized.slice(5) : normalized;
  return normalized;
}

function isAudioPlaybackActive() {
  const synthSpeaking =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    Boolean(window.speechSynthesis.speaking);
  const audioPlaying = Boolean(
    activeTtsAudio && !activeTtsAudio.paused && !activeTtsAudio.ended
  );
  return synthSpeaking || audioPlaying;
}

function canListenForLanguage(lang = appState.lang) {
  const shortLang = String(lang || 'en').toLowerCase().split('-')[0];
  const synthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const audioSupported = typeof Audio !== 'undefined';
  return synthSupported || (shortLang === 'kn' && audioSupported);
}

function syncAllSectionListenVisibility() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const canListen = canListenForLanguage();
  document.querySelectorAll('.listen-btn[data-speech-key]').forEach((btn) => {
    btn.hidden = !canListen;
  });
}

function base64AudioToSrc(base64Audio, mimeType = 'audio/mpeg') {
  const cleanB64 = String(base64Audio || '').trim();
  try {
    if (typeof atob === 'function' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const bin = atob(cleanB64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);
      return { src: objectUrl, objectUrl };
    }
  } catch (_) {}
  return { src: `data:${mimeType};base64,${cleanB64}`, objectUrl: '' };
}

function cleanTextForSpeech(rawText) {
  let text = String(rawText || '');
  if (!text.trim()) return '';

  // Remove decorative UI emojis/arrows that read awkwardly aloud
  text = text
    .replace(/[🔊▶📶✕↗←]/g, ' ')
    .replace(/\s*→\s*/g, ', ')
    .replace(/\s*[·•]\s*/g, ', ');

  // Remove fenced code blocks' triple backticks while keeping readable words inside
  text = text.replace(/```[^\n]*\n?([\s\S]*?)```/g, ' $1 ');
  // Convert markdown images ![alt](url) and links [label](url) to readable label/alt
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  // Strip inline code backticks
  text = text.replace(/`([^`]*)`/g, '$1');

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines = [];
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;
    // Skip pure horizontal rules (---, ***, ___)
    if (/^[-*_]{3,}$/.test(line)) continue;
    // Strip markdown headings (#, ##, ###...) and blockquotes (>)
    line = line.replace(/^#{1,6}\s+/, '').replace(/^>+\s*/, '');
    // Strip bullet list markers (- , * , + , • )
    line = line.replace(/^[-*+•]\s+/, '');
    // Strip bold/italic/strikethrough emphasis wrappers cleanly
    line = line
      .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/___([^_]+)___/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|[\s(])_([^_\n]+)_([\s).,!?:;]|$)/g, '$1$2$3')
      .replace(/~~([^~]+)~~/g, '$1');
    // Remove any remaining stray Markdown asterisks, backticks, or heading hashes
    line = line.replace(/[*`]+/g, ' ').replace(/(^|\s)#+(?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (line && !/^[-—–]+$/.test(line)) cleanedLines.push(line);
  }

  return cleanedLines
    .map((line) => (/[.!?।॥,:;]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const SPEECH_IGNORED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'DATALIST',
  'SVG',
  'CANVAS',
  'NAV',
  'BUTTON',
  'IMG',
  'IFRAME',
  'AUDIO',
  'VIDEO'
]);

const SPEECH_IGNORED_CLASSES = [
  'listen-btn',
  'voice-stop-btn',
  'source-chip',
  'btn',
  'voice-status-note',
  'icon-close-btn',
  'password-toggle-btn',
  'chat-msg-footer',
  'chat-speak-btn',
  'chat-typing-bubble',
  'chat-msg-avatar',
  'crop-swatch',
  'match-bar-track',
  'stage2-progress-track',
  'sr-only'
];

function sanitizeSpeechSegment(rawText) {
  return String(rawText || '')
    .replace(/[🔊▶📶✕↗←]/g, ' ')
    .replace(/\s*→\s*/g, ', ')
    .replace(/\s*[·•]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isElementHiddenForSpeech(el, checkSelf = true) {
  if (!el || el.nodeType !== 1) return false;
  if (checkSelf) {
    if (el.hidden === true) return true;
    if (typeof el.hasAttribute === 'function' && el.hasAttribute('hidden')) return true;
    if (typeof el.getAttribute === 'function') {
      if (el.getAttribute('aria-hidden') === 'true') return true;
      if (el.getAttribute('role') === 'progressbar') return true;
    }
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return true;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      try {
        const cs = window.getComputedStyle(el);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
      } catch (_) {}
    }
    if (el.tagName === 'DETAILS' && !el.open) return true;
  }
  return false;
}

function shouldSkipSpeechElement(el, checkSelf = true) {
  if (!el || el.nodeType !== 1) return true;
  const tag = String(el.tagName || '').toUpperCase();
  if (SPEECH_IGNORED_TAGS.has(tag)) return true;
  if (tag === 'TEXTAREA') return true;
  if (isElementHiddenForSpeech(el, checkSelf)) return true;
  if (el.id === 'chat-typing-row' || el.id === 'stage2-symptom-form') return true;
  if (el.classList) {
    for (const cls of SPEECH_IGNORED_CLASSES) {
      if (el.classList.contains(cls)) return true;
    }
  }
  return false;
}

function collectCompactNodeText(el) {
  if (!el || shouldSkipSpeechElement(el, true)) return '';
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'SELECT') {
    const idx = typeof el.selectedIndex === 'number' ? el.selectedIndex : -1;
    const opt =
      idx >= 0 && el.options && el.options[idx]
        ? el.options[idx]
        : typeof el.querySelector === 'function'
        ? el.querySelector('option:checked')
        : null;
    return opt ? sanitizeSpeechSegment(opt.textContent) : '';
  }
  if (tag === 'INPUT') {
    const t = String(el.type || '').toLowerCase();
    if (t === 'hidden' || t === 'checkbox' || t === 'radio') return '';
    return sanitizeSpeechSegment(el.value || '');
  }
  if (el.childNodes && el.childNodes.length > 0) {
    const parts = [];
    for (const child of el.childNodes) {
      if (child.nodeType === 3) {
        const txt = sanitizeSpeechSegment(child.nodeValue);
        if (txt) parts.push(txt);
      } else if (child.nodeType === 1 && !shouldSkipSpeechElement(child, true)) {
        const sub = collectCompactNodeText(child);
        if (sub) parts.push(sub);
      }
    }
    return sanitizeSpeechSegment(parts.join(' '));
  }
  return sanitizeSpeechSegment(el.textContent);
}

function extractVisibleSectionText(roots, options = {}) {
  const { checkRootHidden = false } = options;
  const rootList = Array.isArray(roots) ? roots : [roots];
  const segments = [];
  const seen = new Set();
  const state = { mandiTableExtracted: false };

  const pushSegment = (rawSeg) => {
    const cleaned = sanitizeSpeechSegment(rawSeg);
    if (!cleaned || /^[-—–]+$/.test(cleaned)) return;
    if (/:\s*[-—–]+$/.test(cleaned)) return;
    const dedupeKey = cleaned.toLowerCase().replace(/[\s.,;:!?।॥]+$/g, '').trim();
    if (!dedupeKey || seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    segments.push(cleaned);
  };

  const getDirectChildren = (el) =>
    Array.from(el.childNodes || []).filter((n) => n && n.nodeType === 1);

  const walk = (node, isExplicitRoot = false) => {
    if (!node) return;
    if (node.nodeType === 3) {
      const txt = sanitizeSpeechSegment(node.nodeValue);
      if (txt) pushSegment(txt);
      return;
    }
    if (node.nodeType !== 1) return;

    const enforceSelfHidden = isExplicitRoot ? checkRootHidden : true;
    if (shouldSkipSpeechElement(node, enforceSelfHidden)) return;

    const tag = String(node.tagName || '').toUpperCase();
    const cl = node.classList;

    if (tag === 'SELECT') {
      const val = collectCompactNodeText(node);
      if (val) pushSegment(val);
      return;
    }

    if (tag === 'INPUT') {
      const val = collectCompactNodeText(node);
      if (val) pushSegment(val);
      return;
    }

    if (cl && cl.contains('form-group')) {
      const labelEl =
        typeof node.querySelector === 'function'
          ? node.querySelector('label, .form-label, .shc-mini-label')
          : null;
      const selectEl =
        typeof node.querySelector === 'function' ? node.querySelector('select') : null;
      const outputEl =
        typeof node.querySelector === 'function' ? node.querySelector('output') : null;
      const inputEl =
        typeof node.querySelector === 'function' ? node.querySelector('input') : null;

      const labelText = labelEl ? collectCompactNodeText(labelEl) : '';
      let valText = '';
      if (selectEl) valText = collectCompactNodeText(selectEl);
      else if (outputEl) valText = collectCompactNodeText(outputEl);
      else if (inputEl) valText = collectCompactNodeText(inputEl);

      if (labelText && valText && !/^[-—–]+$/.test(valText)) {
        pushSegment(`${labelText.replace(/:\s*$/, '')}: ${valText}`);
        return;
      }
      if (valText && !/^[-—–]+$/.test(valText)) {
        pushSegment(valText);
        return;
      }
    }

    if (
      cl &&
      (cl.contains('best-spec-item') ||
        cl.contains('weather-stat') ||
        cl.contains('mandi-compare-stat') ||
        cl.contains('stage4-net-metric') ||
        cl.contains('stage2-day-summary') ||
        cl.contains('crop-stage-row'))
    ) {
      const parts = getDirectChildren(node)
        .filter((c) => !shouldSkipSpeechElement(c, true))
        .map((c) => collectCompactNodeText(c))
        .filter((p) => p && !/^[-—–]+$/.test(p));
      if (parts.length >= 2) {
        const label = parts[0].replace(/:\s*$/, '');
        const rest = parts.slice(1).join(', ');
        pushSegment(`${label}: ${rest}`);
      } else if (parts.length === 1) {
        pushSegment(parts[0]);
      }
      return;
    }

    if (cl && cl.contains('weather-day-card')) {
      const parts = getDirectChildren(node)
        .filter((c) => !shouldSkipSpeechElement(c, true))
        .map((c) => collectCompactNodeText(c))
        .filter((p) => p && !/^[-—–]+$/.test(p));
      if (parts.length >= 2) {
        pushSegment(`${parts[0]}: ${parts.slice(1).join(', ')}`);
      } else if (parts.length === 1) {
        pushSegment(parts[0]);
      }
      return;
    }

    if (cl && cl.contains('stage2-stage-row')) {
      const parts = [];
      const mainEl = node.querySelector && node.querySelector('.stage2-stage-main');
      const metaEl = node.querySelector && node.querySelector('.stage2-stage-meta');
      if (mainEl) {
        getDirectChildren(mainEl).forEach((c) => {
          const t = collectCompactNodeText(c);
          if (t) parts.push(t);
        });
      }
      if (metaEl) {
        const mt = collectCompactNodeText(metaEl);
        if (mt) parts.push(mt);
      }
      if (parts.length) pushSegment(parts.join(', '));
      return;
    }

    if (cl && cl.contains('stage3-market-row')) {
      const parts = getDirectChildren(node)
        .filter((c) => !shouldSkipSpeechElement(c, true))
        .map((c) => collectCompactNodeText(c))
        .filter(Boolean);
      if (parts.length) pushSegment(parts.join(' — '));
      return;
    }

    if (cl && cl.contains('mandi-mobile-cards') && state.mandiTableExtracted) {
      return;
    }

    if (tag === 'TABLE' && cl && cl.contains('mandi-table')) {
      const headers = Array.from(node.querySelectorAll ? node.querySelectorAll('thead th') : []).map(
        (th) => collectCompactNodeText(th)
      );
      const rows = Array.from(node.querySelectorAll ? node.querySelectorAll('tbody tr') : []);
      if (rows.length > 0) {
        state.mandiTableExtracted = true;
        rows.forEach((tr) => {
          const cells = Array.from(tr.querySelectorAll ? tr.querySelectorAll('td') : []);
          const rowParts = [];
          cells.forEach((td, i) => {
            const val = collectCompactNodeText(td);
            if (!val || /^[-—–]+$/.test(val)) return;
            const colLabel = headers[i];
            if (colLabel && i > 0) {
              rowParts.push(`${colLabel}: ${val}`);
            } else {
              rowParts.push(val);
            }
          });
          if (rowParts.length) pushSegment(rowParts.join(', '));
        });
      }
      return;
    }

    if (
      tag === 'H1' ||
      tag === 'H2' ||
      tag === 'H3' ||
      tag === 'H4' ||
      tag === 'H5' ||
      tag === 'H6' ||
      tag === 'P' ||
      tag === 'LI'
    ) {
      const line = collectCompactNodeText(node);
      if (line) pushSegment(line);
      return;
    }

    if (tag === 'SPAN' || tag === 'STRONG' || tag === 'OUTPUT') {
      const hasBlockChildren = getDirectChildren(node).some((c) =>
        ['DIV', 'P', 'UL', 'OL', 'SECTION', 'ARTICLE', 'TABLE'].includes(
          String(c.tagName || '').toUpperCase()
        )
      );
      if (!hasBlockChildren) {
        const inlineTxt = collectCompactNodeText(node);
        if (inlineTxt) pushSegment(inlineTxt);
        return;
      }
    }

    // Generic container: recurse childNodes in DOM order, grouping adjacent inline/text nodes
    let inlineBuf = [];
    const flushInline = () => {
      if (!inlineBuf.length) return;
      const joined = sanitizeSpeechSegment(inlineBuf.join(' '));
      inlineBuf = [];
      if (joined) pushSegment(joined);
    };

    for (const child of node.childNodes || []) {
      if (child.nodeType === 3) {
        const txt = sanitizeSpeechSegment(child.nodeValue);
        if (txt) inlineBuf.push(txt);
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (shouldSkipSpeechElement(child, true)) continue;

      const cTag = String(child.tagName || '').toUpperCase();
      const isInlineTag = ['SPAN', 'STRONG', 'EM', 'B', 'I', 'SMALL', 'A', 'CODE', 'OUTPUT'].includes(cTag);
      const hasNestedStructure =
        child.querySelector &&
        Boolean(child.querySelector('div, p, ul, ol, section, article, table, h1, h2, h3, h4'));

      if (isInlineTag && !hasNestedStructure && (!child.classList || !child.classList.contains('status-tag'))) {
        const inlineTxt = collectCompactNodeText(child);
        if (inlineTxt) inlineBuf.push(inlineTxt);
      } else {
        flushInline();
        walk(child, false);
      }
    }
    flushInline();
  };

  for (const r of rootList) {
    if (!r) continue;
    walk(r, true);
  }

  return cleanTextForSpeech(segments.join('. '));
}

function resolveSpeechDomNode(selectorOrEl) {
  if (!selectorOrEl) return null;
  if (typeof selectorOrEl === 'string') {
    if (typeof document === 'undefined') return null;
    if (selectorOrEl.startsWith('#') && !selectorOrEl.includes(' ')) {
      return typeof document.getElementById === 'function'
        ? document.getElementById(selectorOrEl.slice(1))
        : null;
    }
    return typeof document.querySelector === 'function'
      ? document.querySelector(selectorOrEl)
      : null;
  }
  return selectorOrEl;
}

function getLatestChatbotAssistantSpeechText() {
  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    const assistantMsgs = Array.from(
      document.querySelectorAll('#chat-messages-list .chat-msg.is-assistant')
    ).filter((el) => el.id !== 'chat-typing-row' && !isElementHiddenForSpeech(el, true));

    if (assistantMsgs.length > 0) {
      const lastMsg = assistantMsgs[assistantMsgs.length - 1];
      const bubble =
        lastMsg.querySelector && lastMsg.querySelector('.chat-bubble');
      const extracted = extractVisibleSectionText(bubble || lastMsg, { checkRootHidden: true });
      if (extracted) return extracted;
    }
  }

  const msgs = (appState.chat && Array.isArray(appState.chat.messages) && appState.chat.messages) || [];
  for (let i = msgs.length - 1; i >= 0; i -= 1) {
    if (msgs[i] && msgs[i].role === 'assistant' && msgs[i].content) {
      return cleanTextForSpeech(msgs[i].content);
    }
  }
  return '';
}

function buildSectionSpeechText(speechKey, triggerEl = null) {
  const key = normalizeSpeechSourceKey(speechKey);
  const t = getLangPack();
  if (!key) return '';

  if (key === 'section:chat-latest') {
    return getLatestChatbotAssistantSpeechText();
  }

  if (key.startsWith('chat-')) {
    const idx = Number(key.slice(5));
    const msgCard =
      (triggerEl && triggerEl.closest && triggerEl.closest('.chat-msg')) ||
      (typeof document !== 'undefined' &&
        typeof document.querySelector === 'function' &&
        document.querySelector(`#chat-messages-list .chat-msg[data-msg-idx="${idx}"]`));
    const bubble = msgCard && msgCard.querySelector && msgCard.querySelector('.chat-bubble');
    if (bubble && !isElementHiddenForSpeech(msgCard, true)) {
      const domText = extractVisibleSectionText(bubble, { checkRootHidden: false });
      if (domText) return domText;
    }
    const m = appState.chat && appState.chat.messages && appState.chat.messages[idx];
    return m && m.content ? cleanTextForSpeech(m.content) : '';
  }

  if (key.startsWith('crop:')) {
    const cropId = key.slice(5);
    const cardEl =
      (triggerEl && triggerEl.classList && triggerEl.classList.contains('result-card')
        ? triggerEl
        : triggerEl && triggerEl.closest
        ? triggerEl.closest('.result-card')
        : null) ||
      (typeof document !== 'undefined' &&
        typeof document.querySelector === 'function' &&
        document.querySelector(`#results-grid .result-card[data-crop-id="${cropId}"]`));
    if (cardEl) {
      const domText = extractVisibleSectionText(cardEl, { checkRootHidden: false });
      if (domText) return domText;
    }
    const matched = (appState.recommendations || []).find((r) => r.crop && r.crop.id === cropId);
    if (matched && t) return cleanTextForSpeech(buildCropSpeechPayload(matched, t));
    return '';
  }

  const targetSelectorsBySection = {
    'section:results': [
      '#results-heading',
      '#results-summary',
      '#results-market-notice',
      '#results-grid',
      '#excluded-crops-note'
    ],
    'section:weather': ['#weather-heading', '#weather-advisor'],
    'section:calendar': [
      '#cal-page-heading',
      '#page-calendar .stage2-controls-card',
      '#page-calendar .stage2-calendar-full'
    ],
    'section:before-cultivation': [
      '#before-cult-heading',
      '#page-before-cultivation .stage2-grid'
    ],
    'section:stage2': [
      '#stage2-heading',
      '#page-during-cultivation .stage2-controls-card',
      '#page-during-cultivation .stage2-grid'
    ],
    'section:stage3': [
      '#stage3-heading',
      '#page-before-harvest .stage3-sync-card',
      '#page-before-harvest .stage2-grid'
    ],
    'section:stage4': ['#stage4-heading', '#page-after-harvest .stage4-grid'],
    'section:guide': ['#guide-crop-title', '#guide-crop-subtitle', '#crop-guide-body'],
    'section:crop-detail': ['#crop-detail-title', '#crop-detail-subtitle', '#crop-detail-body'],
    'section:mandi': [
      '#mandi-heading',
      '#mandi-filter-form',
      '#mandi-status-banner',
      '#mandi-msp-strip',
      '#mandi-compare-summary',
      '#mandi-prices-wrap',
      '#mandi-trend-section'
    ],
    'section:profile': ['#farm-page-heading', '#profile-saved-pill', '#page-farm .profile-grid']
  };

  const selectors = targetSelectorsBySection[key];
  if (!selectors) return '';

  const nodes = selectors.map((sel) => resolveSpeechDomNode(sel)).filter(Boolean);
  if (nodes.length === 0) return '';

  // For sub-blocks (e.g. #results-market-notice, #mandi-prices-wrap, #weather-metrics),
  // honour their own hidden attribute cleanly so hidden notices/tables are never spoken.
  const segmentsText = nodes
    .map((node, idx) => {
      const enforceSelfHidden = idx > 0 || key === 'section:mandi';
      return extractVisibleSectionText(node, { checkRootHidden: enforceSelfHidden });
    })
    .filter(Boolean)
    .join(' ');

  return cleanTextForSpeech(segmentsText);
}

async function speakSection(speechKey, triggerEl = null) {
  const normalizedKey = normalizeSpeechSourceKey(speechKey);
  const t = getLangPack();
  if (!normalizedKey || !t) return false;

  const wasSame = Boolean(appState.activeSpeechKey === normalizedKey);
  if (wasSame) {
    stopSpeech();
    return false;
  }

  const text = buildSectionSpeechText(normalizedKey, triggerEl);
  if (!text) {
    if (normalizedKey === 'section:chat-latest') {
      const statusEl =
        typeof document !== 'undefined' && typeof document.getElementById === 'function'
          ? document.getElementById('chat-status-line')
          : null;
      const emptyMsg =
        t.chat_listen_empty ||
        'No assistant response yet to read aloud. Ask a farming question first.';
      if (statusEl) {
        statusEl.classList.remove('is-error-hint');
        statusEl.textContent = emptyMsg;
        statusEl.hidden = false;
      } else {
        showVoiceAlert(emptyMsg, null);
      }
    } else {
      showVoiceAlert(
        t.voice_section_empty || 'No displayed information in this section yet to read aloud.',
        null
      );
    }
    return false;
  }

  if (normalizedKey === 'section:chat-latest') {
    const statusEl =
      typeof document !== 'undefined' && typeof document.getElementById === 'function'
        ? document.getElementById('chat-status-line')
        : null;
    if (statusEl && t.chat_listen_empty && statusEl.textContent === t.chat_listen_empty) {
      statusEl.hidden = true;
    }
  }

  await speakText(text, normalizedKey);
  return true;
}

function detectSpeechLangFromText(text, fallbackLang = 'en-IN') {
  const sample = String(text || '');
  if (/[\u0C80-\u0CFF]/.test(sample)) return 'kn-IN';
  if (/[\u0900-\u097F]/.test(sample)) return 'hi-IN';
  return fallbackLang || 'en-IN';
}

function getVoiceForSpeechLang(speechLang) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const targetLower = String(speechLang || 'en-IN').replace(/_/g, '-').toLowerCase();
    const shortLang = targetLower.split('-')[0];

    const byCode =
      voices.find((v) => v.lang && v.lang.replace(/_/g, '-').toLowerCase() === targetLower) ||
      voices.find((v) => v.lang && v.lang.replace(/_/g, '-').toLowerCase().startsWith(`${shortLang}-`)) ||
      voices.find((v) => v.lang && v.lang.replace(/_/g, '-').toLowerCase() === shortLang);
    if (byCode) return byCode;

    if (shortLang === 'kn') {
      return voices.find((v) => /kannada|ಕನ್ನಡ/i.test(`${v.name || ''} ${v.lang || ''}`)) || null;
    }
    if (shortLang === 'hi') {
      return voices.find((v) => /hindi|हिन्दी|हिंदी/i.test(`${v.name || ''} ${v.lang || ''}`)) || null;
    }
    return null;
  } catch (_) {
    return null;
  }
}

function waitForSpeechVoices(timeoutMs = 1500, targetSpeechLang = '') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }
  try {
    const existing = window.speechSynthesis.getVoices();
    if (existing && existing.length > 0) {
      if (!targetSpeechLang || getVoiceForSpeechLang(targetSpeechLang)) {
        return Promise.resolve(existing);
      }
    }
  } catch (_) {
    return Promise.resolve([]);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      try {
        window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
      } catch (_) {}
      try {
        resolve(window.speechSynthesis.getVoices() || []);
      } catch (_) {
        resolve([]);
      }
    };
    const onVoicesChanged = () => {
      if (!targetSpeechLang || getVoiceForSpeechLang(targetSpeechLang)) {
        finish();
      }
    };
    try {
      window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
    } catch (_) {}
    window.setTimeout(finish, timeoutMs);
  });
}

function hideVoiceAlert() {
  lastVoiceRetryPayload = null;
  const bar = document.getElementById('global-voice-alert');
  if (bar) bar.hidden = true;
  const voiceNote = document.getElementById('results-voice-note');
  if (voiceNote) {
    voiceNote.textContent = '';
    voiceNote.hidden = true;
  }
}

function showVoiceAlert(message, retryPayload = null) {
  lastVoiceRetryPayload = retryPayload;
  const bar = document.getElementById('global-voice-alert');
  const txt = document.getElementById('global-voice-alert-text');
  const retryBtn = document.getElementById('voice-alert-retry-btn');
  if (!bar || !txt) return;
  txt.textContent = message || '';
  if (retryBtn) retryBtn.hidden = !retryPayload;
  bar.hidden = !message;
}

function syncStopAudioButtons(isSpeakingNow) {
  if (typeof document === 'undefined') return;
  const activeKey = appState.activeSpeechKey;
  const t = getLangPack();

  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.voice-stop-btn[data-stop-for]').forEach((btn) => {
      const stopFor = btn.getAttribute('data-stop-for');
      let show = false;
      if (isSpeakingNow && activeKey) {
        if (stopFor === 'chat') {
          show = activeKey === 'section:chat-latest' || activeKey.startsWith('chat-');
        } else {
          show = activeKey === normalizeSpeechSourceKey(stopFor);
        }
      } else if (isSpeakingNow && !activeKey && stopFor === 'chat') {
        show = true;
      }
      btn.hidden = !show;
    });

    document.querySelectorAll('.listen-btn[data-speech-key]').forEach((btn) => {
      const key = normalizeSpeechSourceKey(btn.getAttribute('data-speech-key'));
      const isMatch = Boolean(isSpeakingNow && activeKey && key === activeKey);
      btn.classList.toggle('is-speaking', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
      const labelSpan = btn.querySelector && btn.querySelector('.listen-btn-label');
      if (labelSpan && t) {
        labelSpan.textContent = isMatch ? t.btn_listening : t.btn_listen;
      }
    });

    document.querySelectorAll('.chat-speak-btn[data-msg-idx]').forEach((btn) => {
      const isMatch = Boolean(isSpeakingNow && activeKey === `chat-${btn.dataset.msgIdx}`);
      btn.classList.toggle('is-speaking', isMatch);
      btn.textContent = isMatch
        ? (t && t.btn_stop_audio) || 'Stop Audio'
        : (t && t.btn_listen) || 'Listen';
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  } else if (typeof document.getElementById === 'function') {
    ['chat-stop-audio-btn', 'guide-stop-btn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.hidden = !isSpeakingNow;
    });
  }
}

function clearActiveTtsAudioElement() {
  if (activeTtsAudio) {
    try {
      activeTtsAudio.onended = null;
      activeTtsAudio.onerror = null;
      activeTtsAudio.pause();
      activeTtsAudio.src = '';
    } catch (_) {}
    activeTtsAudio = null;
  }
  if (activeTtsAudioUrl) {
    try {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(activeTtsAudioUrl);
      }
    } catch (_) {}
    activeTtsAudioUrl = '';
  }
}

function stopSpeech() {
  activeTtsRequestId += 1;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (_) {}
  }
  clearActiveTtsAudioElement();
  setActiveSpeechState(null);
  syncStopAudioButtons(false);
}

function reportKannadaTtsFailure(_reasonMessage, rawPayload, cardId, t) {
  const formatted =
    (t && t.voice_kannada_unavailable_simple) ||
    'Kannada voice playback is not available on this device or browser right now. Please install a Kannada (kn-IN) voice in device settings or read the advice on screen.';
  showVoiceAlert(formatted, { text: rawPayload, cardId });
  if (currentPageKey === 'chatbot') {
    setChatNotice({ text: formatted, isError: false, showRetry: false });
  }
  const voiceNote = document.getElementById('results-voice-note');
  if (voiceNote) {
    voiceNote.textContent = formatted;
    voiceNote.hidden = false;
  }
}

async function playKannadaCloudTts({ payload, rawPayload, cardId, t, requestId }) {
  if (typeof Audio === 'undefined') {
    reportKannadaTtsFailure('Audio playback is unsupported on this browser.', rawPayload, cardId, t);
    return;
  }

  if (appState.isStaticHost && !getConfiguredApiOrigin()) {
    const staticMsg =
      (t && (t.static_host_market_notice || t.static_host_api_hint)) ||
      'Connect an AgroGuide Node.js backend (?api=https://...) for Kannada Google Cloud Text-to-Speech.';
    reportKannadaTtsFailure(staticMsg, rawPayload, cardId, t);
    return;
  }

  hideVoiceAlert();
  if (currentPageKey === 'chatbot') {
    const noticeTextEl = document.getElementById('chat-service-notice-text');
    const unavailableMsg = t && t.voice_kannada_unavailable_simple;
    if (noticeTextEl && unavailableMsg && noticeTextEl.textContent === unavailableMsg) {
      setChatNotice();
    }
  }
  const normalizedKey = setActiveSpeechState(cardId);
  syncStopAudioButtons(true);

  const resetPlaybackUI = () => {
    clearActiveTtsAudioElement();
    if (!normalizedKey || appState.activeSpeechKey === normalizedKey) {
      setActiveSpeechState(null);
    }
    syncStopAudioButtons(false);
  };

  try {
    const resp = await apiFetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: payload, lang: 'kn-IN' })
    });
    const data = await resp.json().catch(() => null);

    if (requestId !== activeTtsRequestId) {
      return;
    }

    if (!resp.ok || !data || !data.ok || !data.audioContent) {
      resetPlaybackUI();
      const reason =
        (data && data.message) ||
        `HTTP ${resp.status || 'error'} from server Kannada TTS endpoint`;
      reportKannadaTtsFailure(reason, rawPayload, cardId, t);
      return;
    }

    const srcInfo = base64AudioToSrc(data.audioContent, data.mimeType || 'audio/mpeg');
    const audio = new Audio(srcInfo.src);
    activeTtsAudio = audio;
    activeTtsAudioUrl = srcInfo.objectUrl || '';

    audio.onended = () => {
      if (requestId !== activeTtsRequestId) return;
      resetPlaybackUI();
    };
    audio.onerror = () => {
      if (requestId !== activeTtsRequestId) return;
      resetPlaybackUI();
      reportKannadaTtsFailure('Audio playback failed in the browser.', rawPayload, cardId, t);
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      await playPromise.catch((playErr) => {
        if (requestId !== activeTtsRequestId) return;
        resetPlaybackUI();
        reportKannadaTtsFailure(
          (playErr && playErr.message) || 'Browser blocked audio playback. Click Retry Voice.',
          rawPayload,
          cardId,
          t
        );
      });
    }
  } catch (err) {
    if (requestId !== activeTtsRequestId) return;
    resetPlaybackUI();
    reportKannadaTtsFailure(
      (err && err.message) || 'Could not reach the AgroGuide backend TTS service.',
      rawPayload,
      cardId,
      t
    );
  }
}

async function speakText(text, cardId = null) {
  const t = getLangPack();
  const rawPayload = String(text || '').trim();
  const payload = cleanTextForSpeech(rawPayload);
  if (!t || !payload) return;

  const defaultLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const targetSpeechLang = detectSpeechLangFromText(payload, defaultLang);
  const shortLang = targetSpeechLang.toLowerCase().split('-')[0];
  const requiresStrictBrowserVoice = shortLang === 'hi';

  const normalizedKey = normalizeSpeechSourceKey(cardId);
  const wasSame = Boolean(
    normalizedKey && appState.activeSpeechKey === normalizedKey && isAudioPlaybackActive()
  );
  stopSpeech();
  if (wasSame) {
    return;
  }

  const requestId = activeTtsRequestId;
  const hasBrowserSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  if (shortLang === 'kn') {
    let matchedKnVoice = null;
    if (hasBrowserSpeech) {
      await waitForSpeechVoices(250, 'kn-IN');
      if (requestId !== activeTtsRequestId) return;
      matchedKnVoice = getVoiceForSpeechLang('kn-IN');
    }

    if (matchedKnVoice && hasBrowserSpeech) {
      hideVoiceAlert();
      try {
        const utterance = new SpeechSynthesisUtterance(payload);
        utterance.lang = matchedKnVoice.lang || 'kn-IN';
        utterance.voice = matchedKnVoice;
        utterance.rate = 0.95;

        setActiveSpeechState(normalizedKey);
        syncStopAudioButtons(true);

        const reset = () => {
          if (requestId !== activeTtsRequestId) return;
          setActiveSpeechState(null);
          syncStopAudioButtons(false);
        };
        utterance.onend = reset;
        utterance.onerror = () => {
          if (requestId !== activeTtsRequestId) return;
          reset();
          playKannadaCloudTts({ payload, rawPayload, cardId: normalizedKey, t, requestId });
        };

        window.speechSynthesis.speak(utterance);
        return;
      } catch (_) {
        setActiveSpeechState(null);
        syncStopAudioButtons(false);
      }
    }

    await playKannadaCloudTts({ payload, rawPayload, cardId: normalizedKey, t, requestId });
    return;
  }

  if (!hasBrowserSpeech) {
    const noApiMsg =
      shortLang === 'hi'
        ? t.voice_fallback_blocked_hi || t.voice_unavailable
        : t.voice_unavailable;
    showVoiceAlert(noApiMsg, null);
    return;
  }

  await waitForSpeechVoices(800, targetSpeechLang);
  if (requestId !== activeTtsRequestId) return;
  const matchedVoice = getVoiceForSpeechLang(targetSpeechLang);

  if (requiresStrictBrowserVoice && !matchedVoice) {
    const blockedMsg = t.voice_fallback_blocked_hi || t.voice_unavailable;
    showVoiceAlert(blockedMsg, { text: rawPayload, cardId: normalizedKey });
    if (currentPageKey === 'chatbot') {
      setChatNotice({ text: blockedMsg, isError: false, showRetry: false });
    }
    const voiceNote = document.getElementById('results-voice-note');
    if (voiceNote) {
      voiceNote.textContent = blockedMsg;
      voiceNote.hidden = false;
    }
    return;
  }

  hideVoiceAlert();

  try {
    const utterance = new SpeechSynthesisUtterance(payload);
    utterance.lang = (matchedVoice && matchedVoice.lang) || targetSpeechLang;
    if (matchedVoice) utterance.voice = matchedVoice;
    utterance.rate = 0.95;

    setActiveSpeechState(normalizedKey);
    syncStopAudioButtons(true);

    const reset = () => {
      if (requestId !== activeTtsRequestId) return;
      setActiveSpeechState(null);
      syncStopAudioButtons(false);
    };
    utterance.onend = reset;
    utterance.onerror = reset;

    window.speechSynthesis.speak(utterance);
  } catch (_) {
    setActiveSpeechState(null);
    syncStopAudioButtons(false);
  }
}

/* ==========================================================================
   7. SOURCE CHIPS, COMPACT SOURCE DIALOG & DASHBOARD SYNC
   ========================================================================== */
function updateSourceChips() {
  const t = getLangPack();
  if (!t) return;

  document.querySelectorAll('.source-chip[data-source-id]').forEach((chip) => {
    const rawId = chip.getAttribute('data-source-id');
    const id = rawId === 'cultivation' ? 'irrigation' : rawId;
    const info = sourceRegistry[id];
    if (!info) return;
    chip.textContent = t[info.chipKey] || t.source_chip_reference || t.source_chip_unavailable;
    if (t.source_chip_aria) {
      chip.setAttribute('aria-label', t.source_chip_aria);
    }
  });
}

function getSourceDatasetLabel(sourceId, t) {
  const labelKey = SOURCE_DATASET_LABEL_KEYS[sourceId];
  return (t && labelKey && t[labelKey]) || sourceId;
}

function openSourceDialog(sourceId) {
  const dialog = document.getElementById('source-dialog');
  const t = getLangPack();
  const normalizedId = sourceId === 'cultivation' ? 'irrigation' : sourceId;
  const info = sourceRegistry[normalizedId];
  if (!dialog || !t || !info) return;

  const fallbackText = t.source_not_available || 'Not recorded';
  const datasetTitleEl = document.getElementById('sd-dataset-name');
  if (datasetTitleEl) {
    datasetTitleEl.textContent = getSourceDatasetLabel(normalizedId, t);
  }

  document.getElementById('sd-status').textContent = t[info.statusKey] || fallbackText;
  document.getElementById('sd-name').textContent = info.sourceName || fallbackText;

  const urlEl = document.getElementById('sd-url');
  if (info.sourceUrl && /^https?:\/\//i.test(info.sourceUrl)) {
    urlEl.innerHTML = `<a href="${escapeHtml(info.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="text-link">${escapeHtml(info.sourceUrl)}</a>`;
  } else {
    urlEl.textContent =
      t.source_local_guide_url_label || 'Built-in AgroGuide reference library (local JSON)';
  }

  document.getElementById('sd-report-date').textContent = info.reportingDate || fallbackText;
  document.getElementById('sd-retrieved').textContent = info.retrievedAt || fallbackText;
  document.getElementById('sd-licence').textContent = info.licence || t.source_terms_unverified;

  const listWrap = document.getElementById('source-all-datasets');
  if (listWrap) {
    listWrap.innerHTML = '';
    SOURCE_DATASET_ORDER.forEach((dsId) => {
      const dsInfo = sourceRegistry[dsId];
      if (!dsInfo) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `source-dataset-item${dsId === normalizedId ? ' is-active' : ''}`;
      btn.setAttribute('data-source-select', dsId);

      const titleSpan = document.createElement('strong');
      titleSpan.textContent = getSourceDatasetLabel(dsId, t);

      const metaSpan = document.createElement('span');
      const statusText = t[dsInfo.statusKey] || fallbackText;
      const dateText = dsInfo.reportingDate || dsInfo.retrievedAt || '';
      metaSpan.textContent = dateText ? `${statusText} · ${dateText}` : statusText;

      btn.appendChild(titleSpan);
      btn.appendChild(metaSpan);
      btn.addEventListener('click', () => {
        openSourceDialog(dsId);
      });
      listWrap.appendChild(btn);
    });
  }

  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeSourceDialog() {
  const dialog = document.getElementById('source-dialog');
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
}

function updateDashboardSummary() {
  const t = getLangPack();
  if (!t) return;

  const locEl = document.getElementById('dash-farm-location');
  const sizeEl = document.getElementById('dash-farm-size');
  const stateLabel =
    (appState.state === 'other' && appState.detectedStateName) ||
    (t.states && t.states[appState.state]) ||
    appState.state;
  const activeLoc = resolveActiveLocation();

  if (locEl) {
    locEl.textContent = activeLoc.isCustom
      ? activeLoc.label
      : [appState.district, stateLabel].filter(Boolean).join(', ');
  }
  if (sizeEl) sizeEl.textContent = `${formatIndianNumber(appState.landSize)} ${t.acres_unit || 'acres'}`;

  const dashWeather = document.getElementById('dash-weather-summary');
  const dashAlerts = document.getElementById('dash-alerts-summary');
  const forecast = appState.weatherForecast;

  if (dashWeather) {
    if (forecast && appState.weatherMode !== 'unavailable') {
      const tempText = forecast.currentTemp !== null ? forecast.currentTemp : forecast.maxTemp7d;
      dashWeather.textContent = formatTemplate(t.dash_weather_live_tpl, {
        temp: tempText,
        rain: forecast.totalRain7d,
        loc: forecast.locationLabel
      });
    } else {
      dashWeather.textContent = t.dash_weather_unavailable;
    }
  }

  if (dashAlerts) {
    if (forecast && appState.weatherMode !== 'unavailable') {
      const adv = evaluateSowingAdvisory(forecast);
      dashAlerts.textContent = adv.warnings.length > 0 ? adv.warnings.join(' • ') : t.dash_alerts_none;
    } else {
      dashAlerts.textContent = t.dash_alerts_none;
    }
  }

  const dashMarket = document.getElementById('dash-market-summary');
  if (dashMarket) {
    let bestDaily = null;
    for (const recItem of appState.recommendations || []) {
      const cropMarket = appState.marketDataByCrop[recItem.crop.id];
      const latestRec = cropMarket && cropMarket.dailyRecords && cropMarket.dailyRecords[0];
      if (latestRec && latestRec.modal_price) {
        const localizedName =
          (t.crops && t.crops[recItem.crop.id] && t.crops[recItem.crop.id].name) ||
          (recItem.crop.names && recItem.crop.names.en) ||
          recItem.crop.id;
        bestDaily = { cropName: localizedName, rec: latestRec };
        break;
      }
    }
    if (!bestDaily && appState.mandiBoard && appState.mandiBoard.records.length > 0) {
      const rec = appState.mandiBoard.records.find((r) => r.modal_price);
      if (rec) {
        bestDaily = { cropName: rec.commodity || appState.mandiBoard.commodity, rec };
      }
    }
    if (bestDaily && appState.marketMode !== 'unavailable') {
      const baseText = formatTemplate(t.dash_market_live_tpl, {
        crop: bestDaily.cropName,
        price: formatINR(bestDaily.rec.modal_price),
        market: bestDaily.rec.market || bestDaily.rec.district || appState.district,
        date: bestDaily.rec.reporting_date || ''
      });
      const isDelayed = bestDaily.rec.is_delayed || bestDaily.rec.data_status === 'delayed' || appState.marketMode === 'delayed';
      dashMarket.textContent = isDelayed ? `${baseText} (${t.status_delayed})` : baseText;
    } else {
      dashMarket.textContent = t.dash_market_unavailable;
    }
  }

  renderBeforeCultivationSummaries();
}

function renderBeforeCultivationSummaries() {
  const t = getLangPack();
  if (!t) return;
  const cropSummaryEl = document.getElementById('before-crop-summary');
  if (cropSummaryEl) {
    const soilLabel = (t.soils && t.soils[appState.soil]) || appState.soil;
    const seasonLabel = (t.seasons && t.seasons[appState.season]) || appState.season;
    const waterLabel = (t.water_levels && t.water_levels[appState.water]) || String(appState.water);
    const topRec = appState.recommendations && appState.recommendations[0];
    const topName = topRec
      ? (t.crops && t.crops[topRec.crop.id] && t.crops[topRec.crop.id].name) ||
        (topRec.crop.names && topRec.crop.names.en) ||
        topRec.crop.id
      : '—';
    cropSummaryEl.innerHTML = `
      <div class="intel-kv-list">
        <span><strong>${escapeHtml(t.label_soil)}:</strong> ${escapeHtml(soilLabel)} · <strong>${escapeHtml(t.label_season)}:</strong> ${escapeHtml(seasonLabel)}</span>
        <span><strong>${escapeHtml(t.label_rainfall)}:</strong> ${escapeHtml(formatIndianNumber(appState.rainfall))} ${escapeHtml(t.unit_mm || 'mm')} · <strong>${escapeHtml(t.label_water)}:</strong> ${escapeHtml(waterLabel)}</span>
        <span><strong>${escapeHtml(t.best_crop_badge)}:</strong> ${escapeHtml(topName)}${topRec ? ` (${topRec.score}%)` : ''}</span>
      </div>
    `;
  }

  const weatherSummaryEl = document.getElementById('before-weather-summary');
  if (weatherSummaryEl) {
    const f = appState.weatherForecast;
    if (f && appState.weatherMode !== 'unavailable') {
      const adv = evaluateSowingAdvisory(f);
      weatherSummaryEl.innerHTML = `
        <div class="intel-kv-list">
          <span><strong>${escapeHtml(t.weather_location_label)}</strong> ${escapeHtml(f.locationLabel)}</span>
          <span><strong>${escapeHtml(t.weather_current_temp)}:</strong> ${f.currentTemp !== null ? `${f.currentTemp}°C` : '—'} · <strong>${escapeHtml(t.weather_7day_rain)}:</strong> ${f.totalRain7d} ${escapeHtml(t.unit_mm || 'mm')}</span>
          <span><strong>${escapeHtml(t.sow_advisory_label)}:</strong> ${escapeHtml(adv.advisoryText)}</span>
        </div>
      `;
    } else {
      weatherSummaryEl.innerHTML = `<p class="field-hint">${escapeHtml(t.dash_weather_unavailable)}</p>`;
    }
  }
}

/* ==========================================================================
   7B. PART 3: LOCATION HIERARCHY, GPS REVERSE GEOCODE & OPEN-METEO WEATHER
   ========================================================================== */
async function loadLocationHierarchy() {
  const cacheKey = `${DATA_CACHE_PREFIX}locations_v1`;
  if (appState.backendAvailable) {
    try {
      const resp = await fetch(resolveApiUrl('/api/locations/hierarchy'), { cache: 'no-cache' });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const payload = await resp.json();
          if (payload && Array.isArray(payload.states)) {
            LOCATION_HIERARCHY = payload;
            writeStorageJSON(cacheKey, payload);
            return;
          }
        }
      }
    } catch (_) {}
  }
  try {
    const resp = await fetch(resolveAppUrl('data/locations.json'), { cache: 'no-cache' });
    if (resp.ok) {
      const payload = await resp.json();
      if (payload && Array.isArray(payload.states)) {
        LOCATION_HIERARCHY = payload;
        writeStorageJSON(cacheKey, payload);
        return;
      }
    }
  } catch (_) {}
  const cached = readStorageJSON(cacheKey, null);
  if (cached && Array.isArray(cached.states)) {
    LOCATION_HIERARCHY = cached;
  }
}

function getHierarchyDistrictObj(stateKey, districtName) {
  if (!LOCATION_HIERARCHY || !Array.isArray(LOCATION_HIERARCHY.states)) return null;
  const st = LOCATION_HIERARCHY.states.find((s) => s.key === stateKey);
  if (!st || !Array.isArray(st.districts)) return null;
  return (
    st.districts.find((d) => d.name.toLowerCase() === String(districtName || '').toLowerCase()) ||
    null
  );
}

function isLiveGpsLocationActive() {
  return Boolean(
    appState.customLocation &&
      String(appState.customLocation.source || '').startsWith('gps') &&
      Number.isFinite(appState.customLocation.lat) &&
      Number.isFinite(appState.customLocation.lon)
  );
}

function populateLocationDropdowns(options = {}) {
  const { preserveDetected = isLiveGpsLocationActive() } = options;
  const t = getLangPack();
  const stateSel = document.getElementById('loc-state-select');
  const distSel = document.getElementById('loc-district-select');
  const talukSel = document.getElementById('loc-taluk-select');
  const villageSel = document.getElementById('loc-village-select');
  if (!stateSel || !distSel || !talukSel || !villageSel) return;

  stateSel.value = appState.state;
  populateDistrictSelectInto(distSel, appState.state, appState.district, {
    updateAppState: !preserveDetected,
    preserveMissing: preserveDetected,
    allowCustomOption: true
  });

  const distObj = getHierarchyDistrictObj(appState.state, distSel.value);
  const taluks = distObj && Array.isArray(distObj.taluks) ? distObj.taluks : [];

  talukSel.innerHTML = '';
  if (preserveDetected && !String(appState.taluk || '').trim()) {
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '—';
    talukSel.appendChild(emptyOpt);
  }
  if (taluks.length === 0) {
    if (!preserveDetected) {
      const opt = document.createElement('option');
      opt.value = distSel.value || '';
      opt.textContent = distSel.value || 'Local';
      talukSel.appendChild(opt);
    }
  } else {
    taluks.forEach((tk) => {
      const opt = document.createElement('option');
      opt.value = tk.name;
      opt.textContent = tk.name;
      talukSel.appendChild(opt);
    });
  }

  const wantedTaluk = String(appState.taluk || '').trim();
  const matchedTaluk = taluks.find(
    (tk) => tk.name.toLowerCase() === wantedTaluk.toLowerCase()
  );
  if (matchedTaluk) {
    talukSel.value = matchedTaluk.name;
  } else if (wantedTaluk) {
    const customTk = document.createElement('option');
    customTk.value = wantedTaluk;
    customTk.textContent = wantedTaluk;
    talukSel.appendChild(customTk);
    talukSel.value = wantedTaluk;
  } else if (preserveDetected) {
    talukSel.value = '';
  } else if (taluks.length > 0) {
    talukSel.value = taluks[0].name;
    appState.taluk = taluks[0].name;
  } else {
    appState.taluk = talukSel.value;
  }

  populateVillageSelectForTaluk({ preserveDetected });

  const otherOptLabel = (t && t.loc_village_other) || 'Other / Search by village name';
  const lastOpt = villageSel.querySelector('option[value="__other__"]');
  if (lastOpt) lastOpt.textContent = otherOptLabel;
}

function populateVillageSelectForTaluk(options = {}) {
  const { preserveDetected = isLiveGpsLocationActive() } = options;
  const t = getLangPack();
  const distSel = document.getElementById('loc-district-select');
  const talukSel = document.getElementById('loc-taluk-select');
  const villageSel = document.getElementById('loc-village-select');
  if (!distSel || !talukSel || !villageSel) return;

  const distObj = getHierarchyDistrictObj(appState.state, distSel.value);
  const taluks = distObj && Array.isArray(distObj.taluks) ? distObj.taluks : [];
  const talukObj = taluks.find(
    (tk) => tk.name.toLowerCase() === String(talukSel.value || '').toLowerCase()
  );
  const villages = talukObj && Array.isArray(talukObj.villages) ? talukObj.villages : [];

  villageSel.innerHTML = '';
  if (preserveDetected && !String(appState.village || '').trim()) {
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '—';
    villageSel.appendChild(emptyOpt);
  }
  villages.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    villageSel.appendChild(opt);
  });

  const wantedVillage = String(appState.village || '').trim();
  if (wantedVillage && wantedVillage !== '__other__' && !villages.includes(wantedVillage)) {
    const customOpt = document.createElement('option');
    customOpt.value = wantedVillage;
    customOpt.textContent = wantedVillage;
    villageSel.appendChild(customOpt);
  }

  const otherOpt = document.createElement('option');
  otherOpt.value = '__other__';
  otherOpt.textContent = (t && t.loc_village_other) || 'Other / Search by village name';
  villageSel.appendChild(otherOpt);

  if (wantedVillage && Array.from(villageSel.options).some((o) => o.value === wantedVillage)) {
    villageSel.value = wantedVillage;
  } else if (preserveDetected && !wantedVillage) {
    villageSel.value = '';
  } else if (villages.length > 0) {
    villageSel.value = villages[0];
    appState.village = villages[0];
  } else {
    villageSel.value = '__other__';
  }
}

function resolveActiveLocation() {
  if (
    appState.customLocation &&
    typeof appState.customLocation.lat === 'number' &&
    typeof appState.customLocation.lon === 'number' &&
    Number.isFinite(appState.customLocation.lat) &&
    Number.isFinite(appState.customLocation.lon)
  ) {
    return {
      label: appState.customLocation.label,
      lat: appState.customLocation.lat,
      lon: appState.customLocation.lon,
      isCustom: true,
      source: appState.customLocation.source || 'custom',
      verified: true
    };
  }

  const distObj = getHierarchyDistrictObj(appState.state, appState.district);
  if (distObj && typeof distObj.lat === 'number' && typeof distObj.lon === 'number') {
    const labelParts = [appState.village, appState.district].filter(Boolean);
    const uniqueParts = Array.from(new Set(labelParts));
    return {
      label: uniqueParts.join(', '),
      lat: distObj.lat,
      lon: distObj.lon,
      isCustom: false,
      source: 'district_hierarchy',
      verified: true
    };
  }

  const stateList = VERIFIED_DISTRICTS[appState.state] || [];
  const found = stateList.find((d) => d.name.toLowerCase() === String(appState.district || '').toLowerCase());
  if (found) {
    const labelParts = [appState.village, found.name].filter(Boolean);
    return {
      label: Array.from(new Set(labelParts)).join(', '),
      lat: found.lat,
      lon: found.lon,
      isCustom: false,
      source: 'verified_district',
      verified: true
    };
  }

  const unverifiedState =
    (appState.state === 'other' && appState.detectedStateName) || getStateDisplayName(appState.state);
  const unverifiedLabel = [appState.village, appState.district, unverifiedState]
    .filter((p) => p && p !== 'Other')
    .join(', ');
  return {
    label: unverifiedLabel || appState.district || 'Unverified Location',
    lat: null,
    lon: null,
    isCustom: false,
    source: 'unverified',
    verified: false
  };
}

function evaluateSowingAdvisory(forecast) {
  const t = getLangPack();
  if (!t || !forecast) {
    return { shouldWait: false, warnings: [], advisoryText: '', reasonText: '', limitationText: '' };
  }

  const warnings = [];
  if (forecast.maxDailyRain >= 64.5 || forecast.totalRain7d >= 150) {
    warnings.push(formatTemplate(t.warn_heavy_rain, { maxRain: forecast.maxDailyRain }));
  }
  if (forecast.maxTemp7d >= 40) {
    warnings.push(formatTemplate(t.warn_extreme_heat, { maxTemp: forecast.maxTemp7d }));
  }
  if (forecast.totalRain7d < 5 && (appState.season === 'kharif' || appState.water === 1)) {
    warnings.push(formatTemplate(t.warn_dry_spell, { totalRain: forecast.totalRain7d }));
  }

  const shouldWait = warnings.length > 0;
  const advisoryText = shouldWait ? t.sow_advisory_wait : t.sow_advisory_now;
  const reasonText = shouldWait
    ? formatTemplate(t.sow_reason_hazard, { reasons: warnings.join('; ') })
    : formatTemplate(t.sow_reason_good, {
        minT: forecast.minTemp7d,
        maxT: forecast.maxTemp7d,
        rain: forecast.totalRain7d
      });
  const limitationText = formatTemplate(t.sow_limitation_note, { loc: forecast.locationLabel });

  return { shouldWait, warnings, advisoryText, reasonText, limitationText };
}

function renderWeatherUI() {
  const t = getLangPack();
  if (!t) return;

  const activeLoc = resolveActiveLocation();
  const locDisplay = document.getElementById('weather-loc-display');
  if (locDisplay) {
    const coordDigits = String(activeLoc.source || '').startsWith('gps') ? 4 : 2;
    locDisplay.textContent =
      activeLoc.lat !== null && activeLoc.lon !== null
        ? `${activeLoc.label} (${activeLoc.lat.toFixed(coordDigits)}°N, ${activeLoc.lon.toFixed(coordDigits)}°E)`
        : activeLoc.label;
  }

  const villageInput = document.getElementById('weather-village-input');
  if (villageInput && t.weather_village_placeholder) {
    villageInput.placeholder = t.weather_village_placeholder;
  }

  const noticeEl = document.getElementById('weather-notice');
  const metricsEl = document.getElementById('weather-metrics');
  const advisoryEl = document.getElementById('sow-advisory-box');
  const dailyWrap = document.getElementById('weather-daily-wrap');
  const dailyGrid = document.getElementById('weather-daily-grid');
  const weatherListenBtn = document.getElementById('weather-listen-btn');
  const lastUpdatedEl = document.getElementById('w-last-updated');

  const synthSupported = canListenForLanguage();

  const forecast = appState.weatherForecast;
  if (appState.weatherLoading) {
    if (noticeEl) {
      noticeEl.textContent = t.weather_loading || 'Loading local weather forecast...';
      noticeEl.hidden = false;
    }
    if (metricsEl && !forecast) metricsEl.hidden = true;
    if (advisoryEl && !forecast) advisoryEl.hidden = true;
    if (dailyWrap && !forecast) dailyWrap.hidden = true;
    return;
  }

  if (!forecast || appState.weatherMode === 'unavailable') {
    if (noticeEl) {
      noticeEl.textContent =
        activeLoc.lat === null || activeLoc.lon === null
          ? t.weather_loc_unverified || t.weather_fetch_error
          : t.weather_fetch_error;
      noticeEl.hidden = false;
    }
    if (metricsEl) metricsEl.hidden = true;
    if (advisoryEl) advisoryEl.hidden = true;
    if (dailyWrap) dailyWrap.hidden = true;
    if (weatherListenBtn) weatherListenBtn.hidden = !synthSupported;
    if (lastUpdatedEl) lastUpdatedEl.textContent = '—';
    updateSourceChips();
    updateDashboardSummary();
    return;
  }

  if (noticeEl) {
    if (appState.weatherMode === 'cached') {
      noticeEl.textContent = formatTemplate(t.weather_cached_banner, { date: forecast.retrievedAt });
      noticeEl.hidden = false;
    } else {
      noticeEl.hidden = true;
    }
  }

  if (lastUpdatedEl) {
    lastUpdatedEl.textContent = forecast.retrievedAt || forecast.reportingDate || '—';
  }
  if (metricsEl) metricsEl.hidden = false;
  if (advisoryEl) advisoryEl.hidden = false;
  if (dailyWrap) dailyWrap.hidden = false;
  if (weatherListenBtn) weatherListenBtn.hidden = !synthSupported;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('w-current-temp', forecast.currentTemp !== null ? `${forecast.currentTemp}°C` : '—');
  setText(
    'w-current-rain',
    forecast.currentPrecipitation !== null && forecast.currentPrecipitation !== undefined
      ? `${forecast.currentPrecipitation} ${t.unit_mm}`
      : '—'
  );
  setText('w-humidity', forecast.humidity !== null && forecast.humidity !== undefined ? `${forecast.humidity}%` : '—');
  setText('w-wind', forecast.windSpeed !== null && forecast.windSpeed !== undefined ? `${forecast.windSpeed} km/h` : '—');
  setText('w-total-rain', `${forecast.totalRain7d} ${t.unit_mm}`);
  setText('w-temp-range', `${forecast.minTemp7d}° / ${forecast.maxTemp7d}°C`);
  setText('w-rain-prob', forecast.maxRainProb !== null ? `${forecast.maxRainProb}%` : '—');
  setText('w-forecast-period', `${forecast.periodStart} → ${forecast.periodEnd}`);

  const adv = evaluateSowingAdvisory(forecast);
  const badge = document.getElementById('sow-badge');
  if (badge) {
    badge.textContent = adv.advisoryText;
    badge.className = `sow-badge ${adv.shouldWait ? 'is-wait' : 'is-sow'}`;
  }
  setText('sow-reason', adv.reasonText);
  setText('sow-warning', adv.warnings.length > 0 ? adv.warnings.join(' • ') : t.warn_none);
  setText('sow-limitation', adv.limitationText);

  if (dailyGrid) {
    dailyGrid.innerHTML = '';
    forecast.days.forEach((day) => {
      const card = document.createElement('div');
      card.className = 'weather-day-card';
      card.setAttribute('role', 'listitem');
      const probText = day.prob !== null ? `${day.prob}%` : '—';
      card.innerHTML = `
        <strong>${day.date.slice(5)}</strong>
        <span>${day.min}° / ${day.max}°C</span>
        <span>${day.rain} ${t.unit_mm}</span>
        <span>${probText}</span>
      `;
      dailyGrid.appendChild(card);
    });
  }

  updateSourceChips();
  updateDashboardSummary();
  renderStage2();
  renderStage3();
}

async function fetchWeatherForecast(options = {}) {
  const { fetchImpl = globalThis.fetch } = options;
  const loc = resolveActiveLocation();
  if (loc.lat === null || loc.lon === null) {
    appState.weatherLoading = false;
    appState.weatherForecast = null;
    appState.weatherMode = 'unavailable';
    sourceRegistry.weather = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Open-Meteo Weather Forecast API',
      sourceUrl: 'https://open-meteo.com/',
      reportingDate: '',
      retrievedAt: '',
      licence: 'CC BY 4.0 (Creative Commons Attribution 4.0)'
    };
    renderWeatherUI();
    return false;
  }

  appState.weatherLoading = true;
  renderWeatherUI();

  const params = new URLSearchParams({
    latitude: String(loc.lat),
    longitude: String(loc.lon),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '7'
  });

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined' && typeof window.setTimeout === 'function'
      ? window.setTimeout(() => controller.abort(), 22000)
      : null;

  try {
    const resp = await fetchImpl(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {
      cache: 'no-cache',
      signal: controller ? controller.signal : undefined
    });
    if (timeoutId) window.clearTimeout(timeoutId);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const data = await resp.json();
    const daily = data.daily || {};
    const times = daily.time || [];
    const maxs = daily.temperature_2m_max || [];
    const mins = daily.temperature_2m_min || [];
    const rains = daily.precipitation_sum || [];
    const probs = daily.precipitation_probability_max || [];

    if (!times.length) throw new Error('Missing daily forecast');

    const days = times.map((dateStr, i) => ({
      date: dateStr,
      min: Math.round(Number(mins[i] ?? 0)),
      max: Math.round(Number(maxs[i] ?? 0)),
      rain: Number((Number(rains[i] ?? 0)).toFixed(1)),
      prob: probs[i] !== undefined && probs[i] !== null ? Math.round(Number(probs[i])) : null
    }));

    const totalRain7d = Number(days.reduce((sum, d) => sum + d.rain, 0).toFixed(1));
    const maxDailyRain = Math.max(...days.map((d) => d.rain));
    const minTemp7d = Math.min(...days.map((d) => d.min));
    const maxTemp7d = Math.max(...days.map((d) => d.max));
    const validProbs = days.map((d) => d.prob).filter((p) => p !== null);
    const maxRainProb = validProbs.length ? Math.max(...validProbs) : null;

    const currentTemp =
      data.current && data.current.temperature_2m !== undefined && data.current.temperature_2m !== null
        ? Math.round(Number(data.current.temperature_2m))
        : null;
    const currentPrecipitation =
      data.current && data.current.precipitation !== undefined && data.current.precipitation !== null
        ? Number(Number(data.current.precipitation).toFixed(1))
        : null;
    const humidity =
      data.current && data.current.relative_humidity_2m !== undefined && data.current.relative_humidity_2m !== null
        ? Math.round(Number(data.current.relative_humidity_2m))
        : null;
    const windSpeed =
      data.current && data.current.wind_speed_10m !== undefined && data.current.wind_speed_10m !== null
        ? Math.round(Number(data.current.wind_speed_10m))
        : null;

    const retrievedAt = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    const normalized = {
      locationLabel: loc.label,
      lat: loc.lat,
      lon: loc.lon,
      currentTemp,
      currentPrecipitation,
      humidity,
      windSpeed,
      totalRain7d,
      maxDailyRain,
      minTemp7d,
      maxTemp7d,
      maxRainProb,
      periodStart: times[0],
      periodEnd: times[times.length - 1],
      days,
      reportingDate: (data.current && data.current.time) || times[0],
      retrievedAt
    };

    appState.weatherForecast = normalized;
    appState.weatherMode = 'live';
    writeStorageJSON(WEATHER_CACHE_KEY, normalized);

    sourceRegistry.weather = {
      statusKey: 'status_live',
      chipKey: 'source_chip_live',
      sourceName: 'Open-Meteo Weather Forecast API',
      sourceUrl: 'https://open-meteo.com/',
      reportingDate: normalized.reportingDate,
      retrievedAt,
      licence: 'CC BY 4.0 (Creative Commons Attribution 4.0)'
    };
    appState.weatherLoading = false;
    renderWeatherUI();
    return true;
  } catch (_) {
    if (timeoutId) window.clearTimeout(timeoutId);
    const cached = readStorageJSON(WEATHER_CACHE_KEY, null);
    const cacheMatchesLocation =
      cached &&
      Array.isArray(cached.days) &&
      cached.days.length > 0 &&
      cached.locationLabel === loc.label &&
      Math.abs(Number(cached.lat) - loc.lat) < 0.02 &&
      Math.abs(Number(cached.lon) - loc.lon) < 0.02;

    if (cacheMatchesLocation) {
      appState.weatherForecast = cached;
      appState.weatherMode = 'cached';
      sourceRegistry.weather = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: 'Open-Meteo Weather Forecast API (Saved offline)',
        sourceUrl: 'https://open-meteo.com/',
        reportingDate: cached.reportingDate || cached.periodStart,
        retrievedAt: cached.retrievedAt || '',
        licence: 'CC BY 4.0 (Creative Commons Attribution 4.0)'
      };
    } else {
      appState.weatherForecast = null;
      appState.weatherMode = 'unavailable';
      sourceRegistry.weather = {
        statusKey: 'status_unavailable',
        chipKey: 'source_chip_unavailable',
        sourceName: 'Open-Meteo Weather Forecast API',
        sourceUrl: 'https://open-meteo.com/',
        reportingDate: '',
        retrievedAt: '',
        licence: 'CC BY 4.0 (Creative Commons Attribution 4.0)'
      };
    }
    appState.weatherLoading = false;
    renderWeatherUI();
    return false;
  }
}

async function resolveCustomVillage(query, options = {}) {
  const { silentIfDistrictFallback = false } = options;
  const feedbackEl = document.getElementById('weather-loc-feedback');
  const t = getLangPack();
  const trimmed = (query || '').trim();
  if (!trimmed) return false;

  const stateDisplay = getStateDisplayName(appState.state);
  const districtHint = appState.district && appState.district !== 'Other' ? appState.district : '';

  try {
    let results = [];
    const apiBase = getMarketApiBase();
    if (apiBase !== null) {
      try {
        const sp = new URLSearchParams({ q: trimmed });
        if (stateDisplay && appState.state !== 'other') sp.set('state', stateDisplay);
        if (districtHint) sp.set('district', districtHint);
        const sResp = await fetch(resolveApiUrl(`/api/locations/search?${sp.toString()}`), {
          cache: 'no-cache'
        });
        if (sResp.ok) {
          const sJson = await sResp.json();
          if (sJson && Array.isArray(sJson.results)) {
            results = sJson.results.map((r) => ({
              name: r.name,
              admin1: r.admin1 || '',
              admin2: r.admin2 || '',
              latitude: r.lat,
              longitude: r.lon
            }));
          }
        }
      } catch (_) {}
    }

    if (!results.length) {
      const primaryTerm = trimmed.split(',')[0].trim();
      const params = new URLSearchParams({
        name: primaryTerm || trimmed,
        count: '6',
        countryCode: 'IN',
        language: 'en'
      });
      const resp = await fetch(`${OPEN_METEO_GEOCODE_URL}?${params.toString()}`, { cache: 'no-cache' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      results = data.results || [];
    }

    if (!results.length) {
      if (feedbackEl && t && !silentIfDistrictFallback) {
        feedbackEl.textContent = t.location_not_found;
        feedbackEl.hidden = false;
      }
      return false;
    }

    const distLower = districtHint.toLowerCase();
    const stateLower = stateDisplay && appState.state !== 'other' ? stateDisplay.toLowerCase() : '';
    const picked =
      (distLower &&
        results.find(
          (r) =>
            String(r.admin2 || '').toLowerCase().includes(distLower) ||
            String(r.admin1 || '').toLowerCase().includes(distLower)
        )) ||
      (stateLower && results.find((r) => String(r.admin1 || '').toLowerCase().includes(stateLower))) ||
      results[0];

    appState.village = picked.name || trimmed.split(',')[0].trim();
    if (picked.admin2 && (!appState.district || appState.district === 'Other')) {
      appState.district = picked.admin2;
    }
    const labelParts = [appState.village, picked.admin2 || districtHint || picked.admin1].filter(Boolean);
    appState.customLocation = {
      label: Array.from(new Set(labelParts)).join(', '),
      lat: Number(picked.latitude),
      lon: Number(picked.longitude),
      source: 'village_search'
    };
    appState.detectedStateName = '';
    appState.weatherForecast = null;
    appState.weatherMode = 'unavailable';
    setGpsUiStatus('', 'info');
    renderLiveGpsSummaryBanner();
    saveFarmerProfile();
    syncProfileToServerIfLoggedIn();
    populateLocationDropdowns({ preserveDetected: false });
    if (feedbackEl) feedbackEl.hidden = true;
    await fetchWeatherForecast();
    return true;
  } catch (_) {
    if (feedbackEl && t && !silentIfDistrictFallback) {
      feedbackEl.textContent = t.location_not_found;
      feedbackEl.hidden = false;
    }
    return false;
  }
}

/* ==========================================================================
   7C. PART 4: MARKET DATA, HARVEST ESTIMATE, RISK, BACKTEST, CHART & PROFIT
   ========================================================================== */
function getStateDisplayName(stateKey) {
  const enT = getTranslationsMap().en;
  if (enT && enT.states && enT.states[stateKey]) return enT.states[stateKey];
  return stateKey;
}

function formatHarvestMonthLabel(year, month, lang = appState.lang) {
  try {
    const locale = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(
      new Date(Date.UTC(year, month - 1, 1))
    );
  } catch (_) {
    return `${year}-${String(month).padStart(2, '0')}`;
  }
}

function getCropAssumption(cropId, cropObj) {
  const saved = appState.cropAssumptions[cropId] || {};
  const verifiedYield =
    cropObj && cropObj.yieldPerAcre && cropObj.yieldPerAcre.value !== null
      ? Number(cropObj.yieldPerAcre.value)
      : '';
  const verifiedCost =
    cropObj && cropObj.costPerAcreINR && cropObj.costPerAcreINR.value !== null
      ? Number(cropObj.costPerAcreINR.value)
      : '';

  const hasSavedYield = saved.yieldPerAcre !== undefined && saved.yieldPerAcre !== '';
  const hasSavedCost = saved.costPerAcreINR !== undefined && saved.costPerAcreINR !== '';

  return {
    yieldPerAcre: hasSavedYield ? saved.yieldPerAcre : verifiedYield,
    costPerAcreINR: hasSavedCost ? saved.costPerAcreINR : verifiedCost,
    customPriceINR: saved.customPriceINR !== undefined ? saved.customPriceINR : '',
    isYieldEdited: hasSavedYield,
    isCostEdited: hasSavedCost,
    usesUnverifiedData:
      !(cropObj && cropObj.yieldPerAcre && cropObj.yieldPerAcre.status === 'verified') ||
      !(cropObj && cropObj.costPerAcreINR && cropObj.costPerAcreINR.status === 'verified')
  };
}

function getMarketApiBase() {
  if (typeof window === 'undefined' || !window.location) return null;
  if (appState.backendChecked && !appState.backendAvailable) return null;
  const configuredOrigin = getConfiguredApiOrigin();
  if (configuredOrigin) return configuredOrigin;
  if (isGitHubPagesHost()) return null;
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    const basePath = getAppBasePath().replace(/\/+$/, '');
    return basePath;
  }
  return null;
}

async function detectRuntimeBackend() {
  if (typeof window === 'undefined' || !window.location) {
    appState.backendChecked = true;
    appState.backendAvailable = false;
    appState.isStaticHost = true;
    appState.backendHealth = null;
    return false;
  }
  const configuredOrigin = getConfiguredApiOrigin();
  const staticOnlyHost = isGitHubPagesHost() && !configuredOrigin;
  if (staticOnlyHost || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    appState.backendChecked = true;
    appState.backendAvailable = false;
    appState.isStaticHost = staticOnlyHost;
    appState.backendHealth = null;
    return false;
  }

  let health = null;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? window.setTimeout(() => ctrl.abort(), 3000) : null;
    const resp = await fetch(resolveApiUrl('/api/health'), {
      cache: 'no-cache',
      signal: ctrl ? ctrl.signal : undefined
    });
    if (tid) window.clearTimeout(tid);
    const ct = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
    if (resp.ok && ct.toLowerCase().includes('application/json')) {
      const parsed = await resp.json().catch(() => null);
      if (parsed && typeof parsed === 'object' && ('ok' in parsed || 'providers' in parsed)) {
        health = parsed;
      }
    }
  } catch (_) {
    health = null;
  }

  appState.backendChecked = true;
  appState.backendHealth = health;
  appState.backendAvailable = Boolean(health);
  appState.isStaticHost = !health;
  return appState.backendAvailable;
}

async function fetchMarketIntelForCrops(cropIds = [], forceRefresh = false) {
  const t = getLangPack();
  const apiBase = getMarketApiBase();
  const stateName = getStateDisplayName(appState.state);
  const districtName = appState.district === 'Other' ? '' : appState.district;
  const targetCrops = (cropIds || [])
    .map((id) => CROPS.find((c) => c.id === id))
    .filter(Boolean);

  const localCache = readStorageJSON(MARKET_CACHE_KEY, null);

  if (apiBase === null || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    applyMarketFallbackCache(localCache);
    renderMarketNotice();
    updateSourceChips();
    updateDashboardSummary();
    runRecommendation(false, true);
    return;
  }

  let health = appState.backendHealth;
  if (!health) {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? window.setTimeout(() => ctrl.abort(), 3000) : null;
      const healthResp = await fetch(`${apiBase}/api/health`, {
        cache: 'no-cache',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (tid) window.clearTimeout(tid);
      const ct = (healthResp.headers && healthResp.headers.get && healthResp.headers.get('content-type')) || '';
      if (healthResp.ok && ct.toLowerCase().includes('application/json')) {
        health = await healthResp.json();
      }
    } catch (_) {
      health = null;
    }
  }

  if (!health) {
    applyMarketFallbackCache(localCache);
    renderMarketNotice();
    updateSourceChips();
    updateDashboardSummary();
    runRecommendation(false, true);
    return;
  }

  const canDaily = Boolean(
    (health.providers && health.providers.agmarknet_data_gov_in && health.providers.agmarknet_data_gov_in.configured) ||
    (health.providers && health.providers.ceda_ashoka && health.providers.ceda_ashoka.configured) ||
    (health.cache && health.cache.has_daily)
  );
  const canHistory = Boolean(
    (health.providers && health.providers.ceda_ashoka && health.providers.ceda_ashoka.configured) ||
    (health.cache && health.cache.has_history)
  );

  if (!canDaily && !canHistory) {
    if (localCache && localCache.byCrop) {
      applyMarketFallbackCache(localCache);
    } else {
      appState.marketDataByCrop = {};
      appState.marketMode = 'unavailable';
      sourceRegistry.market = {
        statusKey: 'status_unavailable',
        chipKey: 'source_chip_unavailable',
        sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets',
        sourceUrl: 'https://data.gov.in/',
        reportingDate: '',
        retrievedAt: '',
        licence: 'Government Open Data License - India (GODL) & CEDA Terms'
      };
    }
    renderMarketNotice();
    updateSourceChips();
    updateDashboardSummary();
    runRecommendation(false, true);
    return;
  }

  let sawLive = false;
  let sawDelayed = false;
  let sawHistorical = false;
  let sawCached = false;
  let latestReportingDate = '';
  const fetchedByCrop = {};

  await Promise.all(
    targetCrops.map(async (crop) => {
      const commodityName = (crop.names && crop.names.en) || crop.id;
      const entry = { dailyRecords: [], historyRecords: [], dailyStatus: 'unavailable', historyStatus: 'unavailable' };

      if (canDaily) {
        try {
          const qp = new URLSearchParams({ commodity: commodityName, state: stateName, limit: '5' });
          if (districtName) qp.set('district', districtName);
          if (forceRefresh) qp.set('refresh', '1');
          const r = await fetch(`${apiBase}/api/markets/prices?${qp.toString()}`, { cache: 'no-cache' });
          const j = await r.json().catch(() => null);
          if (r.ok && j) {
            entry.dailyRecords = Array.isArray(j.records) ? j.records : [];
            entry.dailyStatus = j.data_status || 'unavailable';
            if (entry.dailyStatus === 'live') sawLive = true;
            if (entry.dailyStatus === 'delayed') sawDelayed = true;
            if (entry.dailyStatus === 'historical') sawHistorical = true;
            if (entry.dailyStatus === 'cached') sawCached = true;
            if (entry.dailyRecords[0] && entry.dailyRecords[0].reporting_date) {
              latestReportingDate = entry.dailyRecords[0].reporting_date;
            }
          }
        } catch (_) {}
      }

      if (canHistory) {
        try {
          const hp = new URLSearchParams({ commodity: commodityName, state: stateName });
          if (districtName) hp.set('district', districtName);
          if (forceRefresh) hp.set('refresh', '1');
          const r = await fetch(`${apiBase}/api/markets/prices/history?${hp.toString()}`, { cache: 'no-cache' });
          const j = await r.json().catch(() => null);
          if (r.ok && j) {
            entry.historyRecords = Array.isArray(j.records) ? j.records : [];
            entry.historyStatus = j.data_status || 'unavailable';
            if (entry.historyStatus === 'historical') sawHistorical = true;
            if (entry.historyStatus === 'cached') sawCached = true;
          }
        } catch (_) {}
      }

      fetchedByCrop[crop.id] = entry;
    })
  );

  const retrievedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const prevByCrop = (localCache && localCache.byCrop) || appState.marketDataByCrop || {};
  const mergedByCrop = {};
  for (const crop of targetCrops) {
    const nextEntry = fetchedByCrop[crop.id] || { dailyRecords: [], historyRecords: [], dailyStatus: 'unavailable', historyStatus: 'unavailable' };
    const prevEntry = prevByCrop[crop.id];
    if (nextEntry.dailyRecords.length === 0 && prevEntry && Array.isArray(prevEntry.dailyRecords) && prevEntry.dailyRecords.length > 0) {
      nextEntry.dailyRecords = prevEntry.dailyRecords;
      nextEntry.dailyStatus = 'cached';
      sawCached = true;
      if (!latestReportingDate && prevEntry.dailyRecords[0]?.reporting_date) {
        latestReportingDate = prevEntry.dailyRecords[0].reporting_date;
      }
    }
    if (nextEntry.historyRecords.length === 0 && prevEntry && Array.isArray(prevEntry.historyRecords) && prevEntry.historyRecords.length > 0) {
      nextEntry.historyRecords = prevEntry.historyRecords;
      nextEntry.historyStatus = 'cached';
      sawCached = true;
    }
    mergedByCrop[crop.id] = nextEntry;
  }
  appState.marketDataByCrop = mergedByCrop;
  appState.marketUpdatedAt = retrievedAt;

  if (sawLive) {
    appState.marketMode = 'live';
    sourceRegistry.market = {
      statusKey: 'status_live',
      chipKey: 'source_chip_market_live',
      sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  } else if (sawDelayed) {
    appState.marketMode = 'delayed';
    sourceRegistry.market = {
      statusKey: 'status_delayed',
      chipKey: 'source_chip_delayed',
      sourceName: 'Agmarknet / CEDA (Stored market report)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  } else if (sawHistorical) {
    appState.marketMode = 'historical';
    sourceRegistry.market = {
      statusKey: 'status_historical',
      chipKey: 'source_chip_historical',
      sourceName: 'Agmarknet / CEDA Historical Market Data',
      sourceUrl: 'https://ceda.ashoka.edu.in/',
      reportingDate: latestReportingDate || (t && t.status_historical) || 'Historical',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  } else if (sawCached) {
    appState.marketMode = 'cached';
    sourceRegistry.market = {
      statusKey: 'status_cached',
      chipKey: 'source_chip_cached',
      sourceName: 'Agmarknet / CEDA (Saved cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  } else if (localCache && localCache.byCrop) {
    applyMarketFallbackCache(localCache);
  } else {
    appState.marketMode = 'unavailable';
    sourceRegistry.market = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  }

  if (appState.marketMode !== 'unavailable' && appState.marketMode !== 'cached') {
    writeStorageJSON(MARKET_CACHE_KEY, {
      byCrop: mergedByCrop,
      retrievedAt,
      reportingDate: latestReportingDate
    });
  }

  renderMarketNotice();
  updateSourceChips();
  updateDashboardSummary();
  runRecommendation(false, true);
}

function applyMarketFallbackCache(localCache) {
  if (localCache && localCache.byCrop) {
    appState.marketDataByCrop = localCache.byCrop;
    appState.marketMode = 'cached';
    appState.marketUpdatedAt = localCache.retrievedAt || '';
    sourceRegistry.market = {
      statusKey: 'status_cached',
      chipKey: 'source_chip_cached',
      sourceName: 'Agmarknet / CEDA (Saved offline cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: localCache.reportingDate || '',
      retrievedAt: localCache.retrievedAt || '',
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  } else {
    appState.marketDataByCrop = {};
    appState.marketMode = 'unavailable';
    appState.marketUpdatedAt = '';
    sourceRegistry.market = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: '',
      retrievedAt: '',
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
  }
}

function renderMarketNotice() {
  const el = document.getElementById('results-market-notice');
  const t = getLangPack();
  if (!el || !t) return;

  if (appState.marketMode === 'unavailable') {
    el.textContent = appState.isStaticHost
      ? t.static_host_market_notice || t.market_unavailable_notice
      : t.market_unavailable_notice;
    el.hidden = false;
  } else if (appState.marketMode === 'delayed') {
    el.textContent = formatTemplate(t.mandi_delayed_banner, {
      date: sourceRegistry.market.reportingDate || (t.source_not_available || '')
    });
    el.hidden = false;
  } else if (appState.marketMode === 'cached') {
    el.textContent = formatTemplate(t.market_cached_notice, {
      date: appState.marketUpdatedAt || (t.source_not_available || '')
    });
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}

function evaluateSoilHealthNote() {
  const t = getLangPack();
  const shc = appState.soilHealthCard || {};
  if (!t) return '';
  const hasAny = [shc.n, shc.p, shc.k, shc.ph, shc.oc].some(
    (v) => v !== '' && v !== null && v !== undefined
  );
  if (!hasAny) return '';

  const parts = [
    formatTemplate(t.shc_summary_tpl, {
      ph: shc.ph || '—',
      oc: shc.oc || '—',
      n: shc.n || '—',
      p: shc.p || '—',
      k: shc.k || '—'
    })
  ];
  const phVal = Number(shc.ph);
  if (Number.isFinite(phVal) && phVal > 0) {
    if (phVal < 5.5) parts.push(t.shc_ph_low);
    else if (phVal > 8.2) parts.push(t.shc_ph_high);
  }
  return parts.join(' ');
}

function renderSoilHealthInterpreter() {
  const box = document.getElementById('soil-health-interpreter');
  const t = getLangPack();
  if (!box || !t) return;

  const report = interpretSoilHealth(appState.soilHealthCard, appState.soil);
  if (!report.hasAnyInput) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }

  const m = report.metrics;
  const entries = [
    { key: 'ph', data: m.ph, unit: '', prefix: 'ph' },
    { key: 'oc', data: m.oc, unit: '%', prefix: 'oc' },
    { key: 'n', data: m.n, unit: ' kg/ha', prefix: 'n' },
    { key: 'p', data: m.p, unit: ' kg/ha', prefix: 'p' },
    { key: 'k', data: m.k, unit: ' kg/ha', prefix: 'k' }
  ].filter((item) => item.data !== null);

  const cardsHtml = entries
    .map((item) => {
      const label = (t.soil_interp_param && t.soil_interp_param[item.key]) || item.key.toUpperCase();
      const levelLabel = (t.soil_interp_levels && t.soil_interp_levels[item.data.level]) || item.data.level;
      const adviceKey = `${item.prefix}_${item.data.level}`;
      const adviceText = (t.soil_interp_advice && t.soil_interp_advice[adviceKey]) || '';
      const severityClass =
        item.data.severity === 'warning' ? 'is-warning' : item.data.severity === 'info' ? 'is-info' : 'is-ok';
      return `
        <div class="soil-metric-item">
          <strong>${escapeHtml(label)}: ${escapeHtml(String(item.data.value))}${escapeHtml(item.unit)}</strong>
          <span class="soil-level-text ${severityClass}">${escapeHtml(levelLabel)}</span>
          <span class="field-hint">${escapeHtml(adviceText)}</span>
        </div>
      `;
    })
    .join('');

  const bottomNote = report.expertNeeded ? t.soil_interp_expert_warn : t.soil_interp_safe_note;
  box.innerHTML = `
    <div class="dash-label">${escapeHtml(t.soil_interp_heading || 'Soil Health Card Reading')}</div>
    <div class="soil-metrics-row">${cardsHtml}</div>
    <p class="field-hint">${escapeHtml(bottomNote || '')}</p>
  `;
  box.hidden = false;
}

function evaluateCropIntelligence(scoredItem) {
  const crop = scoredItem.crop;
  const marketEntry = appState.marketDataByCrop[crop.id] || {
    dailyRecords: [],
    historyRecords: [],
    dailyStatus: 'unavailable',
    historyStatus: 'unavailable'
  };

  const harvestInfo = estimateHarvestMonth(appState.sowingDate, crop.durationDays);
  const histSummary = summarizeHistoricalPrices(marketEntry.historyRecords || []);
  const harvestEstimate = calculateHarvestEstimate(histSummary, harvestInfo.harvestMonth, MARKET_CONFIG);
  const riskInfo = calculateCvRisk(
    histSummary,
    harvestInfo.harvestMonth,
    MARKET_CONFIG.riskThresholds
  );
  const backtestInfo = runWalkForwardBacktest(
    histSummary,
    harvestInfo.harvestMonth,
    (MARKET_CONFIG.forecastMethod && MARKET_CONFIG.forecastMethod.minYearsForBacktest) || 4
  );

  const assumption = getCropAssumption(crop.id, crop);
  const effectivePrice =
    harvestEstimate.available
      ? harvestEstimate.expected
      : Number(assumption.customPriceINR) > 0
      ? Number(assumption.customPriceINR)
      : marketEntry.dailyRecords[0] && marketEntry.dailyRecords[0].modal_price
      ? Number(marketEntry.dailyRecords[0].modal_price)
      : null;

  const profit = calculateProfitEstimate({
    yieldPerAcre: assumption.yieldPerAcre,
    costPerAcreINR: assumption.costPerAcreINR,
    expectedPricePerQtl: effectivePrice,
    landSizeAcres: appState.landSize
  });

  const soilCompat = assessCropSoilCompatibility(crop.id, appState.soilHealthCard, appState.soil);
  const baseObj = {
    ...scoredItem,
    harvestInfo,
    dailyRecords: marketEntry.dailyRecords || [],
    dailyStatus: marketEntry.dailyStatus || 'unavailable',
    historyStatus: marketEntry.historyStatus || 'unavailable',
    histSummary,
    harvestEstimate,
    riskInfo,
    backtestInfo,
    assumption,
    effectivePrice,
    profit,
    soilCompat
  };

  const confidenceInfo = buildCropConfidenceAndRisks(baseObj, {
    soilCompat,
    weatherForecast: appState.weatherForecast,
    weatherMode: appState.weatherMode,
    irrigationMethod: appState.irrigationMethod
  });

  return {
    ...baseObj,
    confidenceInfo
  };
}

function renderPriceChart(canvasEl, intel, t) {
  if (typeof window === 'undefined' || typeof window.Chart !== 'function' || !canvasEl) return;
  const minMonths =
    (MARKET_CONFIG.forecastMethod && MARKET_CONFIG.forecastMethod.minHistoryMonthsForChart) || 3;
  const { histSummary, harvestEstimate, harvestInfo, crop } = intel;
  if (!histSummary || !histSummary.hasData || histSummary.months.length < minMonths) return;

  const existing = chartInstances.get(crop.id);
  if (existing) {
    existing.destroy();
    chartInstances.delete(crop.id);
  }

  const recentMonths = histSummary.months.slice(-18);
  const labels = recentMonths.map((m) => m.monthKey);
  const histData = recentMonths.map((m) => m.avgModal);
  const datasets = [
    {
      label: (t.label_hist_avg || 'Historical').replace(':', ''),
      data: [...histData],
      borderColor: '#1E5B2B',
      backgroundColor: '#1E5B2B',
      borderWidth: 2,
      tension: 0.25,
      pointRadius: 2.5
    }
  ];

  const harvestLabel = `${harvestInfo.harvestYear}-${String(harvestInfo.harvestMonth).padStart(2, '0')} (Est)`;
  if (harvestEstimate && harvestEstimate.available) {
    labels.push(harvestLabel);
    const padLen = histData.length - 1;
    const lastHist = histData[histData.length - 1];
    datasets[0].data.push(null);

    datasets.push({
      label: t.estimate_range_tpl ? 'Expected' : 'Estimate',
      data: [...Array(padLen).fill(null), lastHist, harvestEstimate.expected],
      borderColor: '#42A84D',
      borderDash: [6, 4],
      borderWidth: 2,
      pointRadius: [0, 3],
      fill: false
    });
    datasets.push({
      label: 'High',
      data: [...Array(padLen).fill(null), lastHist, harvestEstimate.high],
      borderColor: 'rgba(66,168,77,0.35)',
      backgroundColor: 'rgba(168,240,74,0.25)',
      borderDash: [2, 2],
      borderWidth: 1,
      pointRadius: 0,
      fill: '+1'
    });
    datasets.push({
      label: 'Low',
      data: [...Array(padLen).fill(null), lastHist, harvestEstimate.low],
      borderColor: 'rgba(66,168,77,0.35)',
      borderDash: [2, 2],
      borderWidth: 1,
      pointRadius: 0,
      fill: false
    });
  }

  const mspVal = crop.mspINR && crop.mspINR.status === 'verified' ? Number(crop.mspINR.value) : null;
  if (Number.isFinite(mspVal) && mspVal > 0) {
    datasets.push({
      label: `MSP (${formatINR(mspVal)})`,
      data: Array(labels.length).fill(mspVal),
      borderColor: '#9a3412',
      borderDash: [4, 4],
      borderWidth: 1.5,
      pointRadius: 0,
      fill: false
    });
  }

  const chart = new window.Chart(canvasEl.getContext('2d'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          labels: { boxWidth: 10, font: { size: 10 } }
        }
      },
      scales: {
        x: { ticks: { maxTicksLimit: 5, font: { size: 10 } } },
        y: { ticks: { font: { size: 10 } } }
      }
    }
  });
  chartInstances.set(crop.id, chart);
}

function populateDistrictSelectInto(districtSelect, stateKey, selectedDistrict, optionsOrUpdate = true) {
  if (!districtSelect) return;

  const opts =
    typeof optionsOrUpdate === 'boolean'
      ? { updateAppState: optionsOrUpdate, preserveMissing: false, allowCustomOption: false }
      : {
          updateAppState: optionsOrUpdate.updateAppState !== false,
          preserveMissing: Boolean(optionsOrUpdate.preserveMissing),
          allowCustomOption: optionsOrUpdate.allowCustomOption !== false
        };

  const hierarchyState =
    LOCATION_HIERARCHY && Array.isArray(LOCATION_HIERARCHY.states)
      ? LOCATION_HIERARCHY.states.find((s) => s.key === stateKey)
      : null;
  const hierarchyList =
    hierarchyState && Array.isArray(hierarchyState.districts)
      ? hierarchyState.districts.map((d) => d.name)
      : null;

  const verifiedList =
    VERIFIED_DISTRICTS[stateKey] && Array.isArray(VERIFIED_DISTRICTS[stateKey])
      ? VERIFIED_DISTRICTS[stateKey].map((d) => d.name)
      : null;

  const fallbackList = DISTRICTS_BY_STATE[stateKey] || DISTRICTS_BY_STATE.other;
  const merged = Array.from(
    new Set([...(hierarchyList || []), ...(verifiedList || []), ...fallbackList.filter((x) => x !== 'Other')])
  );
  if (stateKey !== 'other') merged.push('Other');

  const wantedDistrict = String(selectedDistrict || '').trim();
  const matchedDistrict = merged.find((d) => d.toLowerCase() === wantedDistrict.toLowerCase()) || '';

  districtSelect.innerHTML = '';
  if (opts.preserveMissing && !wantedDistrict) {
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '—';
    districtSelect.appendChild(emptyOpt);
  }
  merged.forEach((dist) => {
    const opt = document.createElement('option');
    opt.value = dist;
    opt.textContent = dist;
    districtSelect.appendChild(opt);
  });

  if (matchedDistrict) {
    districtSelect.value = matchedDistrict;
  } else if (wantedDistrict && opts.allowCustomOption) {
    const customOpt = document.createElement('option');
    customOpt.value = wantedDistrict;
    customOpt.textContent = wantedDistrict;
    districtSelect.appendChild(customOpt);
    districtSelect.value = wantedDistrict;
  } else if (opts.preserveMissing && !wantedDistrict) {
    districtSelect.value = '';
  } else {
    districtSelect.value = merged[0];
    if (opts.updateAppState) appState.district = merged[0];
  }
}

function populateDistrictSelect(stateKey, selectedDistrict, options = {}) {
  const districtSelect = document.getElementById('profile-district');
  populateDistrictSelectInto(districtSelect, stateKey, selectedDistrict, {
    updateAppState: options.updateAppState !== false,
    preserveMissing: Boolean(options.preserveMissing),
    allowCustomOption: options.allowCustomOption !== false
  });
}

function syncLandSizeUI() {
  const t = getLangPack();
  const input = document.getElementById('profile-land-size');
  const badge = document.getElementById('land-size-badge');
  if (input) input.value = String(appState.landSize);
  if (badge) {
    badge.textContent = `${formatIndianNumber(appState.landSize)} ${(t && t.acres_unit) || 'acres'}`;
  }
  document.querySelectorAll('.acre-chip').forEach((chip) => {
    chip.classList.toggle('is-active', Number(chip.dataset.acres) === Number(appState.landSize));
  });
  updateDashboardSummary();
}

/* ==========================================================================
   8. RESULTS & CROP CHIPS RENDERING
   ========================================================================== */
function updateProfitFiguresInDOM(card, intel, t) {
  const revEl = card.querySelector('[data-profit-rev]');
  const acreEl = card.querySelector('[data-profit-acre]');
  const totalEl = card.querySelector('[data-profit-total]');
  const msgEl = card.querySelector('[data-profit-msg]');
  if (!revEl || !acreEl || !totalEl || !msgEl) return;

  if (intel.profit && intel.profit.complete) {
    revEl.textContent = formatINR(intel.profit.revenuePerAcre);
    acreEl.textContent = formatINR(intel.profit.profitPerAcre);
    totalEl.textContent = formatINR(intel.profit.totalProfit);
    msgEl.hidden = true;
  } else {
    revEl.textContent = '—';
    acreEl.textContent = '—';
    totalEl.textContent = '—';
    msgEl.textContent = t.profit_incomplete;
    msgEl.hidden = false;
  }
}

function formatRiskLine(riskObj, t) {
  if (!riskObj || !t || !t.risk_codes) return '';
  const tpl = t.risk_codes[riskObj.code];
  if (!tpl) return riskObj.code;
  return formatTemplate(tpl, {
    mm: riskObj.mm ?? '',
    range: riskObj.range ?? '',
    level: riskObj.level ?? '',
    cv: riskObj.cv ?? ''
  });
}

function getRankExplanationText(recommendations, index, t) {
  const item = recommendations[index];
  if (!item || !t || recommendations.length < 2) return '';

  const getCropName = (rec) =>
    (t.crops && t.crops[rec.crop.id] && t.crops[rec.crop.id].name) ||
    (rec.crop.names && rec.crop.names[appState.lang]) ||
    rec.crop.id;

  if (index === 0) {
    const nextItem = recommendations[1];
    const cmp = compareRankReasons(item, nextItem);
    if (!cmp) return '';
    const otherName = getCropName(nextItem);
    if (cmp.reasonType === 'higher_estimated_profit') {
      return formatTemplate(t.rank_why_higher_profit, {
        other: otherName,
        diff: formatINR(cmp.profitDiffINR)
      });
    }
    if (cmp.reasonType === 'complete_profit_first') {
      return formatTemplate(t.rank_why_profit_complete, { other: otherName });
    }
    if (cmp.reasonType === 'higher_suitability') {
      return formatTemplate(t.rank_why_higher_suitability, {
        other: otherName,
        diff: cmp.scoreDiff
      });
    }
    if (cmp.reasonType === 'closer_rainfall') {
      return formatTemplate(t.rank_why_closer_rain, {
        other: otherName,
        diff: formatIndianNumber(cmp.rainGapDiffMm)
      });
    }
    return formatTemplate(t.rank_why_closer_water, { other: otherName });
  }

  const prevItem = recommendations[index - 1];
  const cmp = compareRankReasons(prevItem, item);
  if (!cmp) return '';
  const prevName = getCropName(prevItem);
  if (cmp.reasonType === 'higher_estimated_profit') {
    return formatTemplate(t.rank_below_higher_profit, {
      other: prevName,
      diff: formatINR(cmp.profitDiffINR)
    });
  }
  if (cmp.reasonType === 'complete_profit_first') {
    return formatTemplate(t.rank_below_profit_complete, { other: prevName });
  }
  if (cmp.reasonType === 'higher_suitability') {
    return formatTemplate(t.rank_below_higher_suitability, {
      other: prevName,
      diff: cmp.scoreDiff
    });
  }
  if (cmp.reasonType === 'closer_rainfall') {
    return formatTemplate(t.rank_below_closer_rain, {
      other: prevName,
      diff: formatIndianNumber(cmp.rainGapDiffMm)
    });
  }
  return formatTemplate(t.rank_below_closer_water, { other: prevName });
}

function buildConciseBestReasons(item, t) {
  const reasons = [];
  const { crop, metrics, harvestInfo, harvestEstimate } = item;
  const soilLabel = (t.soils && t.soils[appState.soil]) || appState.soil;
  const seasonLabel = (t.seasons && t.seasons[appState.season]) || appState.season;
  const waterLabel = (t.water_levels && t.water_levels[appState.water]) || String(appState.water);
  const unit = t.unit_mm || 'mm';

  if (metrics && metrics.soilExact) {
    reasons.push(formatTemplate(t.reason_soil_exact, { soil: soilLabel }));
  } else {
    const pref = crop.suitableSoils
      .slice(0, 2)
      .map((s) => (t.soils && t.soils[s]) || s)
      .join(' / ');
    reasons.push(formatTemplate(t.reason_soil_other, { soils: pref }));
  }

  if (metrics && metrics.seasonExact) {
    reasons.push(
      `${formatTemplate(t.reason_season_exact, { season: seasonLabel })} · ${formatTemplate(
        t.reason_water_exact,
        { water: waterLabel }
      )}`
    );
  } else {
    reasons.push(
      formatTemplate(t.reason_rain_ideal, {
        rainfall: appState.rainfall,
        min: crop.rainfallRange.min,
        max: crop.rainfallRange.max,
        unit
      })
    );
  }

  if (harvestEstimate && harvestEstimate.available) {
    reasons.push(
      `${t.label_harvest_estimate} ${formatINR(harvestEstimate.expected)}/qtl (${
        harvestInfo ? formatHarvestMonthLabel(harvestInfo.harvestYear, harvestInfo.harvestMonth, appState.lang) : '—'
      })`
    );
  } else if (crop.mspINR && crop.mspINR.value) {
    reasons.push(`${t.label_verified_msp} ${formatINR(crop.mspINR.value)}/qtl (${crop.mspINR.year})`);
  } else if (metrics && metrics.rainfallDistance === 0) {
    reasons.push(
      formatTemplate(t.reason_rain_ideal, {
        rainfall: appState.rainfall,
        min: crop.rainfallRange.min,
        max: crop.rainfallRange.max,
        unit
      })
    );
  }

  return reasons.slice(0, 3);
}

function buildCropSpeechPayload(item, t) {
  const { crop, score, reason, harvestInfo, dailyRecords, riskInfo } = item;
  const cropInfo = (t.crops && t.crops[crop.id]) || {
    name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id,
    duration: crop.duration,
    tip: ''
  };
  const latestRec = dailyRecords && dailyRecords[0];
  const modalText = latestRec ? `${formatINR(latestRec.modal_price)}/qtl` : t.status_unavailable;
  const harvestMonthLabel = harvestInfo
    ? formatHarvestMonthLabel(harvestInfo.harvestYear, harvestInfo.harvestMonth, appState.lang)
    : '—';

  let riskBadgeText = t.risk_insufficient;
  if (riskInfo && riskInfo.level === 'low') {
    riskBadgeText = formatTemplate(t.risk_low, { cv: riskInfo.cvPercent });
  } else if (riskInfo && riskInfo.level === 'medium') {
    riskBadgeText = formatTemplate(t.risk_medium, { cv: riskInfo.cvPercent });
  } else if (riskInfo && riskInfo.level === 'high') {
    riskBadgeText = formatTemplate(t.risk_high, { cv: riskInfo.cvPercent });
  }

  const profitSpeech =
    item.profit && item.profit.complete
      ? `${formatTemplate(t.label_total_profit, { acres: appState.landSize })}: ${formatINR(item.profit.totalProfit)}.`
      : '';

  return formatTemplate(t.speech_market_tpl || t.speech_template, {
    crop: cropInfo.name,
    score,
    harvest: harvestMonthLabel,
    modal: modalText,
    risk: riskBadgeText,
    profit: profitSpeech,
    reason,
    duration: cropInfo.duration,
    tip: cropInfo.tip
  });
}

function renderResults(recommendations) {
  const grid = document.getElementById('results-grid');
  const summary = document.getElementById('results-summary');
  const voiceNote = document.getElementById('results-voice-note');
  const excludedNote = document.getElementById('excluded-crops-note');
  const profileListenBtn = document.getElementById('profile-listen-btn');
  const dashListenBtn = document.getElementById('dash-listen-btn');
  const t = getLangPack();
  if (!grid || !t) return;

  chartInstances.forEach((chart) => {
    try {
      chart.destroy();
    } catch (_) {}
  });
  chartInstances.clear();
  grid.innerHTML = '';

  const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const shortLang = speechLang.toLowerCase().split('-')[0];
  const matchedVoice = getVoiceForSpeechLang(speechLang);
  const synthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const voicesLoaded = synthSupported && window.speechSynthesis.getVoices().length > 0;
  const showListenBtn = canListenForLanguage(speechLang);

  if (profileListenBtn) profileListenBtn.hidden = !showListenBtn;
  if (dashListenBtn) dashListenBtn.hidden = !showListenBtn;
  syncAllSectionListenVisibility();

  if (voiceNote) {
    if ((!synthSupported && shortLang !== 'kn') || (shortLang === 'hi' && voicesLoaded && !matchedVoice)) {
      voiceNote.textContent =
        shortLang === 'hi'
          ? t.voice_fallback_blocked_hi || t.voice_unavailable
          : t.voice_unavailable;
      voiceNote.hidden = false;
    } else {
      voiceNote.hidden = true;
    }
  }

  renderMarketNotice();

  if (!recommendations || recommendations.length === 0) {
    if (summary) summary.textContent = t.results_empty;
    const emptyEl = document.createElement('div');
    emptyEl.className = 'card result-card';
    emptyEl.textContent = t.results_empty;
    grid.appendChild(emptyEl);
  } else {
    if (summary) {
      const shcText = evaluateSoilHealthNote();
      const baseSummary = formatTemplate(t.results_summary_tpl, {
        soil: t.soils[appState.soil] || appState.soil,
        season: t.seasons[appState.season] || appState.season,
        rainfall: formatIndianNumber(appState.rainfall),
        unit: t.unit_mm || 'mm',
        water: t.water_levels[appState.water] || appState.water,
        acres: formatIndianNumber(appState.landSize),
        district: appState.district
      });
      summary.textContent = shcText ? `${baseSummary} ${shcText}` : baseSummary;
    }

    const bestItem = recommendations[0];
    const renderCropCard = (item, index) => {
      const { crop, score, harvestInfo, assumption } = item;
      const cropInfo = (t.crops && t.crops[crop.id]) || {
        name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id,
        duration: crop.duration,
        tip: ''
      };
      const isSpeaking = appState.activeSpeechKey === `crop:${crop.id}` || appState.speakingCropId === crop.id;
      const matchText = formatTemplate(t.match_suffix, { score });
      const harvestMonthLabel = harvestInfo
        ? formatHarvestMonthLabel(harvestInfo.harvestYear, harvestInfo.harvestMonth, appState.lang)
        : '—';
      const waterLabel = (t.water_levels && t.water_levels[crop.waterNeed]) || String(crop.waterNeed);

      const card = document.createElement('article');
      card.setAttribute('role', 'listitem');
      card.setAttribute('data-crop-id', crop.id);

      if (index === 0) {
        const reasons = buildConciseBestReasons(item, t);
        const yieldEstLine =
          assumption && assumption.yieldPerAcre
            ? `${assumption.yieldPerAcre} qtl/ac`
            : crop.mspINR && crop.mspINR.value
            ? `${formatINR(crop.mspINR.value)}/qtl (MSP)`
            : '—';

        card.className = 'card result-card result-card-best';
        card.innerHTML = `
          <div class="best-card-top">
            <span class="rank-pill">${escapeHtml(t.best_crop_badge || t.rank_best)}</span>
            <span class="match-percent">${escapeHtml(matchText)}</span>
          </div>

          <div class="crop-header">
            <span class="crop-swatch" style="background-color: ${crop.colour};" aria-hidden="true"></span>
            <h4 class="crop-name">${escapeHtml(cropInfo.name)}</h4>
          </div>

          <div
            class="match-bar-track"
            role="progressbar"
            aria-valuenow="${score}"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="${escapeHtml(cropInfo.name)} ${escapeHtml(matchText)}"
          >
            <div class="match-bar-fill" style="width: ${score}%;"></div>
          </div>

          <div class="best-reasons-box">
            <strong>${escapeHtml(t.best_reasons_heading || 'Why this crop fits your land:')}</strong>
            <ul>
              ${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
            </ul>
          </div>

          <div class="best-specs-grid">
            <div class="best-spec-item">
              <span>${escapeHtml(t.label_duration)}</span>
              <strong>${escapeHtml(cropInfo.duration)}</strong>
            </div>
            <div class="best-spec-item">
              <span>${escapeHtml(t.water_req_label || 'Water Requirement:')}</span>
              <strong>${escapeHtml(waterLabel)}</strong>
            </div>
            <div class="best-spec-item">
              <span>${escapeHtml(t.label_harvest_month)}</span>
              <strong>${escapeHtml(harvestMonthLabel)}</strong>
            </div>
            <div class="best-spec-item">
              <span>${escapeHtml(t.label_verified_msp)}</span>
              <strong>${escapeHtml(yieldEstLine)}</strong>
            </div>
          </div>

          <p class="crop-reason"><strong>${escapeHtml(t.label_tip)}</strong> ${escapeHtml(cropInfo.tip)}</p>

          <div class="result-footer-row">
            <button type="button" class="btn btn-deep-green crop-guide-btn" data-crop-detail="${crop.id}">
              ${escapeHtml(t.btn_view_growing_guide || t.btn_view_crop_guide || 'View Growing Guide')}
            </button>
            ${
              showListenBtn
                ? `<button type="button" class="listen-btn${isSpeaking ? ' is-speaking' : ''}" data-speech-key="crop:${crop.id}" data-crop-listen="${crop.id}" aria-pressed="${String(isSpeaking)}" aria-label="${escapeHtml(t.btn_listen)}: ${escapeHtml(cropInfo.name)}">
                     <span aria-hidden="true">🔊</span>
                     <span class="listen-btn-label">${escapeHtml(isSpeaking ? t.btn_listening : t.btn_listen)}</span>
                   </button>
                   <button type="button" class="btn btn-outline-dark btn-compact voice-stop-btn" data-stop-for="crop:${crop.id}"${isSpeaking ? '' : ' hidden'}>
                     ${escapeHtml(t.btn_stop_audio || 'Stop Audio')}
                   </button>`
                : ''
            }
          </div>
        `;
      } else {
        const rankText = formatTemplate(t.rank_other, { rank: index + 1 });
        card.className = 'card result-card result-card-compact';
        card.innerHTML = `
          <div class="best-card-top">
            <span class="rank-pill">${escapeHtml(rankText)}</span>
            <span class="match-percent">${escapeHtml(matchText)}</span>
          </div>

          <div class="crop-header">
            <span class="crop-swatch" style="background-color: ${crop.colour};" aria-hidden="true"></span>
            <h4 class="crop-name">${escapeHtml(cropInfo.name)}</h4>
          </div>

          <div
            class="match-bar-track"
            role="progressbar"
            aria-valuenow="${score}"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="${escapeHtml(cropInfo.name)} ${escapeHtml(matchText)}"
          >
            <div class="match-bar-fill" style="width: ${score}%;"></div>
          </div>

          <div class="crop-meta">
            <span><strong>${escapeHtml(t.label_duration)}</strong> ${escapeHtml(cropInfo.duration)} · <strong>${escapeHtml(t.water_req_label || 'Water:')}</strong> ${escapeHtml(waterLabel)}</span>
            <span><strong>${escapeHtml(t.label_harvest_month)}</strong> ${escapeHtml(harvestMonthLabel)}</span>
          </div>

          <p class="crop-reason">${escapeHtml(item.reason)}</p>

          <div class="result-footer-row">
            <button type="button" class="btn btn-outline-dark btn-compact crop-guide-btn" data-crop-detail="${crop.id}">
              ${escapeHtml(t.btn_view_growing_guide || t.btn_view_crop_guide || 'View Growing Guide')}
            </button>
            ${
              showListenBtn
                ? `<button type="button" class="listen-btn${isSpeaking ? ' is-speaking' : ''}" data-speech-key="crop:${crop.id}" data-crop-listen="${crop.id}" aria-pressed="${String(isSpeaking)}" aria-label="${escapeHtml(t.btn_listen)}: ${escapeHtml(cropInfo.name)}">
                     <span aria-hidden="true">🔊</span>
                     <span class="listen-btn-label">${escapeHtml(isSpeaking ? t.btn_listening : t.btn_listen)}</span>
                   </button>
                   <button type="button" class="btn btn-outline-dark btn-compact voice-stop-btn" data-stop-for="crop:${crop.id}"${isSpeaking ? '' : ' hidden'}>
                     ${escapeHtml(t.btn_stop_audio || 'Stop Audio')}
                   </button>`
                : ''
            }
          </div>
        `;
      }

      const guideBtn = card.querySelector('.crop-guide-btn');
      if (guideBtn) {
        guideBtn.addEventListener('click', () => {
          navigateTo('/crop-guide', { cropId: crop.id });
        });
      }

      const listenBtn = card.querySelector('.listen-btn');
      if (listenBtn) {
        listenBtn.addEventListener('click', () => {
          speakSection(`crop:${crop.id}`, card);
        });
      }

      const stopBtn = card.querySelector('.voice-stop-btn');
      if (stopBtn) {
        stopBtn.addEventListener('click', () => {
          stopSpeech();
        });
      }

      return card;
    };

    grid.appendChild(renderCropCard(bestItem, 0));

    if (recommendations.length > 1) {
      const secTitle = document.createElement('h4');
      secTitle.className = 'subsection-title';
      secTitle.textContent = t.other_suitable_heading || 'Other Good Options (#2 & #3)';
      grid.appendChild(secTitle);

      const secGrid = document.createElement('div');
      secGrid.className = 'results-secondary-grid';
      recommendations.slice(1).forEach((item, idx) => {
        secGrid.appendChild(renderCropCard(item, idx + 1));
      });
      grid.appendChild(secGrid);
    }
  }

  if (excludedNote) {
    const excluded = appState.excludedRecommendations || [];
    if (excluded.length > 0) {
      const names = excluded
        .map((ex) => {
          const ci = (t.crops && t.crops[ex.crop.id]) || {};
          const cname = ci.name || (ex.crop.names && ex.crop.names[appState.lang]) || ex.crop.id;
          return `${cname} (${ex.score}%)`;
        })
        .join(', ');
      excludedNote.textContent = formatTemplate(t.excluded_note_tpl, {
        count: excluded.length,
        crops: names
      });
      excludedNote.hidden = false;
    } else {
      excludedNote.hidden = true;
    }
  }
}

function renderCropChips() {
  const container = document.getElementById('crop-chips');
  const t = getLangPack();
  if (!container || !t) return;

  container.innerHTML = '';

  CROPS.forEach((crop) => {
    const cropInfo = (t.crops && t.crops[crop.id]) || {
      name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id
    };
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'crop-chip crop-chip-btn';
    chip.setAttribute('role', 'listitem');
    chip.setAttribute('data-crop-detail', crop.id);
    chip.innerHTML = `
      <span class="chip-dot" style="background-color: ${crop.colour};" aria-hidden="true"></span>
      <span>${escapeHtml(cropInfo.name)}</span>
    `;
    chip.addEventListener('click', () => {
      navigateTo('/crop-guide', { cropId: crop.id });
    });
    container.appendChild(chip);
  });
}

function resolveDefaultGuideCropId() {
  if (activeCropDetailId && CROPS.some((c) => c.id === activeCropDetailId)) {
    return activeCropDetailId;
  }
  if (appState.stage2.cropId && CROPS.some((c) => c.id === appState.stage2.cropId)) {
    return appState.stage2.cropId;
  }
  const top = appState.recommendations && appState.recommendations[0];
  if (top && top.crop) return top.crop.id;
  return (CROPS[0] && CROPS[0].id) || 'ragi';
}

function populateGuideCropSelect(t, selectedId) {
  const sel = document.getElementById('guide-crop-select');
  if (!sel || !CROPS.length) return;
  sel.innerHTML = '';
  CROPS.forEach((crop) => {
    const opt = document.createElement('option');
    opt.value = crop.id;
    opt.textContent =
      (t && t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
      (crop.names && crop.names[appState.lang]) ||
      (crop.names && crop.names.en) ||
      crop.id;
    sel.appendChild(opt);
  });
  if (selectedId && CROPS.some((c) => c.id === selectedId)) {
    sel.value = selectedId;
  }
}

function renderCropGuidePage(cropIdParam = null) {
  const t = getLangPack();
  if (!t || !CROPS.length) return;

  const targetId = cropIdParam && CROPS.some((c) => c.id === cropIdParam)
    ? cropIdParam
    : resolveDefaultGuideCropId();
  const crop = CROPS.find((c) => c.id === targetId) || CROPS[0];
  if (!crop) return;

  activeCropDetailId = crop.id;
  populateGuideCropSelect(t, crop.id);

  if (activeDetailChart) {
    try {
      activeDetailChart.destroy();
    } catch (_) {}
    activeDetailChart = null;
  }

  const swatchEl = document.getElementById('guide-crop-swatch');
  const titleEl = document.getElementById('guide-crop-title');
  const subtitleEl = document.getElementById('guide-crop-subtitle');
  const bodyEl = document.getElementById('crop-guide-body');
  const listenBtn = document.getElementById('guide-listen-btn');

  renderCropDetailContent({
    crop,
    t,
    swatchEl,
    titleEl,
    subtitleEl,
    bodyEl,
    listenBtn,
    chartCanvasId: 'crop-guide-chart',
    profitBoxId: 'crop-guide-profit-box'
  });
}

function openCropDetailDialog(cropId) {
  const dialog = document.getElementById('crop-detail-dialog');
  const t = getLangPack();
  const crop = CROPS.find((c) => c.id === cropId);
  if (!dialog || !t || !crop) return;

  if (activeDetailChart) {
    try {
      activeDetailChart.destroy();
    } catch (_) {}
    activeDetailChart = null;
  }

  activeCropDetailId = cropId;
  renderCropDetailContent({
    crop,
    t,
    swatchEl: document.getElementById('crop-detail-swatch'),
    titleEl: document.getElementById('crop-detail-title'),
    subtitleEl: document.getElementById('crop-detail-subtitle'),
    bodyEl: document.getElementById('crop-detail-body'),
    listenBtn: document.getElementById('crop-detail-listen-btn'),
    chartCanvasId: 'crop-detail-chart',
    profitBoxId: 'crop-detail-profit-box'
  });

  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function renderCropDetailContent({
  crop,
  t,
  swatchEl,
  titleEl,
  subtitleEl,
  bodyEl,
  listenBtn,
  chartCanvasId,
  profitBoxId
}) {

  const cropInfo = (t.crops && t.crops[crop.id]) || {
    name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id,
    duration: crop.duration,
    tip: ''
  };
  const waterLabel = (t.water_levels && t.water_levels[crop.waterNeed]) || String(crop.waterNeed);
  const rainText = `${crop.rainfallRange.min}–${crop.rainfallRange.max} ${t.unit_mm || 'mm'}`;

  if (swatchEl) swatchEl.style.backgroundColor = crop.colour;
  if (titleEl) titleEl.textContent = cropInfo.name;
  if (subtitleEl) {
    subtitleEl.textContent = formatTemplate(t.detail_subtitle_tpl, {
      duration: cropInfo.duration,
      water: waterLabel,
      rain: rainText
    });
  }

  const scoredRaw = scoreCrop(crop, {
    soil: appState.soil,
    season: appState.season,
    rainfall: appState.rainfall,
    water: appState.water
  });
  const intel = evaluateCropIntelligence(scoredRaw);
  const soilCompat =
    intel.soilCompat || assessCropSoilCompatibility(crop.id, appState.soilHealthCard, appState.soil);
  const conf = intel.confidenceInfo || {};
  const { histSummary, harvestEstimate, riskInfo, backtestInfo, assumption, profit } = intel;

  const suitableSoilsText = crop.suitableSoils
    .map((s) => (t.soils && t.soils[s]) || s)
    .join(', ');
  const suitableSeasonsText = crop.seasons
    .map((se) => (t.seasons && t.seasons[se]) || se)
    .join(' / ');
  const harvestMonthLabel = intel.harvestInfo
    ? formatHarvestMonthLabel(intel.harvestInfo.harvestYear, intel.harvestInfo.harvestMonth, appState.lang)
    : '—';

  const calendarStages =
    (CALENDAR_DATA && CALENDAR_DATA.crops && CALENDAR_DATA.crops[crop.id]) ||
    (CALENDAR_DATA && CALENDAR_DATA.defaultStages) ||
    [];
  const calendarHtml = calendarStages.length
    ? `<div class="crop-stage-list">${calendarStages
        .map(
          (st) => `
          <div class="crop-stage-row">
            <span>${escapeHtml(st.title)}</span>
            <span class="crop-stage-days">${escapeHtml(
              formatTemplate(t.detail_stage_day_tpl, { start: st.startDay, end: st.endDay })
            )}</span>
          </div>`
        )
        .join('')}</div>`
    : `<p class="field-hint">${escapeHtml(t.detail_calendar_disclaimer || '')}</p>`;

  const irrigCrop = IRRIGATION_DATA && IRRIGATION_DATA.crops && IRRIGATION_DATA.crops[crop.id];
  let irrigationHtml = `<p class="field-hint">${escapeHtml(
    formatTemplate(t.detail_irrigation_generic, { water: waterLabel })
  )}</p>`;
  if (irrigCrop) {
    const dripLine = irrigCrop.dripSuitable ? t.detail_irrigation_drip_yes : t.detail_irrigation_drip_no;
    const stageRows = Object.entries(irrigCrop.stages || {})
      .map(([k, desc]) => {
        const sLabel = (t.detail_irrigation_stages && t.detail_irrigation_stages[k]) || k;
        return `<span><strong>${escapeHtml(sLabel)}:</strong> ${escapeHtml(desc)}</span>`;
      })
      .join('');
    const practices = (irrigCrop.waterSavingPractices || []).join(' · ');
    irrigationHtml = `
      <div class="intel-kv-list">
        <span><strong>${escapeHtml(dripLine)}</strong></span>
        ${stageRows}
        ${practices ? `<span><strong>${escapeHtml(t.detail_irrigation_practices_label)}</strong> ${escapeHtml(practices)}</span>` : ''}
      </div>
    `;
  }

  const mspInfo = crop.mspINR;
  const mspText =
    mspInfo && mspInfo.value
      ? `${formatINR(mspInfo.value)}/qtl (${mspInfo.year})`
      : t.msp_none_crop;
  const latestRec = intel.dailyRecords && intel.dailyRecords[0];

  const minChartMonths =
    (MARKET_CONFIG.forecastMethod && MARKET_CONFIG.forecastMethod.minHistoryMonthsForChart) || 3;
  const showChart =
    typeof window !== 'undefined' &&
    typeof window.Chart === 'function' &&
    histSummary &&
    histSummary.hasData &&
    histSummary.months.length >= minChartMonths;

  let riskBadgeText = t.risk_insufficient;
  let riskBadgeClass = 'is-insufficient';
  if (riskInfo && riskInfo.level === 'low') {
    riskBadgeText = formatTemplate(t.risk_low, { cv: riskInfo.cvPercent });
    riskBadgeClass = 'is-low';
  } else if (riskInfo && riskInfo.level === 'medium') {
    riskBadgeText = formatTemplate(t.risk_medium, { cv: riskInfo.cvPercent });
    riskBadgeClass = 'is-medium';
  } else if (riskInfo && riskInfo.level === 'high') {
    riskBadgeText = formatTemplate(t.risk_high, { cv: riskInfo.cvPercent });
    riskBadgeClass = 'is-high';
  }

  const backtestText =
    backtestInfo && backtestInfo.available
      ? formatTemplate(t.backtest_result_tpl, {
          err: backtestInfo.meanAbsErrorPct,
          years: backtestInfo.testedYears
        })
      : t.backtest_insufficient;

  let estimateHTML = `<p class="field-hint">${escapeHtml(t.estimate_insufficient)}</p>`;
  if (harvestEstimate && harvestEstimate.available) {
    const methodTextKey =
      harvestEstimate.methodKey === 'method_harvest_yoy'
        ? 'estimate_method_yoy'
        : harvestEstimate.methodKey === 'method_harvest_recent'
        ? 'estimate_method_recent'
        : 'estimate_method_mean';
    estimateHTML = `
      <div><strong>${escapeHtml(t.label_harvest_estimate)}</strong></div>
      <div class="intel-price-big">${escapeHtml(
        formatTemplate(t.estimate_range_tpl, {
          low: formatINR(harvestEstimate.low),
          expected: formatINR(harvestEstimate.expected),
          high: formatINR(harvestEstimate.high)
        })
      )}</div>
      <div class="field-hint">${escapeHtml(
        formatTemplate(t[methodTextKey], { period: harvestEstimate.periodLabel })
      )}</div>
    `;
  }

  const assumptionBadge =
    assumption.isYieldEdited || assumption.isCostEdited
      ? `<span class="status-tag is-verified">${escapeHtml(t.badge_farmer_edited)}</span>`
      : `<span class="status-tag is-unverified">${escapeHtml(t.badge_unverified_assumption)}</span>`;

  const phStatusMsg =
    (t.detail_ph_status && t.detail_ph_status[soilCompat.phStatus]) || soilCompat.phStatus;
  const risksList = conf.risks || [];
  const risksHtml =
    risksList.length > 0
      ? `<ul class="crop-risk-list">${risksList
          .map((r) => `<li>${escapeHtml(formatRiskLine(r, t))}</li>`)
          .join('')}</ul>`
      : `<p class="crop-risk-ok">${escapeHtml(t.risk_none_major || '')}</p>`;

  const missingNames = (conf.missingInfo || [])
    .map((code) => (t.missing_items && t.missing_items[code]) || code)
    .join(' · ');
  const confLevelKey = conf.confidenceLevel || 'basic';
  const confLevelText =
    (t.confidence_levels && t.confidence_levels[confLevelKey]) || confLevelKey;

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="crop-detail-grid">
        <section class="crop-detail-section">
          <h4>${escapeHtml(t.detail_overview_heading)}</h4>
          <div class="intel-kv-list">
            <span><strong>${escapeHtml(t.detail_soils_label)}</strong> ${escapeHtml(suitableSoilsText)}</span>
            <span><strong>${escapeHtml(t.detail_seasons_label)}</strong> ${escapeHtml(suitableSeasonsText)}</span>
            <span><strong>${escapeHtml(t.detail_rainfall_label)}</strong> ${escapeHtml(rainText)}</span>
            <span><strong>${escapeHtml(t.detail_water_label)}</strong> ${escapeHtml(waterLabel)}</span>
            <span><strong>${escapeHtml(t.label_tip)}</strong> ${escapeHtml(cropInfo.tip)}</span>
          </div>
        </section>

        <section class="crop-detail-section">
          <h4>${escapeHtml(t.detail_suitability_heading)} — ${scoredRaw.score}%</h4>
          <p class="score-breakdown-line">${escapeHtml(
            formatTemplate(t.breakdown_tpl, {
              soil: scoredRaw.breakdown.soilScore,
              season: scoredRaw.breakdown.seasonScore,
              rain: scoredRaw.breakdown.rainfallScore,
              water: scoredRaw.breakdown.waterScore
            })
          )}</p>
          <p class="crop-reason">${escapeHtml(scoredRaw.reason)}</p>
          <span><strong>${escapeHtml(t.label_harvest_month)}</strong> ${escapeHtml(harvestMonthLabel)}</span>
          <p class="field-hint">${escapeHtml(t.suitability_vs_yield_note || '')}</p>
        </section>

        <section class="crop-detail-section">
          <h4>${escapeHtml(t.detail_soil_compat_heading)}</h4>
          <div class="intel-kv-list">
            <span><strong>${escapeHtml(t.detail_ph_preferred)}</strong> ${escapeHtml(soilCompat.preferredPhRange)}</span>
            ${soilCompat.phVal !== null ? `<span><strong>${escapeHtml(t.detail_ph_your_val)}</strong> ${escapeHtml(String(soilCompat.phVal))}</span>` : ''}
            <span>${escapeHtml(phStatusMsg)}</span>
            ${soilCompat.nitrogenFixer ? `<span class="field-hint">${escapeHtml(t.detail_n_fixer_note)}</span>` : ''}
          </div>
        </section>

        <section class="crop-detail-section">
          <h4>${escapeHtml(t.detail_market_heading)}</h4>
          <div class="intel-kv-list">
            <span><strong>${escapeHtml(t.label_verified_msp)}</strong> ${escapeHtml(mspText)}</span>
            ${
              latestRec
                ? `<span><strong>${escapeHtml(t.label_modal_price)}</strong> ${Number(latestRec.modal_price) > 0 ? `${formatINR(latestRec.modal_price)}/qtl` : '—'}</span>
                   <span><strong>${escapeHtml(t.label_price_range)}</strong> ${Number(latestRec.min_price) > 0 ? formatINR(latestRec.min_price) : '—'} – ${Number(latestRec.max_price) > 0 ? `${formatINR(latestRec.max_price)}/qtl` : '—'}</span>
                   <span><strong>${escapeHtml(t.label_mandi_market)}</strong> ${escapeHtml(latestRec.market || '')}, ${escapeHtml(latestRec.district || '')}</span>
                   <span><strong>${escapeHtml(t.label_report_date)}</strong> ${escapeHtml(latestRec.reporting_date || '')} (${escapeHtml(latestRec.source || 'Agmarknet')})</span>`
                : `<span><strong>${escapeHtml(t.label_modal_price)}</strong> ${escapeHtml(t.status_unavailable)}</span>`
            }
          </div>
        </section>
      </div>

      <section class="crop-detail-section">
        <div class="intel-head">
          <h4>${escapeHtml(t.harvest_history_title)}</h4>
          <span class="risk-badge ${riskBadgeClass}">${escapeHtml(riskBadgeText)}</span>
        </div>
        <div class="intel-kv-list">
          ${
            histSummary && histSummary.hasData
              ? `<span><strong>${escapeHtml(t.label_hist_avg)}</strong> ${formatINR(histSummary.historicalAverage)}/qtl · <strong>${escapeHtml(t.label_coverage)}</strong> ${escapeHtml(histSummary.firstMonthKey)} → ${escapeHtml(histSummary.lastMonthKey)}</span>
                 <span><strong>${escapeHtml(t.label_yoy_change)}</strong> ${histSummary.yoyChangePct !== null ? `${histSummary.yoyChangePct > 0 ? '+' : ''}${histSummary.yoyChangePct}%` : '—'} · <strong>${escapeHtml(t.label_recent_trend)}</strong> ${histSummary.recentTrendPct !== null ? `${histSummary.recentTrendPct > 0 ? '+' : ''}${histSummary.recentTrendPct}%` : '—'}</span>`
              : ''
          }
          ${estimateHTML}
          <span class="field-hint">${riskInfo.yearsCount > 0 ? escapeHtml(formatTemplate(t.risk_explain_tpl, { years: riskInfo.yearsCount })) : ''}</span>
          <span class="field-hint">${escapeHtml(backtestText)}</span>
        </div>
        ${showChart ? `<div class="chart-wrap"><canvas id="${escapeHtml(chartCanvasId)}" aria-label="${escapeHtml(cropInfo.name)} historical price chart"></canvas></div>` : ''}
      </section>

      <section id="${escapeHtml(profitBoxId)}" class="crop-detail-section">
        <div class="intel-head">
          <h4>${escapeHtml(t.profit_section_title)}</h4>
          ${assumptionBadge}
        </div>
        <div class="profit-inputs-grid">
          <div>
            <label class="shc-mini-label">${escapeHtml(t.label_yield_input)}</label>
            <input type="number" step="0.5" min="0" class="form-input detail-profit-input" data-assumption-field="yieldPerAcre" data-crop-id="${crop.id}" value="${assumption.yieldPerAcre}" placeholder="e.g. 16" />
          </div>
          <div>
            <label class="shc-mini-label">${escapeHtml(t.label_cost_input)}</label>
            <input type="number" step="500" min="0" class="form-input detail-profit-input" data-assumption-field="costPerAcreINR" data-crop-id="${crop.id}" value="${assumption.costPerAcreINR}" placeholder="e.g. 22000" />
          </div>
          ${
            harvestEstimate && harvestEstimate.available
              ? ''
              : `<div class="profit-full-col">
                   <label class="shc-mini-label">${escapeHtml(t.label_custom_price_input)}</label>
                   <input type="number" step="50" min="0" class="form-input detail-profit-input" data-assumption-field="customPriceINR" data-crop-id="${crop.id}" value="${assumption.customPriceINR}" placeholder="${mspInfo && mspInfo.value ? mspInfo.value : '3000'}" />
                 </div>`
          }
        </div>
        <div class="profit-figures">
          <div>
            <span class="shc-mini-label">${escapeHtml(t.label_revenue_acre)}</span>
            <strong class="profit-val" data-profit-rev>${profit && profit.complete ? formatINR(profit.revenuePerAcre) : '—'}</strong>
          </div>
          <div>
            <span class="shc-mini-label">${escapeHtml(t.label_profit_acre)}</span>
            <strong class="profit-val" data-profit-acre>${profit && profit.complete ? formatINR(profit.profitPerAcre) : '—'}</strong>
          </div>
          <div class="profit-total-box">
            <span class="shc-mini-label">${escapeHtml(formatTemplate(t.label_total_profit, { acres: formatIndianNumber(appState.landSize) }))}</span>
            <strong class="profit-val" data-profit-total>${profit && profit.complete ? formatINR(profit.totalProfit) : '—'}</strong>
          </div>
        </div>
        <p class="field-hint" data-profit-msg ${profit && profit.complete ? 'hidden' : ''}>${escapeHtml(t.profit_incomplete)}</p>
        <p class="field-hint">${escapeHtml(t.profit_disclaimer)}</p>
      </section>

      <section class="crop-detail-section">
        <h4>${escapeHtml(t.detail_calendar_heading)}</h4>
        ${calendarHtml}
        <p class="field-hint">${escapeHtml(t.detail_calendar_disclaimer)}</p>
      </section>

      <section class="crop-detail-section">
        <h4>${escapeHtml(t.detail_irrigation_heading)}</h4>
        ${irrigationHtml}
      </section>

      <section class="crop-detail-section">
        <h4>${escapeHtml(t.detail_risks_missing_heading)}</h4>
        ${risksHtml}
        <p class="crop-confidence-line">
          <strong>${escapeHtml(t.confidence_label || 'Data Confidence')}:</strong> ${escapeHtml(confLevelText)}
          ${missingNames ? ` · <strong>${escapeHtml(t.missing_info_label)}</strong> ${escapeHtml(missingNames)}` : ''}
        </p>
      </section>
    `;

    if (showChart) {
      const canvasEl = document.getElementById(chartCanvasId);
      if (canvasEl) {
        renderPriceChart(canvasEl, intel, t);
        activeDetailChart = chartInstances.get(crop.id) || null;
      }
    }

    const profitBox = document.getElementById(profitBoxId);
    bodyEl.querySelectorAll('.detail-profit-input').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const cid = e.target.dataset.cropId;
        const field = e.target.dataset.assumptionField;
        if (!appState.cropAssumptions[cid]) appState.cropAssumptions[cid] = {};
        appState.cropAssumptions[cid][field] = e.target.value;
        saveCropAssumptions();
        const refreshed = evaluateCropIntelligence(scoredRaw);
        if (profitBox) updateProfitFiguresInDOM(profitBox, refreshed, t);
      });
      inp.addEventListener('change', () => {
        runRecommendation(false, true);
      });
    });
  }

  if (listenBtn) {
    listenBtn.hidden = !canListenForLanguage();
    const speechKey =
      (listenBtn.getAttribute && listenBtn.getAttribute('data-speech-key')) ||
      (listenBtn.id === 'crop-detail-listen-btn' ? 'section:crop-detail' : 'section:guide');
    listenBtn.onclick = () => {
      speakSection(speechKey, listenBtn);
    };
  }
}

function closeCropDetailDialog() {
  const dialog = document.getElementById('crop-detail-dialog');
  activeCropDetailId = null;
  if (activeDetailChart) {
    try {
      activeDetailChart.destroy();
    } catch (_) {}
    activeDetailChart = null;
  }
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
}

function applyLanguage(lang) {
  const map = getTranslationsMap();
  const safeLang = map[lang] ? lang : 'en';
  const t = map[safeLang];
  if (!t) return;

  appState.lang = safeLang;
  saveLanguage(safeLang);
  saveFarmerProfile();
  stopSpeech();
  hideVoiceAlert();

  document.documentElement.lang = safeLang;
  if (t.meta && t.meta.pageTitle) {
    document.title = t.meta.pageTitle;
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const translated = getNestedValue(t, key);
    if (typeof translated === 'string') {
      el.textContent = translated;
    }
  });

  const navToggle = document.getElementById('nav-toggle');
  if (navToggle && t.nav_toggle_aria) {
    navToggle.setAttribute('aria-label', t.nav_toggle_aria);
  }
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    if (t.lang_select_aria) langSelect.setAttribute('aria-label', t.lang_select_aria);
    langSelect.value = safeLang;
  }

  const rainfallOutput = document.getElementById('rainfall-value');
  if (rainfallOutput) {
    rainfallOutput.textContent = `${formatIndianNumber(appState.rainfall)} ${t.unit_mm || 'mm'}`;
  }
  const seasonHint = document.getElementById('season-hint');
  if (seasonHint && t.season_hints && t.season_hints[appState.season]) {
    seasonHint.textContent = t.season_hints[appState.season];
  }

  syncLandSizeUI();
  updateSourceChips();
  renderWeatherUI();
  renderLiveGpsSummaryBanner();
  renderSoilHealthInterpreter();

  if (appState.recommendations.length > 0) {
    appState.recommendations = appState.recommendations.map((item) => ({
      ...item,
      reason: buildLocalizedReason(item.crop, appState, item.metrics, safeLang)
    }));
  }
  renderResults(appState.recommendations);
  renderCropChips();
  populateMandiDistrictSelect();
  renderMandiQuickChips();
  renderMandiDashboard();
  populateLocationDropdowns();
  updateDashboardSummary();
  syncAuthUI();
  syncAllPasswordToggleLabels();
  syncChatbotUI();
  renderStage2();
  renderStage3();
  renderStage4();

  if (currentPageKey === 'crop-guide') {
    renderCropGuidePage(activeCropDetailId);
  }
  if (activeCropDetailId) {
    const dlg = document.getElementById('crop-detail-dialog');
    if (dlg && dlg.open) openCropDetailDialog(activeCropDetailId);
  }
  syncAllSectionListenVisibility();
  syncStopAudioButtons(false);
}

function runRecommendation(scrollToResults = false, skipMarketFetch = false, forceRefreshMarket = false) {
  const input = {
    soil: appState.soil,
    season: appState.season,
    rainfall: appState.rainfall,
    water: appState.water
  };

  const allScored = CROPS.map((crop) => scoreCrop(crop, input));
  const minScore =
    (MARKET_CONFIG.suitabilityThreshold && MARKET_CONFIG.suitabilityThreshold.minSuitableScore) || 55;
  const maxTop =
    (MARKET_CONFIG.suitabilityThreshold && MARKET_CONFIG.suitabilityThreshold.maxDisplayedTopCrops) || 3;

  const { suitable, excluded } = filterSuitableCrops(allScored, minScore);
  const evaluated = suitable.map((item) => evaluateCropIntelligence(item));
  const ranked = rankSuitableCrops(evaluated);
  const topSuitable = ranked.slice(0, maxTop);

  appState.recommendations = topSuitable;
  appState.excludedRecommendations = excluded;

  renderSoilHealthInterpreter();
  renderResults(topSuitable);
  renderCropChips();
  updateDashboardSummary();
  renderStage2();
  renderStage3();
  renderStage4();

  if (!skipMarketFetch && suitable.length > 0) {
    fetchMarketIntelForCrops(
      suitable.map((item) => item.crop.id),
      forceRefreshMarket
    );
  }

  if (scrollToResults) {
    const resultsSection = document.getElementById('results');
    if (resultsSection) {
      resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

/* ==========================================================================
   9. OFFLINE SERVICE WORKER & APP INITIALIZATION
   ========================================================================== */
function initOfflineSupport() {
  const banner = document.getElementById('offline-banner');
  const syncOnlineState = () => {
    if (banner) banner.hidden = navigator.onLine;
  };
  window.addEventListener('online', syncOnlineState);
  window.addEventListener('offline', syncOnlineState);
  syncOnlineState();

  if ('serviceWorker' in navigator && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    const swScriptUrl = resolveAppUrl('sw.js');
    const swScope = getAppBasePath();
    navigator.serviceWorker
      .register(swScriptUrl, { scope: swScope, updateViaCache: 'none' })
      .then((reg) => {
        if (reg && typeof reg.update === 'function') {
          reg.update().catch(() => {});
        }
        if (typeof navigator.serviceWorker.getRegistrations === 'function') {
          navigator.serviceWorker
            .getRegistrations()
            .then((regs) => {
              regs.forEach((other) => {
                try {
                  const activeUrl = (other.active && other.active.scriptURL) || '';
                  const otherScopePath = new URL(other.scope).pathname;
                  if (other !== reg && activeUrl.startsWith(APP_BASE_URL.href) && otherScopePath.startsWith(swScope)) {
                    other.unregister().catch(() => {});
                  }
                } catch (_) {}
              });
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }
}

function initLanguageSwitcher() {
  const langSelect = document.getElementById('lang-select');
  const map = getTranslationsMap();
  if (!langSelect) return;

  langSelect.innerHTML = '';
  Object.keys(map).forEach((code) => {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = (map[code].meta && map[code].meta.nativeName) || code.toUpperCase();
    langSelect.appendChild(opt);
  });

  langSelect.addEventListener('change', (e) => {
    applyLanguage(e.target.value);
  });
}

function syncFormControlsFromState() {
  const soilSelect = document.getElementById('soil-select');
  if (soilSelect) soilSelect.value = appState.soil;

  const irrigationSelect = document.getElementById('irrigation-select');
  if (irrigationSelect) irrigationSelect.value = appState.irrigationMethod || '';

  document.querySelectorAll('[data-season]').forEach((btn) => {
    const active = btn.dataset.season === appState.season;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const rainfallSlider = document.getElementById('rainfall-slider');
  if (rainfallSlider) rainfallSlider.value = String(appState.rainfall);

  document.querySelectorAll('[data-water]').forEach((btn) => {
    const active = Number(btn.dataset.water) === appState.water;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const sowingInput = document.getElementById('sowing-date-input');
  if (sowingInput) sowingInput.value = appState.sowingDate;

  const s4Qty = document.getElementById('stage4-qty-qtl');
  const s4Price = document.getElementById('stage4-price-qtl');
  const s4Transport = document.getElementById('stage4-transport-inr');
  const s4Fees = document.getElementById('stage4-fees-inr');
  const s4Storage = document.getElementById('stage4-storage-inr');
  const s4Cat = document.getElementById('stage4-category-select');
  if (s4Qty) s4Qty.value = String(appState.stage4.qtyQtl ?? 20);
  if (s4Price) s4Price.value = appState.stage4.priceQtl !== undefined ? String(appState.stage4.priceQtl) : '';
  if (s4Transport) s4Transport.value = String(appState.stage4.transportINR ?? 0);
  if (s4Fees) s4Fees.value = String(appState.stage4.feesINR ?? 0);
  if (s4Storage) s4Storage.value = String(appState.stage4.storageINR ?? 0);
  if (s4Cat) s4Cat.value = appState.stage4.farmerCategory || 'small';

  const shc = appState.soilHealthCard || {};
  const shcN = document.getElementById('shc-n');
  const shcP = document.getElementById('shc-p');
  const shcK = document.getElementById('shc-k');
  const shcPh = document.getElementById('shc-ph');
  const shcOc = document.getElementById('shc-oc');
  if (shcN) shcN.value = shc.n ?? '';
  if (shcP) shcP.value = shc.p ?? '';
  if (shcK) shcK.value = shc.k ?? '';
  if (shcPh) shcPh.value = shc.ph ?? '';
  if (shcOc) shcOc.value = shc.oc ?? '';
}

/* ==========================================================================
   9B-1. DEDICATED SPA PAGE ROUTER (HASH FOR GITHUB PAGES + HISTORY API)
   ========================================================================== */
const PAGE_ROUTES = {
  '/': 'home',
  '/find-crop': 'find-crop',
  '/crop-guide': 'crop-guide',
  '/before-cultivation': 'before-cultivation',
  '/calendar': 'calendar',
  '/during-cultivation': 'during-cultivation',
  '/before-harvest': 'before-harvest',
  '/after-harvest': 'after-harvest',
  '/location-weather': 'location-weather',
  '/market': 'market',
  '/chatbot': 'chatbot',
  '/farm': 'farm',
  '/account': 'account'
};

const ROUTE_BY_PAGE = Object.fromEntries(
  Object.entries(PAGE_ROUTES).map(([route, page]) => [page, route])
);

function stripBasePrefix(rawPath) {
  let pathOnly = String(rawPath || '/').split('?')[0].split('#')[0];
  const basePrefix = getAppBasePath().replace(/\/+$/, '');
  if (basePrefix && pathOnly.startsWith(basePrefix)) {
    pathOnly = pathOnly.slice(basePrefix.length) || '/';
  }
  if (pathOnly === '/index.html' || pathOnly === 'index.html') {
    return '/';
  }
  return pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
}

function normalizeRoutePath(pathname) {
  const pathOnly = stripBasePrefix(pathname);
  const cleaned = pathOnly.replace(/\/+$/, '') || '/';
  return PAGE_ROUTES[cleaned] ? cleaned : '/';
}

function getRoutePage(pathname) {
  return PAGE_ROUTES[normalizeRoutePath(pathname)] || 'home';
}

function shouldUseHashRouting() {
  if (typeof window === 'undefined' || !window.location) return false;
  if (appState.isStaticHost || isGitHubPagesHost()) return true;
  if (getAppBasePath() !== '/') return true;
  if (String(window.location.hash || '').startsWith('#/')) return true;
  return false;
}

function parseLocationRoute() {
  if (typeof window === 'undefined' || !window.location) {
    return { pathname: '/', search: '' };
  }
  const rawHash = String(window.location.hash || '');
  if (rawHash.startsWith('#/')) {
    const hashBody = rawHash.slice(1);
    const qIdx = hashBody.indexOf('?');
    const hashPath = qIdx >= 0 ? hashBody.slice(0, qIdx) : hashBody;
    const hashSearch = qIdx >= 0 ? hashBody.slice(qIdx) : '';
    return {
      pathname: normalizeRoutePath(hashPath),
      search: hashSearch
    };
  }
  return {
    pathname: normalizeRoutePath(window.location.pathname || '/'),
    search: window.location.search || ''
  };
}

function getQueryCropId(searchStr) {
  try {
    const resolvedSearch =
      searchStr !== undefined ? searchStr : parseLocationRoute().search;
    const sp = new URLSearchParams(resolvedSearch || '');
    const c = sp.get('crop');
    return c && CROPS.some((x) => x.id === c) ? c : null;
  } catch (_) {
    return null;
  }
}

function renderRouteView(pageKey, routeOptions = {}) {
  const safePage = ROUTE_BY_PAGE[pageKey] ? pageKey : 'home';
  const prevPageKey = currentPageKey;
  currentPageKey = safePage;
  if (prevPageKey !== safePage) {
    stopSpeech();
    stopChatVoiceRecognition();
  }
  if (safePage !== 'market') {
    clearMandiAutoRetry();
  }
  if (safePage === 'account') {
    setChangePasswordOpen(false);
  }

  document.querySelectorAll('.app-page[data-page]').forEach((sec) => {
    const isMatch = sec.getAttribute('data-page') === safePage;
    sec.hidden = !isMatch;
  });

  const subBar = document.getElementById('subpage-nav-bar');
  if (subBar) {
    subBar.hidden = safePage === 'home';
  }

  const targetRoute = ROUTE_BY_PAGE[safePage] || '/';
  document.querySelectorAll('a[data-route]').forEach((link) => {
    const routeAttr = normalizeRoutePath(link.getAttribute('data-route'));
    const active = routeAttr === targetRoute;
    if (link.classList.contains('nav-link') || link.classList.contains('subpage-tab')) {
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  });

  const navToggle = document.getElementById('nav-toggle');
  const navMenu = document.getElementById('nav-menu');
  if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
  if (navMenu) navMenu.classList.remove('is-open');

  if (safePage === 'crop-guide') {
    const targetCrop = routeOptions.cropId || getQueryCropId() || activeCropDetailId;
    renderCropGuidePage(targetCrop);
  } else if (safePage === 'chatbot') {
    syncChatbotUI();
    if (!appState.chat.statusLoaded) {
      loadChatStatus();
    }
  } else if (safePage === 'location-weather') {
    populateLocationDropdowns();
    renderWeatherUI();
  } else if (safePage === 'calendar' || safePage === 'during-cultivation') {
    renderStage2();
  } else if (safePage === 'find-crop' || safePage === 'before-cultivation') {
    if (
      Object.keys(appState.marketDataByCrop).length === 0 &&
      appState.recommendations &&
      appState.recommendations.length > 0
    ) {
      fetchMarketIntelForCrops(appState.recommendations.map((item) => item.crop.id));
    }
  } else if (safePage === 'before-harvest') {
    renderStage3();
  } else if (safePage === 'after-harvest') {
    renderStage4();
  } else if (safePage === 'market') {
    if (!appState.mandiBoard.lastCheckedAt && !appState.mandiBoard.loading) {
      loadMandiDashboard({ compareNearby: false });
    } else {
      renderMandiDashboard();
    }
  } else if (safePage === 'account') {
    syncAuthUI();
  }
}

function navigateTo(pathname, options = {}) {
  const { replace = false, skipScroll = false, cropId = null } = options;
  const normalized = normalizeRoutePath(pathname);
  const pageKey = getRoutePage(normalized);
  const targetUrl =
    normalized === '/crop-guide' && cropId ? `${normalized}?crop=${encodeURIComponent(cropId)}` : normalized;

  if (typeof window !== 'undefined' && window.history) {
    if (shouldUseHashRouting()) {
      const targetHash = `#${targetUrl}`;
      const currRoute = parseLocationRoute();
      const currFull = `${currRoute.pathname}${currRoute.search || ''}`;
      if (window.location.hash !== targetHash || currFull !== targetUrl) {
        const fn = replace ? 'replaceState' : 'pushState';
        window.history[fn]({ pageKey, cropId }, '', targetHash);
      }
    } else {
      const currFull = `${normalizeRoutePath(window.location.pathname)}${window.location.search || ''}`;
      if (currFull !== targetUrl) {
        const fn = replace ? 'replaceState' : 'pushState';
        window.history[fn]({ pageKey, cropId }, '', targetUrl);
      }
    }
  }

  const wasOnAccount = currentPageKey === 'account';
  if (pageKey === 'account' && !wasOnAccount && typeof authSubviewResetFn === 'function') {
    authSubviewResetFn();
  }

  renderRouteView(pageKey, { cropId });
  if (!skipScroll && typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function initRouter() {
  document.addEventListener('click', (e) => {
    const link = e.target && e.target.closest ? e.target.closest('a[data-route]') : null;
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    const route = link.getAttribute('data-route') || link.getAttribute('href') || '/';
    navigateTo(route);
  });

  if (typeof window !== 'undefined') {
    const handleLocationSync = (event) => {
      const st = event && event.state ? event.state : {};
      const parsed = parseLocationRoute();
      const pageKey = getRoutePage(parsed.pathname);
      const cropId = st.cropId || getQueryCropId(parsed.search);
      renderRouteView(pageKey, { cropId });
    };
    window.addEventListener('popstate', handleLocationSync);
    window.addEventListener('hashchange', handleLocationSync);
  }
}

/* ==========================================================================
   9B-2. FARMER AUTHENTICATION & SQLITE PROFILE SYNC
   ========================================================================== */
function applyAuthenticatedFarmerProfile(farmer) {
  if (!farmer) return;
  appState.authFarmer = farmer;
  if (farmer.state && DISTRICTS_BY_STATE[farmer.state]) appState.state = farmer.state;
  if (farmer.district) appState.district = farmer.district;
  if (farmer.taluk !== undefined) appState.taluk = farmer.taluk || '';
  if (farmer.village !== undefined) appState.village = farmer.village || '';
  if (
    farmer.lat !== null &&
    farmer.lat !== undefined &&
    farmer.lon !== null &&
    farmer.lon !== undefined &&
    Number.isFinite(Number(farmer.lat)) &&
    Number.isFinite(Number(farmer.lon))
  ) {
    const labelParts = [farmer.village, farmer.district].filter(Boolean);
    appState.customLocation = {
      label:
        Array.from(new Set(labelParts)).join(', ') ||
        `${Number(farmer.lat).toFixed(3)}°N, ${Number(farmer.lon).toFixed(3)}°E`,
      lat: Number(farmer.lat),
      lon: Number(farmer.lon),
      source: farmer.locationSource || 'saved_profile'
    };
  } else {
    appState.customLocation = null;
  }
  if (Number(farmer.landSizeAcres) > 0) appState.landSize = Number(farmer.landSizeAcres);
  const farmerLang = farmer.preferredLang || farmer.preferredLanguage;
  if (farmerLang && getTranslationsMap()[farmerLang]) {
    appState.lang = farmerLang;
  }
  saveFarmerProfile();
}

async function hydrateAuthSession() {
  if (!appState.backendAvailable) {
    appState.authFarmer = null;
    syncAuthUI();
    return;
  }
  try {
    const resp = await apiFetch('/api/auth/me', { cache: 'no-cache' });
    if (resp.ok) {
      const ct = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
      if (ct.toLowerCase().includes('application/json')) {
        const data = await resp.json();
        if (data && data.ok && data.farmer) {
          applyAuthenticatedFarmerProfile(data.farmer);
          syncAuthUI();
          return;
        }
      }
    }
    if (resp.status === 401) {
      setSessionToken('');
      appState.authFarmer = null;
    }
  } catch (_) {}
  syncAuthUI();
}

async function syncProfileToServerIfLoggedIn() {
  if (!appState.backendAvailable || !appState.authFarmer) return false;
  try {
    const activeLoc = resolveActiveLocation();
    const isGpsLoc = String(activeLoc.source || '').startsWith('gps');
    const resp = await apiFetch('/api/farmer/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: appState.authFarmer.name,
        state: appState.state,
        district: appState.district,
        taluk: appState.taluk,
        village: appState.village,
        lat: isGpsLoc ? null : activeLoc.lat,
        lon: isGpsLoc ? null : activeLoc.lon,
        locationSource: isGpsLoc ? '' : activeLoc.source || '',
        landSizeAcres: appState.landSize,
        preferredLang: appState.lang
      })
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.farmer) appState.authFarmer = data.farmer;
      syncAuthUI();
      return true;
    }
  } catch (_) {}
  return false;
}

let currentAuthSubview = 'choice';
let authSubviewResetFn = null;

function setAuthSubview(nextView) {
  const allowed = new Set(['choice', 'login', 'forgot', 'register', 'reg_success']);
  currentAuthSubview = allowed.has(nextView) ? nextView : 'choice';
  const views = {
    choice: document.getElementById('auth-choice-view'),
    login: document.getElementById('auth-login-view'),
    forgot: document.getElementById('auth-forgot-view'),
    register: document.getElementById('auth-register-view'),
    reg_success: document.getElementById('auth-reg-success-view')
  };
  Object.entries(views).forEach(([key, el]) => {
    if (el) el.hidden = key !== currentAuthSubview;
  });
}

function setChangePasswordOpen(isOpen) {
  const panel = document.getElementById('change-pw-panel');
  const toggleBtn = document.getElementById('toggle-change-pw-btn');
  const msgEl = document.getElementById('change-pw-msg');
  const formEl = document.getElementById('change-pw-form');
  const t = getLangPack();
  const nextOpen = Boolean(isOpen);

  if (panel) panel.hidden = !nextOpen;
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', String(nextOpen));
    toggleBtn.textContent = nextOpen
      ? (t && t.auth_hide_change_pw) || 'Hide Password Form'
      : (t && t.auth_toggle_change_pw) || 'Change Password';
  }
  if (!nextOpen) {
    if (msgEl) {
      msgEl.textContent = '';
      msgEl.hidden = true;
    }
    if (formEl) formEl.reset();
    if (panel) resetPasswordVisibility(panel);
  }
}

function syncPasswordToggleButton(btn, inputEl, t = getLangPack()) {
  if (!btn || !inputEl) return;
  const revealed = inputEl.type === 'text';
  const label = revealed
    ? (t && t.auth_hide_password) || 'Hide password'
    : (t && t.auth_show_password) || 'Show password';
  btn.classList.toggle('is-revealed', revealed);
  btn.setAttribute('aria-pressed', String(revealed));
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', label);
}

function syncAllPasswordToggleLabels() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  const t = getLangPack();
  document.querySelectorAll('.password-toggle-btn[data-password-target]').forEach((btn) => {
    const targetId = btn.getAttribute('data-password-target');
    const inputEl = targetId ? document.getElementById(targetId) : null;
    if (inputEl) syncPasswordToggleButton(btn, inputEl, t);
  });
}

function resetPasswordVisibility(rootEl = typeof document !== 'undefined' ? document : null) {
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return;
  const t = getLangPack();
  rootEl.querySelectorAll('.password-toggle-btn[data-password-target]').forEach((btn) => {
    const targetId = btn.getAttribute('data-password-target');
    const inputEl = targetId ? document.getElementById(targetId) : null;
    if (inputEl) {
      if (inputEl.type !== 'password') inputEl.type = 'password';
      syncPasswordToggleButton(btn, inputEl, t);
    }
  });
}

function initPasswordVisibilityToggles() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  document.querySelectorAll('.password-toggle-btn[data-password-target]').forEach((btn) => {
    const targetId = btn.getAttribute('data-password-target');
    const inputEl = targetId ? document.getElementById(targetId) : null;
    if (!inputEl) return;
    syncPasswordToggleButton(btn, inputEl);
    btn.addEventListener('click', () => {
      const selStart = inputEl.selectionStart;
      const selEnd = inputEl.selectionEnd;
      inputEl.type = inputEl.type === 'password' ? 'text' : 'password';
      syncPasswordToggleButton(btn, inputEl);
      try {
        if (typeof selStart === 'number' && typeof selEnd === 'number') {
          inputEl.setSelectionRange(selStart, selEnd);
        }
      } catch (_) {}
    });
  });
}

function syncAuthUI() {
  const t = getLangPack();
  if (!t) return;
  const staticMode = appState.backendChecked && !appState.backendAvailable;
  const farmer = staticMode ? null : appState.authFarmer;

  const navAccount = document.getElementById('nav-account-link');
  if (navAccount) {
    navAccount.textContent = farmer
      ? t.nav_account_profile || 'Account / Profile'
      : t.nav_account || 'Login';
  }

  const greetBar = document.getElementById('home-farmer-greeting');
  const greetText = document.getElementById('home-greeting-text');
  if (greetBar && greetText) {
    greetBar.hidden = true;
  }

  const staticNotice = document.getElementById('auth-static-notice');
  const loggedOutView = document.getElementById('auth-logged-out-view');
  const loggedInView = document.getElementById('auth-logged-in-view');
  if (staticNotice) staticNotice.hidden = !staticMode;
  if (loggedOutView) loggedOutView.hidden = staticMode || Boolean(farmer);
  if (loggedInView) loggedInView.hidden = staticMode || !farmer;

  if (!staticMode && !farmer) {
    setAuthSubview(currentAuthSubview || 'choice');
    setChangePasswordOpen(false);
  }

  if (farmer) {
    const nameEl = document.getElementById('account-farmer-name');
    const identEl = document.getElementById('account-farmer-ident');
    const summaryEl = document.getElementById('account-profile-summary');
    const toggleBtn = document.getElementById('toggle-change-pw-btn');
    const panel = document.getElementById('change-pw-panel');
    if (nameEl) nameEl.textContent = farmer.name || 'Farmer';
    if (identEl) identEl.textContent = farmer.mobileNumber || farmer.email || farmer.identifier || '';
    if (toggleBtn && panel) {
      setChangePasswordOpen(!panel.hidden);
    }
    if (summaryEl) {
      const stateName = (t.states && t.states[farmer.state]) || farmer.state || '';
      const locLine = [farmer.village, farmer.taluk, farmer.district, stateName]
        .filter(Boolean)
        .join(', ');
      const prefCode = farmer.preferredLang || appState.lang;
      const prefMap = getTranslationsMap();
      const prefLabel =
        (prefMap[prefCode] && prefMap[prefCode].meta && prefMap[prefCode].meta.nativeName) ||
        prefCode;
      summaryEl.innerHTML = `
        <span><strong>${escapeHtml(t.auth_label_location || t.label_district)}:</strong> ${escapeHtml(locLine || '—')}</span>
        <span><strong>${escapeHtml(t.label_land_size)}:</strong> ${escapeHtml(formatIndianNumber(farmer.landSizeAcres || appState.landSize))} ${escapeHtml(t.acres_unit || 'acres')}</span>
        <span><strong>${escapeHtml(t.auth_label_language || 'Preferred Language')}:</strong> ${escapeHtml(prefLabel)}</span>
      `;
    }
  }

  const profileSyncBtn = document.getElementById('profile-sync-btn');
  if (profileSyncBtn) profileSyncBtn.hidden = !farmer;

  syncChatbotAuthState();
}

function initAuthHandlers() {
  const choiceSigninBtn = document.getElementById('auth-choice-signin-btn');
  const choiceRegisterBtn = document.getElementById('auth-choice-register-btn');
  const loginBackBtn = document.getElementById('auth-login-back-btn');
  const regBackBtn = document.getElementById('auth-reg-back-btn');
  const forgotBackBtn = document.getElementById('auth-forgot-back-btn');
  const forgotRegisterBtn = document.getElementById('auth-forgot-register-btn');
  const proceedSigninBtn = document.getElementById('auth-proceed-signin-btn');

  const loginForm = document.getElementById('auth-login-form');
  const regForm = document.getElementById('auth-register-form');
  const feedbackEl = document.getElementById('auth-feedback-msg');
  const forgotBtn = document.getElementById('auth-forgot-btn');

  const regIdentInput = document.getElementById('reg-identifier');
  const regSubmitBtn = document.getElementById('register-submit-btn');
  const regStateSel = document.getElementById('reg-state');
  const regDistSel = document.getElementById('reg-district');

  let lastRegisteredIdent = '';

  const showAuthFeedback = (msg, isError = true) => {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg;
    feedbackEl.classList.toggle('is-error', Boolean(msg && isError));
    feedbackEl.hidden = !msg;
  };

  const openSubview = (viewName) => {
    showAuthFeedback('');
    resetPasswordVisibility(document.getElementById('auth-logged-out-view'));
    setAuthSubview(viewName);
  };

  initPasswordVisibilityToggles();

  authSubviewResetFn = () => {
    openSubview('choice');
  };

  if (choiceSigninBtn) {
    choiceSigninBtn.addEventListener('click', () => openSubview('login'));
  }
  if (choiceRegisterBtn) {
    choiceRegisterBtn.addEventListener('click', () => openSubview('register'));
  }
  if (loginBackBtn) {
    loginBackBtn.addEventListener('click', () => openSubview('choice'));
  }
  if (regBackBtn) {
    regBackBtn.addEventListener('click', () => openSubview('choice'));
  }
  if (forgotBackBtn) {
    forgotBackBtn.addEventListener('click', () => openSubview('login'));
  }
  if (forgotRegisterBtn) {
    forgotRegisterBtn.addEventListener('click', () => openSubview('register'));
  }
  if (forgotBtn) {
    forgotBtn.addEventListener('click', () => openSubview('forgot'));
  }
  if (proceedSigninBtn) {
    proceedSigninBtn.addEventListener('click', () => {
      const loginIdent = document.getElementById('login-identifier');
      const loginPw = document.getElementById('login-password');
      if (loginIdent && lastRegisteredIdent) {
        loginIdent.value = lastRegisteredIdent;
      }
      if (loginPw) loginPw.value = '';
      openSubview('login');
      if (loginPw) loginPw.focus();
    });
  }

  if (regStateSel && regDistSel) {
    populateDistrictSelectInto(regDistSel, regStateSel.value || 'karnataka', 'Mandya', false);
    regStateSel.addEventListener('change', () => {
      populateDistrictSelectInto(regDistSel, regStateSel.value, '', false);
    });
  }

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = getLangPack();
      if (appState.backendChecked && !appState.backendAvailable) {
        showAuthFeedback((t && t.static_host_account_notice) || 'Sign in requires the AgroGuide backend server.');
        return;
      }
      const identifier = (document.getElementById('login-identifier')?.value || '').trim();
      const password = document.getElementById('login-password')?.value || '';
      showAuthFeedback('');
      if (!identifier || !password) {
        showAuthFeedback((t && t.auth_login_validation) || 'Enter your registered mobile number or email and password.');
        return;
      }
      try {
        const resp = await apiFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) {
          showAuthFeedback(data.message || 'Sign in failed.');
          return;
        }
        setSessionToken(data.token || '');
        applyAuthenticatedFarmerProfile(data.farmer);
        populateDistrictSelect(appState.state, appState.district);
        populateLocationDropdowns();
        syncFormControlsFromState();
        applyLanguage(appState.lang);
        appState.weatherForecast = null;
        appState.weatherMode = 'unavailable';
        fetchWeatherForecast();
        await loadChatConversations();
        navigateTo('/account');
      } catch (_) {
        showAuthFeedback('Could not reach server to sign in.');
      }
    });
  }

  if (regForm) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = getLangPack();
      if (appState.backendChecked && !appState.backendAvailable) {
        showAuthFeedback((t && t.static_host_account_notice) || 'Registration requires the AgroGuide backend server.');
        return;
      }
      const ident = (regIdentInput?.value || '').trim();
      const payload = {
        name: (document.getElementById('reg-name')?.value || '').trim(),
        mobileOrEmail: ident,
        password: document.getElementById('reg-password')?.value || '',
        confirmPassword: document.getElementById('reg-confirm-password')?.value || '',
        state: document.getElementById('reg-state')?.value || 'karnataka',
        city: document.getElementById('reg-district')?.value || 'Mandya',
        district: document.getElementById('reg-district')?.value || 'Mandya',
        village: (document.getElementById('reg-village')?.value || '').trim(),
        preferredLang: appState.lang
      };
      showAuthFeedback('');
      if (
        !payload.name ||
        !payload.mobileOrEmail ||
        !payload.password ||
        !payload.confirmPassword ||
        !payload.state ||
        !payload.district ||
        !payload.village
      ) {
        showAuthFeedback((t && t.auth_reg_validation_required) || 'Please fill in all required registration fields.');
        return;
      }
      if (payload.password.length < 8 || payload.password !== payload.confirmPassword) {
        showAuthFeedback((t && t.auth_reg_validation_mismatch) || 'Passwords do not match or are shorter than 8 characters.');
        return;
      }
      if (regSubmitBtn) regSubmitBtn.disabled = true;
      try {
        const resp = await apiFetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          showAuthFeedback(data.message || 'Registration failed.');
          return;
        }
        lastRegisteredIdent = ident;
        regForm.reset();
        if (regStateSel && regDistSel) {
          populateDistrictSelectInto(regDistSel, regStateSel.value || 'karnataka', 'Mandya', false);
        }
        openSubview('reg_success');
      } catch (_) {
        showAuthFeedback('Could not reach server to create account.');
      } finally {
        if (regSubmitBtn) regSubmitBtn.disabled = false;
      }
    });
  }

  const toggleChangePwBtn = document.getElementById('toggle-change-pw-btn');
  const closeChangePwBtn = document.getElementById('close-change-pw-btn');
  if (toggleChangePwBtn) {
    toggleChangePwBtn.addEventListener('click', () => {
      const panel = document.getElementById('change-pw-panel');
      setChangePasswordOpen(panel ? panel.hidden : true);
    });
  }
  if (closeChangePwBtn) {
    closeChangePwBtn.addEventListener('click', () => {
      setChangePasswordOpen(false);
    });
  }

  const changePwForm = document.getElementById('change-pw-form');
  if (changePwForm) {
    changePwForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = getLangPack();
      const msgEl = document.getElementById('change-pw-msg');
      const currentPassword = document.getElementById('curr-pw')?.value || '';
      const newPassword = document.getElementById('new-pw')?.value || '';
      const confirmPassword = document.getElementById('confirm-new-pw')?.value || '';
      if (!currentPassword || newPassword.length < 8 || newPassword !== confirmPassword) {
        if (msgEl) {
          msgEl.textContent = (t && t.auth_reg_validation_mismatch) || 'Passwords do not match or are shorter than 8 characters.';
          msgEl.classList.add('is-error-hint');
          msgEl.hidden = false;
        }
        return;
      }
      try {
        const resp = await apiFetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmPassword
          })
        });
        const data = await resp.json();
        if (msgEl) {
          msgEl.textContent = data.message || (resp.ok ? 'Password updated.' : 'Update failed.');
          msgEl.classList.toggle('is-error-hint', !resp.ok);
          msgEl.hidden = false;
        }
        if (resp.ok) changePwForm.reset();
      } catch (_) {}
    });
  }

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch (_) {}
      setSessionToken('');
      appState.authFarmer = null;
      appState.chat.conversations = [];
      appState.chat.activeConvId = null;
      appState.chat.messages = [];
      appState.chat.pendingUserMessage = null;
      appState.chat.lastFailedPrompt = '';
      appState.chat.drawerOpen = false;
      setChatNotice();
      setChatDrawerOpen(false);
      setChangePasswordOpen(false);
      lastRegisteredIdent = '';
      if (regForm) regForm.reset();
      if (regStateSel && regDistSel) {
        populateDistrictSelectInto(regDistSel, regStateSel.value || 'karnataka', 'Mandya', false);
      }
      if (loginForm) loginForm.reset();
      openSubview('choice');
      syncAuthUI();
    });
  }

  const profileSyncBtn = document.getElementById('profile-sync-btn');
  if (profileSyncBtn) {
    profileSyncBtn.addEventListener('click', async () => {
      const ok = await syncProfileToServerIfLoggedIn();
      const msg = document.getElementById('profile-sync-msg');
      if (msg) msg.textContent = ok ? 'Synced to farmer account.' : 'Could not sync right now.';
    });
  }
}

/* ==========================================================================
   9B-3. DEPENDENT LOCATION DROPDOWNS & GPS REVERSE GEOCODE CONTROLS
   ========================================================================== */
const gpsReverseSessionCache = new Map();
let gpsDetectInFlight = false;

function extractNominatimAddressClient(addr = {}, displayName = '') {
  const safeAddr = addr && typeof addr === 'object' ? addr : {};
  const pickFirst = (...vals) => {
    for (const v of vals) {
      const s = String(v || '').trim();
      if (s) return s;
    }
    return '';
  };

  const state = pickFirst(safeAddr.state, safeAddr.region);
  const rawDistrict = pickFirst(safeAddr.state_district, safeAddr.district, safeAddr.city_district);
  const district = rawDistrict.replace(/\s+District$/i, '').trim();

  const localFine = pickFirst(
    safeAddr.village,
    safeAddr.hamlet,
    safeAddr.town,
    safeAddr.suburb,
    safeAddr.neighbourhood,
    safeAddr.quarter,
    safeAddr.locality
  );
  const rawTaluk = pickFirst(
    safeAddr.subdistrict,
    safeAddr.county,
    safeAddr.tehsil,
    safeAddr.taluk,
    localFine && safeAddr.municipality ? safeAddr.municipality : ''
  );
  const taluk = rawTaluk.trim();
  const village = pickFirst(localFine, safeAddr.municipality, safeAddr.city);

  return {
    state,
    district,
    taluk,
    village,
    displayName: String(displayName || '').trim()
  };
}

function mapReverseStateKey(stateName) {
  const stateLower = String(stateName || '').toLowerCase();
  if (!stateLower) return appState.state || 'karnataka';
  if (stateLower.includes('karnataka')) return 'karnataka';
  if (stateLower.includes('maharashtra')) return 'maharashtra';
  if (stateLower.includes('andhra')) return 'andhra_pradesh';
  if (stateLower.includes('telangana')) return 'telangana';
  if (stateLower.includes('tamil')) return 'tamil_nadu';
  return 'other';
}

function buildDeduplicatedLocationParts(parts) {
  const out = [];
  const seen = new Set();
  for (const raw of parts) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function renderLiveGpsSummaryBanner() {
  const t = getLangPack();
  const gpsBtn = typeof document !== 'undefined' ? document.getElementById('gps-detect-btn') : null;
  const gpsConfirmBox = typeof document !== 'undefined' ? document.getElementById('gps-confirm-box') : null;
  const gpsLabelEl = typeof document !== 'undefined' ? document.getElementById('gps-detected-label') : null;
  const gpsDetailsEl = typeof document !== 'undefined' ? document.getElementById('gps-detected-details') : null;
  const gpsRefreshBtn = typeof document !== 'undefined' ? document.getElementById('gps-refresh-btn') : null;

  const activeGps = isLiveGpsLocationActive();
  if (gpsBtn && !gpsDetectInFlight && t) {
    gpsBtn.textContent = activeGps
      ? t.weather_refresh_gps_btn || 'Refresh Live Location'
      : t.weather_detect_gps_btn || 'Use Live Location';
  }
  if (gpsRefreshBtn && !gpsDetectInFlight && t) {
    gpsRefreshBtn.textContent = t.weather_refresh_gps_btn || 'Refresh Live Location';
  }

  if (!gpsConfirmBox) return;
  if (!activeGps) {
    gpsConfirmBox.hidden = true;
    return;
  }

  const loc = appState.customLocation;
  const coordsLabel = `${loc.lat.toFixed(4)}°N, ${loc.lon.toFixed(4)}°E`;
  if (gpsLabelEl) {
    gpsLabelEl.textContent =
      loc.source === 'gps_coords'
        ? coordsLabel
        : `${loc.label} (${coordsLabel})`;
  }
  if (gpsDetailsEl) {
    const stateText =
      (appState.state === 'other' && appState.detectedStateName) ||
      (appState.state && t && t.states && t.states[appState.state]) ||
      appState.detectedStateName ||
      '';
    const detailSegments = [];
    if (appState.village) detailSegments.push(`${(t && t.label_village) || 'Village / Town'}: ${appState.village}`);
    if (appState.taluk) detailSegments.push(`${(t && t.label_taluk) || 'Taluk / Sub-district'}: ${appState.taluk}`);
    if (appState.district) detailSegments.push(`${(t && t.label_district) || 'District'}: ${appState.district}`);
    if (stateText) detailSegments.push(`${(t && t.label_state) || 'State'}: ${stateText}`);

    if (detailSegments.length > 0) {
      gpsDetailsEl.textContent = detailSegments.join(' · ');
      gpsDetailsEl.hidden = false;
    } else if (t && t.weather_gps_unverified) {
      gpsDetailsEl.textContent = formatTemplate(t.weather_gps_unverified, { coords: coordsLabel });
      gpsDetailsEl.hidden = false;
    } else {
      gpsDetailsEl.hidden = true;
    }
  }
  gpsConfirmBox.hidden = false;
}

function setGpsUiStatus(message, tone = 'info') {
  const gpsStatusEl = typeof document !== 'undefined' ? document.getElementById('gps-status-msg') : null;
  if (!gpsStatusEl) return;
  gpsStatusEl.classList.remove('is-loading', 'is-error', 'is-success');
  if (!message) {
    gpsStatusEl.textContent = '';
    gpsStatusEl.hidden = true;
    return;
  }
  if (tone === 'loading') gpsStatusEl.classList.add('is-loading');
  else if (tone === 'error') gpsStatusEl.classList.add('is-error');
  else if (tone === 'success') gpsStatusEl.classList.add('is-success');
  gpsStatusEl.textContent = message;
  gpsStatusEl.hidden = false;
}

function requestCurrentPositionWithFallback(geolocationApi) {
  const callPosition = (opts) =>
    new Promise((resolve, reject) => {
      geolocationApi.getCurrentPosition(resolve, reject, opts);
    });

  return callPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }).catch((err) => {
    const code = err && typeof err.code === 'number' ? err.code : 0;
    if (code === 1) throw err;
    return callPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
}

async function detectAndApplyLiveLocation(options = {}) {
  const {
    geolocation = typeof navigator !== 'undefined' ? navigator.geolocation : null,
    fetchImpl = globalThis.fetch,
    isSecure = typeof window !== 'undefined' ? window.isSecureContext : true,
    hostname = typeof window !== 'undefined' && window.location ? window.location.hostname : 'localhost'
  } = options;

  if (gpsDetectInFlight) return { ok: false, errorCode: 'IN_FLIGHT' };
  const t = getLangPack() || {};

  const isLocalHost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(String(hostname || '').toLowerCase());
  if (isSecure === false && !isLocalHost) {
    setGpsUiStatus(
      t.weather_gps_https_required ||
        'Live GPS requires a secure HTTPS connection. Open AgroGuide over HTTPS or select your location manually below.',
      'error'
    );
    return { ok: false, errorCode: 'INSECURE_ORIGIN' };
  }

  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
    setGpsUiStatus(
      t.weather_gps_unsupported ||
        'This browser does not support live GPS location. Please choose your location manually below.',
      'error'
    );
    return { ok: false, errorCode: 'UNSUPPORTED' };
  }

  const gpsBtn = typeof document !== 'undefined' ? document.getElementById('gps-detect-btn') : null;
  const gpsRefreshBtn = typeof document !== 'undefined' ? document.getElementById('gps-refresh-btn') : null;
  const locFeedbackEl = typeof document !== 'undefined' ? document.getElementById('weather-loc-feedback') : null;

  gpsDetectInFlight = true;
  if (gpsBtn) {
    gpsBtn.disabled = true;
    gpsBtn.setAttribute('aria-busy', 'true');
  }
  if (gpsRefreshBtn) {
    gpsRefreshBtn.disabled = true;
    gpsRefreshBtn.setAttribute('aria-busy', 'true');
  }
  setGpsUiStatus(t.weather_gps_detecting || 'Detecting live GPS location and identifying your area...', 'loading');

  try {
    const pos = await requestCurrentPositionWithFallback(geolocation);
    const lat = Number(pos?.coords?.latitude);
    const lon = Number(pos?.coords?.longitude);
    const accuracyMeters = Number.isFinite(Number(pos?.coords?.accuracy)) ? Math.round(Number(pos.coords.accuracy)) : null;

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      const err = new Error('Position unavailable');
      err.code = 2;
      throw err;
    }

    const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    let loc = gpsReverseSessionCache.get(cacheKey) || null;
    if (!loc) {
      try {
        if (appState.backendAvailable) {
          const resp = await fetchImpl(
            resolveApiUrl(`/api/locations/reverse?lat=${encodeURIComponent(lat.toFixed(4))}&lon=${encodeURIComponent(lon.toFixed(4))}`),
            { cache: 'no-cache' }
          );
          const data = await resp.json().catch(() => null);
          if (resp.ok && data && data.ok && data.location) {
            loc = {
              state: String(data.location.state || '').trim(),
              district: String(data.location.district || '').trim(),
              taluk: String(data.location.taluk || '').trim(),
              village: String(data.location.village || '').trim(),
              displayName: String(data.location.displayName || '').trim()
            };
          }
        } else {
          const nomResp = await fetchImpl(
            `${NOMINATIM_REVERSE_URL}?format=jsonv2&lat=${encodeURIComponent(lat.toFixed(4))}&lon=${encodeURIComponent(lon.toFixed(4))}&zoom=14&addressdetails=1`,
            {
              cache: 'no-cache',
              headers: { Accept: 'application/json', 'Accept-Language': 'en' }
            }
          );
          const nomData = nomResp.ok ? await nomResp.json().catch(() => null) : null;
          if (nomData && nomData.address) {
            loc = extractNominatimAddressClient(nomData.address, nomData.display_name || '');
          }
        }
      } catch (_) {
        loc = null;
      }

      if (loc && (loc.village || loc.taluk || loc.district || loc.state)) {
        if (gpsReverseSessionCache.size >= 50) {
          const firstKey = gpsReverseSessionCache.keys().next().value;
          if (firstKey) gpsReverseSessionCache.delete(firstKey);
        }
        gpsReverseSessionCache.set(cacheKey, loc);
      }
    }

    const hasAddressDetails = Boolean(loc && (loc.village || loc.taluk || loc.district || loc.state));
    const coordsLabel = `${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E`;

    if (hasAddressDetails) {
      appState.detectedStateName = loc.state || '';
      appState.state = mapReverseStateKey(loc.state);
      appState.district = loc.district || '';
      appState.taluk = loc.taluk || '';
      appState.village = loc.village || '';

      const labelParts = buildDeduplicatedLocationParts([
        loc.village,
        loc.taluk,
        loc.district,
        loc.state
      ]);
      const label = labelParts.slice(0, 3).join(', ') || coordsLabel;
      appState.customLocation = {
        label,
        lat,
        lon,
        accuracyMeters,
        source: 'gps_reverse_geocode'
      };
    } else {
      appState.detectedStateName = '';
      appState.customLocation = {
        label: coordsLabel,
        lat,
        lon,
        accuracyMeters,
        source: 'gps_coords'
      };
    }

    appState.pendingGpsLocation = null;
    appState.weatherForecast = null;
    appState.weatherMode = 'unavailable';

    if (locFeedbackEl) locFeedbackEl.hidden = true;
    const profileState = typeof document !== 'undefined' ? document.getElementById('profile-state') : null;
    if (profileState) profileState.value = appState.state;

    populateDistrictSelect(appState.state, appState.district, {
      updateAppState: false,
      preserveMissing: true,
      allowCustomOption: true
    });
    populateLocationDropdowns({ preserveDetected: true });
    renderLiveGpsSummaryBanner();
    saveFarmerProfile();
    syncProfileToServerIfLoggedIn();
    updateDashboardSummary();

    if (
      appState.state === 'karnataka' &&
      appState.district &&
      getKarnatakaMandiDistricts().includes(appState.district)
    ) {
      appState.mandiBoard.district = appState.district;
      appState.mandiBoard.market = '';
      populateMandiDistrictSelect();
    }

    setGpsUiStatus(
      t.weather_gps_fetching_weather || 'Location found. Loading local Open-Meteo weather...',
      'loading'
    );
    const weatherOk = await fetchWeatherForecast({ fetchImpl });
    if (weatherOk) {
      setGpsUiStatus('', 'info');
    } else {
      setGpsUiStatus(
        t.weather_fetch_error || 'Unable to reach Open-Meteo for this location right now.',
        'error'
      );
    }

    return {
      ok: true,
      weatherOk,
      location: {
        lat,
        lon,
        state: appState.state,
        stateName: appState.detectedStateName,
        district: appState.district,
        taluk: appState.taluk,
        village: appState.village,
        source: appState.customLocation.source
      }
    };
  } catch (err) {
    const code = err && typeof err.code === 'number' ? err.code : 2;
    let errorCode = 'POSITION_UNAVAILABLE';
    let msg =
      t.weather_gps_unavailable ||
      'Device location is currently unavailable. Try Refresh Live Location or choose your location manually below.';
    if (code === 1) {
      errorCode = 'PERMISSION_DENIED';
      msg =
        t.weather_gps_denied ||
        'Location permission was denied. AgroGuide cannot detect GPS without permission. Select your State, District, Taluk, and Village manually below.';
    } else if (code === 3) {
      errorCode = 'TIMEOUT';
      msg =
        t.weather_gps_timeout ||
        'Live location request timed out. Move to an open area, tap Refresh Live Location, or select your location manually below.';
    }
    setGpsUiStatus(msg, 'error');
    return { ok: false, errorCode };
  } finally {
    gpsDetectInFlight = false;
    if (gpsBtn) {
      gpsBtn.disabled = false;
      gpsBtn.removeAttribute('aria-busy');
    }
    if (gpsRefreshBtn) {
      gpsRefreshBtn.disabled = false;
      gpsRefreshBtn.removeAttribute('aria-busy');
    }
    renderLiveGpsSummaryBanner();
  }
}

function initLocationControls() {
  const stateSel = document.getElementById('loc-state-select');
  const distSel = document.getElementById('loc-district-select');
  const talukSel = document.getElementById('loc-taluk-select');
  const villageSel = document.getElementById('loc-village-select');
  const villageSearchInput = document.getElementById('weather-village-input');
  const saveLocBtn = document.getElementById('loc-save-btn');
  const gpsBtn = document.getElementById('gps-detect-btn');
  const gpsRefreshBtn = document.getElementById('gps-refresh-btn');
  const locFeedbackEl = document.getElementById('weather-loc-feedback');

  if (stateSel) {
    stateSel.addEventListener('change', (e) => {
      appState.state = e.target.value;
      appState.detectedStateName = '';
      appState.customLocation = null;
      appState.taluk = '';
      appState.village = '';
      appState.weatherForecast = null;
      appState.weatherMode = 'unavailable';
      if (locFeedbackEl) locFeedbackEl.hidden = true;
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();
      populateLocationDropdowns({ preserveDetected: false });
      populateDistrictSelect(appState.state, appState.district);
      const profileState = document.getElementById('profile-state');
      if (profileState) profileState.value = appState.state;
      saveFarmerProfile();
      syncProfileToServerIfLoggedIn();
      fetchWeatherForecast();
    });
  }

  if (distSel) {
    distSel.addEventListener('change', (e) => {
      appState.district = e.target.value;
      appState.customLocation = null;
      appState.taluk = '';
      appState.village = '';
      appState.weatherForecast = null;
      appState.weatherMode = 'unavailable';
      if (locFeedbackEl) locFeedbackEl.hidden = true;
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();
      populateLocationDropdowns({ preserveDetected: false });
      populateDistrictSelect(appState.state, appState.district);
      saveFarmerProfile();
      syncProfileToServerIfLoggedIn();
      fetchWeatherForecast();
    });
  }

  if (talukSel) {
    talukSel.addEventListener('change', (e) => {
      appState.taluk = e.target.value;
      appState.village = '';
      appState.customLocation = null;
      if (locFeedbackEl) locFeedbackEl.hidden = true;
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();
      populateVillageSelectForTaluk({ preserveDetected: false });
      saveFarmerProfile();
    });
  }

  if (villageSel) {
    villageSel.addEventListener('change', (e) => {
      if (e.target.value === '__other__') {
        if (villageSearchInput) villageSearchInput.focus();
      } else {
        appState.village = e.target.value;
        appState.customLocation = null;
        if (locFeedbackEl) locFeedbackEl.hidden = true;
        setGpsUiStatus('', 'info');
        renderLiveGpsSummaryBanner();
        saveFarmerProfile();
      }
    });
  }

  if (saveLocBtn) {
    saveLocBtn.addEventListener('click', async () => {
      const t = getLangPack();
      const selectedVillage =
        villageSel && villageSel.value && villageSel.value !== '__other__'
          ? villageSel.value
          : appState.village;

      appState.weatherForecast = null;
      appState.weatherMode = 'unavailable';
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();

      if (selectedVillage && selectedVillage !== appState.district) {
        const resolved = await resolveCustomVillage(`${selectedVillage}, ${appState.district}`, {
          silentIfDistrictFallback: true
        });
        if (!resolved) {
          appState.village = selectedVillage;
          appState.customLocation = null;
          saveFarmerProfile();
          syncProfileToServerIfLoggedIn();
          updateDashboardSummary();
          if (locFeedbackEl && t && t.weather_village_using_district) {
            locFeedbackEl.textContent = formatTemplate(t.weather_village_using_district, {
              village: selectedVillage,
              district: appState.district
            });
            locFeedbackEl.hidden = false;
          }
          await fetchWeatherForecast();
        }
      } else {
        appState.customLocation = null;
        saveFarmerProfile();
        syncProfileToServerIfLoggedIn();
        updateDashboardSummary();
        if (locFeedbackEl) locFeedbackEl.hidden = true;
        await fetchWeatherForecast();
      }
    });
  }

  if (gpsBtn) {
    gpsBtn.addEventListener('click', () => {
      detectAndApplyLiveLocation();
    });
  }

  if (gpsRefreshBtn) {
    gpsRefreshBtn.addEventListener('click', () => {
      detectAndApplyLiveLocation();
    });
  }
}

/* ==========================================================================
   9B-4. MULTILINGUAL GEMINI FARMER CHATBOT & VOICE INPUT
   ========================================================================== */
let activeChatRecognition = null;

function stopChatVoiceRecognition() {
  if (activeChatRecognition) {
    try {
      activeChatRecognition.abort();
    } catch (_) {}
    activeChatRecognition = null;
  }
  const micBtn = document.getElementById('chat-mic-btn');
  const micLabel = document.getElementById('chat-mic-label');
  const t = getLangPack();
  if (micBtn) {
    micBtn.classList.remove('is-listening');
    micBtn.setAttribute('aria-pressed', 'false');
  }
  if (micLabel && t) {
    micLabel.textContent = t.chat_mic_btn || 'Voice Input';
  }
}

function buildChatbotRequestContext() {
  const t = getLangPack();
  const activeCrop = resolveStage2Crop();
  const cropName = activeCrop
    ? (t && t.crops && t.crops[activeCrop.id] && t.crops[activeCrop.id].name) ||
      (activeCrop.names && activeCrop.names.en) ||
      activeCrop.id
    : '';
  const f = appState.weatherForecast;
  const weatherSummary =
    f && appState.weatherMode !== 'unavailable'
      ? `${f.locationLabel}: ${f.currentTemp ?? f.maxTemp7d}°C, 7-day rain ${f.totalRain7d} mm`
      : '';
  return {
    soil: (t && t.soils && t.soils[appState.soil]) || appState.soil,
    season: (t && t.seasons && t.seasons[appState.season]) || appState.season,
    water: (t && t.water_levels && t.water_levels[appState.water]) || String(appState.water),
    selectedCrop: cropName,
    weatherSummary
  };
}

function syncChatbotAuthState() {
  const guestSidebar = document.getElementById('chat-guest-sidebar');
  const convList = document.getElementById('chat-conversation-list');
  const workspace = document.getElementById('chat-workspace');
  const staticMode = appState.backendChecked && !appState.backendAvailable;
  const loggedIn = !staticMode && Boolean(appState.authFarmer);
  if (guestSidebar) guestSidebar.hidden = loggedIn || staticMode;
  if (convList) convList.hidden = !loggedIn;
  if (workspace) {
    workspace.hidden = false;
    workspace.classList.toggle('is-guest', !loggedIn);
  }
}

function setChatDrawerOpen(open) {
  appState.chat.drawerOpen = Boolean(open);
  const workspace = document.getElementById('chat-workspace');
  const backdrop = document.getElementById('chat-drawer-backdrop');
  const mobileBtn = document.getElementById('chat-mobile-history-btn');
  if (workspace) workspace.classList.toggle('is-drawer-open', appState.chat.drawerOpen);
  if (backdrop) backdrop.hidden = !appState.chat.drawerOpen;
  if (mobileBtn) mobileBtn.setAttribute('aria-expanded', String(appState.chat.drawerOpen));
}

function formatInlineChatMarkdown(escapedLine) {
  return escapedLine
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function isAdvisoryWarningLine(rawText) {
  return /^(warning|caution|important|safety|note|ಎಚ್ಚರಿಕೆ|ಗಮನಿಸಿ|सावधानी|चेतावनी)\s*[:\-–]/i.test(rawText) ||
    /(raitha samparka kendra|1800-180-1551|kisan call centre)/i.test(rawText);
}

function formatAssistantMessageHtml(rawContent) {
  const lines = String(rawContent || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let listType = null;
  let listItems = [];

  const flushList = () => {
    if (!listType || !listItems.length) {
      listType = null;
      listItems = [];
      return;
    }
    blocks.push(`<${listType} class="chat-md-list">${listItems.map((item) => `<li>${item}</li>`).join('')}</${listType}>`);
    listType = null;
    listItems = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      blocks.push(`<h4 class="chat-md-heading">${formatInlineChatMarkdown(escapeHtml(headingMatch[1]))}</h4>`);
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(formatInlineChatMarkdown(escapeHtml(bulletMatch[1])));
      continue;
    }

    const numMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(formatInlineChatMarkdown(escapeHtml(numMatch[1])));
      continue;
    }

    flushList();
    const formatted = formatInlineChatMarkdown(escapeHtml(trimmed));
    if (isAdvisoryWarningLine(trimmed)) {
      blocks.push(`<div class="chat-advisory-note">${formatted}</div>`);
    } else {
      blocks.push(`<p>${formatted}</p>`);
    }
  }
  flushList();

  return `<div class="chat-md-body">${blocks.join('') || `<p>${escapeHtml(String(rawContent || ''))}</p>`}</div>`;
}

function syncWelcomeButtonsDisabled() {
  const staticMode = appState.backendChecked && !appState.backendAvailable;
  const disabled = Boolean(appState.chat.loading || staticMode);
  document.querySelectorAll('.chat-welcome-card[data-chat-prompt]').forEach((card) => {
    card.disabled = disabled;
  });
}

function resizeChatInput() {
  const chatInput = document.getElementById('chat-input');
  if (!chatInput || chatInput.tagName !== 'TEXTAREA') return;
  chatInput.style.height = 'auto';
  const nextHeight = Math.min(Math.max(chatInput.scrollHeight, 44), 120);
  chatInput.style.height = `${nextHeight}px`;
}

function setChatNotice({ text = '', isError = false, showRetry = false } = {}) {
  const noticeEl = document.getElementById('chat-service-notice');
  const noticeTextEl = document.getElementById('chat-service-notice-text');
  const retryBtn = document.getElementById('chat-retry-btn');
  if (!noticeEl || !noticeTextEl) return;

  if (!text) {
    noticeEl.classList.remove('is-error');
    noticeTextEl.textContent = '';
    if (retryBtn) retryBtn.hidden = true;
    noticeEl.hidden = true;
    return;
  }

  noticeTextEl.textContent = text;
  noticeEl.classList.toggle('is-error', Boolean(isError));
  if (retryBtn) retryBtn.hidden = !showRetry;
  noticeEl.hidden = false;
}

function renderChatMessages() {
  const listEl = document.getElementById('chat-messages-list');
  const welcomeEl = document.getElementById('chat-welcome-screen');
  const deleteBtn = document.getElementById('chat-delete-conv-btn');
  const t = getLangPack();
  if (!listEl || !t) return;

  if (deleteBtn) deleteBtn.hidden = !(appState.authFarmer && appState.chat.activeConvId);

  const synthSupported = canListenForLanguage();
  const renderedMessages = [...appState.chat.messages];
  if (appState.chat.pendingUserMessage) {
    renderedMessages.push(appState.chat.pendingUserMessage);
  }

  const showConversation = renderedMessages.length > 0 || appState.chat.loading;
  if (welcomeEl) welcomeEl.hidden = showConversation;
  listEl.hidden = !showConversation;
  syncWelcomeButtonsDisabled();

  if (!showConversation) {
    listEl.innerHTML = '';
    return;
  }

  const userLabel = t.chat_user_label || 'You';
  const assistantLabel = t.chat_assistant_label || 'AgroGuide Assistant';
  const sproutIconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 20V10M12 13c-4 0-7-2.5-7-6.5 4 0 7 2.5 7 6.5ZM12 10c4 0 7-2.5 7-6.5-4 0-7 2.5-7 6.5Z" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  const htmlParts = renderedMessages.map((m, idx) => {
    const isUser = m.role === 'user';
    const roleClass = isUser ? 'is-user' : 'is-assistant';
    const ts = m.createdAt
      ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    const isOfflineKnowledge = !isUser && m.source === 'agroguide_knowledge_offline';
    const offlineBadgeText =
      m.sourceLabel ||
      (t && t.chat_offline_source_badge) ||
      'AgroGuide Farming Knowledge – Offline Answer';
    const authorHtml = isUser
      ? `<span>${escapeHtml(userLabel)}</span>`
      : `<span class="chat-msg-avatar">${sproutIconSvg}</span><span>${escapeHtml(assistantLabel)}</span>${
          isOfflineKnowledge ? `<span class="chat-source-badge">${escapeHtml(offlineBadgeText)}</span>` : ''
        }`;
    const bodyHtml = isUser
      ? `<div class="chat-msg-user-text">${escapeHtml(m.content)}</div>`
      : formatAssistantMessageHtml(m.content);
    const isSpeakingThis = Boolean(
      appState.activeSpeechKey === `chat-${idx}` || appState.speakingCropId === `chat-${idx}`
    );
    const footerHtml = `
      <div class="chat-msg-footer">
        ${ts ? `<span>${escapeHtml(ts)}</span>` : ''}
        ${
          !isUser && synthSupported
            ? `<button type="button" class="listen-btn chat-speak-btn${isSpeakingThis ? ' is-speaking' : ''}" data-msg-idx="${idx}" aria-pressed="${String(isSpeakingThis)}">${escapeHtml(isSpeakingThis ? (t.btn_stop_audio || 'Stop Audio') : (t.btn_listen || 'Listen'))}</button>`
            : ''
        }
      </div>
    `;

    return `
      <article class="chat-msg ${roleClass}" data-msg-idx="${idx}">
        <div class="chat-msg-author">${authorHtml}</div>
        <div class="chat-bubble">${bodyHtml}</div>
        ${footerHtml}
      </article>
    `;
  });

  if (appState.chat.loading) {
    htmlParts.push(`
      <article class="chat-msg is-assistant" id="chat-typing-row" aria-live="polite">
        <div class="chat-msg-author">
          <span class="chat-msg-avatar">${sproutIconSvg}</span>
          <span>${escapeHtml(assistantLabel)}</span>
        </div>
        <div class="chat-bubble chat-typing-bubble">
          <span class="chat-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>
          <span class="field-hint">${escapeHtml(t.chat_thinking || 'AgroGuide Assistant is preparing advice...')}</span>
        </div>
      </article>
    `);
  }

  listEl.innerHTML = htmlParts.join('');

  listEl.querySelectorAll('.chat-speak-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.msgIdx);
      const msgEl = btn.closest ? btn.closest('.chat-msg') : null;
      speakSection(`chat-${idx}`, msgEl);
    });
  });

  // Scroll strictly within the chat messages container without jumping the browser window
  listEl.scrollTop = listEl.scrollHeight;
}

function renderChatSidebar() {
  const listEl = document.getElementById('chat-conversation-list');
  const t = getLangPack();
  if (!listEl || !t) return;

  if (!appState.authFarmer) {
    listEl.innerHTML = '';
    return;
  }

  if (!appState.chat.conversations.length) {
    listEl.innerHTML = `<p class="chat-conv-empty">${escapeHtml(t.chat_history_empty)}</p>`;
    return;
  }

  listEl.innerHTML = appState.chat.conversations
    .map((c) => {
      const active = c.id === appState.chat.activeConvId ? 'is-active' : '';
      const dateStr = c.updatedAt ? String(c.updatedAt).slice(0, 10) : '';
      return `
        <button type="button" class="chat-conv-item ${active}" data-conv-id="${escapeHtml(c.id)}">
          <div class="chat-conv-title">${escapeHtml(c.title || 'New Chat')}</div>
          <div class="chat-conv-date">${escapeHtml(dateStr)}</div>
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-conv-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setChatDrawerOpen(false);
      openChatConversation(btn.dataset.convId);
    });
  });
}

function syncChatbotUI() {
  const t = getLangPack();
  if (!t) return;
  stopChatVoiceRecognition();
  syncChatbotAuthState();

  const staticMode = appState.backendChecked && !appState.backendAvailable;

  const langBadge = document.getElementById('chat-lang-badge');
  if (langBadge) {
    const native = (t.meta && t.meta.nativeName) || appState.lang;
    langBadge.textContent = formatTemplate(t.chat_lang_badge_tpl || 'Language: {lang}', { lang: native });
  }

  const chatInput = document.getElementById('chat-input');
  const sendBtn = document.getElementById('chat-send-btn');
  const micBtn = document.getElementById('chat-mic-btn');
  if (chatInput) {
    if (t.chat_input_placeholder) chatInput.placeholder = t.chat_input_placeholder;
    chatInput.disabled = staticMode;
  }
  if (sendBtn) sendBtn.disabled = staticMode || Boolean(appState.chat.loading);
  if (micBtn) {
    micBtn.hidden = false;
    micBtn.disabled = staticMode;
  }

  const contextEl = document.getElementById('chat-farmer-context');
  if (contextEl) {
    const ctx = buildChatbotRequestContext();
    contextEl.textContent = [appState.district, ctx.soil, ctx.selectedCrop].filter(Boolean).join(' · ');
  }

  if (staticMode) {
    setChatNotice({
      text: t.static_host_chat_notice || t.chat_unconfigured_notice,
      isError: false,
      showRetry: false
    });
  } else if (appState.chat.statusLoaded && !appState.chat.geminiConfigured) {
    setChatNotice({ text: t.chat_unconfigured_notice, isError: false, showRetry: false });
  } else {
    const noticeEl = document.getElementById('chat-service-notice');
    if (noticeEl && !noticeEl.classList.contains('is-error')) {
      setChatNotice();
    }
  }

  renderChatSidebar();
  renderChatMessages();
  resizeChatInput();
  syncAllSectionListenVisibility();
}

async function loadChatStatus() {
  if (appState.backendChecked && !appState.backendAvailable) {
    appState.chat.statusLoaded = true;
    appState.chat.geminiConfigured = false;
    appState.chat.offlineKnowledgeAvailable = false;
    syncChatbotUI();
    return;
  }
  try {
    const resp = await fetch(resolveApiUrl('/api/chat/status'), { cache: 'no-cache' });
    const ct = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
    if (resp.ok && ct.toLowerCase().includes('application/json')) {
      const data = await resp.json();
      appState.chat.statusLoaded = true;
      appState.chat.geminiConfigured = Boolean(data && data.geminiConfigured);
      appState.chat.offlineKnowledgeAvailable =
        data && typeof data.offlineKnowledgeAvailable === 'boolean' ? data.offlineKnowledgeAvailable : true;
    }
  } catch (_) {}
  syncChatbotUI();
}

async function openChatConversation(convId) {
  if (!convId || !appState.authFarmer) return;
  try {
    const resp = await apiFetch(`/api/chat/conversations/${encodeURIComponent(convId)}`, {
      cache: 'no-cache'
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.conversation) {
        appState.chat.activeConvId = data.conversation.id;
        appState.chat.messages = data.conversation.messages || [];
        appState.chat.lastFailedPrompt = '';
        setChatNotice();
        syncChatbotUI();
      }
    }
  } catch (_) {}
}

async function loadChatConversations({ autoSelectFirst = false } = {}) {
  if (!appState.authFarmer) return;
  try {
    const resp = await apiFetch('/api/chat/conversations', { cache: 'no-cache' });
    if (resp.ok) {
      const data = await resp.json();
      appState.chat.conversations = Array.isArray(data.conversations) ? data.conversations : [];
      if (autoSelectFirst && appState.chat.conversations.length > 0 && !appState.chat.activeConvId) {
        await openChatConversation(appState.chat.conversations[0].id);
      } else {
        syncChatbotUI();
      }
    }
  } catch (_) {}
}

function formatChatApiError(httpStatus, errorCode, fallbackMessage, t, extra = {}) {
  if (errorCode === 'MISSING_API_KEY') {
    if (extra && extra.offlineMatched === false && fallbackMessage) {
      return fallbackMessage;
    }
    return (t && t.chat_unconfigured_notice) || fallbackMessage || 'AI assistant is not configured on the server.';
  }
  if (errorCode === 'INVALID_API_KEY') {
    return (t && t.chat_err_invalid_key) || 'The AI assistant is temporarily unavailable. Please try again later.';
  }
  if (errorCode === 'QUOTA_EXCEEDED' || httpStatus === 429) {
    const waitSec = Number(extra && extra.retryAfterSeconds);
    if (Number.isFinite(waitSec) && waitSec > 0 && t && t.chat_err_quota_wait_tpl) {
      let waitText = `${waitSec}s`;
      if (waitSec >= 3600) {
        const hrs = Math.round(waitSec / 3600);
        waitText = appState.lang === 'kn' ? `${hrs} ಗಂಟೆ` : appState.lang === 'hi' ? `${hrs} घंटे` : `${hrs}h`;
      } else if (waitSec >= 90) {
        const mins = Math.ceil(waitSec / 60);
        waitText = appState.lang === 'kn' ? `${mins} ನಿಮಿಷ` : appState.lang === 'hi' ? `${mins} मिनट` : `${mins}m`;
      }
      return formatTemplate(t.chat_err_quota_wait_tpl, { wait: waitText });
    }
    return (t && t.chat_err_quota) || fallbackMessage || 'AI quota or rate limit exceeded. Please wait and retry.';
  }
  if (errorCode === 'MODEL_UNAVAILABLE') {
    return (t && t.chat_err_model) || fallbackMessage || 'Configured AI model is currently unavailable.';
  }
  if (errorCode === 'SERVICE_BUSY') {
    return (t && t.chat_err_busy) || fallbackMessage || 'The AI service is temporarily busy. Please try again.';
  }
  if (errorCode === 'NETWORK_ERROR' || httpStatus === 504) {
    return (t && t.chat_err_network) || fallbackMessage || 'Network timeout reaching AI service. Please retry.';
  }
  return fallbackMessage || (t && t.chat_err_generic) || 'Unable to get an AI response right now.';
}

async function sendChatMessage(rawText, speakReply = false) {
  const msg = String(rawText || '').trim();
  const t = getLangPack();
  const statusEl = document.getElementById('chat-status-line');
  const sendBtn = document.getElementById('chat-send-btn');
  const chatInput = document.getElementById('chat-input');
  if (!msg || appState.chat.loading) return false;

  if (appState.backendChecked && !appState.backendAvailable) {
    setChatNotice({
      text: (t && (t.static_host_chat_notice || t.chat_unconfigured_notice)) || 'AI Farmer Assistant requires the backend server.',
      isError: false,
      showRetry: false
    });
    return false;
  }

  appState.chat.loading = true;
  appState.chat.pendingUserMessage = { role: 'user', content: msg, createdAt: new Date().toISOString() };
  appState.chat.lastFailedPrompt = '';
  appState.chat.lastFailedSpeak = Boolean(speakReply);
  if (sendBtn) sendBtn.disabled = true;
  setChatNotice();
  if (statusEl) statusEl.hidden = true;
  renderChatMessages();

  let createdNewConvId = null;

  try {
    let resp;
    if (appState.authFarmer) {
      if (!appState.chat.activeConvId) {
        const convResp = await apiFetch('/api/chat/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: appState.lang })
        });
        if (convResp.ok) {
          const convData = await convResp.json();
          if (convData && convData.conversation) {
            appState.chat.activeConvId = convData.conversation.id;
            createdNewConvId = convData.conversation.id;
          }
        }
      }

      if (!appState.chat.activeConvId) {
        appState.chat.pendingUserMessage = null;
        appState.chat.lastFailedPrompt = msg;
        setChatNotice({
          text: (t && t.chat_err_generic) || 'Could not create conversation.',
          isError: true,
          showRetry: true
        });
        return false;
      }

      resp = await apiFetch(
        `/api/chat/conversations/${encodeURIComponent(appState.chat.activeConvId)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: msg,
            language: appState.lang,
            context: buildChatbotRequestContext()
          })
        }
      );
    } else {
      const priorHistory = appState.chat.messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content
      }));
      resp = await apiFetch('/api/chat/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          language: appState.lang,
          history: priorHistory,
          context: buildChatbotRequestContext()
        })
      });
    }

    let data = null;
    try {
      data = await resp.json();
    } catch (_) {
      data = null;
    }

    if (!resp.ok || !data || !data.ok) {
      // If a brand-new conversation had zero saved turns yet and Gemini failed, remove the empty draft shell
      if (createdNewConvId && appState.chat.messages.length === 0) {
        appState.chat.activeConvId = null;
        try {
          await apiFetch(`/api/chat/conversations/${encodeURIComponent(createdNewConvId)}`, { method: 'DELETE' });
        } catch (_) {}
      }

      const errCode = data && data.errorCode ? String(data.errorCode) : '';
      const isMissingKey =
        errCode === 'MISSING_API_KEY' || (resp.status === 503 && data && data.configured === false);
      const offlineMatched = data && typeof data.offlineMatched === 'boolean' ? data.offlineMatched : undefined;
      const retryAfterHeader = Number(resp.headers && resp.headers.get && resp.headers.get('Retry-After'));
      const retryAfterSeconds =
        (data && Number(data.retryAfterSeconds)) || (Number.isFinite(retryAfterHeader) ? retryAfterHeader : null);
      const errText = formatChatApiError(resp.status, errCode, data && data.message, t, {
        retryAfterSeconds,
        offlineMatched
      });

      if (isMissingKey) {
        appState.chat.geminiConfigured = false;
      }
      appState.chat.pendingUserMessage = null;
      appState.chat.lastFailedPrompt = isMissingKey ? '' : msg;
      setChatNotice({
        text: errText,
        isError: !isMissingKey || offlineMatched === false,
        showRetry: !isMissingKey && errCode !== 'INVALID_API_KEY'
      });
      return false;
    }

    const usedOfflineFallback = Boolean(
      data.fallbackUsed ||
        (data.assistantMessage && data.assistantMessage.source === 'agroguide_knowledge_offline')
    );
    if (usedOfflineFallback) {
      if (data.fallbackReason === 'MISSING_API_KEY') {
        appState.chat.geminiConfigured = false;
      }
      if (!appState.chat.geminiConfigured && t && t.chat_unconfigured_notice) {
        setChatNotice({ text: t.chat_unconfigured_notice, isError: false, showRetry: false });
      } else {
        setChatNotice();
      }
    } else {
      setChatNotice();
      appState.chat.geminiConfigured = true;
    }

    appState.chat.pendingUserMessage = null;
    appState.chat.lastFailedPrompt = '';

    if (appState.authFarmer) {
      appState.chat.messages = (data.conversation && data.conversation.messages) || [];
      await loadChatConversations({ autoSelectFirst: false });
    } else {
      appState.chat.messages = [
        ...appState.chat.messages,
        data.userMessage,
        data.assistantMessage
      ].filter(Boolean);
    }

    if (speakReply && data.assistantMessage && data.assistantMessage.content) {
      speakText(data.assistantMessage.content, 'section:chat-latest');
    }
    return true;
  } catch (_) {
    if (createdNewConvId && appState.chat.messages.length === 0) {
      appState.chat.activeConvId = null;
      try {
        await apiFetch(`/api/chat/conversations/${encodeURIComponent(createdNewConvId)}`, { method: 'DELETE' });
      } catch (_) {}
    }
    const netText = (t && t.chat_err_network) || 'Network error sending chat message.';
    appState.chat.pendingUserMessage = null;
    appState.chat.lastFailedPrompt = msg;
    setChatNotice({ text: netText, isError: true, showRetry: true });
    return false;
  } finally {
    appState.chat.loading = false;
    appState.chat.pendingUserMessage = null;
    if (sendBtn) sendBtn.disabled = false;
    renderChatMessages();
    if (chatInput) chatInput.focus();
  }
}

function initChatbot() {
  const newBtn = document.getElementById('chat-new-btn');
  const deleteBtn = document.getElementById('chat-delete-conv-btn');
  const retryBtn = document.getElementById('chat-retry-btn');
  const mobileHistoryBtn = document.getElementById('chat-mobile-history-btn');
  const sidebarCloseBtn = document.getElementById('chat-sidebar-close-btn');
  const drawerBackdrop = document.getElementById('chat-drawer-backdrop');
  const composeForm = document.getElementById('chat-compose-form');
  const chatInput = document.getElementById('chat-input');
  const micBtn = document.getElementById('chat-mic-btn');
  const stopAudioBtn = document.getElementById('chat-stop-audio-btn');
  const statusEl = document.getElementById('chat-status-line');

  if (stopAudioBtn) {
    stopAudioBtn.addEventListener('click', () => {
      stopSpeech();
    });
  }

  if (mobileHistoryBtn) {
    mobileHistoryBtn.addEventListener('click', () => {
      setChatDrawerOpen(!appState.chat.drawerOpen);
    });
  }
  if (sidebarCloseBtn) {
    sidebarCloseBtn.addEventListener('click', () => {
      setChatDrawerOpen(false);
    });
  }
  if (drawerBackdrop) {
    drawerBackdrop.addEventListener('click', () => {
      setChatDrawerOpen(false);
    });
  }

  if (newBtn) {
    newBtn.addEventListener('click', () => {
      appState.chat.activeConvId = null;
      appState.chat.messages = [];
      appState.chat.pendingUserMessage = null;
      appState.chat.lastFailedPrompt = '';
      setChatNotice();
      setChatDrawerOpen(false);
      syncChatbotUI();
      if (chatInput) chatInput.focus();
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      if (!appState.authFarmer || !appState.chat.activeConvId) return;
      try {
        await apiFetch(
          `/api/chat/conversations/${encodeURIComponent(appState.chat.activeConvId)}`,
          { method: 'DELETE' }
        );
        appState.chat.activeConvId = null;
        appState.chat.messages = [];
        appState.chat.lastFailedPrompt = '';
        setChatNotice();
        await loadChatConversations({ autoSelectFirst: false });
        syncChatbotUI();
      } catch (_) {}
    });
  }

  if (retryBtn) {
    retryBtn.addEventListener('click', async () => {
      const retryPrompt = appState.chat.lastFailedPrompt || (chatInput ? chatInput.value.trim() : '');
      if (!retryPrompt || appState.chat.loading) return;
      if (chatInput && chatInput.value.trim() === retryPrompt) {
        chatInput.value = '';
        resizeChatInput();
      }
      await sendChatMessage(retryPrompt, appState.chat.lastFailedSpeak);
    });
  }

  if (chatInput) {
    chatInput.addEventListener('input', resizeChatInput);
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (composeForm && typeof composeForm.requestSubmit === 'function') {
          composeForm.requestSubmit();
        } else if (composeForm) {
          composeForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      }
    });
  }

  if (composeForm && chatInput) {
    composeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (appState.chat.loading) return;
      const text = chatInput.value.trim();
      if (!text) return;
      chatInput.value = '';
      resizeChatInput();
      const ok = await sendChatMessage(text, false);
      if (!ok && !chatInput.value) {
        chatInput.value = text;
        resizeChatInput();
      }
    });
  }

  document.querySelectorAll('.chat-welcome-card[data-chat-prompt]').forEach((card) => {
    card.addEventListener('click', () => {
      if (appState.chat.loading) return;
      const titleEl = card.querySelector('.chat-welcome-card-title');
      const promptText = titleEl ? titleEl.textContent.trim() : card.textContent.trim();
      if (promptText) sendChatMessage(promptText, false);
    });
  });

  if (micBtn) {
    micBtn.addEventListener('click', () => {
      const t = getLangPack();
      const SpeechRec =
        typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
      if (!SpeechRec) {
        if (statusEl && t) {
          statusEl.classList.add('is-error-hint');
          statusEl.textContent = t.voice_unsupported_msg;
          statusEl.hidden = false;
        }
        return;
      }
      if (!t) return;
      if (activeChatRecognition) {
        stopChatVoiceRecognition();
        return;
      }

      stopSpeech();
      try {
        const recog = new SpeechRec();
        recog.lang = (t.meta && t.meta.speechLang) || 'en-IN';
        recog.interimResults = false;
        recog.maxAlternatives = 1;
        activeChatRecognition = recog;
        micBtn.classList.add('is-listening');
        micBtn.setAttribute('aria-pressed', 'true');
        const label = document.getElementById('chat-mic-label');
        if (label) label.textContent = t.voice_mic_listening || 'Listening...';
        if (statusEl) {
          statusEl.classList.remove('is-error-hint');
          statusEl.textContent = t.voice_listening_status || 'Listening...';
          statusEl.hidden = false;
        }

        recog.onresult = (event) => {
          const transcript =
            (event && event.results && event.results[0] && event.results[0][0] && event.results[0][0].transcript) || '';
          if (transcript) {
            if (chatInput) {
              chatInput.value = transcript;
              resizeChatInput();
              chatInput.focus();
            }
            if (statusEl && t) {
              statusEl.classList.remove('is-error-hint');
              statusEl.textContent = formatTemplate(t.voice_heard_status, { text: transcript });
              statusEl.hidden = false;
            }
          }
        };
        recog.onerror = (event) => {
          if (statusEl) {
            const errType = event && event.error;
            statusEl.classList.add('is-error-hint');
            if (errType === 'not-allowed' || errType === 'service-not-allowed') {
              statusEl.textContent = t.voice_perm_denied_msg;
            } else if (errType === 'audio-capture') {
              statusEl.textContent = t.voice_mic_no_device || t.voice_recog_error_msg;
            } else if (errType === 'no-speech') {
              statusEl.textContent = t.voice_no_speech_msg;
            } else {
              statusEl.textContent = t.voice_recog_error_msg;
            }
            statusEl.hidden = false;
          }
        };
        recog.onend = () => {
          stopChatVoiceRecognition();
        };
        recog.start();
      } catch (_) {
        stopChatVoiceRecognition();
        if (statusEl && t) {
          statusEl.classList.add('is-error-hint');
          statusEl.textContent = t.voice_recog_error_msg;
          statusEl.hidden = false;
        }
      }
    });
  }
}

/* ==========================================================================
   9C. APMC MANDI PRICES & MARKET COMPARISON DASHBOARD
   ========================================================================== */
const KARNATAKA_MANDI_PRIORITY = [
  'Mandya',
  'Mysuru',
  'Hassan',
  'Tumakuru',
  'Bengaluru Rural',
  'Chikkamagaluru',
  'Kolar'
];

function getKarnatakaMandiDistricts() {
  const rawList =
    VERIFIED_DISTRICTS.karnataka && Array.isArray(VERIFIED_DISTRICTS.karnataka)
      ? VERIFIED_DISTRICTS.karnataka.map((d) => d.name)
      : (DISTRICTS_BY_STATE.karnataka || []).filter((d) => d !== 'Other');
  const seen = new Set();
  const ordered = [];
  for (const p of KARNATAKA_MANDI_PRIORITY) {
    if (rawList.includes(p) && !seen.has(p)) {
      ordered.push(p);
      seen.add(p);
    }
  }
  for (const d of rawList) {
    if (!seen.has(d)) {
      ordered.push(d);
      seen.add(d);
    }
  }
  return ordered;
}

function resolveCropByQuery(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  return (
    CROPS.find((c) => {
      if (c.id.toLowerCase() === q) return true;
      const names = c.names ? Object.values(c.names) : [];
      return names.some((n) => String(n).toLowerCase() === q);
    }) ||
    CROPS.find((c) => {
      const en = (c.names && c.names.en) || c.id;
      return en.toLowerCase().includes(q) || q.includes(en.toLowerCase());
    }) ||
    null
  );
}

const MANDI_FALLBACK_STATES = [
  'Karnataka',
  'Maharashtra',
  'Andhra Pradesh',
  'Telangana',
  'Tamil Nadu'
];

function getMandiStatesList() {
  const geo = appState.mandiBoard.cedaGeographies;
  if (Array.isArray(geo) && geo.length > 0) {
    return geo
      .map((s) => String(s && s.state_name ? s.state_name : '').trim())
      .filter(Boolean);
  }
  return MANDI_FALLBACK_STATES;
}

function getMandiDistrictsForState(stateName) {
  const st = String(stateName || 'Karnataka').trim();
  const geo = appState.mandiBoard.cedaGeographies;
  if (Array.isArray(geo) && geo.length > 0 && st && st.toLowerCase() !== 'all india') {
    const matched = geo.find((s) => String(s.state_name || '').trim().toLowerCase() === st.toLowerCase());
    if (matched && Array.isArray(matched.districts) && matched.districts.length > 0) {
      const rawNames = matched.districts.map((d) => String(d.district_name || '').trim()).filter(Boolean);
      if (st.toLowerCase() === 'karnataka') {
        const seen = new Set();
        const ordered = [];
        for (const p of KARNATAKA_MANDI_PRIORITY) {
          const hit = rawNames.find((r) => r.toLowerCase() === p.toLowerCase());
          if (hit && !seen.has(hit)) {
            ordered.push(hit);
            seen.add(hit);
          }
        }
        for (const d of rawNames) {
          if (!seen.has(d)) {
            ordered.push(d);
            seen.add(d);
          }
        }
        return ordered;
      }
      return rawNames;
    }
  }

  if (!st || st.toLowerCase() === 'all india') return [];
  const stateKey = st.toLowerCase().replace(/\s+/g, '_');
  if (stateKey === 'karnataka') return getKarnatakaMandiDistricts();
  const local = DISTRICTS_BY_STATE[stateKey];
  if (Array.isArray(local)) return local.filter((d) => d !== 'Other');
  return [];
}

function populateMandiStateSelect() {
  const sel = document.getElementById('mandi-state-select');
  const t = getLangPack();
  if (!sel) return;

  const states = getMandiStatesList();
  const current = appState.mandiBoard.state || 'Karnataka';
  sel.innerHTML = '';

  states.forEach((st) => {
    const opt = document.createElement('option');
    opt.value = st;
    opt.textContent = st;
    sel.appendChild(opt);
  });

  const allOpt = document.createElement('option');
  allOpt.value = 'All India';
  allOpt.textContent = (t && t.mandi_all_states) || 'All India States';
  sel.appendChild(allOpt);

  if (current === 'All India' || states.includes(current)) {
    sel.value = current;
  } else {
    sel.value = 'Karnataka';
    appState.mandiBoard.state = 'Karnataka';
  }
}

const CLIENT_DISTRICT_ALIASES = {
  'bengaluru rural': ['Bengaluru Rural', 'Bangalore Rural'],
  'bengaluru urban': ['Bengaluru Urban', 'Bangalore Urban', 'Bengaluru', 'Bangalore'],
  bengaluru: ['Bengaluru', 'Bangalore', 'Bengaluru Urban', 'Bangalore Urban'],
  mysuru: ['Mysuru', 'Mysore'],
  belagavi: ['Belagavi', 'Belgaum'],
  kalaburagi: ['Kalaburagi', 'Gulbarga'],
  ballari: ['Ballari', 'Bellary'],
  shivamogga: ['Shivamogga', 'Shimoga'],
  tumakuru: ['Tumakuru', 'Tumkur'],
  chikkamagaluru: ['Chikkamagaluru', 'Chikmagalur', 'Chikkamagalur'],
  'dakshina kannada': ['Dakshina Kannada', 'Dakshin Kannad'],
  'uttara kannada': ['Uttara Kannada', 'Uttar Kannad', 'Karwar'],
  vijayapura: ['Vijayapura', 'Bijapur'],
  bagalkote: ['Bagalkote', 'Bagalkot'],
  yadgir: ['Yadgir', 'Yadagiri'],
  chamarajanagar: ['Chamarajanagar', 'Chamrajnagar', 'Chamarajanagara']
};

const CLIENT_COMMODITY_ALIASES = {
  rice: ['Rice', 'Paddy(Common)', 'Paddy(Fine/Superfine/Grade A)', 'Paddy(Dhan)(Common)', 'Paddy(Dhan)(Basmati)', 'Paddy'],
  paddy: ['Paddy(Common)', 'Paddy(Fine/Superfine/Grade A)', 'Paddy(Dhan)(Common)', 'Rice', 'Paddy'],
  wheat: ['Wheat', 'Wheat Atta'],
  maize: ['Maize'],
  cotton: ['Cotton'],
  sugarcane: ['Sugarcane'],
  groundnut: ['Groundnut', 'Groundnut (Split)', 'Groundnut pods (raw)'],
  ragi: ['Ragi (Finger Millet)', 'Ragi(Finger Millet)', 'Ragi'],
  chickpea: ['Bengal Gram(Gram)(Whole)', 'Gram Raw(Chholia)', 'Chickpea', 'Kabuli Chana(Chickpeas-White)'],
  gram: ['Bengal Gram(Gram)(Whole)', 'Gram Raw(Chholia)', 'Chickpea'],
  soybean: ['Soyabean', 'Soybean'],
  soyabean: ['Soyabean', 'Soybean'],
  watermelon: ['Water Melon', 'Watermelon'],
  tur: ['Arhar (Tur/Red Gram)(Whole)', 'Arhar Dal(Tur Dal)'],
  tomato: ['Tomato'],
  onion: ['Onion'],
  potato: ['Potato'],
  coconut: ['Coconut', 'Tender Coconut'],
  arecanut: ['Arecanut(Betelnut/Supari)']
};

function normalizeMandiDistrictName(val) {
  return String(val || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b(?:district|dist\.?)\s*$/i, '')
    .trim()
    .toLowerCase();
}

function normalizeMandiMarketName(val) {
  return String(val || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*\(\s*/g, ' (')
    .replace(/\s*\)\s*/g, ')')
    .trim()
    .toLowerCase();
}

function coreMandiMarketKey(val) {
  return normalizeMandiMarketName(val)
    .replace(/\b(?:apmc|agricultural\s+produce\s+market\s+committee|regulated\s+market|sub[\s-]*market|market|mandi)\b/gi, ' ')
    .replace(/[().,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getClientDistrictAliasSet(district) {
  const key = normalizeMandiDistrictName(district);
  if (!key) return new Set();
  const out = new Set([key]);
  const direct = CLIENT_DISTRICT_ALIASES[key] || [];
  for (const a of direct) out.add(normalizeMandiDistrictName(a));
  for (const [canon, aliases] of Object.entries(CLIENT_DISTRICT_ALIASES)) {
    const all = [canon, ...aliases.map((a) => normalizeMandiDistrictName(a))];
    if (all.includes(key)) {
      all.forEach((ak) => out.add(ak));
    }
  }
  return out;
}

function matchesMandiStateClient(recState, queryState) {
  const q = String(queryState || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!q || /^all(?:\s+india|\s+states)?$/i.test(q)) return true;
  const r = String(recState || '').trim().replace(/\s+/g, ' ').toLowerCase();
  return Boolean(r && r === q);
}

function matchesMandiDistrictClient(recDistrict, queryDistrict) {
  const q = normalizeMandiDistrictName(queryDistrict);
  if (!q) return true;
  const r = normalizeMandiDistrictName(recDistrict);
  if (!r) return false;
  return getClientDistrictAliasSet(q).has(r);
}

function matchesMandiMarketClient(recMarket, queryMarket) {
  const qNorm = normalizeMandiMarketName(queryMarket);
  if (!qNorm) return true;
  const rNorm = normalizeMandiMarketName(recMarket);
  if (!rNorm) return false;
  if (rNorm === qNorm) return true;
  const qCore = coreMandiMarketKey(queryMarket);
  const rCore = coreMandiMarketKey(recMarket);
  return Boolean(qCore && rCore && qCore === rCore);
}

function matchesMandiCommodityClient(recCommodity, queryCommodity) {
  const q = String(queryCommodity || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!q) return true;
  const rc = String(recCommodity || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!rc) return false;
  const candidates = Array.from(
    new Set([q, ...(CLIENT_COMMODITY_ALIASES[q] || []).map((x) => x.toLowerCase())])
  );
  return candidates.some((cc) => rc === cc || rc.includes(cc) || cc.includes(rc));
}

function filterMandiRecordsByQuery(records, { state = '', district = '', market = '', commodity = '', date = '' } = {}) {
  if (!Array.isArray(records)) return [];
  const cleanDate = String(date || '').trim();
  return records.filter((rec) => {
    if (!rec || typeof rec !== 'object') return false;
    if (!matchesMandiStateClient(rec.state, state)) return false;
    if (!matchesMandiDistrictClient(rec.district, district)) return false;
    if (!matchesMandiMarketClient(rec.market, market)) return false;
    if (!matchesMandiCommodityClient(rec.commodity, commodity)) return false;
    if (cleanDate && String(rec.reporting_date || '').trim().slice(0, 10) !== cleanDate) return false;
    return true;
  });
}

function buildMandiCacheKey({ commodity = 'Ragi', state = 'Karnataka', district = '', market = '', date = '' } = {}) {
  return [
    String(commodity || 'ragi').trim().replace(/\s+/g, ' ').toLowerCase(),
    String(state || 'karnataka').trim().replace(/\s+/g, ' ').toLowerCase(),
    normalizeMandiDistrictName(district),
    normalizeMandiMarketName(market),
    String(date || '').trim()
  ].join('|');
}

function computeMandiSummaryStats(records) {
  if (!Array.isArray(records) || records.length === 0) return null;

  let minEntry = null;
  let maxEntry = null;
  const modalEntries = [];
  const distinctMarkets = new Set();

  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    const marketName = String(r.market || r.district || '').trim();
    const distName = String(r.district || '').trim();
    if (marketName) distinctMarkets.add(marketName.toLowerCase());

    const modalVal = Number(r.modal_price);
    const hasModal = r.modal_price !== null && r.modal_price !== undefined && Number.isFinite(modalVal) && modalVal > 0;
    const minRaw = Number(r.min_price);
    const hasMin = r.min_price !== null && r.min_price !== undefined && Number.isFinite(minRaw) && minRaw > 0;
    const maxRaw = Number(r.max_price);
    const hasMax = r.max_price !== null && r.max_price !== undefined && Number.isFinite(maxRaw) && maxRaw > 0;

    const effMin = hasMin ? minRaw : hasModal ? modalVal : null;
    const effMax = hasMax ? maxRaw : hasModal ? modalVal : null;

    if (effMin !== null && (!minEntry || effMin < minEntry.value)) {
      minEntry = { value: effMin, market: marketName, district: distName };
    }
    if (effMax !== null && (!maxEntry || effMax > maxEntry.value)) {
      maxEntry = { value: effMax, market: marketName, district: distName };
    }
    if (hasModal) {
      modalEntries.push({ value: modalVal, market: marketName, district: distName });
    }
  }

  if (modalEntries.length === 0 && !minEntry && !maxEntry) return null;

  const modalValues = modalEntries.map((m) => m.value);
  const modalLow = modalValues.length ? Math.min(...modalValues) : minEntry ? minEntry.value : 0;
  const modalHigh = modalValues.length ? Math.max(...modalValues) : maxEntry ? maxEntry.value : 0;
  const modalAvg = modalValues.length
    ? Math.round(modalValues.reduce((sum, v) => sum + v, 0) / modalValues.length)
    : Math.round(((minEntry ? minEntry.value : 0) + (maxEntry ? maxEntry.value : 0)) / 2);

  return {
    recordCount: records.length,
    marketCount: distinctMarkets.size,
    minPrice: minEntry ? minEntry.value : modalLow,
    minMarket: minEntry ? minEntry.market : '',
    minDistrict: minEntry ? minEntry.district : '',
    maxPrice: maxEntry ? maxEntry.value : modalHigh,
    maxMarket: maxEntry ? maxEntry.market : '',
    maxDistrict: maxEntry ? maxEntry.district : '',
    modalLow,
    modalHigh,
    modalAvg,
    spread: Math.max(0, modalHigh - modalLow)
  };
}

function populateMandiDistrictSelect() {
  populateMandiStateSelect();
  const sel = document.getElementById('mandi-district-select');
  const t = getLangPack();
  if (!sel) return;

  const activeState = appState.mandiBoard.state || 'Karnataka';
  const districts = getMandiDistrictsForState(activeState);
  const current = String(appState.mandiBoard.district || '').trim();
  sel.innerHTML = '';

  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = (t && t.mandi_all_districts) || 'All Districts (Compare)';
  sel.appendChild(allOpt);

  districts.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d;
    opt.textContent = d;
    sel.appendChild(opt);
  });

  const matchedDist = current
    ? districts.find((d) => normalizeMandiDistrictName(d) === normalizeMandiDistrictName(current))
    : null;
  if (current === '') {
    sel.value = '';
  } else if (matchedDist) {
    sel.value = matchedDist;
    appState.mandiBoard.district = matchedDist;
  } else {
    sel.value = '';
    appState.mandiBoard.district = '';
  }
}

let cedaGeoRetryAfterMs = 0;

async function hydrateMandiCedaMetadata() {
  const apiBase = getMarketApiBase();
  if (apiBase === null || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
  if (Array.isArray(appState.mandiBoard.cedaGeographies) && appState.mandiBoard.cedaGeographies.length > 0) return;
  if (Date.now() < cedaGeoRetryAfterMs) return;

  try {
    const resp = await fetch(`${apiBase}/api/markets/ceda/geographies`, { cache: 'no-cache' });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      if (data && data.ok && Array.isArray(data.geographies) && data.geographies.length > 0) {
        cedaGeoRetryAfterMs = 0;
        appState.mandiBoard.cedaGeographies = data.geographies;
        populateMandiDistrictSelect();
        return;
      }
    }
    const errBody = await resp.json().catch(() => null);
    const retrySec = Number(resp.headers.get('retry-after') || errBody?.retry_after_seconds || 60);
    cedaGeoRetryAfterMs = Date.now() + Math.min(Math.max(retrySec, 30), 300) * 1000;
  } catch (_) {
    cedaGeoRetryAfterMs = Date.now() + 60 * 1000;
  }
}

let mandiMarketRequestSeq = 0;

function clearMandiMarketDropdownPending(sel, noteEl, t) {
  if (sel) {
    sel.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = (t && t.mandi_all_markets) || 'All Markets';
    sel.appendChild(allOpt);
    sel.value = '';
  }
  if (noteEl) {
    noteEl.textContent = '';
    noteEl.hidden = true;
  }
}

async function refreshMandiMarketOptions(records = []) {
  const sel = document.getElementById('mandi-market-select');
  const noteEl = document.getElementById('mandi-market-note');
  const stateEl = document.getElementById('mandi-state-select');
  const distEl = document.getElementById('mandi-district-select');
  const t = getLangPack();
  if (!sel) return;

  const requestSeq = ++mandiMarketRequestSeq;
  const apiBase = getMarketApiBase();
  const activeState =
    (stateEl && stateEl.value ? String(stateEl.value).trim() : '') ||
    appState.mandiBoard.state ||
    'Karnataka';
  const district =
    distEl && distEl.value !== undefined && distEl.value !== null
      ? String(distEl.value).trim()
      : String(appState.mandiBoard.district || '').trim();
  const marketSet = new Set();
  let discoveryFailed = false;
  let discoveryErrorMsg = '';
  let directoryFallbackNote = '';

  // Immediately clear any stale options from a previously selected district (e.g. Mandya) before fetching
  const prev = String(appState.mandiBoard.market || '').trim();
  clearMandiMarketDropdownPending(sel, noteEl, t);

  // Only add markets from verified/actual non-reference records strictly belonging to the active state and district
  const validScopedRecords = (records || []).filter((rec) => {
    if (!rec || !rec.market) return false;
    if (rec.data_status === 'reference' || String(rec.market).includes('AgroGuide Reference')) return false;
    if (!matchesMandiStateClient(rec.state, activeState)) return false;
    if (!matchesMandiDistrictClient(rec.district, district)) return false;
    return true;
  });
  validScopedRecords.forEach((rec) => {
    marketSet.add(String(rec.market).trim());
  });

  if (apiBase !== null && (typeof navigator === 'undefined' || navigator.onLine) && activeState !== 'All India') {
    try {
      const qp = new URLSearchParams({ state: activeState, actual_only: '1' });
      if (district) qp.set('district', district);
      const r = await fetch(`${apiBase}/api/markets/apmc?${qp.toString()}`, { cache: 'no-cache' });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.ok === false || j.discovery_failed === true) {
        discoveryFailed = true;
        discoveryErrorMsg = (j && typeof j.message === 'string' && j.message.trim()) || '';
      } else {
        const respDistrictOk =
          !district ||
          !j.district ||
          matchesMandiDistrictClient(j.district, district);
        if (respDistrictOk && Array.isArray(j.markets)) {
          j.markets.forEach((m) => {
            if (m && !String(m).includes('AgroGuide Reference')) {
              marketSet.add(String(m).trim());
            }
          });
          if (j.data_status === 'reference' && j.live_api_unavailable && typeof j.message === 'string' && j.message.trim()) {
            directoryFallbackNote = j.message.trim();
          }
        }
      }
    } catch (_) {
      discoveryFailed = true;
    }
  }

  // Drop stale responses if the user switched state or district while this request was in flight
  const latestState =
    (stateEl && stateEl.value ? String(stateEl.value).trim() : '') ||
    appState.mandiBoard.state ||
    'Karnataka';
  const latestDistrict =
    distEl && distEl.value !== undefined && distEl.value !== null
      ? String(distEl.value).trim()
      : String(appState.mandiBoard.district || '').trim();
  if (
    requestSeq !== mandiMarketRequestSeq ||
    !matchesMandiStateClient(latestState, activeState) ||
    normalizeMandiDistrictName(latestDistrict) !== normalizeMandiDistrictName(district)
  ) {
    return;
  }

  const sortedMarkets = Array.from(marketSet).sort((a, b) => a.localeCompare(b));
  sel.innerHTML = '';

  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent =
    sortedMarkets.length === 0 && !appState.mandiBoard.loading && !discoveryFailed
      ? (t && t.mandi_all_markets_empty) || 'All Markets (No APMC data)'
      : (t && t.mandi_all_markets) || 'All Markets';
  sel.appendChild(allOpt);

  sortedMarkets.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    sel.appendChild(opt);
  });

  const matchedMarket = prev
    ? sortedMarkets.find((m) => matchesMandiMarketClient(m, prev))
    : null;
  if (matchedMarket) {
    sel.value = matchedMarket;
    appState.mandiBoard.market = matchedMarket;
  } else {
    sel.value = '';
    appState.mandiBoard.market = '';
  }

  if (noteEl) {
    if (sortedMarkets.length === 0 && !appState.mandiBoard.loading) {
      const locLabel = [latestDistrict, latestState].filter(Boolean).join(', ') || 'Karnataka';
      if (discoveryFailed) {
        noteEl.textContent =
          discoveryErrorMsg && discoveryErrorMsg.includes(locLabel)
            ? discoveryErrorMsg
            : `Unable to load APMC markets for ${locLabel} right now due to a market service or network error. Please try again.`;
      } else {
        noteEl.textContent = formatTemplate(
          (t && t.mandi_market_unavailable) || 'No APMC market data is available for {loc} right now.',
          { loc: locLabel }
        );
      }
      noteEl.hidden = false;
    } else if (directoryFallbackNote) {
      noteEl.textContent = directoryFallbackNote;
      noteEl.hidden = false;
    } else {
      noteEl.textContent = '';
      noteEl.hidden = true;
    }
  }
}

function renderMandiQuickChips() {
  const wrap = document.getElementById('mandi-quick-crops');
  const t = getLangPack();
  if (!wrap || !t) return;

  const currentLow = String(appState.mandiBoard.commodity || '').trim().toLowerCase();
  wrap.innerHTML = '';

  CROPS.forEach((crop) => {
    const enName = (crop.names && crop.names.en) || crop.id;
    const localName =
      (t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
      (crop.names && crop.names[appState.lang]) ||
      enName;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mandi-quick-btn';
    if (enName.toLowerCase() === currentLow || crop.id.toLowerCase() === currentLow) {
      btn.classList.add('is-active');
    }
    btn.textContent = localName;
    btn.addEventListener('click', () => {
      const inp = document.getElementById('mandi-crop-input');
      if (inp) inp.value = enName;
      appState.mandiBoard.commodity = enName;
      renderMandiQuickChips();
      loadMandiDashboard({ compareNearby: false, forceRefresh: false });
    });
    wrap.appendChild(btn);
  });
}

function renderMandiMspStrip(commodityQuery) {
  const strip = document.getElementById('mandi-msp-strip');
  const textEl = document.getElementById('mandi-msp-text');
  const t = getLangPack();
  if (!strip || !textEl || !t) return;

  const crop = resolveCropByQuery(commodityQuery);
  if (!crop || !crop.mspINR) {
    strip.hidden = true;
    return;
  }
  const cname = (t.crops && t.crops[crop.id] && t.crops[crop.id].name) || (crop.names && crop.names.en) || crop.id;
  if (crop.mspINR.value) {
    textEl.textContent = `${cname}: ${formatINR(crop.mspINR.value)}/qtl (${crop.mspINR.year}) — ${crop.mspINR.source}`;
  } else {
    textEl.textContent = `${cname}: ${t.msp_none_crop}`;
  }
  strip.hidden = false;
}

function sanitizeMarketNoticeText(raw, t, { shortReason = false } = {}) {
  const txt = String(raw || '').trim();
  const isTechnical =
    !txt ||
    /_API_KEY\b|api[\s_-]?keys?|missing\s+keys?|configured\s+on\s+(?:the\s+)?backend|econnrefused|etimedout|enotfound|fetch\s+failed|http\s*[45]\d{2}|164\.100\.|\b\d{1,3}(?:\.\d{1,3}){3}\b|https?:\/\/\S+|project\s*(?:id|number)?\s*\d{6,}/i.test(
      txt
    );
  if (isTechnical) {
    if (shortReason) {
      return appState.lang === 'kn'
        ? 'ತಾತ್ಕಾಲಿಕ ಸೇವಾ ವ್ಯತ್ಯಯ'
        : appState.lang === 'hi'
        ? 'अस्थायी सेवा व्यवधान'
        : 'Temporary upstream outage';
    }
    return (
      (t && t.market_unavailable_notice) ||
      'Live market price feed is temporarily unavailable right now.'
    );
  }
  return txt;
}

function renderMandiTrendChart(historyRecords, historyMessage, t) {
  const wrap = document.getElementById('mandi-trend-wrap');
  const noteEl = document.getElementById('mandi-trend-note');
  const badgeEl = document.getElementById('mandi-trend-badge');
  const canvas = document.getElementById('mandi-trend-canvas');
  if (!wrap || !noteEl || !canvas || !t) return;

  const existing = chartInstances.get('mandi-board');
  if (existing) {
    existing.destroy();
    chartInstances.delete('mandi-board');
  }

  const minMonths =
    (MARKET_CONFIG.forecastMethod && MARKET_CONFIG.forecastMethod.minHistoryMonthsForChart) || 3;
  const summary = summarizeHistoricalPrices(historyRecords || []);

  if (!summary.hasData || summary.months.length < minMonths || typeof window === 'undefined' || typeof window.Chart !== 'function') {
    wrap.hidden = true;
    if (badgeEl) badgeEl.hidden = true;
    const cleanHistMsg = sanitizeMarketNoticeText(historyMessage, t, { shortReason: true });
    noteEl.textContent = formatTemplate(t.mandi_trend_note_insufficient, {
      reason: cleanHistMsg
    }).trim();
    return;
  }

  const recentMonths = summary.months.slice(-24);
  const labels = recentMonths.map((m) => m.monthKey);
  const data = recentMonths.map((m) => m.avgModal);

  noteEl.textContent = formatTemplate(t.mandi_trend_note_ok, {
    start: recentMonths[0].monthKey,
    end: recentMonths[recentMonths.length - 1].monthKey,
    count: recentMonths.length
  });
  if (badgeEl) {
    badgeEl.textContent = `${formatINR(summary.historicalAverage)}/qtl avg`;
    badgeEl.className = 'status-tag is-historical';
    badgeEl.hidden = false;
  }

  wrap.hidden = false;
  const chart = new window.Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: `${appState.mandiBoard.commodity || 'Crop'} (₹/qtl)`,
          data,
          borderColor: '#1E5B2B',
          backgroundColor: 'rgba(168, 240, 74, 0.25)',
          borderWidth: 2,
          tension: 0.25,
          pointRadius: 2.5,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, labels: { boxWidth: 10, font: { size: 11 } } }
      },
      scales: {
        x: { ticks: { maxTicksLimit: 8, font: { size: 10 } } },
        y: { ticks: { font: { size: 10 } } }
      }
    }
  });
  chartInstances.set('mandi-board', chart);
}

function renderMandiDashboard() {
  const t = getLangPack();
  if (!t) return;

  const mb = appState.mandiBoard;
  const banner = document.getElementById('mandi-status-banner');
  const lastUpdatedEl = document.getElementById('mandi-last-updated');
  const compareBox = document.getElementById('mandi-compare-summary');
  const pricesWrap = document.getElementById('mandi-prices-wrap');
  const tbody = document.getElementById('mandi-table-body');
  const mobileCards = document.getElementById('mandi-mobile-cards');

  renderMandiMspStrip(mb.commodity);

  const displayRecords = mb.isReferenceDataset
    ? Array.isArray(mb.records)
      ? mb.records
      : []
    : filterMandiRecordsByQuery(mb.records, {
        state: mb.state,
        district: mb.district,
        market: mb.market,
        commodity: mb.commodity,
        date: mb.date
      });

  if (lastUpdatedEl) {
    if (mb.lastCheckedAt && !mb.loading && !mb.staticUnavailable) {
      lastUpdatedEl.textContent = formatTemplate(
        t.mandi_last_checked_tpl || 'Last checked: {time}',
        { time: mb.lastCheckedAt }
      );
      lastUpdatedEl.hidden = false;
    } else {
      lastUpdatedEl.hidden = true;
    }
  }

  if (banner) {
    if (mb.loading) {
      banner.textContent = formatTemplate(t.mandi_loading_banner, { crop: mb.commodity || '—' });
      banner.hidden = false;
    } else if (displayRecords.length > 0 && mb.isReferenceDataset) {
      banner.textContent = formatTemplate(
        t.mandi_ref_dataset_banner_tpl ||
          'Live mandi feed is temporarily unavailable ({reason}). Showing AgroGuide reference price range last updated on {date} (illustrative dataset, not newly verified live APMC prices).',
        {
          reason: sanitizeMarketNoticeText(mb.message, t, { shortReason: true }),
          date: mb.reportingDate || displayRecords[0].reporting_date || '—'
        }
      );
      banner.hidden = false;
    } else if (displayRecords.length > 0 && mb.isPrevRetrieved) {
      banner.textContent = formatTemplate(
        t.mandi_prev_retrieved_banner_tpl ||
          'Live mandi feed is temporarily unavailable ({reason}). Showing previously retrieved verified prices recorded on {date} (not newly verified today).',
        {
          reason: sanitizeMarketNoticeText(mb.message, t, { shortReason: true }),
          date: mb.reportingDate || displayRecords[0].reporting_date || '—'
        }
      );
      banner.hidden = false;
    } else if (displayRecords.length > 0 && (mb.isDelayed || mb.dailyStatus === 'delayed' || mb.dailyStatus === 'stored')) {
      const delayedFallbackText = formatTemplate(t.mandi_delayed_banner, {
        date: mb.reportingDate || displayRecords[0].reporting_date || '—'
      });
      banner.textContent =
        appState.lang === 'en' && mb.message && !/temporarily unavailable/i.test(mb.message)
          ? mb.message
          : delayedFallbackText;
      banner.hidden = false;
    } else if (displayRecords.length > 0 && mb.dailyStatus === 'cached') {
      banner.textContent = formatTemplate(t.market_cached_notice, {
        date: mb.reportingDate || displayRecords[0].reporting_date || '—'
      });
      banner.hidden = false;
    } else if (displayRecords.length === 0 && mb.dailyStatus !== 'unavailable') {
      const locLabel = [mb.market, mb.district, mb.state].filter(Boolean).join(', ') || (t.states && t.states.karnataka) || 'Karnataka';
      const marketSelEl = document.getElementById('mandi-market-select');
      const hasMarketOptions = Boolean(
        marketSelEl && Array.isArray(marketSelEl.options) && marketSelEl.options.some((o) => Boolean(o && o.value))
      );
      banner.textContent =
        hasMarketOptions && appState.lang === 'en'
          ? `No mandi trade records were found for ${mb.commodity || '—'} in ${locLabel}. The available APMC markets are still shown above. Try another crop or district.`
          : formatTemplate(t.mandi_no_records_banner, {
              crop: mb.commodity || '—',
              loc: locLabel
            });
      banner.hidden = false;
    } else if (mb.dailyStatus === 'unavailable') {
      const staticReason = mb.staticUnavailable && t.static_host_market_notice;
      banner.textContent =
        staticReason ||
        formatTemplate(t.mandi_unavailable_banner, {
          reason: sanitizeMarketNoticeText(mb.message, t, { shortReason: false })
        });
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  // Summary cards calculated strictly from the exact filtered records shown in the price table
  if (compareBox) {
    const summaryStats = !mb.loading ? computeMandiSummaryStats(displayRecords) : null;
    if (summaryStats) {
      const minLoc = [summaryStats.minMarket, summaryStats.minDistrict].filter(Boolean).join(', ');
      const maxLoc = [summaryStats.maxMarket, summaryStats.maxDistrict].filter(Boolean).join(', ');
      const modalHeadline =
        summaryStats.modalLow === summaryStats.modalHigh
          ? `${formatINR(summaryStats.modalAvg)}/qtl`
          : `${formatINR(summaryStats.modalAvg)}/qtl (${formatINR(summaryStats.modalLow)}–${formatINR(summaryStats.modalHigh)})`;
      const modalHint =
        summaryStats.marketCount >= 2
          ? `${summaryStats.marketCount} APMCs · ${formatINR(summaryStats.spread)} spread`
          : `${summaryStats.recordCount} ${summaryStats.recordCount === 1 ? 'record' : 'records'} · ${summaryStats.marketCount || 1} APMC`;
      compareBox.innerHTML = `
        <div class="mandi-compare-stat">
          <span class="shc-mini-label">${escapeHtml(t.mandi_summary_min || 'Minimum Price')}</span>
          <strong>${formatINR(summaryStats.minPrice)}/qtl</strong>
          <span class="field-hint">${escapeHtml(minLoc || mb.district || mb.state || '—')}</span>
        </div>
        <div class="mandi-compare-stat">
          <span class="shc-mini-label">${escapeHtml(t.mandi_summary_max || 'Maximum Price')}</span>
          <strong>${formatINR(summaryStats.maxPrice)}/qtl</strong>
          <span class="field-hint">${escapeHtml(maxLoc || mb.district || mb.state || '—')}</span>
        </div>
        <div class="mandi-compare-stat">
          <span class="shc-mini-label">${escapeHtml(t.mandi_summary_modal || 'Modal Price Summary')}</span>
          <strong>${modalHeadline}</strong>
          <span class="field-hint">${escapeHtml(modalHint)}</span>
        </div>
      `;
      compareBox.hidden = false;
    } else {
      compareBox.hidden = true;
      compareBox.innerHTML = '';
    }
  }

  const cedaAttribEl = document.getElementById('mandi-ceda-attribution');
  if (pricesWrap && tbody && mobileCards) {
    tbody.innerHTML = '';
    mobileCards.innerHTML = '';

    if (displayRecords.length === 0) {
      pricesWrap.hidden = true;
      if (cedaAttribEl) cedaAttribEl.hidden = true;
    } else {
      let hasCedaRecords = false;
      displayRecords.forEach((rec) => {
        const rawRecStatus = rec.data_status || 'live';
        const isRef = rawRecStatus === 'reference';
        const isDelayed = !isRef && Boolean(rec.is_delayed || rawRecStatus === 'delayed' || rawRecStatus === 'stored');
        const statusKey = isRef
          ? 'status_reference'
          : rawRecStatus === 'cached'
          ? 'status_cached'
          : isDelayed
          ? 'status_delayed'
          : `status_${rawRecStatus}`;
        const statusClass = isRef
          ? 'is-historical'
          : rawRecStatus === 'cached'
          ? 'is-cached'
          : isDelayed
          ? 'is-delayed'
          : `is-${rawRecStatus}`;
        const varietyText = rec.variety || t.variety_unspecified || 'Not specified';
        const minNum = Number(rec.min_price);
        const maxNum = Number(rec.max_price);
        const modalNum = Number(rec.modal_price);
        const minText = rec.min_price !== null && rec.min_price !== undefined && Number.isFinite(minNum) && minNum > 0 ? formatINR(minNum) : '—';
        const maxText = rec.max_price !== null && rec.max_price !== undefined && Number.isFinite(maxNum) && maxNum > 0 ? formatINR(maxNum) : '—';
        const modalText = rec.modal_price !== null && rec.modal_price !== undefined && Number.isFinite(modalNum) && modalNum > 0 ? formatINR(modalNum) : '—';
        const stateText = rec.state || mb.state || '—';
        const unitText = rec.unit || t.mandi_unit_quintal || 'INR/quintal';
        const sourceText = rec.source || 'Agmarknet';
        if (String(sourceText).toLowerCase().includes('ceda')) hasCedaRecords = true;

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${escapeHtml(rec.commodity || mb.commodity)}</strong></td>
          <td>${escapeHtml(stateText)}</td>
          <td>${escapeHtml(rec.district || '—')}</td>
          <td>${escapeHtml(rec.market || '—')}</td>
          <td>${escapeHtml(varietyText)}</td>
          <td>
            <span>${escapeHtml(rec.reporting_date || '—')}</span>
            <span class="status-tag ${statusClass}">${escapeHtml(t[statusKey] || rawRecStatus)}</span>
          </td>
          <td>${escapeHtml(minText)}</td>
          <td>${escapeHtml(maxText)}</td>
          <td class="mandi-modal-cell">${escapeHtml(modalText)}</td>
          <td>${escapeHtml(unitText)}</td>
          <td>${escapeHtml(sourceText)}</td>
        `;
        tbody.appendChild(tr);

        const mCard = document.createElement('div');
        mCard.className = 'mandi-mobile-card';
        mCard.innerHTML = `
          <div class="mandi-mobile-head">
            <strong>${escapeHtml(rec.market || '—')} (${escapeHtml(rec.district || '—')}, ${escapeHtml(stateText)})</strong>
            <span class="status-tag ${statusClass}">${escapeHtml(t[statusKey] || rawRecStatus)}</span>
          </div>
          <div><strong>${escapeHtml(rec.commodity || mb.commodity)}</strong> · ${escapeHtml(t.label_variety)} ${escapeHtml(varietyText)}</div>
          <div class="mandi-modal-cell">${escapeHtml(t.label_modal_price)} ${escapeHtml(modalText)} · ${escapeHtml(t.label_price_range)} ${escapeHtml(minText)}–${escapeHtml(maxText)} (${escapeHtml(unitText)})</div>
          <div class="field-hint">${escapeHtml(t.label_report_date)} ${escapeHtml(rec.reporting_date || '—')} · ${escapeHtml(sourceText)}</div>
        `;
        mobileCards.appendChild(mCard);
      });
      if (cedaAttribEl) cedaAttribEl.hidden = !hasCedaRecords;
      pricesWrap.hidden = false;
    }
  }

  renderMandiTrendChart(mb.historyRecords, mb.historyMessage, t);
}

let mandiAutoRetryTimer = null;
let mandiAutoRetryCount = 0;

function clearMandiAutoRetry() {
  if (mandiAutoRetryTimer) {
    window.clearTimeout(mandiAutoRetryTimer);
    mandiAutoRetryTimer = null;
  }
}

function scheduleMandiAutoRetry(reasonMessage) {
  clearMandiAutoRetry();
  if (typeof window === 'undefined' || currentPageKey !== 'market') return;
  if (appState.isStaticHost || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
  if (mandiAutoRetryCount >= 2) return;

  const waitMatch = /~?(\d+)\s*seconds?/i.exec(String(reasonMessage || ''));
  const delaySec = waitMatch ? Math.min(Math.max(Number(waitMatch[1]) + 2, 10), 65) : 30;
  mandiAutoRetryCount += 1;
  mandiAutoRetryTimer = window.setTimeout(() => {
    mandiAutoRetryTimer = null;
    if (currentPageKey === 'market' && !appState.mandiBoard.loading) {
      loadMandiDashboard({ compareNearby: appState.mandiBoard.compareNearby, forceRefresh: false, isAutoRetry: true });
    }
  }, delaySec * 1000);
}

function saveMandiBoardCache({ commodity, state, district = '', market = '', date = '', records, historyRecords, reportingDate, source }) {
  if (!Array.isArray(records) || records.length === 0) return;
  const cache = readStorageJSON(MANDI_BOARD_CACHE_KEY, { byKey: {} });
  if (!cache.byKey || typeof cache.byKey !== 'object') cache.byKey = {};
  const key = buildMandiCacheKey({ commodity, state, district, market, date });
  const entry = {
    commodity,
    state,
    district,
    market,
    date,
    records: records.slice(0, 50),
    historyRecords: Array.isArray(historyRecords) ? historyRecords.slice(0, 500) : [],
    reportingDate: reportingDate || (records[0] && records[0].reporting_date) || '',
    source: source || (records[0] && records[0].source) || 'Agmarknet',
    retrievedAt: new Date().toISOString()
  };
  cache.byKey[key] = entry;
  // Cap cache keys cleanly without cross-district fallback
  const keys = Object.keys(cache.byKey);
  if (keys.length > 25) {
    delete cache.byKey[keys[0]];
  }
  writeStorageJSON(MANDI_BOARD_CACHE_KEY, cache);
}

function readMandiBoardCache({ commodity, state, district = '', market = '', date = '' } = {}) {
  const cache = readStorageJSON(MANDI_BOARD_CACHE_KEY, null);
  if (!cache || !cache.byKey || typeof cache.byKey !== 'object') return null;
  const key = buildMandiCacheKey({ commodity, state, district, market, date });
  const exact = cache.byKey[key];
  if (!exact || !Array.isArray(exact.records) || exact.records.length === 0) {
    return null;
  }
  const filtered = filterMandiRecordsByQuery(exact.records, { commodity, state, district, market, date });
  if (filtered.length === 0) return null;
  return {
    ...exact,
    records: filtered
  };
}

function buildDatasetReferenceMandiFallback(commodity, state, district) {
  const ds = REFERENCE_PRICES_DATA;
  if (!ds || !ds.crops || typeof ds.crops !== 'object') return { records: [], historyRecords: [], reportingDate: '' };
  const resolvedCrop = resolveCropByQuery(commodity);
  const cropId = (resolvedCrop && resolvedCrop.id) || String(commodity || 'ragi').trim().toLowerCase();
  const entries = [];
  if (ds.crops[cropId]) {
    entries.push([cropId, ds.crops[cropId]]);
  } else {
    for (const [id, info] of Object.entries(ds.crops)) {
      entries.push([id, info]);
    }
  }
  const repDate = String(ds.lastUpdated || '2026-12-01');
  const records = entries.slice(0, 6).map(([id, info]) => {
    const cropObj = CROPS.find((c) => c.id === id);
    const cropLabel = (cropObj && cropObj.names && cropObj.names.en) || id.charAt(0).toUpperCase() + id.slice(1);
    const range = info.estimatedRangeINR || {};
    const hist = Array.isArray(info.history) ? info.history : [];
    const latestHist = hist.length > 0 ? hist[hist.length - 1] : null;
    const modal = Number.isFinite(Number(latestHist))
      ? Number(latestHist)
      : Number.isFinite(Number(range.min)) && Number.isFinite(Number(range.max))
      ? Math.round((Number(range.min) + Number(range.max)) / 2)
      : Number(info.mspINR || 0);
    return {
      commodity: cropLabel,
      variety: 'Dataset Reference Range',
      state: state && state !== 'All India' ? state : 'Karnataka',
      district: district ? `${district} (Reference Estimate Only)` : 'Regional Reference',
      market: 'AgroGuide Reference Dataset',
      min_price: Number.isFinite(Number(range.min)) ? Number(range.min) : null,
      max_price: Number.isFinite(Number(range.max)) ? Number(range.max) : null,
      modal_price: modal > 0 ? modal : null,
      unit: 'INR/quintal',
      reporting_date: repDate,
      source: 'AgroGuide Reference Dataset (data/prices.json)',
      data_status: 'reference',
      is_delayed: true
    };
  }).filter((r) => r.modal_price !== null);

  const primaryInfo = ds.crops[cropId];
  const historyRecords = [];
  if (primaryInfo && Array.isArray(primaryInfo.history) && primaryInfo.history.length > 0) {
    const baseDt = new Date(`${repDate}T00:00:00Z`);
    const len = primaryInfo.history.length;
    primaryInfo.history.forEach((val, idx) => {
      const dt = new Date(baseDt.getTime());
      dt.setUTCMonth(dt.getUTCMonth() - (len - 1 - idx));
      historyRecords.push({
        commodity: (resolvedCrop && resolvedCrop.names && resolvedCrop.names.en) || cropId,
        modal_price: Number(val),
        reporting_date: dt.toISOString().slice(0, 10)
      });
    });
  }

  return { records, historyRecords, reportingDate: repDate };
}

async function loadMandiDashboard({ compareNearby = false, forceRefresh = false, isAutoRetry = false } = {}) {
  clearMandiAutoRetry();
  if (!isAutoRetry && forceRefresh) {
    mandiAutoRetryCount = 0;
  }

  const cropInput = document.getElementById('mandi-crop-input');
  const stateSel = document.getElementById('mandi-state-select');
  const distSel = document.getElementById('mandi-district-select');
  const marketSel = document.getElementById('mandi-market-select');
  const dateInput = document.getElementById('mandi-date-input');

  const commodity = (cropInput && cropInput.value.trim()) || appState.mandiBoard.commodity || 'Ragi';
  if (compareNearby && distSel) {
    distSel.value = '';
    if (marketSel) marketSel.value = '';
  }

  const state = stateSel && stateSel.value ? stateSel.value : appState.mandiBoard.state || 'Karnataka';
  const district = compareNearby ? '' : distSel ? distSel.value : appState.mandiBoard.district;
  const market = compareNearby
    ? ''
    : marketSel && marketSel.value !== undefined
    ? marketSel.value
    : appState.mandiBoard.market;
  const selectedDate = dateInput && dateInput.value !== undefined ? dateInput.value.trim() : appState.mandiBoard.date;
  const queryKey = buildMandiCacheKey({ commodity, state, district, market, date: selectedDate });

  appState.mandiBoard.commodity = commodity;
  appState.mandiBoard.state = state;
  appState.mandiBoard.district = district;
  appState.mandiBoard.market = market;
  appState.mandiBoard.date = selectedDate;
  appState.mandiBoard.compareNearby = compareNearby;
  appState.mandiBoard.loading = true;
  if (appState.mandiBoard.lastQueryKey !== queryKey) {
    appState.mandiBoard.records = [];
  }
  renderMandiQuickChips();
  renderMandiDashboard();

  const applyFallbackToMandiBoard = (reasonMsg, { isStatic = false } = {}) => {
    const prevExact =
      appState.mandiBoard.lastQueryKey === queryKey &&
      Array.isArray(appState.mandiBoard.records) &&
      appState.mandiBoard.records.length > 0 &&
      !appState.mandiBoard.isReferenceDataset
        ? filterMandiRecordsByQuery(appState.mandiBoard.records, {
            commodity,
            state,
            district,
            market,
            date: selectedDate
          })
        : [];
    const diskCached =
      prevExact.length > 0
        ? {
            records: prevExact,
            historyRecords: appState.mandiBoard.historyRecords,
            reportingDate: appState.mandiBoard.reportingDate
          }
        : readMandiBoardCache({ commodity, state, district, market, date: selectedDate });
    if (diskCached && Array.isArray(diskCached.records) && diskCached.records.length > 0) {
      appState.mandiBoard.records = diskCached.records.map((r) => ({
        ...r,
        data_status: 'cached',
        is_delayed: true
      }));
      if (Array.isArray(diskCached.historyRecords) && diskCached.historyRecords.length > 0) {
        appState.mandiBoard.historyRecords = diskCached.historyRecords;
        appState.mandiBoard.historyStatus = 'cached';
      }
      appState.mandiBoard.dailyStatus = 'cached';
      appState.mandiBoard.isDelayed = true;
      appState.mandiBoard.isPrevRetrieved = true;
      appState.mandiBoard.isReferenceDataset = false;
      appState.mandiBoard.staticUnavailable = false;
      appState.mandiBoard.lastQueryKey = queryKey;
      appState.mandiBoard.reportingDate =
        diskCached.reportingDate || diskCached.records[0]?.reporting_date || '';
      appState.mandiBoard.message = reasonMsg;
      return;
    }

    const ref = buildDatasetReferenceMandiFallback(commodity, state, district);
    if (ref.records.length > 0) {
      appState.mandiBoard.records = ref.records;
      if (ref.historyRecords.length >= 3) {
        appState.mandiBoard.historyRecords = ref.historyRecords;
        appState.mandiBoard.historyStatus = 'reference';
      }
      appState.mandiBoard.dailyStatus = 'stored';
      appState.mandiBoard.isDelayed = true;
      appState.mandiBoard.isPrevRetrieved = false;
      appState.mandiBoard.isReferenceDataset = true;
      appState.mandiBoard.staticUnavailable = false;
      appState.mandiBoard.lastQueryKey = queryKey;
      appState.mandiBoard.reportingDate = ref.reportingDate;
      appState.mandiBoard.message = reasonMsg;
      return;
    }

    appState.mandiBoard.records = [];
    appState.mandiBoard.historyRecords = [];
    appState.mandiBoard.dailyStatus = 'unavailable';
    appState.mandiBoard.historyStatus = 'unavailable';
    appState.mandiBoard.isDelayed = false;
    appState.mandiBoard.isPrevRetrieved = false;
    appState.mandiBoard.isReferenceDataset = false;
    appState.mandiBoard.staticUnavailable = isStatic;
    appState.mandiBoard.lastQueryKey = queryKey;
    appState.mandiBoard.message = reasonMsg;
  };

  const apiBase = getMarketApiBase();
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (apiBase === null || isOffline) {
    appState.mandiBoard.loading = false;
    appState.mandiBoard.lastCheckedAt = '';
    const noticeMsg = isOffline
      ? (getLangPack() && getLangPack().offline_banner) || 'Offline'
      : (getLangPack() && (getLangPack().static_host_market_notice || getLangPack().market_unavailable_notice)) ||
        'Live AGMARKNET and CEDA mandi prices require the AgroGuide Node.js backend server.';
    applyFallbackToMandiBoard(noticeMsg, { isStatic: !isOffline && appState.isStaticHost });
    appState.mandiBoard.historyMessage = noticeMsg;
    await refreshMandiMarketOptions(appState.mandiBoard.records);
    renderMandiDashboard();
    return;
  }
  appState.mandiBoard.staticUnavailable = false;

  const qp = new URLSearchParams({ commodity, limit: '50' });
  if (state && state !== 'All India') qp.set('state', state);
  if (district) qp.set('district', district);
  if (market) qp.set('market', market);
  if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
    qp.set('date_from', selectedDate);
    qp.set('date_to', selectedDate);
  }
  if (forceRefresh) qp.set('refresh', '1');

  const hp = new URLSearchParams({ commodity });
  if (state && state !== 'All India') hp.set('state', state);
  if (district) hp.set('district', district);
  if (market) hp.set('market', market);
  if (forceRefresh) hp.set('refresh', '1');

  const [dailyRes, histRes] = await Promise.all([
    fetch(`${apiBase}/api/markets/prices?${qp.toString()}`, { cache: 'no-cache' })
      .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => null) }))
      .catch(() => ({ ok: false, status: 0, body: null })),
    fetch(`${apiBase}/api/markets/prices/history?${hp.toString()}`, { cache: 'no-cache' })
      .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => null) }))
      .catch(() => ({ ok: false, status: 0, body: null }))
  ]);

  appState.mandiBoard.loading = false;
  appState.mandiBoard.lastCheckedAt = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  if (histRes.body && Array.isArray(histRes.body.records) && histRes.body.records.length > 0) {
    appState.mandiBoard.historyRecords = filterMandiRecordsByQuery(histRes.body.records, {
      commodity,
      state,
      district,
      market
    });
    appState.mandiBoard.historyStatus = histRes.body.data_status || 'historical';
    appState.mandiBoard.historyMessage = histRes.body.message || '';
  } else {
    appState.mandiBoard.historyRecords = [];
    appState.mandiBoard.historyStatus = 'unavailable';
    appState.mandiBoard.historyMessage = (histRes.body && histRes.body.message) || '';
  }

  const rawDailyRecords =
    dailyRes.ok && dailyRes.body && dailyRes.body.ok && Array.isArray(dailyRes.body.records)
      ? dailyRes.body.records
      : null;
  const filteredDailyRecords = rawDailyRecords
    ? filterMandiRecordsByQuery(rawDailyRecords, {
        commodity,
        state,
        district,
        market,
        date: selectedDate
      })
    : [];

  if (filteredDailyRecords.length > 0) {
    mandiAutoRetryCount = 0;
    const responseStatus = dailyRes.body.data_status || 'live';
    const forceNonLiveRecStatus =
      responseStatus === 'cached' || responseStatus === 'stored' || responseStatus === 'reference'
        ? responseStatus
        : null;
    appState.mandiBoard.records = forceNonLiveRecStatus
      ? filteredDailyRecords.map((r) => ({ ...r, data_status: forceNonLiveRecStatus, is_delayed: true }))
      : filteredDailyRecords;
    appState.mandiBoard.dailyStatus = responseStatus;
    appState.mandiBoard.isDelayed = Boolean(
      dailyRes.body.is_delayed ||
        responseStatus === 'cached' ||
        responseStatus === 'delayed' ||
        responseStatus === 'stored' ||
        responseStatus === 'reference'
    );
    appState.mandiBoard.isPrevRetrieved = Boolean(dailyRes.body.is_stored_fallback);
    appState.mandiBoard.isReferenceDataset = responseStatus === 'reference';
    appState.mandiBoard.lastQueryKey = queryKey;
    appState.mandiBoard.reportingDate =
      dailyRes.body.reporting_date || filteredDailyRecords[0]?.reporting_date || '';
    appState.mandiBoard.source =
      dailyRes.body.source || filteredDailyRecords[0]?.source || 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets';
    appState.mandiBoard.sourceUrl =
      dailyRes.body.source_url ||
      (String(appState.mandiBoard.source).toLowerCase().includes('ceda')
        ? 'https://api.ceda.ashoka.edu.in/'
        : 'https://data.gov.in/');
    const rawDailyNotice = dailyRes.body.fallback_reason || dailyRes.body.warning || dailyRes.body.message || '';
    appState.mandiBoard.message = rawDailyNotice
      ? sanitizeMarketNoticeText(rawDailyNotice, getLangPack(), { shortReason: false })
      : '';

    const mbStatus = appState.mandiBoard.dailyStatus;
    sourceRegistry.market = {
      statusKey:
        mbStatus === 'live'
          ? 'status_live'
          : mbStatus === 'delayed' || mbStatus === 'stored'
          ? 'status_delayed'
          : mbStatus === 'historical'
          ? 'status_historical'
          : mbStatus === 'cached'
          ? 'status_cached'
          : 'status_live',
      chipKey:
        mbStatus === 'live'
          ? 'source_chip_market_live'
          : mbStatus === 'cached'
          ? 'source_chip_cached'
          : 'source_chip_delayed',
      sourceName: appState.mandiBoard.source,
      sourceUrl: appState.mandiBoard.sourceUrl,
      reportingDate: appState.mandiBoard.reportingDate || '',
      retrievedAt: appState.mandiBoard.lastCheckedAt || '',
      licence:
        dailyRes.body.licence ||
        (String(appState.mandiBoard.source).toLowerCase().includes('ceda')
          ? 'CEDA Ashoka University Terms (Agmarknet non-commercial use)'
          : 'Government Open Data License - India (GODL)')
    };

    saveMandiBoardCache({
      commodity,
      state,
      district,
      market,
      date: selectedDate,
      records: appState.mandiBoard.records,
      historyRecords: appState.mandiBoard.historyRecords,
      reportingDate: appState.mandiBoard.reportingDate,
      source: dailyRes.body.source
    });
    if (dailyRes.body.is_stored_fallback) {
      scheduleMandiAutoRetry(dailyRes.body.fallback_reason || dailyRes.body.message);
    }
  } else if (dailyRes.ok && dailyRes.body && dailyRes.body.ok && Array.isArray(dailyRes.body.records)) {
    mandiAutoRetryCount = 0;
    appState.mandiBoard.records = [];
    appState.mandiBoard.dailyStatus = 'empty';
    appState.mandiBoard.isDelayed = false;
    appState.mandiBoard.isPrevRetrieved = false;
    appState.mandiBoard.isReferenceDataset = false;
    appState.mandiBoard.lastQueryKey = queryKey;
    appState.mandiBoard.reportingDate = '';
    appState.mandiBoard.source = dailyRes.body.source || 'Agmarknet via data.gov.in';
    appState.mandiBoard.sourceUrl = dailyRes.body.source_url || 'https://data.gov.in/';
    appState.mandiBoard.message = dailyRes.body.message || '';
  } else {
    const rawErr =
      (dailyRes.body && (dailyRes.body.message || dailyRes.body.warning)) ||
      '';
    const errMsg = sanitizeMarketNoticeText(rawErr, getLangPack(), { shortReason: false });
    applyFallbackToMandiBoard(errMsg, { isStatic: false });
    sourceRegistry.market = {
      statusKey: appState.mandiBoard.isReferenceDataset
        ? 'status_reference'
        : appState.mandiBoard.dailyStatus === 'cached'
        ? 'status_cached'
        : 'status_unavailable',
      chipKey: appState.mandiBoard.isReferenceDataset
        ? 'source_chip_reference'
        : appState.mandiBoard.dailyStatus === 'cached'
        ? 'source_chip_cached'
        : 'source_chip_unavailable',
      sourceName: appState.mandiBoard.isReferenceDataset
        ? 'AgroGuide Reference Market Dataset (data/prices.json)'
        : 'Agmarknet (data.gov.in) & CEDA Ashoka Agricultural Markets',
      sourceUrl: appState.mandiBoard.isReferenceDataset ? '' : 'https://data.gov.in/',
      reportingDate: appState.mandiBoard.reportingDate || '',
      retrievedAt: appState.mandiBoard.lastCheckedAt || '',
      licence: 'Government Open Data License - India (GODL) & CEDA Terms'
    };
    scheduleMandiAutoRetry(rawErr);
  }

  await hydrateMandiCedaMetadata();
  await refreshMandiMarketOptions(appState.mandiBoard.records);
  updateSourceChips();
  renderMandiDashboard();
  updateDashboardSummary();
  renderStage3();
  renderStage4();
}

/* ==========================================================================
   9D. PHASE 2: STAGE 2 — DURING CULTIVATION RENDERING & HANDLERS
   ========================================================================== */
function formatShortLocalDate(isoStr, lang = appState.lang) {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return isoStr || '—';
  try {
    const [y, m, d] = isoStr.split('-').map(Number);
    const locale = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(
      new Date(Date.UTC(y, m - 1, d))
    );
  } catch (_) {
    return isoStr;
  }
}

function resolveStage2Crop() {
  if (!CROPS.length) return null;
  const chosen = appState.stage2.cropId
    ? CROPS.find((c) => c.id === appState.stage2.cropId)
    : null;
  if (chosen) return chosen;

  const topRec =
    appState.recommendations && appState.recommendations[0] && appState.recommendations[0].crop;
  if (topRec) return topRec;

  return CROPS[0];
}

function populateStage2CropSelect(t) {
  const sel = document.getElementById('stage2-crop-select');
  if (!sel || !CROPS.length) return;

  const activeCrop = resolveStage2Crop();
  const topId =
    appState.recommendations && appState.recommendations[0] && appState.recommendations[0].crop
      ? appState.recommendations[0].crop.id
      : '';

  sel.innerHTML = '';
  CROPS.forEach((crop) => {
    const opt = document.createElement('option');
    opt.value = crop.id;
    const cropName =
      (t && t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
      (crop.names && crop.names[appState.lang]) ||
      (crop.names && crop.names.en) ||
      crop.id;
    opt.textContent =
      crop.id === topId && t && t.stage2_top_match_suffix
        ? `${cropName} (${t.stage2_top_match_suffix})`
        : cropName;
    sel.appendChild(opt);
  });

  if (activeCrop) sel.value = activeCrop.id;
}

function getLocalizedStage2Speech(cropName, cal, irrig, t) {
  const dayText =
    cal.daysSinceSowing < 0
      ? formatTemplate(t.stage2_day_before_tpl, { days: Math.abs(cal.daysSinceSowing) })
      : formatTemplate(t.stage2_day_elapsed_tpl, { days: cal.daysSinceSowing });

  let stageDesc = '';
  if (cal.currentStage) {
    stageDesc = cal.currentStage.title;
  } else if (cal.phaseStatus === 'pre_sowing') {
    stageDesc = t.stage2_phase_pre_sowing;
  } else if (cal.phaseStatus === 'harvest_window') {
    stageDesc = t.stage2_phase_harvest_ready;
  } else if (cal.nextStage) {
    stageDesc = formatTemplate(t.stage2_phase_between_tpl, {
      stage: cal.nextStage.title,
      day: cal.nextStage.startDay
    });
  }

  let irrigSummary = t.stage2_irrig_msg_unavailable;
  if (irrig.weatherAction === 'hold_rain_expected') {
    irrigSummary = formatTemplate(t.stage2_irrig_msg_hold, {
      rain: irrig.totalRain7d,
      threshold: irrig.thresholdMm
    });
  } else if (irrig.weatherAction === 'irrigate_dry_spell') {
    irrigSummary = formatTemplate(t.stage2_irrig_msg_dry, {
      rain: irrig.totalRain7d
    });
  } else if (irrig.weatherAction === 'monitor_normal') {
    irrigSummary = formatTemplate(t.stage2_irrig_msg_normal, {
      rain: irrig.totalRain7d
    });
  }

  return formatTemplate(t.stage2_speech_tpl, {
    crop: cropName,
    day: dayText,
    stage: stageDesc,
    irrigation: irrigSummary
  });
}

function renderStage2() {
  const t = getLangPack();
  const crop = resolveStage2Crop();
  if (!t || !crop) return;

  populateStage2CropSelect(t);

  const calCropSel = document.getElementById('cal-crop-select');
  if (calCropSel) {
    const stage2Sel = document.getElementById('stage2-crop-select');
    if (stage2Sel) {
      calCropSel.innerHTML = stage2Sel.innerHTML;
      calCropSel.value = crop.id;
    }
  }

  const sowInput = document.getElementById('stage2-sowing-date');
  if (sowInput && sowInput.value !== appState.sowingDate) {
    sowInput.value = appState.sowingDate;
  }
  const calSowInput = document.getElementById('cal-sowing-date');
  if (calSowInput && calSowInput.value !== appState.sowingDate) {
    calSowInput.value = appState.sowingDate;
  }

  const cropName =
    (t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
    (crop.names && crop.names[appState.lang]) ||
    (crop.names && crop.names.en) ||
    crop.id;

  const symCropEl = document.getElementById('symptom-active-crop-name');
  if (symCropEl) symCropEl.textContent = cropName;

  const cal = computeGrowthCalendar(crop.id, appState.sowingDate, CALENDAR_DATA, getTodayISO());
  const irrig = evaluateIrrigationAdvice({
    crop,
    irrigationData: IRRIGATION_DATA,
    irrigationMethod: appState.irrigationMethod,
    soilType: appState.soil,
    daysSinceSowing: cal.daysSinceSowing,
    weatherForecast: appState.weatherForecast,
    weatherMode: appState.weatherMode
  });
  const shcReport = interpretSoilHealth(appState.soilHealthCard, appState.soil);
  const symReport = evaluateSymptomChecklist(
    appState.stage2.selectedSymptoms,
    DISEASES_DATA,
    shcReport
  );

  // Day Tracker summary (both During Cultivation & Crop Calendar pages)
  const dayText =
    cal.daysSinceSowing < 0
      ? formatTemplate(t.stage2_day_before_tpl, { days: Math.abs(cal.daysSinceSowing) })
      : formatTemplate(t.stage2_day_elapsed_tpl, { days: cal.daysSinceSowing });
  let phaseLabel = '—';
  if (cal.currentStage) {
    phaseLabel = formatTemplate(t.stage2_phase_current_tpl, {
      stage: cal.currentStage.title
    });
  } else if (cal.phaseStatus === 'pre_sowing') {
    phaseLabel = t.stage2_phase_pre_sowing;
  } else if (cal.phaseStatus === 'harvest_window') {
    phaseLabel = t.stage2_phase_harvest_ready;
  } else if (cal.nextStage) {
    phaseLabel = formatTemplate(t.stage2_phase_between_tpl, {
      stage: cal.nextStage.title,
      day: cal.nextStage.startDay
    });
  }

  ['stage2-day-badge', 'cal-day-badge'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = dayText;
  });
  ['stage2-current-stage-name', 'cal-current-stage-name'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = phaseLabel;
  });

  // Growth Calendar Card
  const calTypeTag = document.getElementById('stage2-cal-type-tag');
  if (calTypeTag) {
    calTypeTag.textContent = cal.isFallbackSchedule
      ? t.stage2_cal_tag_generic
      : formatTemplate(t.stage2_cal_tag_crop, { crop: cropName });
    calTypeTag.className = 'status-tag is-cached';
  }

  const calProgressEl = document.getElementById('stage2-calendar-progress');
  if (calProgressEl) {
    const startLabel = formatShortLocalDate(cal.sowingDateISO, appState.lang);
    const lastStage = cal.stages[cal.stages.length - 1];
    const endLabel = lastStage ? formatShortLocalDate(lastStage.endDateISO, appState.lang) : '—';
    calProgressEl.innerHTML = `
      <div class="stage2-progress-head">
        <span>${escapeHtml(formatTemplate(t.stage2_cal_progress_tpl, { pct: cal.progressPct }))}</span>
        <span>${escapeHtml(startLabel)} → ${escapeHtml(endLabel)}</span>
      </div>
      <div class="stage2-progress-track" role="progressbar" aria-valuenow="${cal.progressPct}" aria-valuemin="0" aria-valuemax="100">
        <div class="stage2-progress-fill" style="width: ${cal.progressPct}%;"></div>
      </div>
    `;
  }

  const calListEl = document.getElementById('stage2-calendar-stages');
  if (calListEl) {
    calListEl.innerHTML = cal.stages
      .map((st) => {
        const statusClass =
          st.status === 'current' ? 'is-current' : st.status === 'done' ? 'is-done' : '';
        const statusTagClass =
          st.status === 'current'
            ? 'is-live'
            : st.status === 'done'
            ? 'is-verified'
            : '';
        const statusLabel =
          (t.stage2_stage_statuses && t.stage2_stage_statuses[st.status]) || st.status;
        const dateRange = `${formatShortLocalDate(st.startDateISO, appState.lang)} – ${formatShortLocalDate(st.endDateISO, appState.lang)}`;
        const dayRange = formatTemplate(t.detail_stage_day_tpl, {
          start: st.startDay,
          end: st.endDay
        });

        return `
          <div class="stage2-stage-row ${statusClass}" role="listitem">
            <div class="stage2-stage-main">
              <span class="stage2-stage-title">${escapeHtml(st.title)}</span>
              <span class="field-hint">${escapeHtml(dayRange)} · ${escapeHtml(dateRange)}</span>
            </div>
            <div class="stage2-stage-meta">
              <span class="status-tag ${statusTagClass}">${escapeHtml(statusLabel)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Irrigation Advisor Card
  const irrigTagEl = document.getElementById('stage2-irrig-weather-tag');
  if (irrigTagEl) {
    if (irrig.weatherMode === 'live') {
      irrigTagEl.textContent = t.source_chip_live;
      irrigTagEl.className = 'status-tag is-live';
    } else if (irrig.weatherMode === 'cached') {
      irrigTagEl.textContent = t.source_chip_cached;
      irrigTagEl.className = 'status-tag is-cached';
    } else {
      irrigTagEl.textContent = t.source_chip_unavailable;
      irrigTagEl.className = 'status-tag';
    }
  }

  const irrigDecisionEl = document.getElementById('stage2-irrig-decision');
  if (irrigDecisionEl) {
    let badgeText = t.stage2_irrig_badge_monitor;
    let badgeClass = 'is-sow';
    let msgText = '';

    if (irrig.weatherAction === 'hold_rain_expected') {
      badgeText = t.stage2_irrig_badge_hold;
      badgeClass = 'is-sow';
      msgText = formatTemplate(t.stage2_irrig_msg_hold, {
        rain: irrig.totalRain7d,
        threshold: irrig.thresholdMm
      });
    } else if (irrig.weatherAction === 'irrigate_dry_spell') {
      badgeText = t.stage2_irrig_badge_dry;
      badgeClass = 'is-wait';
      msgText = formatTemplate(t.stage2_irrig_msg_dry, {
        rain: irrig.totalRain7d
      });
    } else if (irrig.weatherAction === 'monitor_normal') {
      badgeText = t.stage2_irrig_badge_monitor;
      badgeClass = 'is-sow';
      msgText = formatTemplate(t.stage2_irrig_msg_normal, {
        rain: irrig.totalRain7d
      });
    } else {
      badgeText = t.source_chip_unavailable;
      badgeClass = 'is-wait';
      msgText = t.stage2_irrig_msg_unavailable;
    }

    const heatNote = irrig.highHeatStress
      ? `<p class="sow-warning">${escapeHtml(
          formatTemplate(t.stage2_irrig_heat_note, { temp: irrig.maxTemp7d })
        )}</p>`
      : '';

    irrigDecisionEl.innerHTML = `
      <div class="sow-advisory-top">
        <span class="dash-label">${escapeHtml(t.stage2_irrig_decision_label)}</span>
        <span class="sow-badge ${badgeClass}">${escapeHtml(badgeText)}</span>
      </div>
      <p class="sow-reason">${escapeHtml(msgText)}</p>
      ${heatNote}
    `;
  }

  const irrigDetailsEl = document.getElementById('stage2-irrig-details');
  if (irrigDetailsEl) {
    const activeStageLabel =
      (t.detail_irrigation_stages && t.detail_irrigation_stages[irrig.irrigationStage]) ||
      irrig.irrigationStage;
    const soilLabel = (t.soils && t.soils[appState.soil]) || appState.soil;
    const soilNote =
      irrig.soilRetentionType === 'high_retention'
        ? formatTemplate(t.stage2_irrig_soil_heavy, { soil: soilLabel })
        : irrig.soilRetentionType === 'fast_draining'
        ? formatTemplate(t.stage2_irrig_soil_light, { soil: soilLabel })
        : formatTemplate(t.stage2_irrig_soil_balanced, { soil: soilLabel });

    const dripNote = irrig.dripMethodMismatch
      ? `<p class="sow-warning">${escapeHtml(
          formatTemplate(t.stage2_irrig_drip_mismatch, { crop: cropName })
        )}</p>`
      : irrig.dripStatus === 'suitable'
      ? `<span><strong>${escapeHtml(t.detail_irrigation_drip_yes)}</strong></span>`
      : irrig.dripStatus === 'basin_preferred'
      ? `<span><strong>${escapeHtml(t.detail_irrigation_drip_no)}</strong></span>`
      : '';

    const practices = irrig.waterSavingPractices.length
      ? `<span><strong>${escapeHtml(t.detail_irrigation_practices_label)}</strong> ${escapeHtml(
          irrig.waterSavingPractices.join(' · ')
        )}</span>`
      : '';

    irrigDetailsEl.innerHTML = `
      <div class="intel-head">
        <span class="intel-title">${escapeHtml(
          formatTemplate(t.stage2_irrig_active_stage_tpl, { stage: activeStageLabel })
        )}</span>
      </div>
      <div class="intel-kv-list">
        <span>${escapeHtml(soilNote)}</span>
        ${dripNote}
        ${practices}
      </div>
    `;
  }

  const irrigStagesEl = document.getElementById('stage2-irrig-stages');
  if (irrigStagesEl) {
    const waterLabel = (t.water_levels && t.water_levels[crop.waterNeed]) || String(crop.waterNeed);
    if (irrig.stages) {
      irrigStagesEl.innerHTML = Object.entries(irrig.stages)
        .map(([k, desc]) => {
          const sLabel = (t.detail_irrigation_stages && t.detail_irrigation_stages[k]) || k;
          const isCurrent = k === irrig.irrigationStage;
          return `<span>${isCurrent ? '▶ ' : ''}<strong>${escapeHtml(sLabel)}:</strong> ${escapeHtml(desc)}</span>`;
        })
        .join('');
    } else {
      irrigStagesEl.innerHTML = `<p class="field-hint">${escapeHtml(
        formatTemplate(t.detail_irrigation_generic, { water: waterLabel })
      )}</p>`;
    }
  }

  // Safe Symptom Checklist
  document.querySelectorAll('#stage2-symptom-form .symptom-checkbox').forEach((cb) => {
    cb.checked = appState.stage2.selectedSymptoms.includes(cb.value);
  });

  const symResultsEl = document.getElementById('stage2-symptom-results');
  if (symResultsEl) {
    if (symReport.selectedCount === 0) {
      symResultsEl.innerHTML = `<p class="field-hint">${escapeHtml(t.stage2_sym_none_selected)}</p>`;
    } else {
      symResultsEl.innerHTML = symReport.findings
        .map((finding) => {
          const symPack =
            (t.stage2_sym_guides && t.stage2_sym_guides[finding.symptomId]) || {};
          const title = symPack.title || finding.symptomId;
          const causes = Array.isArray(symPack.causes) ? symPack.causes : [];
          const steps = Array.isArray(symPack.steps) ? symPack.steps : [];

          let soilNoteHtml = '';
          if (finding.soilCrossNote === 'low_n_or_oc') {
            soilNoteHtml = `<p class="sow-warning">${escapeHtml(t.stage2_sym_shc_low_n)}</p>`;
          } else if (finding.soilCrossNote === 'ph_imbalance') {
            soilNoteHtml = `<p class="sow-warning">${escapeHtml(t.stage2_sym_shc_ph)}</p>`;
          }

          return `
            <div class="stage2-finding-card">
              <div class="intel-head">
                <span class="intel-title">${escapeHtml(title)}</span>
                <span class="status-tag">${escapeHtml(t.status_sample)}</span>
              </div>
              ${
                causes.length
                  ? `<div class="intel-kv-list"><strong>${escapeHtml(
                      t.stage2_sym_causes_label
                    )}</strong> ${escapeHtml(causes.join(' · '))}</div>`
                  : ''
              }
              ${soilNoteHtml}
              ${
                steps.length
                  ? `<div>
                      <strong class="shc-mini-label">${escapeHtml(t.stage2_sym_steps_label)}</strong>
                      <ul class="stage2-finding-list">
                        ${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                      </ul>
                    </div>`
                  : ''
              }
            </div>
          `;
        })
        .join('');
    }
  }

  // Listen button visibility & handler
  const listenBtn = document.getElementById('stage2-listen-btn');
  if (listenBtn) {
    listenBtn.hidden = !canListenForLanguage();
    listenBtn.onclick = () => {
      speakSection('section:stage2', listenBtn);
    };
  }
  const calListenBtn = document.getElementById('cal-listen-btn');
  if (calListenBtn) {
    calListenBtn.hidden = !canListenForLanguage();
    calListenBtn.onclick = () => {
      speakSection('section:calendar', calListenBtn);
    };
  }
}

/* ==========================================================================
   9E. PHASE 3: STAGE 3 (BEFORE HARVEST) & STAGE 4 (AFTER HARVEST)
   ========================================================================== */
function getActiveDailyMarketRecordsForCrop(crop) {
  if (!crop) return [];
  const entry = appState.marketDataByCrop && appState.marketDataByCrop[crop.id];
  if (entry && Array.isArray(entry.dailyRecords) && entry.dailyRecords.length > 0) {
    return entry.dailyRecords;
  }
  const boardCrop = resolveCropByQuery(appState.mandiBoard.commodity);
  if (
    boardCrop &&
    boardCrop.id === crop.id &&
    Array.isArray(appState.mandiBoard.records) &&
    appState.mandiBoard.records.length > 0
  ) {
    return appState.mandiBoard.records;
  }
  return [];
}

function populateStage3CropSelect(t) {
  const sel = document.getElementById('stage3-crop-select');
  if (!sel || !CROPS.length) return;

  const activeCrop = resolveStage2Crop();
  const topId =
    appState.recommendations && appState.recommendations[0] && appState.recommendations[0].crop
      ? appState.recommendations[0].crop.id
      : '';

  sel.innerHTML = '';
  CROPS.forEach((crop) => {
    const opt = document.createElement('option');
    opt.value = crop.id;
    const cropName =
      (t && t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
      (crop.names && crop.names[appState.lang]) ||
      (crop.names && crop.names.en) ||
      crop.id;
    opt.textContent =
      crop.id === topId && t && t.stage2_top_match_suffix
        ? `${cropName} (${t.stage2_top_match_suffix})`
        : cropName;
    sel.appendChild(opt);
  });

  if (activeCrop) sel.value = activeCrop.id;
}

async function fetchStage3NearbyApmcForCrop(crop, forceRefresh = false) {
  if (!crop) return;
  const apiBase = getMarketApiBase();
  const stateName = getStateDisplayName(appState.state);
  const commodityName = (crop.names && crop.names.en) || crop.id;

  if (apiBase === null || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    renderStage3();
    renderStage4();
    return;
  }

  try {
    const qp = new URLSearchParams({ state: stateName, commodity: commodityName, limit: '20' });
    if (forceRefresh) qp.set('refresh', '1');
    const r = await fetch(`${apiBase}/api/markets/prices?${qp.toString()}`, { cache: 'no-cache' });
    const j = await r.json().catch(() => null);
    if (r.ok && j && Array.isArray(j.records)) {
      const prev = appState.marketDataByCrop[crop.id] || {
        dailyRecords: [],
        historyRecords: [],
        dailyStatus: 'unavailable',
        historyStatus: 'unavailable'
      };
      appState.marketDataByCrop[crop.id] = {
        ...prev,
        dailyRecords: j.records,
        dailyStatus: j.data_status || prev.dailyStatus
      };
    }
  } catch (_) {}

  renderStage3();
  renderStage4();
}

function renderStage3() {
  const t = getLangPack();
  const crop = resolveStage2Crop();
  if (!t || !crop) return;

  populateStage3CropSelect(t);

  const cropName =
    (t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
    (crop.names && crop.names[appState.lang]) ||
    (crop.names && crop.names.en) ||
    crop.id;

  const readiness = evaluateHarvestReadiness({
    crop,
    sowingDateISO: appState.sowingDate,
    weatherForecast: appState.weatherForecast,
    weatherMode: appState.weatherMode,
    referenceDateISO: getTodayISO()
  });

  const records = getActiveDailyMarketRecordsForCrop(crop);
  const marketSummary = summarizeNearbyMarketOptions({ records, crop });

  // Harvest Window header badge
  const badgeEl = document.getElementById('stage3-harvest-badge');
  const windowLabelEl = document.getElementById('stage3-harvest-window-label');
  if (badgeEl) {
    if (readiness.readinessStatus === 'not_sown_yet') {
      badgeEl.textContent = formatTemplate(t.stage2_day_before_tpl, {
        days: Math.abs(readiness.daysSinceSowing)
      });
    } else if (readiness.readinessStatus === 'in_harvest_window') {
      badgeEl.textContent = t.stage3_badge_ready_window;
    } else if (readiness.readinessStatus === 'overdue_check') {
      badgeEl.textContent = t.stage3_badge_overdue;
    } else if (readiness.readinessStatus === 'approaching_window') {
      badgeEl.textContent = formatTemplate(t.stage3_badge_days_left_tpl, {
        days: readiness.daysToWindowStart
      });
    } else {
      badgeEl.textContent = formatTemplate(t.stage3_badge_days_left_tpl, {
        days: readiness.daysToWindowStart
      });
    }
  }
  if (windowLabelEl) {
    windowLabelEl.textContent = formatTemplate(t.stage3_window_dates_tpl, {
      start: formatShortLocalDate(readiness.windowStartISO, appState.lang),
      expected: formatShortLocalDate(readiness.expectedISO, appState.lang),
      end: formatShortLocalDate(readiness.windowEndISO, appState.lang)
    });
  }

  // Drying Weather tag & card
  const wTag = document.getElementById('stage3-weather-tag');
  if (wTag) {
    if (readiness.weatherMode === 'live') {
      wTag.textContent = t.source_chip_live;
      wTag.className = 'status-tag is-live';
    } else if (readiness.weatherMode === 'cached') {
      wTag.textContent = t.source_chip_cached;
      wTag.className = 'status-tag is-cached';
    } else {
      wTag.textContent = t.source_chip_unavailable;
      wTag.className = 'status-tag';
    }
  }

  const wBox = document.getElementById('stage3-weather-window');
  let weatherSpeechText = t.stage3_weather_unavail;
  if (wBox) {
    let wBadge = t.source_chip_unavailable;
    let wClass = 'is-wait';
    let wReason = t.stage3_weather_unavail;

    if (readiness.weatherStatus === 'dry_favorable') {
      wBadge = t.stage3_weather_dry_badge;
      wClass = 'is-sow';
      wReason = formatTemplate(t.stage3_weather_dry_msg, { rain: readiness.totalRain7d });
    } else if (readiness.weatherStatus === 'rain_delay_risk') {
      wBadge = t.stage3_weather_rain_badge;
      wClass = 'is-wait';
      wReason = formatTemplate(t.stage3_weather_rain_msg, {
        rain: readiness.totalRain7d,
        maxRain: readiness.maxDailyRain
      });
    } else if (readiness.weatherStatus === 'moderate_watch') {
      wBadge = t.stage3_weather_mod_badge;
      wClass = 'is-sow';
      wReason = formatTemplate(t.stage3_weather_mod_msg, { rain: readiness.totalRain7d });
    }
    weatherSpeechText = wReason;

    wBox.innerHTML = `
      <div class="sow-advisory-top">
        <span class="dash-label">${escapeHtml(t.stage3_weather_window_label)}</span>
        <span class="sow-badge ${wClass}">${escapeHtml(wBadge)}</span>
      </div>
      <p class="sow-reason">${escapeHtml(wReason)}</p>
    `;
  }

  const matBox = document.getElementById('stage3-maturity-checklist');
  if (matBox) {
    const signs =
      (t.stage3_maturity_signs && t.stage3_maturity_signs[crop.id]) ||
      (t.stage3_maturity_signs && t.stage3_maturity_signs.default) ||
      [];
    matBox.innerHTML = `
      <div class="intel-head">
        <span class="intel-title">${escapeHtml(
          formatTemplate(t.stage3_maturity_heading_tpl, { crop: cropName })
        )}</span>
      </div>
      <ul class="stage2-finding-list">
        ${signs.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
      </ul>
      <p class="field-hint">${escapeHtml(t.stage3_storage_note)}</p>
    `;
  }

  // MSP & Nearby APMC summary
  const mspStrip = document.getElementById('stage3-msp-summary');
  if (mspStrip) {
    const mspText =
      marketSummary.mspValue && marketSummary.mspValue > 0
        ? formatTemplate(t.stage3_msp_val_tpl, {
            msp: formatINR(marketSummary.mspValue),
            year: marketSummary.mspYear
          })
        : t.msp_none_crop;
    mspStrip.innerHTML = `
      <span class="status-tag is-verified">${escapeHtml(t.mandi_msp_badge)}</span>
      <span class="mandi-msp-text">${escapeHtml(mspText)}</span>
    `;
  }

  const mktBox = document.getElementById('stage3-market-compare');
  if (mktBox) {
    if (!marketSummary.hasMarketRecords) {
      mktBox.innerHTML = `
        <p class="field-hint">${escapeHtml(
          formatTemplate(t.stage3_market_unavailable, { crop: cropName })
        )}</p>
      `;
    } else {
      let mspGapHtml = '';
      if (marketSummary.vsMspINR !== null) {
        if (marketSummary.vsMspINR >= 0) {
          mspGapHtml = `<span class="crop-risk-ok">${escapeHtml(
            formatTemplate(t.stage3_above_msp_tpl, {
              diff: formatINR(marketSummary.vsMspINR)
            })
          )}</span>`;
        } else {
          mspGapHtml = `<span class="sow-warning">${escapeHtml(
            formatTemplate(t.stage3_below_msp_tpl, {
              diff: formatINR(Math.abs(marketSummary.vsMspINR))
            })
          )}</span>`;
        }
      }

      const rowsHtml = marketSummary.sortedMarkets
        .slice(0, 5)
        .map((m) => {
          const statusLabel = m.is_delayed ? t.status_delayed : t.status_live;
          const statusClass = m.is_delayed ? 'is-delayed' : 'is-live';
          return `
            <div class="stage3-market-row">
              <div>
                <strong>${escapeHtml(m.market)}</strong>${m.district ? ` (${escapeHtml(m.district)})` : ''}
                <div class="field-hint">${escapeHtml(m.reporting_date || '—')} · ${escapeHtml(m.source)}</div>
              </div>
              <div class="stage2-stage-meta">
                <strong>${formatINR(m.modal_price)}/qtl</strong>
                <span class="status-tag ${statusClass}">${escapeHtml(statusLabel)}</span>
              </div>
            </div>
          `;
        })
        .join('');

      mktBox.innerHTML = `
        <div class="intel-head">
          <span class="intel-title">${escapeHtml(
            formatTemplate(t.stage3_best_market_tpl, {
              market: marketSummary.bestMarket.market,
              price: formatINR(marketSummary.bestMarket.modal_price)
            })
          )}</span>
          ${
            marketSummary.marketCount >= 2
              ? `<span class="status-tag">${escapeHtml(
                  formatTemplate(t.stage3_spread_tpl, {
                    spread: formatINR(marketSummary.spreadINR)
                  })
                )}</span>`
              : ''
          }
        </div>
        ${mspGapHtml}
        <div class="stage3-market-list">${rowsHtml}</div>
      `;
    }
  }

  const listenBtn = document.getElementById('stage3-listen-btn');
  if (listenBtn) {
    listenBtn.hidden = !canListenForLanguage();
    listenBtn.onclick = () => {
      speakSection('section:stage3', listenBtn);
    };
  }
}

function renderStage4() {
  const t = getLangPack();
  const crop = resolveStage2Crop();
  if (!t || !crop) return;

  const cropName =
    (t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
    (crop.names && crop.names[appState.lang]) ||
    (crop.names && crop.names.en) ||
    crop.id;

  const records = getActiveDailyMarketRecordsForCrop(crop);
  const marketSummary = summarizeNearbyMarketOptions({ records, crop });
  const mspVal = crop.mspINR && crop.mspINR.value ? Number(crop.mspINR.value) : null;

  // Optional 1-tap Govt MSP button
  const useMspBtn = document.getElementById('stage4-use-msp-btn');
  const priceInput = document.getElementById('stage4-price-qtl');
  if (useMspBtn) {
    if (mspVal && mspVal > 0) {
      useMspBtn.textContent = formatTemplate(t.stage4_use_msp_btn_tpl, {
        msp: formatINR(mspVal)
      });
      useMspBtn.hidden = false;
      useMspBtn.onclick = () => {
        appState.stage4.priceQtl = mspVal;
        if (priceInput) priceInput.value = String(mspVal);
        saveFarmerProfile();
        renderStage4();
      };
    } else {
      useMspBtn.hidden = true;
    }
  }

  // Populate placeholder from verified APMC rate if available
  if (priceInput) {
    priceInput.placeholder =
      marketSummary.bestMarket && marketSummary.bestMarket.modal_price
        ? String(marketSummary.bestMarket.modal_price)
        : mspVal
        ? String(mspVal)
        : 'e.g. 3400';
  }

  const effectiveRate =
    appState.stage4.priceQtl !== '' && Number(appState.stage4.priceQtl) > 0
      ? Number(appState.stage4.priceQtl)
      : marketSummary.bestMarket && marketSummary.bestMarket.modal_price
      ? Number(marketSummary.bestMarket.modal_price)
      : 0;

  const netCalc = calculateNetSaleComparison({
    quantityQtl: appState.stage4.qtyQtl,
    pricePerQtl: effectiveRate,
    transportCostINR: appState.stage4.transportINR,
    mandiFeeINR: appState.stage4.feesINR,
    storageCostINR: appState.stage4.storageINR,
    markets: marketSummary.sortedMarkets
  });

  const netBox = document.getElementById('stage4-net-results');
  if (netBox) {
    if (!netCalc.hasValidInputs) {
      netBox.innerHTML = `<p class="field-hint">${escapeHtml(t.stage4_enter_rate_prompt)}</p>`;
    } else {
      const rateSourceNote =
        appState.stage4.priceQtl !== '' && Number(appState.stage4.priceQtl) > 0
          ? t.stage4_rate_source_entered
          : formatTemplate(t.stage4_rate_source_apmc_tpl, {
              market: marketSummary.bestMarket ? marketSummary.bestMarket.market : ''
            });

      netBox.innerHTML = `
        <p class="field-hint">${escapeHtml(rateSourceNote)}</p>
        <div class="stage4-net-summary">
          <div class="stage4-net-metric">
            <span class="shc-mini-label">${escapeHtml(t.stage4_gross_label)}</span>
            <strong>${formatINR(netCalc.grossRevenueINR)}</strong>
          </div>
          <div class="stage4-net-metric">
            <span class="shc-mini-label">${escapeHtml(t.stage4_costs_label)}</span>
            <strong>− ${formatINR(netCalc.totalPostHarvestCostINR)}</strong>
          </div>
          <div class="stage4-net-metric is-highlight">
            <span class="shc-mini-label">${escapeHtml(t.stage4_net_label)}</span>
            <strong>${formatINR(netCalc.netProceedsINR)}</strong>
            <span class="field-hint">${escapeHtml(
              formatTemplate(t.stage4_net_per_qtl_tpl, {
                rate: formatINR(netCalc.netPerQtlINR)
              })
            )}</span>
          </div>
        </div>
      `;
    }
  }

  const mktNetWrap = document.getElementById('stage4-market-net-table');
  if (mktNetWrap) {
    if (netCalc.marketComparisons.length > 0 && netCalc.quantityQtl > 0) {
      mktNetWrap.innerHTML = `
        <strong class="shc-mini-label">${escapeHtml(
          formatTemplate(t.stage4_market_net_heading_tpl, { qty: netCalc.quantityQtl })
        )}</strong>
        ${netCalc.marketComparisons
          .map(
            (mc) => `
          <div class="stage3-market-row">
            <span><strong>${escapeHtml(mc.market)}</strong> (${formatINR(mc.modal_price)}/qtl)</span>
            <strong>${formatINR(mc.netProceedsINR)} ${escapeHtml(t.stage4_net_short)}</strong>
          </div>`
          )
          .join('')}
      `;
      mktNetWrap.hidden = false;
    } else {
      mktNetWrap.hidden = true;
      mktNetWrap.innerHTML = '';
    }
  }

  // Government Support Schemes
  const schemesBox = document.getElementById('stage4-schemes-list');
  if (schemesBox) {
    const filtered = filterRelevantSchemes(SCHEMES_DATA, {
      stateKey: appState.state,
      farmerCategory: appState.stage4.farmerCategory
    });

    schemesBox.innerHTML = filtered.schemes
      .map((sch) => {
        const sLoc = (t.stage4_scheme_items && t.stage4_scheme_items[sch.id]) || {};
        const name = sLoc.name || sch.name;
        const benefit = sLoc.benefit || sch.benefit;
        const eligibility = sLoc.eligibility || sch.eligibility;
        const docs = Array.isArray(sLoc.documents) ? sLoc.documents : sch.documents || [];
        const apply = sLoc.howToApply || sch.howToApply;
        return `
          <article class="stage4-scheme-card">
            <div class="intel-head">
              <span class="stage4-scheme-title">${escapeHtml(name)}</span>
            </div>
            <p class="stage4-scheme-meta"><strong>${escapeHtml(t.stage4_scheme_benefit_label)}</strong> ${escapeHtml(benefit)}</p>
            <p class="stage4-scheme-meta"><strong>${escapeHtml(t.stage4_scheme_elig_label)}</strong> ${escapeHtml(eligibility)}</p>
            <p class="field-hint"><strong>${escapeHtml(t.stage4_scheme_docs_label)}</strong> ${escapeHtml(docs.join(', '))}</p>
            <p class="field-hint">${escapeHtml(apply)}</p>
            <div>
              <a href="${escapeHtml(sch.officialUrl)}" target="_blank" rel="noopener noreferrer" class="text-link">
                ${escapeHtml(t.stage4_scheme_visit_portal)} (${escapeHtml(sch.officialUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''))}) ↗
              </a>
            </div>
          </article>
        `;
      })
      .join('');
  }

  const listenBtn = document.getElementById('stage4-listen-btn');
  if (listenBtn) {
    listenBtn.hidden = !canListenForLanguage();
    listenBtn.onclick = () => {
      speakSection('section:stage4', listenBtn);
    };
  }
}

async function initApp() {
  initOfflineSupport();
  initLanguageSwitcher();

  appState.lang = loadSavedLanguage();
  loadSavedProfile();
  loadSavedAssumptions();

  // Source dialog bindings
  document.querySelectorAll('.source-chip[data-source-id]').forEach((chip) => {
    chip.addEventListener('click', () => {
      openSourceDialog(chip.getAttribute('data-source-id'));
    });
  });

  const closeBtn = document.getElementById('source-close-btn');
  const closeX = document.getElementById('source-close-x');
  const sourceDialog = document.getElementById('source-dialog');
  if (closeBtn) closeBtn.addEventListener('click', closeSourceDialog);
  if (closeX) closeX.addEventListener('click', closeSourceDialog);
  if (sourceDialog) {
    sourceDialog.addEventListener('click', (e) => {
      if (e.target === sourceDialog) closeSourceDialog();
    });
  }

  const cropDetailDialog = document.getElementById('crop-detail-dialog');
  const cropDetailCloseX = document.getElementById('crop-detail-close-x');
  const cropDetailCloseBtn = document.getElementById('crop-detail-close-btn');
  if (cropDetailCloseX) cropDetailCloseX.addEventListener('click', closeCropDetailDialog);
  if (cropDetailCloseBtn) cropDetailCloseBtn.addEventListener('click', closeCropDetailDialog);
  if (cropDetailDialog) {
    cropDetailDialog.addEventListener('click', (e) => {
      if (e.target === cropDetailDialog) closeCropDetailDialog();
    });
  }

  // Farm Profile controls
  const stateSelect = document.getElementById('profile-state');
  const districtSelect = document.getElementById('profile-district');
  const landSizeInput = document.getElementById('profile-land-size');

  if (stateSelect) {
    stateSelect.value = appState.state;
    populateDistrictSelect(appState.state, appState.district);
    stateSelect.addEventListener('change', (e) => {
      appState.state = e.target.value;
      appState.detectedStateName = '';
      appState.customLocation = null;
      appState.taluk = '';
      appState.village = '';
      appState.weatherForecast = null;
      appState.weatherMode = 'unavailable';
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();
      populateDistrictSelect(appState.state, appState.district);
      populateLocationDropdowns({ preserveDetected: false });
      saveFarmerProfile();
      syncProfileToServerIfLoggedIn();
      updateDashboardSummary();
      runRecommendation(false, false);
      fetchWeatherForecast();
    });
  }

  if (districtSelect) {
    districtSelect.addEventListener('change', (e) => {
      appState.district = e.target.value;
      appState.customLocation = null;
      appState.taluk = '';
      appState.village = '';
      appState.weatherForecast = null;
      appState.weatherMode = 'unavailable';
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();
      populateLocationDropdowns({ preserveDetected: false });
      saveFarmerProfile();
      syncProfileToServerIfLoggedIn();
      updateDashboardSummary();
      runRecommendation(false, false);
      fetchWeatherForecast();
      if (appState.state === 'karnataka' && getKarnatakaMandiDistricts().includes(appState.district)) {
        appState.mandiBoard.district = appState.district;
        appState.mandiBoard.market = '';
        populateMandiDistrictSelect();
        loadMandiDashboard({ compareNearby: false });
      }
    });
  }

  if (landSizeInput) {
    landSizeInput.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (val > 0) {
        appState.landSize = val;
        syncLandSizeUI();
        saveFarmerProfile();
        runRecommendation(false, true);
      }
    });
  }

  document.querySelectorAll('.acre-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      appState.landSize = Number(chip.dataset.acres);
      syncLandSizeUI();
      saveFarmerProfile();
      runRecommendation(false, true);
    });
  });

  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.listen-btn[data-speech-key]').forEach((btn) => {
      const key = btn.getAttribute('data-speech-key');
      if (!key) return;
      btn.onclick = () => {
        speakSection(key, btn);
      };
    });
    document.querySelectorAll('.voice-stop-btn[data-stop-for]').forEach((btn) => {
      btn.onclick = () => {
        stopSpeech();
      };
    });
  }
  syncAllSectionListenVisibility();

  // Part 3 Weather Location Correction & Refresh Controls
  const weatherLocForm = document.getElementById('weather-loc-form');
  const weatherVillageInput = document.getElementById('weather-village-input');
  if (weatherLocForm && weatherVillageInput) {
    weatherLocForm.addEventListener('submit', (e) => {
      e.preventDefault();
      resolveCustomVillage(weatherVillageInput.value);
    });
  }

  const weatherResetBtn = document.getElementById('weather-reset-loc-btn');
  if (weatherResetBtn) {
    weatherResetBtn.addEventListener('click', () => {
      appState.customLocation = null;
      appState.detectedStateName = '';
      if (weatherVillageInput) weatherVillageInput.value = '';
      const fb = document.getElementById('weather-loc-feedback');
      if (fb) fb.hidden = true;
      setGpsUiStatus('', 'info');
      renderLiveGpsSummaryBanner();
      saveFarmerProfile();
      fetchWeatherForecast();
    });
  }

  const weatherRefreshBtn = document.getElementById('weather-refresh-btn');
  if (weatherRefreshBtn) {
    weatherRefreshBtn.addEventListener('click', () => {
      if (isLiveGpsLocationActive()) {
        detectAndApplyLiveLocation();
      } else {
        fetchWeatherForecast();
      }
    });
  }

  // Mobile navigation toggle
  const navToggle = document.getElementById('nav-toggle');
  const navMenu = document.getElementById('nav-menu');
  if (navToggle && navMenu) {
    navToggle.addEventListener('click', () => {
      const expanded = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!expanded));
      navMenu.classList.toggle('is-open', !expanded);
    });

    navMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navToggle.setAttribute('aria-expanded', 'false');
        navMenu.classList.remove('is-open');
      });
    });
  }

  // Find My Crop form controls
  const soilSelect = document.getElementById('soil-select');
  if (soilSelect) {
    soilSelect.addEventListener('change', (e) => {
      appState.soil = e.target.value;
      saveFarmerProfile();
      renderSoilHealthInterpreter();
      renderStage2();
    });
  }

  const irrigationSelect = document.getElementById('irrigation-select');
  if (irrigationSelect) {
    irrigationSelect.addEventListener('change', (e) => {
      appState.irrigationMethod = e.target.value;
      saveFarmerProfile();
      runRecommendation(false, true);
      renderStage2();
    });
  }

  const seasonButtons = document.querySelectorAll('[data-season]');
  const seasonHint = document.getElementById('season-hint');
  seasonButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const selectedSeason = btn.dataset.season;
      appState.season = selectedSeason;
      saveFarmerProfile();

      seasonButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });

      const t = getLangPack();
      if (seasonHint && t && t.season_hints && t.season_hints[selectedSeason]) {
        seasonHint.textContent = t.season_hints[selectedSeason];
      }
      renderWeatherUI();
    });
  });

  const rainfallSlider = document.getElementById('rainfall-slider');
  const rainfallOutput = document.getElementById('rainfall-value');
  if (rainfallSlider && rainfallOutput) {
    rainfallSlider.addEventListener('input', () => {
      appState.rainfall = Number(rainfallSlider.value);
      saveFarmerProfile();
      const t = getLangPack();
      rainfallOutput.textContent = `${formatIndianNumber(appState.rainfall)} ${(t && t.unit_mm) || 'mm'}`;
    });
  }

  document.querySelectorAll('[data-water]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.water = Number(btn.dataset.water);
      saveFarmerProfile();
      document.querySelectorAll('[data-water]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderWeatherUI();
    });
  });

  const cropForm = document.getElementById('crop-form');
  if (cropForm) {
    cropForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveFarmerProfile();
      runRecommendation(true);
    });
  }

  // Part 4 Sowing Date, Optional Soil Health Card & Market Refresh controls
  const sowingInput = document.getElementById('sowing-date-input');
  const stage2SowInput = document.getElementById('stage2-sowing-date');
  if (sowingInput) {
    sowingInput.addEventListener('change', (e) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
        appState.sowingDate = e.target.value;
        if (stage2SowInput) stage2SowInput.value = e.target.value;
        saveFarmerProfile();
        runRecommendation(false, true);
        renderStage2();
        renderStage3();
      }
    });
  }

  // Stage 2 Crop Selector, Sowing Date Sync & Symptom Checkboxes
  const stage2CropSelect = document.getElementById('stage2-crop-select');
  const stage3CropSelect = document.getElementById('stage3-crop-select');
  const calCropSelect = document.getElementById('cal-crop-select');
  const calSowInput = document.getElementById('cal-sowing-date');

  if (calCropSelect) {
    calCropSelect.addEventListener('change', (e) => {
      appState.stage2.cropId = e.target.value;
      saveFarmerProfile();
      renderStage2();
      renderStage3();
      renderStage4();
    });
  }

  if (stage2CropSelect) {
    stage2CropSelect.addEventListener('change', (e) => {
      appState.stage2.cropId = e.target.value;
      saveFarmerProfile();
      renderStage2();
      renderStage3();
      renderStage4();
    });
  }

  if (stage3CropSelect) {
    stage3CropSelect.addEventListener('change', (e) => {
      appState.stage2.cropId = e.target.value;
      saveFarmerProfile();
      renderStage2();
      renderStage3();
      renderStage4();
    });
  }

  const handleSowingDateChange = (val) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      appState.sowingDate = val;
      if (sowingInput) sowingInput.value = val;
      if (stage2SowInput) stage2SowInput.value = val;
      if (calSowInput) calSowInput.value = val;
      saveFarmerProfile();
      runRecommendation(false, true);
      renderStage2();
      renderStage3();
    }
  };

  if (stage2SowInput) {
    stage2SowInput.addEventListener('change', (e) => handleSowingDateChange(e.target.value));
  }
  if (calSowInput) {
    calSowInput.addEventListener('change', (e) => handleSowingDateChange(e.target.value));
  }

  const stage2SymptomForm = document.getElementById('stage2-symptom-form');
  if (stage2SymptomForm) {
    stage2SymptomForm.addEventListener('change', () => {
      const checked = Array.from(
        stage2SymptomForm.querySelectorAll('.symptom-checkbox:checked')
      ).map((cb) => cb.value);
      appState.stage2.selectedSymptoms = checked;
      saveFarmerProfile();
      renderStage2();
    });
  }

  // Stage 3 Nearby APMC check & full board jump
  const stage3RefreshApmcBtn = document.getElementById('stage3-refresh-apmc-btn');
  if (stage3RefreshApmcBtn) {
    stage3RefreshApmcBtn.addEventListener('click', () => {
      fetchStage3NearbyApmcForCrop(resolveStage2Crop(), true);
    });
  }
  const stage3OpenMandiLink = document.getElementById('stage3-open-mandi-link');
  if (stage3OpenMandiLink) {
    stage3OpenMandiLink.addEventListener('click', () => {
      const crop = resolveStage2Crop();
      const cropInput = document.getElementById('mandi-crop-input');
      if (crop && cropInput) {
        cropInput.value = (crop.names && crop.names.en) || crop.id;
        loadMandiDashboard({ compareNearby: true, forceRefresh: true });
      }
    });
  }

  // Stage 4 Net Sale Calculator & Validation Controls
  const s4ValidMsg = document.getElementById('stage4-validation-msg');
  [
    ['stage4-qty-qtl', 'qtyQtl', true],
    ['stage4-price-qtl', 'priceQtl', false],
    ['stage4-transport-inr', 'transportINR', false],
    ['stage4-fees-inr', 'feesINR', false],
    ['stage4-storage-inr', 'storageINR', false]
  ].forEach(([elId, fieldKey, mustBePositive]) => {
    const el = document.getElementById(elId);
    if (el) {
      el.addEventListener('input', (e) => {
        const raw = String(e.target.value || '').trim();
        const t = getLangPack();
        if (raw === '') {
          appState.stage4[fieldKey] = '';
          if (s4ValidMsg) s4ValidMsg.hidden = true;
        } else {
          const parsed = Number(raw);
          if (!Number.isFinite(parsed) || parsed < 0 || (mustBePositive && parsed <= 0)) {
            if (s4ValidMsg && t) {
              s4ValidMsg.textContent = t.stage4_validation_negative || 'Enter valid non-negative numbers.';
              s4ValidMsg.hidden = false;
            }
            appState.stage4[fieldKey] = mustBePositive ? 1 : 0;
          } else {
            if (s4ValidMsg) s4ValidMsg.hidden = true;
            appState.stage4[fieldKey] = parsed;
          }
        }
        saveFarmerProfile();
        renderStage4();
      });

      el.addEventListener('blur', (e) => {
        const raw = String(e.target.value || '').trim();
        if (raw !== '' && !Number.isNaN(Number(raw))) {
          const parsed = Math.max(mustBePositive ? 0.5 : 0, Number(raw));
          e.target.value = String(parsed);
          appState.stage4[fieldKey] = parsed;
          if (s4ValidMsg) s4ValidMsg.hidden = true;
          saveFarmerProfile();
          renderStage4();
        }
      });
    }
  });

  const stage4CatSelect = document.getElementById('stage4-category-select');
  if (stage4CatSelect) {
    stage4CatSelect.addEventListener('change', (e) => {
      appState.stage4.farmerCategory = e.target.value;
      saveFarmerProfile();
      renderStage4();
    });
  }

  const shcToggleBtn = document.getElementById('shc-toggle-btn');
  const shcPanel = document.getElementById('shc-panel');
  if (shcToggleBtn && shcPanel) {
    shcToggleBtn.addEventListener('click', () => {
      const nextHidden = !shcPanel.hidden;
      shcPanel.hidden = nextHidden;
      shcToggleBtn.setAttribute('aria-expanded', String(!nextHidden));
    });
  }

  [
    ['shc-n', 'n'],
    ['shc-p', 'p'],
    ['shc-k', 'k'],
    ['shc-ph', 'ph'],
    ['shc-oc', 'oc']
  ].forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', (e) => {
        appState.soilHealthCard[key] = e.target.value;
        saveFarmerProfile();
        renderSoilHealthInterpreter();
        runRecommendation(false, true);
        renderStage2();
      });
    }
  });

  const refreshMarketBtn = document.getElementById('refresh-market-btn');
  if (refreshMarketBtn) {
    refreshMarketBtn.addEventListener('click', () => {
      runRecommendation(false, false, true);
    });
  }

  const voiceAlertRetryBtn = document.getElementById('voice-alert-retry-btn');
  if (voiceAlertRetryBtn) {
    voiceAlertRetryBtn.addEventListener('click', () => {
      if (lastVoiceRetryPayload && lastVoiceRetryPayload.text) {
        speakText(lastVoiceRetryPayload.text, lastVoiceRetryPayload.cardId || null);
      }
    });
  }

  const voiceAlertCloseBtn = document.getElementById('voice-alert-close-btn');
  if (voiceAlertCloseBtn) {
    voiceAlertCloseBtn.addEventListener('click', () => {
      hideVoiceAlert();
    });
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      if (appState.recommendations.length > 0) {
        renderResults(appState.recommendations);
      }
      syncChatbotUI();
    });
  }

  // Mandi Dashboard filters & nearby comparison handlers
  const mandiForm = document.getElementById('mandi-filter-form');
  const mandiStateSel = document.getElementById('mandi-state-select');
  const mandiDistrictSel = document.getElementById('mandi-district-select');
  const mandiMarketSel = document.getElementById('mandi-market-select');
  const mandiDateInput = document.getElementById('mandi-date-input');
  const mandiCompareBtn = document.getElementById('mandi-compare-btn');

  if (mandiForm) {
    mandiForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadMandiDashboard({ compareNearby: false, forceRefresh: true });
    });
  }
  if (mandiStateSel) {
    mandiStateSel.addEventListener('change', () => {
      mandiMarketRequestSeq += 1;
      appState.mandiBoard.state = mandiStateSel.value || 'Karnataka';
      appState.mandiBoard.district = '';
      appState.mandiBoard.market = '';
      appState.mandiBoard.records = [];
      appState.mandiBoard.lastQueryKey = '';
      populateMandiDistrictSelect();
      clearMandiMarketDropdownPending(
        mandiMarketSel,
        document.getElementById('mandi-market-note'),
        getLangPack()
      );
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiDistrictSel) {
    mandiDistrictSel.addEventListener('change', () => {
      mandiMarketRequestSeq += 1;
      appState.mandiBoard.district = mandiDistrictSel.value || '';
      appState.mandiBoard.market = '';
      appState.mandiBoard.records = [];
      appState.mandiBoard.lastQueryKey = '';
      clearMandiMarketDropdownPending(
        mandiMarketSel,
        document.getElementById('mandi-market-note'),
        getLangPack()
      );
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiMarketSel) {
    mandiMarketSel.addEventListener('change', () => {
      appState.mandiBoard.market = mandiMarketSel.value || '';
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiDateInput) {
    mandiDateInput.addEventListener('change', () => {
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiCompareBtn) {
    mandiCompareBtn.addEventListener('click', () => {
      loadMandiDashboard({ compareNearby: true, forceRefresh: true });
    });
  }

  const guideCropSelect = document.getElementById('guide-crop-select');
  if (guideCropSelect) {
    guideCropSelect.addEventListener('change', (e) => {
      const selectedId = e.target.value;
      navigateTo('/crop-guide', { cropId: selectedId, skipScroll: true });
    });
  }
  const guideStopBtn = document.getElementById('guide-stop-btn');
  if (guideStopBtn) {
    guideStopBtn.addEventListener('click', () => {
      stopSpeech();
    });
  }

  initRouter();
  initAuthHandlers();
  initLocationControls();
  initChatbot();

  await detectRuntimeBackend();

  await Promise.all([
    loadCropsData(),
    loadDistrictsData(),
    loadLocationHierarchy(),
    loadMarketConfig(),
    loadPricesData(),
    loadCalendarData(),
    loadIrrigationData(),
    loadDiseasesData(),
    loadSchemesData(),
    hydrateAuthSession()
  ]);

  updateSourceChips();

  populateDistrictSelect(appState.state, appState.district);
  populateLocationDropdowns();
  const regStateSel = document.getElementById('reg-state');
  const regDistSel = document.getElementById('reg-district');
  if (regStateSel && regDistSel) {
    populateDistrictSelectInto(regDistSel, regStateSel.value || appState.state, '', false);
  }

  if (appState.state === 'karnataka' && getKarnatakaMandiDistricts().includes(appState.district)) {
    appState.mandiBoard.district = appState.district;
  }
  populateMandiDistrictSelect();
  renderMandiQuickChips();
  const initialRoute = parseLocationRoute();
  const initialPage = getRoutePage(initialRoute.pathname);
  const fetchFindCropMarketsNow = initialPage === 'find-crop' || initialPage === 'before-cultivation';

  syncFormControlsFromState();
  renderSoilHealthInterpreter();
  runRecommendation(false, !fetchFindCropMarketsNow);
  applyLanguage(appState.lang);
  renderStage2();
  renderStage3();
  renderStage4();
  fetchWeatherForecast();
  if (initialPage === 'market') {
    loadMandiDashboard({ compareNearby: false });
  }
  loadChatStatus();
  if (appState.backendAvailable && appState.authFarmer) {
    loadChatConversations();
  }
  renderRouteView(initialPage, {
    cropId: getQueryCropId(initialRoute.search)
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

export {
  CROPS,
  formatINR,
  formatIndianNumber,
  scoreCrop,
  getTopRecommendations,
  applyLanguage,
  resolveAppUrl,
  normalizeRoutePath,
  parseLocationRoute,
  detectSpeechLangFromText,
  cleanTextForSpeech,
  extractVisibleSectionText,
  buildSectionSpeechText,
  speakSection,
  getVoiceForSpeechLang,
  waitForSpeechVoices,
  speakText,
  stopSpeech,
  getConfiguredApiOrigin,
  loadMandiDashboard,
  renderMandiDashboard,
  populateMandiDistrictSelect,
  refreshMandiMarketOptions,
  filterMandiRecordsByQuery,
  computeMandiSummaryStats,
  buildMandiCacheKey,
  normalizeMandiDistrictName,
  normalizeMandiMarketName,
  extractNominatimAddressClient,
  detectAndApplyLiveLocation,
  fetchWeatherForecast,
  loadLocationHierarchy,
  resolveActiveLocation,
  populateLocationDropdowns,
  renderLiveGpsSummaryBanner,
  appState,
  sourceRegistry
};
