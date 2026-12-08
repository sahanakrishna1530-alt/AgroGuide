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
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';

let VERIFIED_DISTRICTS = {};
let MARKET_CONFIG = DEFAULT_MARKET_CONFIG;
let CALENDAR_DATA = null;
let IRRIGATION_DATA = null;
let DISEASES_DATA = null;
let SCHEMES_DATA = null;
const chartInstances = new Map();
let activeCropDetailId = null;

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

/* ==========================================================================
   2. DATA LOADING & HONEST SOURCE METADATA TRACKING
   ========================================================================== */
let CROPS = [];

const sourceRegistry = {
  crops: {
    statusKey: 'status_unavailable',
    chipKey: 'source_chip_unavailable',
    sourceName: 'data/crops.json',
    sourceUrl: '',
    reportingDate: '',
    retrievedAt: '',
    licence: ''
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
    sourceName: 'Agmarknet (data.gov.in) & Official CSV',
    sourceUrl: 'https://data.gov.in/',
    reportingDate: '',
    retrievedAt: '',
    licence: 'Government Open Data Licence (India)'
  },
  cultivation: {
    statusKey: 'status_sample',
    chipKey: 'source_chip_sample',
    sourceName: 'data/calendar.json, data/irrigation.json & data/diseases.json (Starter guide)',
    sourceUrl: '',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'Illustrative starter schedules — verify with local KVK / RSK'
  },
  schemes: {
    statusKey: 'status_sample',
    chipKey: 'source_chip_sample',
    sourceName: 'data/schemes.json (Official Central & Karnataka Farmer Portals)',
    sourceUrl: 'https://pmkisan.gov.in/',
    reportingDate: '2026-12-01',
    retrievedAt: '',
    licence: 'Verify official eligibility directly on portal or local RSK'
  }
};

async function loadCropsData() {
  const cacheKey = `${DATA_CACHE_PREFIX}crops_v2`;
  try {
    const response = await fetch('data/crops.json', { cache: 'no-cache' });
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
      statusKey: 'status_sample',
      chipKey: 'source_chip_sample',
      sourceName: payload.sourceName || 'data/crops.json',
      sourceUrl: payload.sourceUrl || '',
      reportingDate: payload.reportingDate || '',
      retrievedAt,
      licence: payload.licence || ''
    };
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached && cached.payload && Array.isArray(cached.payload.crops)) {
      CROPS = cached.payload.crops;
      sourceRegistry.crops = {
        statusKey: 'status_cached',
        chipKey: 'source_chip_cached',
        sourceName: cached.payload.sourceName || 'data/crops.json',
        sourceUrl: cached.payload.sourceUrl || '',
        reportingDate: cached.payload.reportingDate || '',
        retrievedAt: cached.retrievedAt || '',
        licence: cached.payload.licence || ''
      };
    }
  }
}

async function loadDistrictsData() {
  const cacheKey = `${DATA_CACHE_PREFIX}districts_v1`;
  try {
    const response = await fetch('data/districts.json', { cache: 'no-cache' });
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
    const response = await fetch('data/market_config.json', { cache: 'no-cache' });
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

async function loadCalendarData() {
  const cacheKey = `${DATA_CACHE_PREFIX}calendar_v1`;
  try {
    const response = await fetch('data/calendar.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    writeStorageJSON(cacheKey, payload);
    if (payload) CALENDAR_DATA = payload;
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached) CALENDAR_DATA = cached;
  }
}

async function loadIrrigationData() {
  const cacheKey = `${DATA_CACHE_PREFIX}irrigation_v1`;
  try {
    const response = await fetch('data/irrigation.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    writeStorageJSON(cacheKey, payload);
    if (payload) IRRIGATION_DATA = payload;
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached) IRRIGATION_DATA = cached;
  }
}

async function loadDiseasesData() {
  const cacheKey = `${DATA_CACHE_PREFIX}diseases_v1`;
  try {
    const response = await fetch('data/diseases.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    writeStorageJSON(cacheKey, payload);
    if (payload) DISEASES_DATA = payload;
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached) DISEASES_DATA = cached;
  }
}

async function loadSchemesData() {
  const cacheKey = `${DATA_CACHE_PREFIX}schemes_v1`;
  try {
    const response = await fetch('data/schemes.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    writeStorageJSON(cacheKey, payload);
    if (payload) SCHEMES_DATA = payload;
  } catch (_) {
    const cached = readStorageJSON(cacheKey, null);
    if (cached) SCHEMES_DATA = cached;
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
  district: 'Mandya',
  customLocation: null,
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
  recommendations: [],
  excludedRecommendations: [],
  marketDataByCrop: {},
  marketMode: 'unavailable', // 'live' | 'delayed' | 'historical' | 'cached' | 'unavailable'
  marketUpdatedAt: '',
  weatherForecast: null,
  weatherMode: 'unavailable', // 'live' | 'cached' | 'unavailable'
  mandiBoard: {
    commodity: 'Ragi',
    state: 'Karnataka',
    district: 'Mandya',
    market: '',
    dateFrom: '',
    dateTo: '',
    records: [],
    historyRecords: [],
    dailyStatus: 'unavailable',
    historyStatus: 'unavailable',
    reportingDate: '',
    isDelayed: false,
    isOffline: false,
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
    rateSource: 'entered',
    transportINR: '',
    feesINR: '',
    storageINR: '',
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
  if (typeof saved.district === 'string' && saved.district.trim()) appState.district = saved.district;
  if (
    saved.customLocation &&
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
    if (typeof saved.stage4.rateSource === 'string') appState.stage4.rateSource = saved.stage4.rateSource;
    appState.stage4.transportINR =
      saved.stage4.transportINR !== '' && Number(saved.stage4.transportINR) > 0
        ? Number(saved.stage4.transportINR)
        : '';
    appState.stage4.feesINR =
      saved.stage4.feesINR !== '' && Number(saved.stage4.feesINR) > 0
        ? Number(saved.stage4.feesINR)
        : '';
    appState.stage4.storageINR =
      saved.stage4.storageINR !== '' && Number(saved.stage4.storageINR) > 0
        ? Number(saved.stage4.storageINR)
        : '';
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
  writeStorageJSON(PROFILE_STORAGE_KEY, {
    state: appState.state,
    district: appState.district,
    customLocation: appState.customLocation,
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
   6. SPEECH SYNTHESIS (LISTEN / READ ALOUD)
   ========================================================================== */
function getVoiceForSpeechLang(speechLang) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const targetLower = speechLang.toLowerCase();
    const shortLang = targetLower.split('-')[0];

    return (
      voices.find((v) => v.lang && v.lang.toLowerCase() === targetLower) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(shortLang + '-')) ||
      voices.find((v) => v.lang && v.lang.toLowerCase() === shortLang) ||
      null
    );
  } catch (_) {
    return null;
  }
}

function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (_) {}
  }
  appState.speakingCropId = null;
}

function speakText(text, cardId = null) {
  const t = getLangPack();
  if (!t || typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    return;
  }

  const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const matchedVoice = getVoiceForSpeechLang(speechLang);
  if (!matchedVoice) return;

  const wasSame = cardId && appState.speakingCropId === cardId && window.speechSynthesis.speaking;
  stopSpeech();
  if (wasSame) {
    renderResults(appState.recommendations);
    return;
  }

  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang;
    utterance.voice = matchedVoice;
    utterance.rate = 0.95;

    if (cardId) {
      appState.speakingCropId = cardId;
      renderResults(appState.recommendations);
    }

    const reset = () => {
      if (cardId && appState.speakingCropId === cardId) {
        appState.speakingCropId = null;
        renderResults(appState.recommendations);
      }
    };
    utterance.onend = reset;
    utterance.onerror = reset;

    window.speechSynthesis.speak(utterance);
  } catch (_) {
    appState.speakingCropId = null;
  }
}

/* ==========================================================================
   7. SOURCE CHIPS, COMPACT SOURCE DIALOG & DASHBOARD SYNC
   ========================================================================== */
function updateSourceChips() {
  const t = getLangPack();
  if (!t) return;

  document.querySelectorAll('.source-chip[data-source-id]').forEach((chip) => {
    const id = chip.getAttribute('data-source-id');
    const info = sourceRegistry[id];
    if (!info) return;
    chip.textContent = t[info.chipKey] || t.source_chip_unavailable;
    if (t.source_chip_aria) {
      chip.setAttribute('aria-label', t.source_chip_aria);
    }
  });
}

function openSourceDialog(sourceId) {
  const dialog = document.getElementById('source-dialog');
  const t = getLangPack();
  const info = sourceRegistry[sourceId];
  if (!dialog || !t || !info) return;

  const fallbackText = t.source_not_available || 'Not available';
  document.getElementById('sd-status').textContent = t[info.statusKey] || fallbackText;
  document.getElementById('sd-name').textContent = info.sourceName || fallbackText;

  const urlEl = document.getElementById('sd-url');
  if (info.sourceUrl) {
    urlEl.innerHTML = `<a href="${info.sourceUrl}" target="_blank" rel="noopener noreferrer" class="text-link">${info.sourceUrl}</a>`;
  } else {
    urlEl.textContent = fallbackText;
  }

  document.getElementById('sd-report-date').textContent = info.reportingDate || fallbackText;
  document.getElementById('sd-retrieved').textContent = info.retrievedAt || fallbackText;
  document.getElementById('sd-licence').textContent = info.licence || t.source_terms_unverified;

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
  const stateLabel = (t.states && t.states[appState.state]) || appState.state;
  const activeLoc = resolveActiveLocation();

  if (locEl) locEl.textContent = activeLoc.isCustom ? activeLoc.label : `${appState.district}, ${stateLabel}`;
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
}

/* ==========================================================================
   7B. PART 3: OPEN-METEO WEATHER & SOWING ADVISOR (NO API KEY IN BROWSER)
   ========================================================================== */
function resolveActiveLocation() {
  if (appState.customLocation && typeof appState.customLocation.lat === 'number') {
    return {
      label: appState.customLocation.label,
      lat: appState.customLocation.lat,
      lon: appState.customLocation.lon,
      isCustom: true
    };
  }

  const stateList = VERIFIED_DISTRICTS[appState.state] || [];
  const found = stateList.find((d) => d.name.toLowerCase() === appState.district.toLowerCase());
  if (found) {
    return {
      label: `${found.name}`,
      lat: found.lat,
      lon: found.lon,
      isCustom: false
    };
  }

  // Fallback to Mandya if district not in preset coordinates
  return {
    label: appState.district || 'Mandya',
    lat: 12.5223,
    lon: 76.89746,
    isCustom: false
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
    locDisplay.textContent = `${activeLoc.label} (${activeLoc.lat.toFixed(2)}°N, ${activeLoc.lon.toFixed(2)}°E)`;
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

  const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const hasVoice = Boolean(getVoiceForSpeechLang(speechLang));

  const forecast = appState.weatherForecast;
  if (!forecast || appState.weatherMode === 'unavailable') {
    if (noticeEl) {
      noticeEl.textContent = t.weather_fetch_error;
      noticeEl.hidden = false;
    }
    if (metricsEl) metricsEl.hidden = true;
    if (advisoryEl) advisoryEl.hidden = true;
    if (dailyWrap) dailyWrap.hidden = true;
    if (weatherListenBtn) weatherListenBtn.hidden = true;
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

  if (metricsEl) metricsEl.hidden = false;
  if (advisoryEl) advisoryEl.hidden = false;
  if (dailyWrap) dailyWrap.hidden = false;
  if (weatherListenBtn) weatherListenBtn.hidden = !hasVoice;

  document.getElementById('w-current-temp').textContent =
    forecast.currentTemp !== null ? `${forecast.currentTemp}°C` : '—';
  document.getElementById('w-total-rain').textContent = `${forecast.totalRain7d} ${t.unit_mm}`;
  document.getElementById('w-temp-range').textContent = `${forecast.minTemp7d}° / ${forecast.maxTemp7d}°C`;
  document.getElementById('w-rain-prob').textContent =
    forecast.maxRainProb !== null ? `${forecast.maxRainProb}%` : '—';
  document.getElementById('w-forecast-period').textContent =
    `${forecast.periodStart} → ${forecast.periodEnd}`;

  const adv = evaluateSowingAdvisory(forecast);
  const badge = document.getElementById('sow-badge');
  if (badge) {
    badge.textContent = adv.advisoryText;
    badge.className = `sow-badge ${adv.shouldWait ? 'is-wait' : 'is-sow'}`;
  }
  document.getElementById('sow-reason').textContent = adv.reasonText;
  document.getElementById('sow-warning').textContent =
    adv.warnings.length > 0 ? adv.warnings.join(' • ') : t.warn_none;
  document.getElementById('sow-limitation').textContent = adv.limitationText;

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

async function fetchWeatherForecast() {
  const loc = resolveActiveLocation();
  const params = new URLSearchParams({
    latitude: String(loc.lat),
    longitude: String(loc.lon),
    current: 'temperature_2m,precipitation,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max',
    timezone: 'auto',
    forecast_days: '7'
  });

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? window.setTimeout(() => controller.abort(), 22000) : null;

  try {
    const resp = await fetch(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {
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
      data.current && data.current.temperature_2m !== undefined
        ? Math.round(Number(data.current.temperature_2m))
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
  } catch (_) {
    if (timeoutId) window.clearTimeout(timeoutId);
    const cached = readStorageJSON(WEATHER_CACHE_KEY, null);
    if (cached && Array.isArray(cached.days) && cached.days.length > 0) {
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
  }

  renderWeatherUI();
}

async function resolveCustomVillage(query) {
  const feedbackEl = document.getElementById('weather-loc-feedback');
  const t = getLangPack();
  const trimmed = (query || '').trim();
  if (!trimmed) return;

  try {
    const params = new URLSearchParams({
      name: trimmed,
      count: '5',
      countryCode: 'IN',
      language: 'en'
    });
    const resp = await fetch(`${OPEN_METEO_GEOCODE_URL}?${params.toString()}`, { cache: 'no-cache' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const results = data.results || [];
    if (!results.length) {
      if (feedbackEl && t) {
        feedbackEl.textContent = t.location_not_found;
        feedbackEl.hidden = false;
      }
      return;
    }

    const picked =
      results.find((r) => String(r.admin1 || '').toLowerCase().includes('karnataka')) || results[0];
    appState.customLocation = {
      label: picked.admin1 ? `${picked.name}, ${picked.admin1}` : picked.name,
      lat: picked.latitude,
      lon: picked.longitude
    };
    saveFarmerProfile();
    if (feedbackEl) feedbackEl.hidden = true;
    await fetchWeatherForecast();
  } catch (_) {
    if (feedbackEl && t) {
      feedbackEl.textContent = t.location_not_found;
      feedbackEl.hidden = false;
    }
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
  if (typeof document !== 'undefined') {
    const metaBase = document.querySelector('meta[name="agroguide-api-base"]');
    const content = metaBase && metaBase.getAttribute('content');
    if (content && /^https?:\/\//i.test(content.trim())) {
      return content.trim().replace(/\/+$/, '');
    }
  }
  if (typeof window !== 'undefined' && typeof window.__AGROGUIDE_API_BASE__ === 'string' && window.__AGROGUIDE_API_BASE__.trim()) {
    return window.__AGROGUIDE_API_BASE__.trim().replace(/\/+$/, '');
  }
  if (typeof window === 'undefined' || !window.location) return null;
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    return '';
  }
  return null;
}

async function fetchMarketJson(url, timeoutMs = 8000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tid = ctrl && typeof window !== 'undefined' ? window.setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, {
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
      signal: ctrl ? ctrl.signal : undefined
    });
    if (tid) window.clearTimeout(tid);
    const ctype = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
    if (!ctype.toLowerCase().includes('application/json')) {
      return { ok: false, status: resp.status, body: null, networkError: true };
    }
    const body = await resp.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return { ok: false, status: resp.status, body: null, networkError: true };
    }
    return { ok: resp.ok, status: resp.status, body, networkError: false };
  } catch (_) {
    if (tid) window.clearTimeout(tid);
    return { ok: false, status: 0, body: null, networkError: true };
  }
}

async function fetchMarketIntelForCrops(cropIds = []) {
  const t = getLangPack();
  const apiBase = getMarketApiBase();
  const stateName = appState.state === 'other' ? '' : getStateDisplayName(appState.state);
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

  const healthRes = await fetchMarketJson(`${apiBase}/api/health`, 3500);
  const health = healthRes.ok ? healthRes.body : null;

  if (!health) {
    applyMarketFallbackCache(localCache);
    renderMarketNotice();
    updateSourceChips();
    updateDashboardSummary();
    runRecommendation(false, true);
    return;
  }

  const hasStoredOfficial = Boolean(
    health.stored_official_records && Number(health.stored_official_records.count) > 0
  );
  const canDaily = Boolean(
    hasStoredOfficial ||
    (health.providers && health.providers.agmarknet_data_gov_in && health.providers.agmarknet_data_gov_in.configured) ||
    (health.providers && health.providers.ceda_ashoka && health.providers.ceda_ashoka.configured) ||
    (health.cache && health.cache.has_daily)
  );
  const canHistory = Boolean(
    hasStoredOfficial ||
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
        sourceName: 'Agmarknet (data.gov.in) & Official CSV',
        sourceUrl: 'https://data.gov.in/',
        reportingDate: '',
        retrievedAt: '',
        licence: 'Government Open Data License - India (GODL)'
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
        const qp = new URLSearchParams({ commodity: commodityName, limit: '5' });
        if (stateName) qp.set('state', stateName);
        if (districtName) qp.set('district', districtName);
        const dailyRes = await fetchMarketJson(`${apiBase}/api/markets/prices?${qp.toString()}`);
        const j = dailyRes.body;
        if (dailyRes.ok && j) {
          entry.dailyRecords = Array.isArray(j.records) ? j.records : [];
          entry.dailyStatus = j.data_status || 'unavailable';
          if (entry.dailyStatus === 'live') sawLive = true;
          else if (entry.dailyStatus === 'delayed' || (entry.dailyStatus === 'stored' && j.is_delayed)) sawDelayed = true;
          else if (entry.dailyStatus === 'historical' || entry.dailyStatus === 'stored') sawHistorical = true;
          else if (entry.dailyStatus === 'cached') sawCached = true;
          if (entry.dailyRecords[0] && entry.dailyRecords[0].reporting_date) {
            latestReportingDate = entry.dailyRecords[0].reporting_date;
          }
        }
      }

      if (canHistory) {
        const hp = new URLSearchParams({ commodity: commodityName });
        if (stateName) hp.set('state', stateName);
        if (districtName) hp.set('district', districtName);
        const histRes = await fetchMarketJson(`${apiBase}/api/markets/prices/history?${hp.toString()}`);
        const j = histRes.body;
        if (histRes.ok && j) {
          entry.historyRecords = Array.isArray(j.records) ? j.records : [];
          entry.historyStatus = j.data_status || 'unavailable';
          if (entry.historyStatus === 'historical' || entry.historyStatus === 'stored') sawHistorical = true;
          if (entry.historyStatus === 'cached') sawCached = true;
        }
      }

      fetchedByCrop[crop.id] = entry;
    })
  );

  const retrievedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  appState.marketDataByCrop = fetchedByCrop;
  appState.marketUpdatedAt = retrievedAt;

  if (sawLive) {
    appState.marketMode = 'live';
    sourceRegistry.market = {
      statusKey: 'status_live',
      chipKey: 'source_chip_market_live',
      sourceName: 'Agmarknet (data.gov.in) & Official CSV',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (sawDelayed) {
    appState.marketMode = 'delayed';
    sourceRegistry.market = {
      statusKey: 'status_delayed',
      chipKey: 'source_chip_delayed',
      sourceName: 'Agmarknet / Official Market Report (Delayed)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (sawHistorical) {
    appState.marketMode = 'historical';
    sourceRegistry.market = {
      statusKey: 'status_historical',
      chipKey: 'source_chip_historical',
      sourceName: 'Agmarknet / Official Historical Market Records',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate || (t && t.status_historical) || 'Historical',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (sawCached) {
    appState.marketMode = 'cached';
    sourceRegistry.market = {
      statusKey: 'status_cached',
      chipKey: 'source_chip_cached',
      sourceName: 'Agmarknet (Server cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (localCache && localCache.byCrop) {
    applyMarketFallbackCache(localCache);
  } else {
    appState.marketMode = 'unavailable';
    sourceRegistry.market = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Agmarknet (data.gov.in) & Official CSV',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  }

  if (appState.marketMode !== 'unavailable' && appState.marketMode !== 'cached') {
    writeStorageJSON(MARKET_CACHE_KEY, {
      byCrop: fetchedByCrop,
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
      sourceName: 'Agmarknet (Saved offline cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: localCache.reportingDate || '',
      retrievedAt: localCache.retrievedAt || '',
      licence: 'Government Open Data License - India (GODL)'
    };
  } else {
    appState.marketDataByCrop = {};
    appState.marketMode = 'unavailable';
    appState.marketUpdatedAt = '';
    sourceRegistry.market = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Agmarknet (data.gov.in) & Official CSV',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: '',
      retrievedAt: '',
      licence: 'Government Open Data License - India (GODL)'
    };
  }
}

function renderMarketNotice() {
  const el = document.getElementById('results-market-notice');
  const t = getLangPack();
  if (!el || !t) return;

  if (appState.marketMode === 'unavailable') {
    el.textContent = t.market_unavailable_notice;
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

function populateDistrictSelect(stateKey, selectedDistrict) {
  const districtSelect = document.getElementById('profile-district');
  if (!districtSelect) return;

  const verifiedList =
    VERIFIED_DISTRICTS[stateKey] && Array.isArray(VERIFIED_DISTRICTS[stateKey])
      ? [...VERIFIED_DISTRICTS[stateKey].map((d) => d.name), 'Other']
      : null;
  const list = verifiedList || DISTRICTS_BY_STATE[stateKey] || DISTRICTS_BY_STATE.other;
  districtSelect.innerHTML = '';
  list.forEach((dist) => {
    const opt = document.createElement('option');
    opt.value = dist;
    opt.textContent = dist;
    districtSelect.appendChild(opt);
  });

  if (list.includes(selectedDistrict)) {
    districtSelect.value = selectedDistrict;
  } else {
    districtSelect.value = list[0];
    appState.district = list[0];
  }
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

function buildConciseReasons(crop, input, metrics, t) {
  const bullets = [];
  const soilLabel = (t.soils && t.soils[input.soil]) || input.soil;
  const seasonLabel = (t.seasons && t.seasons[input.season]) || input.season;
  const userWaterLabel = (t.water_levels && t.water_levels[input.water]) || String(input.water);
  const unit = t.unit_mm || 'mm';
  const { min, max } = crop.rainfallRange;

  if (metrics && metrics.soilExact) {
    bullets.push(formatTemplate(t.result_reason_soil_fit, { soil: soilLabel }));
  } else {
    const prefSoils = crop.suitableSoils
      .slice(0, 2)
      .map((sId) => (t.soils && t.soils[sId]) || sId)
      .join(t.reason_or || ' / ');
    bullets.push(formatTemplate(t.result_reason_soil_alt, { soils: prefSoils }));
  }

  if (metrics && metrics.seasonExact) {
    bullets.push(formatTemplate(t.result_reason_season_fit, { season: seasonLabel }));
  } else {
    const typSeasons = crop.seasons
      .map((seId) => (t.seasons && t.seasons[seId]) || seId)
      .join(t.reason_slash || ' / ');
    bullets.push(formatTemplate(t.result_reason_season_alt, { seasons: typSeasons }));
  }

  if (metrics && metrics.rainfallDistance === 0) {
    bullets.push(
      formatTemplate(t.result_reason_rain_fit, {
        rainfall: formatIndianNumber(input.rainfall),
        min,
        max,
        unit
      })
    );
  } else if (input.rainfall < min) {
    bullets.push(
      formatTemplate(t.result_reason_rain_low, {
        rainfall: formatIndianNumber(input.rainfall),
        min,
        max,
        unit
      })
    );
  } else if (metrics && metrics.waterDiff === 0) {
    bullets.push(formatTemplate(t.result_reason_water_fit, { water: userWaterLabel }));
  } else {
    bullets.push(
      formatTemplate(t.result_reason_rain_high, {
        rainfall: formatIndianNumber(input.rainfall),
        min,
        max,
        unit
      })
    );
  }

  return bullets.slice(0, 3);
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
  const matchedVoice = getVoiceForSpeechLang(speechLang);
  const synthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const voicesLoaded = synthSupported && window.speechSynthesis.getVoices().length > 0;
  const showListenBtn = Boolean(matchedVoice);

  if (profileListenBtn) profileListenBtn.hidden = !showListenBtn;
  if (dashListenBtn) dashListenBtn.hidden = !showListenBtn;

  if (voiceNote) {
    if (!synthSupported || (voicesLoaded && !matchedVoice)) {
      voiceNote.textContent = t.voice_unavailable;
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

    const minChartMonths =
      (MARKET_CONFIG.forecastMethod && MARKET_CONFIG.forecastMethod.minHistoryMonthsForChart) || 3;

    recommendations.forEach((item, index) => {
      const {
        crop,
        score,
        breakdown,
        reason,
        metrics,
        harvestInfo,
        dailyRecords,
        histSummary,
        harvestEstimate,
        riskInfo,
        backtestInfo,
        assumption,
        profit,
        confidenceInfo
      } = item;
      const cropInfo = (t.crops && t.crops[crop.id]) || {
        name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id,
        duration: crop.duration,
        tip: ''
      };
      const isBest = index === 0;
      const isSpeaking = appState.speakingCropId === crop.id;

      const card = document.createElement('article');
      card.className = isBest
        ? 'card result-card is-best-match'
        : 'card result-card is-secondary-match';
      card.setAttribute('role', 'listitem');

      const rankText = isBest ? t.rank_best : formatTemplate(t.rank_other, { rank: index + 1 });
      const matchText = formatTemplate(t.match_suffix, { score });
      const waterLabel = (t.water_levels && t.water_levels[crop.waterNeed]) || String(crop.waterNeed);
      const conciseReasons = buildConciseReasons(crop, appState, metrics, t);
      const harvestMonthLabel = harvestInfo
        ? formatHarvestMonthLabel(harvestInfo.harvestYear, harvestInfo.harvestMonth, appState.lang)
        : '—';

      const latestRec = dailyRecords && dailyRecords[0];
      const recStatus = latestRec
        ? latestRec.is_delayed || latestRec.data_status === 'delayed'
          ? 'delayed'
          : latestRec.data_status === 'stored'
          ? 'historical'
          : latestRec.data_status || 'historical'
        : 'unavailable';
      const dailyStatusKey = latestRec ? `status_${recStatus}` : 'status_unavailable';
      const dailyStatusClass = latestRec ? `is-${recStatus}` : '';
      const mspInfo = crop.mspINR;
      const mspText =
        mspInfo && mspInfo.value
          ? `${formatINR(mspInfo.value)}/qtl (${mspInfo.year})`
          : t.msp_none_crop;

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
          <div class="intel-price-big">${escapeHtml(formatTemplate(t.estimate_range_tpl, {
            low: formatINR(harvestEstimate.low),
            expected: formatINR(harvestEstimate.expected),
            high: formatINR(harvestEstimate.high)
          }))}</div>
          <div class="field-hint">${escapeHtml(formatTemplate(t[methodTextKey], {
            period: harvestEstimate.periodLabel
          }))}</div>
        `;
      }

      const showChart =
        typeof window !== 'undefined' &&
        typeof window.Chart === 'function' &&
        histSummary &&
        histSummary.hasData &&
        histSummary.months.length >= minChartMonths;

      const assumptionBadge =
        assumption.isYieldEdited || assumption.isCostEdited
          ? `<span class="status-tag is-verified">${escapeHtml(t.badge_farmer_edited)}</span>`
          : `<span class="status-tag is-unverified">${escapeHtml(t.badge_unverified_assumption)}</span>`;

      const risksList = (confidenceInfo && confidenceInfo.risks) || [];
      const topWarningLines = risksList.slice(0, 2).map((r) => formatRiskLine(r, t)).filter(Boolean);
      const warningStripHtml =
        topWarningLines.length > 0
          ? `<div class="result-warning-strip" role="note">
               <strong>${escapeHtml(t.risk_heading || 'Key checks')}</strong>
               ${topWarningLines.map((line) => `<span>• ${escapeHtml(line)}</span>`).join('')}
             </div>`
          : '';

      const breakdownLine = formatTemplate(t.breakdown_tpl, {
        soil: breakdown.soilScore,
        season: breakdown.seasonScore,
        rain: breakdown.rainfallScore,
        water: breakdown.waterScore
      });

      const expandableIntelHtml = `
        <details class="result-expand-details">
          <summary class="result-expand-summary">${escapeHtml(t.result_quick_intel_toggle)}</summary>
          <div class="result-expand-body">
            ${warningStripHtml}
            <div class="intel-block">
              <div class="intel-kv-list">
                <span><strong>${escapeHtml(t.label_harvest_month)}</strong> ${escapeHtml(harvestMonthLabel)}</span>
                <span class="field-hint">${escapeHtml(breakdownLine)}</span>
              </div>
            </div>

            <div class="intel-block">
              <div class="intel-head">
                <span class="intel-title">${escapeHtml(t.mandi_section_title)}</span>
                <span class="status-tag ${dailyStatusClass}">${escapeHtml(t[dailyStatusKey] || t.status_unavailable)}</span>
              </div>
              <div class="intel-kv-list">
                ${
                  latestRec
                    ? `<span><strong>${escapeHtml(t.label_modal_price)}</strong> ${formatINR(latestRec.modal_price)}/qtl</span>
                       <span><strong>${escapeHtml(t.label_price_range)}</strong> ${formatINR(latestRec.min_price)} – ${formatINR(latestRec.max_price)}/qtl</span>
                       <span><strong>${escapeHtml(t.label_mandi_market)}</strong> ${escapeHtml(latestRec.market || '—')}, ${escapeHtml(latestRec.district || '—')}</span>
                       <span><strong>${escapeHtml(t.label_report_date)}</strong> ${escapeHtml(latestRec.reporting_date || '—')} (${escapeHtml(latestRec.source || 'Agmarknet')})</span>`
                    : `<span>${escapeHtml(t.status_unavailable)}</span>`
                }
                <span><strong>${escapeHtml(t.label_verified_msp)}</strong> ${escapeHtml(mspText)}</span>
              </div>
            </div>

            <div class="intel-block">
              <div class="intel-head">
                <span class="intel-title">${escapeHtml(t.harvest_history_title)}</span>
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
                ${riskInfo.yearsCount > 0 ? `<span class="field-hint">${escapeHtml(formatTemplate(t.risk_explain_tpl, { years: riskInfo.yearsCount }))}</span>` : ''}
                <span class="field-hint">${escapeHtml(backtestText)}</span>
              </div>
              ${showChart ? `<div class="chart-wrap"><canvas class="price-chart-canvas" aria-label="${escapeHtml(cropInfo.name)} historical price chart"></canvas></div>` : ''}
            </div>

            <div class="intel-block">
              <div class="intel-head">
                <span class="intel-title">${escapeHtml(t.profit_section_title)}</span>
                ${assumptionBadge}
              </div>
              <div class="profit-inputs-grid">
                <div>
                  <label class="shc-mini-label">${escapeHtml(t.label_yield_input)}</label>
                  <input type="number" step="0.5" min="0" class="form-input profit-input" data-assumption-field="yieldPerAcre" data-crop-id="${crop.id}" value="${assumption.yieldPerAcre}" placeholder="e.g. 16" />
                </div>
                <div>
                  <label class="shc-mini-label">${escapeHtml(t.label_cost_input)}</label>
                  <input type="number" step="500" min="0" class="form-input profit-input" data-assumption-field="costPerAcreINR" data-crop-id="${crop.id}" value="${assumption.costPerAcreINR}" placeholder="e.g. 22000" />
                </div>
                ${
                  harvestEstimate && harvestEstimate.available
                    ? ''
                    : `<div class="profit-full-col">
                         <label class="shc-mini-label">${escapeHtml(t.label_custom_price_input)}</label>
                         <input type="number" step="50" min="0" class="form-input profit-input" data-assumption-field="customPriceINR" data-crop-id="${crop.id}" value="${assumption.customPriceINR}" placeholder="${mspInfo && mspInfo.value ? mspInfo.value : '3000'}" />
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
            </div>
          </div>
        </details>
      `;

      const footerHtml = `
        <div class="result-footer-row">
          <button type="button" class="${isBest ? 'btn btn-deep-green' : 'btn btn-outline-dark btn-compact'} crop-guide-btn" data-crop-detail="${crop.id}">
            ${escapeHtml(t.btn_view_crop_guide || 'View Growing Guide')}
          </button>
          ${
            showListenBtn
              ? `<button type="button" class="listen-btn${isSpeaking ? ' is-speaking' : ''}" aria-label="${escapeHtml(t.btn_listen)}: ${escapeHtml(cropInfo.name)}">
                   <span aria-hidden="true">🔊</span>
                   <span>${escapeHtml(isSpeaking ? t.btn_listening : t.btn_listen)}</span>
                 </button>`
              : ''
          }
        </div>
      `;

      if (isBest) {
        card.innerHTML = `
          <div class="result-top-row">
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

          <div class="result-reasons-wrap">
            <strong class="shc-mini-label">${escapeHtml(t.result_reasons_heading)}</strong>
            <ul class="result-reasons-list">
              ${conciseReasons.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
            </ul>
          </div>

          <div class="result-spotlight-meta">
            <div class="result-meta-chip">
              <strong>${escapeHtml(t.label_duration)}</strong>
              <span>${escapeHtml(cropInfo.duration)}</span>
            </div>
            <div class="result-meta-chip">
              <strong>${escapeHtml(t.result_water_label)}</strong>
              <span>${escapeHtml(waterLabel)}</span>
            </div>
          </div>

          <div class="result-tip-banner">
            <strong>${escapeHtml(t.result_next_step_label || t.label_tip)}</strong> ${escapeHtml(cropInfo.tip)}
          </div>

          ${expandableIntelHtml}
          ${footerHtml}
        `;
      } else {
        card.innerHTML = `
          <div class="result-top-row">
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

          <ul class="result-reasons-list">
            ${conciseReasons.slice(0, 2).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>

          <div class="crop-meta">
            <span><strong>${escapeHtml(t.label_duration)}</strong> ${escapeHtml(cropInfo.duration)} · <strong>${escapeHtml(t.result_water_label)}</strong> ${escapeHtml(waterLabel)}</span>
          </div>

          ${expandableIntelHtml}
          ${footerHtml}
        `;
      }

      if (showChart) {
        renderPriceChart(card.querySelector('.price-chart-canvas'), item, t);
      }

      const guideBtn = card.querySelector('.crop-guide-btn');
      if (guideBtn) {
        guideBtn.addEventListener('click', () => {
          openCropDetailDialog(crop.id);
        });
      }

      card.querySelectorAll('.profit-input').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          const cid = e.target.dataset.cropId;
          const field = e.target.dataset.assumptionField;
          if (!appState.cropAssumptions[cid]) appState.cropAssumptions[cid] = {};
          appState.cropAssumptions[cid][field] = e.target.value;
          saveCropAssumptions();
          const refreshed = evaluateCropIntelligence({
            crop,
            score,
            breakdown,
            reason,
            metrics: item.metrics,
            rainfallDistance: item.rainfallDistance,
            waterDiff: item.waterDiff
          });
          updateProfitFiguresInDOM(card, refreshed, t);
        });
        inp.addEventListener('change', () => {
          runRecommendation(false, true);
        });
      });

      const listenBtn = card.querySelector('.listen-btn');
      if (listenBtn) {
        listenBtn.addEventListener('click', () => {
          const modalText = latestRec ? `${formatINR(latestRec.modal_price)}/qtl` : t.status_unavailable;
          const refreshed = evaluateCropIntelligence({
            crop,
            score,
            breakdown,
            reason,
            metrics: item.metrics,
            rainfallDistance: item.rainfallDistance,
            waterDiff: item.waterDiff
          });
          const profitSpeech =
            refreshed.profit && refreshed.profit.complete
              ? `${formatTemplate(t.label_total_profit, { acres: appState.landSize })}: ${formatINR(refreshed.profit.totalProfit)}.`
              : '';
          const text = formatTemplate(t.speech_market_tpl || t.speech_template, {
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
          speakText(text, crop.id);
        });
      }

      grid.appendChild(card);
    });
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
      openCropDetailDialog(crop.id);
    });
    container.appendChild(chip);
  });
}

function openCropDetailDialog(cropId) {
  const dialog = document.getElementById('crop-detail-dialog');
  const t = getLangPack();
  const crop = CROPS.find((c) => c.id === cropId);
  if (!dialog || !t || !crop) return;

  activeCropDetailId = cropId;

  const cropInfo = (t.crops && t.crops[crop.id]) || {
    name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id,
    duration: crop.duration,
    tip: ''
  };
  const waterLabel = (t.water_levels && t.water_levels[crop.waterNeed]) || String(crop.waterNeed);
  const rainText = `${crop.rainfallRange.min}–${crop.rainfallRange.max} ${t.unit_mm || 'mm'}`;

  const swatchEl = document.getElementById('crop-detail-swatch');
  const titleEl = document.getElementById('crop-detail-title');
  const subtitleEl = document.getElementById('crop-detail-subtitle');
  const bodyEl = document.getElementById('crop-detail-body');
  const listenBtn = document.getElementById('crop-detail-listen-btn');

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
  const soilCompat = intel.soilCompat || assessCropSoilCompatibility(crop.id, appState.soilHealthCard, appState.soil);
  const conf = intel.confidenceInfo || {};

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
  const guidePack =
    (t.calendar_stage_guides && t.calendar_stage_guides[crop.id]) ||
    (t.calendar_stage_guides && t.calendar_stage_guides.default) ||
    {};
  const calendarHtml = calendarStages.length
    ? `<div class="crop-stage-list">${calendarStages
        .map((st) => {
          const locStage = guidePack[st.stage] || {};
          const stageTitle = locStage.title || st.title;
          return `
          <div class="crop-stage-row">
            <span>${escapeHtml(stageTitle)}</span>
            <span class="crop-stage-days">${escapeHtml(
              formatTemplate(t.detail_stage_day_tpl, { start: st.startDay, end: st.endDay })
            )}</span>
          </div>`;
        })
        .join('')}</div>`
    : `<p class="field-hint">${escapeHtml(t.detail_calendar_disclaimer || '')}</p>`;

  const irrigCrop = IRRIGATION_DATA && IRRIGATION_DATA.crops && IRRIGATION_DATA.crops[crop.id];
  const locIrrig = t.irrigation_crops && t.irrigation_crops[crop.id];
  let irrigationHtml = `<p class="field-hint">${escapeHtml(
    formatTemplate(t.detail_irrigation_generic, { water: waterLabel })
  )}</p>`;
  if (irrigCrop || locIrrig) {
    const dripLine = irrigCrop
      ? irrigCrop.dripSuitable
        ? t.detail_irrigation_drip_yes
        : t.detail_irrigation_drip_no
      : '';
    const stagesObj = (locIrrig && locIrrig.stages) || (irrigCrop && irrigCrop.stages) || {};
    const stageRows = Object.entries(stagesObj)
      .map(([k, desc]) => {
        const sLabel = (t.detail_irrigation_stages && t.detail_irrigation_stages[k]) || k;
        return `<span><strong>${escapeHtml(sLabel)}:</strong> ${escapeHtml(desc)}</span>`;
      })
      .join('');
    const practicesList =
      (locIrrig && Array.isArray(locIrrig.practices) && locIrrig.practices) ||
      (irrigCrop && irrigCrop.waterSavingPractices) ||
      [];
    const practices = practicesList.join(' · ');
    irrigationHtml = `
      <div class="intel-kv-list">
        ${dripLine ? `<span><strong>${escapeHtml(dripLine)}</strong></span>` : ''}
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
                ? `<span><strong>${escapeHtml(t.label_modal_price)}</strong> ${formatINR(latestRec.modal_price)}/qtl (${escapeHtml(latestRec.market || '')}, ${escapeHtml(latestRec.reporting_date || '')})</span>`
                : `<span><strong>${escapeHtml(t.label_modal_price)}</strong> ${escapeHtml(t.status_unavailable)}</span>`
            }
          </div>
        </section>
      </div>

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
        ${missingNames ? `<p class="crop-confidence-line"><strong>${escapeHtml(t.missing_info_label)}</strong> ${escapeHtml(missingNames)}</p>` : ''}
      </section>
    `;
  }

  if (listenBtn) {
    const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
    const hasVoice = Boolean(getVoiceForSpeechLang(speechLang));
    listenBtn.hidden = !hasVoice;
    listenBtn.onclick = () => {
      const speechText = formatTemplate(t.detail_speech_tpl, {
        crop: cropInfo.name,
        duration: cropInfo.duration,
        water: waterLabel,
        tip: cropInfo.tip,
        phRange: soilCompat.preferredPhRange,
        msp: mspText
      });
      speakText(speechText, null);
    };
  }

  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
}

function closeCropDetailDialog() {
  const dialog = document.getElementById('crop-detail-dialog');
  activeCropDetailId = null;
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

  const mandiCropInput = document.getElementById('mandi-crop-input');
  if (mandiCropInput && t.mandi_crop_placeholder) {
    mandiCropInput.placeholder = t.mandi_crop_placeholder;
  }

  syncLandSizeUI();
  updateSourceChips();
  renderWeatherUI();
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
  updateDashboardSummary();
  syncVoiceAssistantUI();
  renderStage2();
  renderStage3();
  renderStage4();

  if (activeCropDetailId) {
    const dlg = document.getElementById('crop-detail-dialog');
    if (dlg && dlg.open) openCropDetailDialog(activeCropDetailId);
  }

  const adminDlg = document.getElementById('admin-upload-dialog');
  if (adminDlg && adminDlg.open && typeof window.__refreshAdminDialogStatus === 'function') {
    window.__refreshAdminDialogStatus();
  }
}

function runRecommendation(scrollToResults = false, skipMarketFetch = false) {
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
    fetchMarketIntelForCrops(suitable.map((item) => item.crop.id));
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
    navigator.serviceWorker.register('./sw.js').catch(() => {});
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
  if (s4Qty) s4Qty.value = appState.stage4.qtyQtl !== '' && appState.stage4.qtyQtl !== undefined ? String(appState.stage4.qtyQtl) : '20';
  if (s4Price) s4Price.value = appState.stage4.priceQtl !== undefined ? String(appState.stage4.priceQtl) : '';
  if (s4Transport) {
    s4Transport.value =
      appState.stage4.transportINR !== '' && Number(appState.stage4.transportINR) > 0
        ? String(appState.stage4.transportINR)
        : '';
  }
  if (s4Fees) {
    s4Fees.value =
      appState.stage4.feesINR !== '' && Number(appState.stage4.feesINR) > 0
        ? String(appState.stage4.feesINR)
        : '';
  }
  if (s4Storage) {
    s4Storage.value =
      appState.stage4.storageINR !== '' && Number(appState.stage4.storageINR) > 0
        ? String(appState.stage4.storageINR)
        : '';
  }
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
   9B. PART 5: VOICE-FIRST FARMER ASSISTANT (WEB SPEECH API + FALLBACK)
   ========================================================================== */
let activeVoiceRecognition = null;

function stopVoiceRecognition() {
  if (activeVoiceRecognition) {
    try {
      activeVoiceRecognition.abort();
    } catch (_) {}
    activeVoiceRecognition = null;
  }
  const micBtn = document.getElementById('voice-mic-btn');
  const micLabel = document.getElementById('voice-mic-label');
  const t = getLangPack();
  if (micBtn) {
    micBtn.classList.remove('is-listening');
    micBtn.setAttribute('aria-pressed', 'false');
  }
  if (micLabel && t) {
    micLabel.textContent = t.voice_mic_btn;
  }
}

function showVoiceAnswerForIntent(intent, speakAloud = false) {
  const t = getLangPack();
  if (!t) return;

  const advisory = appState.weatherForecast
    ? evaluateSowingAdvisory(appState.weatherForecast)
    : { advisoryText: '', reasonText: '' };

  const result = buildVoiceAssistantAnswer(intent, {
    t,
    lang: appState.lang,
    soil: appState.soil,
    season: appState.season,
    district: appState.district,
    recommendations: appState.recommendations,
    excludedRecommendations: appState.excludedRecommendations,
    weatherForecast: appState.weatherForecast,
    weatherMode: appState.weatherMode,
    sowingAdvisory: advisory,
    marketDataByCrop: appState.marketDataByCrop,
    marketMode: appState.marketMode,
    formatINR,
    formatTemplate
  });

  appState.lastVoiceIntent = intent;
  appState.lastVoiceAnswerText = result.text;

  const box = document.getElementById('voice-answer-box');
  const textEl = document.getElementById('voice-answer-text');
  const jumpEl = document.getElementById('voice-jump-link');
  const listenBtn = document.getElementById('voice-answer-listen-btn');

  if (textEl) textEl.textContent = result.text;
  if (box) box.hidden = false;
  if (jumpEl) {
    if (result.targetSectionId) {
      jumpEl.href = `#${result.targetSectionId}`;
      jumpEl.hidden = false;
    } else {
      jumpEl.hidden = true;
    }
  }

  const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const hasVoice = Boolean(getVoiceForSpeechLang(speechLang));
  if (listenBtn) listenBtn.hidden = !hasVoice;

  if (speakAloud && hasVoice && result.text) {
    speakText(result.text, null);
  }
}

function handleVoiceQuestionText(rawQuery, speakAloud = false) {
  const matched = matchVoiceIntent(rawQuery);
  showVoiceAnswerForIntent(matched.intent, speakAloud);
}

function syncVoiceAssistantUI() {
  const t = getLangPack();
  if (!t) return;

  stopVoiceRecognition();

  const SpeechRecognitionCtor =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const micBtn = document.getElementById('voice-mic-btn');
  const unsupportedEl = document.getElementById('voice-unsupported-note');
  const inputEl = document.getElementById('voice-query-input');

  if (inputEl && t.voice_input_placeholder) {
    inputEl.placeholder = t.voice_input_placeholder;
  }

  if (SpeechRecognitionCtor) {
    if (micBtn) micBtn.hidden = false;
    if (unsupportedEl) unsupportedEl.hidden = true;
  } else {
    if (micBtn) micBtn.hidden = true;
    if (unsupportedEl) {
      unsupportedEl.textContent = t.voice_unsupported_msg;
      unsupportedEl.hidden = false;
    }
  }

  if (appState.lastVoiceIntent) {
    showVoiceAnswerForIntent(appState.lastVoiceIntent, false);
  }
}

function initVoiceAssistant() {
  const micBtn = document.getElementById('voice-mic-btn');
  const retryBtn = document.getElementById('voice-retry-btn');
  const queryForm = document.getElementById('voice-query-form');
  const queryInput = document.getElementById('voice-query-input');
  const statusEl = document.getElementById('voice-status');
  const listenBtn = document.getElementById('voice-answer-listen-btn');

  const startRecognition = () => {
    const t = getLangPack();
    const SpeechRecognitionCtor =
      typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    if (!SpeechRecognitionCtor || !t) {
      syncVoiceAssistantUI();
      return;
    }

    if (activeVoiceRecognition) {
      stopVoiceRecognition();
      return;
    }

    stopSpeech();
    try {
      const recog = new SpeechRecognitionCtor();
      recog.lang = (t.meta && t.meta.speechLang) || 'en-IN';
      recog.interimResults = false;
      recog.maxAlternatives = 1;
      activeVoiceRecognition = recog;

      if (micBtn) {
        micBtn.classList.add('is-listening');
        micBtn.setAttribute('aria-pressed', 'true');
      }
      const micLabel = document.getElementById('voice-mic-label');
      if (micLabel) micLabel.textContent = t.voice_mic_listening;
      if (statusEl) {
        statusEl.textContent = t.voice_listening_status;
        statusEl.hidden = false;
      }

      recog.onresult = (event) => {
        const transcript =
          (event && event.results && event.results[0] && event.results[0][0] && event.results[0][0].transcript) || '';
        const pack = getLangPack() || t;
        if (queryInput) queryInput.value = transcript;
        if (retryBtn) retryBtn.hidden = false;
        if (statusEl) {
          statusEl.textContent = formatTemplate(pack.voice_heard_status, { text: transcript });
          statusEl.hidden = false;
        }
        handleVoiceQuestionText(transcript, true);
      };

      recog.onerror = (event) => {
        const pack = getLangPack() || t;
        const err = event && event.error;
        if (retryBtn) retryBtn.hidden = false;
        if (statusEl) {
          if (err === 'not-allowed' || err === 'service-not-allowed') {
            statusEl.textContent = pack.voice_perm_denied_msg;
          } else if (err === 'no-speech') {
            statusEl.textContent = pack.voice_no_speech_msg;
          } else {
            statusEl.textContent = pack.voice_recog_error_msg;
          }
          statusEl.hidden = false;
        }
      };

      recog.onend = () => {
        activeVoiceRecognition = null;
        const pack = getLangPack() || t;
        if (micBtn) {
          micBtn.classList.remove('is-listening');
          micBtn.setAttribute('aria-pressed', 'false');
        }
        const label = document.getElementById('voice-mic-label');
        if (label) label.textContent = pack.voice_mic_btn;
      };

      recog.start();
    } catch (_) {
      activeVoiceRecognition = null;
      if (statusEl && t) {
        statusEl.textContent = t.voice_recog_error_msg;
        statusEl.hidden = false;
      }
    }
  };

  if (micBtn) micBtn.addEventListener('click', startRecognition);
  if (retryBtn) retryBtn.addEventListener('click', startRecognition);

  if (queryForm && queryInput) {
    queryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleVoiceQuestionText(queryInput.value, true);
    });
  }

  document.querySelectorAll('.voice-chip[data-voice-intent]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const intent = chip.dataset.voiceIntent;
      if (queryInput) queryInput.value = chip.textContent.trim();
      showVoiceAnswerForIntent(intent, true);
    });
  });

  if (listenBtn) {
    listenBtn.addEventListener('click', () => {
      if (appState.lastVoiceAnswerText) {
        speakText(appState.lastVoiceAnswerText, null);
      }
    });
  }

  syncVoiceAssistantUI();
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

function getMandiStateKey(stateDisplayName) {
  const low = String(stateDisplayName || '').trim().toLowerCase();
  if (low === 'karnataka') return 'karnataka';
  if (low === 'maharashtra') return 'maharashtra';
  if (low === 'andhra pradesh') return 'andhra_pradesh';
  if (low === 'telangana') return 'telangana';
  if (low === 'tamil nadu') return 'tamil_nadu';
  return '';
}

function getMandiDistrictsForState(stateDisplayName) {
  const sKey = getMandiStateKey(stateDisplayName);
  if (sKey === 'karnataka') {
    return getKarnatakaMandiDistricts();
  }
  if (sKey) {
    const raw =
      VERIFIED_DISTRICTS[sKey] && Array.isArray(VERIFIED_DISTRICTS[sKey])
        ? VERIFIED_DISTRICTS[sKey].map((d) => d.name)
        : (DISTRICTS_BY_STATE[sKey] || []).filter((d) => d !== 'Other');
    return raw;
  }
  const seen = new Set();
  const all = [];
  for (const d of getKarnatakaMandiDistricts()) {
    if (!seen.has(d)) {
      all.push(d);
      seen.add(d);
    }
  }
  for (const key of ['maharashtra', 'andhra_pradesh', 'telangana', 'tamil_nadu']) {
    const raw =
      VERIFIED_DISTRICTS[key] && Array.isArray(VERIFIED_DISTRICTS[key])
        ? VERIFIED_DISTRICTS[key].map((d) => d.name)
        : (DISTRICTS_BY_STATE[key] || []).filter((d) => d !== 'Other');
    for (const d of raw) {
      if (!seen.has(d)) {
        all.push(d);
        seen.add(d);
      }
    }
  }
  return all;
}

function populateMandiDistrictSelect() {
  const stateSel = document.getElementById('mandi-state-select');
  const sel = document.getElementById('mandi-district-select');
  const t = getLangPack();

  if (stateSel) {
    stateSel.value = appState.mandiBoard.state !== undefined ? appState.mandiBoard.state : 'Karnataka';
  }
  if (!sel) return;

  const activeState = appState.mandiBoard.state !== undefined ? appState.mandiBoard.state : 'Karnataka';
  const districts = getMandiDistrictsForState(activeState);
  const current = appState.mandiBoard.district;
  sel.innerHTML = '';

  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = (t && t.mandi_all_districts) || 'All Districts';
  sel.appendChild(allOpt);

  districts.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d;
    opt.textContent = d;
    sel.appendChild(opt);
  });

  if (current === '' || districts.includes(current)) {
    sel.value = current;
  } else if (activeState === 'Karnataka' && districts.includes('Mandya')) {
    sel.value = 'Mandya';
    appState.mandiBoard.district = 'Mandya';
  } else {
    sel.value = '';
    appState.mandiBoard.district = '';
  }
}

async function refreshMandiMarketOptions(records = []) {
  const sel = document.getElementById('mandi-market-select');
  const t = getLangPack();
  if (!sel) return;

  const apiBase = getMarketApiBase();
  const stateName = appState.mandiBoard.state || '';
  const district = appState.mandiBoard.district;
  const commodity = appState.mandiBoard.commodity;
  const marketSet = new Set();

  if (apiBase !== null && (typeof navigator === 'undefined' || navigator.onLine)) {
    const qp = new URLSearchParams();
    if (stateName) qp.set('state', stateName);
    if (district) qp.set('district', district);
    if (commodity) qp.set('commodity', commodity);
    const res = await fetchMarketJson(`${apiBase}/api/markets/apmc?${qp.toString()}`, 5000);
    if (res.ok && res.body) {
      (res.body.markets || []).forEach((m) => {
        if (m) marketSet.add(String(m).trim());
      });
    }
  }

  (records || []).forEach((rec) => {
    if (rec && rec.market) marketSet.add(String(rec.market).trim());
  });

  const prev = appState.mandiBoard.market;
  sel.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = (t && t.mandi_all_markets) || 'All Markets';
  sel.appendChild(allOpt);

  Array.from(marketSet)
    .sort((a, b) => a.localeCompare(b))
    .forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = m;
      sel.appendChild(opt);
    });

  if (prev && marketSet.has(prev)) {
    sel.value = prev;
  } else {
    sel.value = '';
    appState.mandiBoard.market = '';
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
      loadMandiDashboard({ compareNearby: false });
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

function renderMandiTrendChart(historyRecords, historyMessage, t) {
  const trendSection = document.getElementById('mandi-trend-section');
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
  const hasChart = Boolean(
    summary.hasData &&
      summary.months.length >= minMonths &&
      typeof window !== 'undefined' &&
      typeof window.Chart === 'function'
  );

  if (trendSection) {
    trendSection.hidden = !hasChart;
  }

  if (!hasChart) {
    wrap.hidden = true;
    if (badgeEl) badgeEl.hidden = true;
    noteEl.textContent = '';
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
    badgeEl.textContent = `${formatINR(summary.historicalAverage)}${t.unit_per_qtl || '/qtl'} ${t.mandi_avg_label || 'avg'}`;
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
  const retryBtn = document.getElementById('mandi-retry-btn');
  const compareBox = document.getElementById('mandi-compare-summary');
  const pricesWrap = document.getElementById('mandi-prices-wrap');
  const tbody = document.getElementById('mandi-table-body');
  const mobileCards = document.getElementById('mandi-mobile-cards');

  renderMandiMspStrip(mb.commodity);

  if (retryBtn) {
    retryBtn.hidden = !(mb.dailyStatus === 'unavailable' && !mb.loading);
  }

  if (banner) {
    if (mb.loading) {
      banner.textContent = formatTemplate(t.mandi_loading_banner, { crop: mb.commodity || '—' });
      banner.hidden = false;
    } else if (mb.records.length > 0 && (mb.isDelayed || mb.dailyStatus === 'delayed')) {
      banner.textContent = formatTemplate(t.mandi_delayed_banner, {
        date: mb.reportingDate || mb.records[0].reporting_date || '—'
      });
      banner.hidden = false;
    } else if (mb.records.length > 0 && mb.dailyStatus === 'cached') {
      banner.textContent = formatTemplate(t.market_cached_notice, {
        date: mb.reportingDate || '—'
      });
      banner.hidden = false;
    } else if (mb.records.length === 0 && mb.dailyStatus !== 'unavailable') {
      banner.textContent = formatTemplate(t.mandi_no_records_banner, {
        crop: mb.commodity || '—',
        loc: mb.district || mb.state || (t.mandi_all_states || 'India')
      });
      banner.hidden = false;
    } else if (mb.dailyStatus === 'unavailable') {
      banner.textContent = mb.isOffline ? t.offline_banner : t.mandi_unavailable_banner;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  // Market comparison summary across distinct APMC markets
  if (compareBox) {
    const byMarket = new Map();
    for (const r of mb.records) {
      if (!r || !Number.isFinite(Number(r.modal_price)) || Number(r.modal_price) <= 0) continue;
      const mKey = String(r.market || r.district || '').trim();
      if (!mKey || byMarket.has(mKey)) continue;
      byMarket.set(mKey, {
        market: r.market || r.district,
        district: r.district || '',
        modal: Number(r.modal_price),
        date: r.reporting_date || ''
      });
    }
    const uniqueMarkets = Array.from(byMarket.values());
    if (uniqueMarkets.length >= 2) {
      uniqueMarkets.sort((a, b) => b.modal - a.modal);
      const best = uniqueMarkets[0];
      const low = uniqueMarkets[uniqueMarkets.length - 1];
      const spread = best.modal - low.modal;
      compareBox.innerHTML = `
        <div class="mandi-compare-stat">
          <span class="shc-mini-label">${escapeHtml(t.mandi_compare_highest)}</span>
          <strong>${formatINR(best.modal)}/qtl</strong>
          <span class="field-hint">${escapeHtml(best.market)}${best.district ? `, ${escapeHtml(best.district)}` : ''}</span>
        </div>
        <div class="mandi-compare-stat">
          <span class="shc-mini-label">${escapeHtml(t.mandi_compare_lowest)}</span>
          <strong>${formatINR(low.modal)}/qtl</strong>
          <span class="field-hint">${escapeHtml(low.market)}${low.district ? `, ${escapeHtml(low.district)}` : ''}</span>
        </div>
        <div class="mandi-compare-stat">
          <span class="shc-mini-label">${escapeHtml(t.mandi_compare_spread)}</span>
          <strong>${formatINR(spread)}/qtl</strong>
          <span class="field-hint">${escapeHtml(formatTemplate(t.mandi_apmc_count_tpl, { count: uniqueMarkets.length }))}</span>
        </div>
      `;
      compareBox.hidden = false;
    } else {
      compareBox.hidden = true;
      compareBox.innerHTML = '';
    }
  }

  if (pricesWrap && tbody && mobileCards) {
    tbody.innerHTML = '';
    mobileCards.innerHTML = '';

    if (mb.records.length === 0) {
      pricesWrap.hidden = true;
    } else {
      mb.records.forEach((rec) => {
        const isDelayed = Boolean(rec.is_delayed || rec.data_status === 'delayed');
        const normalizedStatus = rec.data_status === 'stored' ? 'historical' : rec.data_status || 'live';
        const statusKey = isDelayed ? 'status_delayed' : `status_${normalizedStatus}`;
        const statusClass = isDelayed ? 'is-delayed' : `is-${normalizedStatus}`;
        const varietyText = rec.variety || t.variety_unspecified || 'Not specified';
        const minText = rec.min_price !== null && rec.min_price !== undefined ? formatINR(rec.min_price) : '—';
        const maxText = rec.max_price !== null && rec.max_price !== undefined ? formatINR(rec.max_price) : '—';
        const modalText = rec.modal_price !== null && rec.modal_price !== undefined ? formatINR(rec.modal_price) : '—';

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${escapeHtml(rec.commodity || mb.commodity)}</strong></td>
          <td>${escapeHtml(rec.market || '—')}</td>
          <td>${escapeHtml(rec.district || '—')}</td>
          <td>${escapeHtml(varietyText)}</td>
          <td>
            <span>${escapeHtml(rec.reporting_date || '—')}</span>
            <span class="status-tag ${statusClass}">${escapeHtml(t[statusKey] || rec.data_status)}</span>
          </td>
          <td>${escapeHtml(minText)}</td>
          <td>${escapeHtml(maxText)}</td>
          <td class="mandi-modal-cell">${escapeHtml(modalText)}</td>
          <td>${escapeHtml(rec.source || 'Agmarknet')}</td>
        `;
        tbody.appendChild(tr);

        const mCard = document.createElement('div');
        mCard.className = 'mandi-mobile-card';
        mCard.innerHTML = `
          <div class="mandi-mobile-head">
            <strong>${escapeHtml(rec.market || '—')} (${escapeHtml(rec.district || '—')})</strong>
            <span class="status-tag ${statusClass}">${escapeHtml(t[statusKey] || rec.data_status)}</span>
          </div>
          <div><strong>${escapeHtml(rec.commodity || mb.commodity)}</strong> · ${escapeHtml(t.label_variety)} ${escapeHtml(varietyText)}</div>
          <div class="mandi-modal-cell">${escapeHtml(t.label_modal_price)} ${escapeHtml(modalText)}/qtl · ${escapeHtml(t.label_price_range)} ${escapeHtml(minText)}–${escapeHtml(maxText)}</div>
          <div class="field-hint">${escapeHtml(t.label_report_date)} ${escapeHtml(rec.reporting_date || '—')} · ${escapeHtml(rec.source || 'Agmarknet')}</div>
        `;
        mobileCards.appendChild(mCard);
      });
      pricesWrap.hidden = false;
    }
  }

  renderMandiTrendChart(mb.historyRecords, mb.historyMessage, t);
}

async function loadMandiDashboard({ compareNearby = false } = {}) {
  const cropInput = document.getElementById('mandi-crop-input');
  const stateSel = document.getElementById('mandi-state-select');
  const distSel = document.getElementById('mandi-district-select');
  const marketSel = document.getElementById('mandi-market-select');

  const commodity = (cropInput && cropInput.value.trim()) || 'Ragi';
  const stateVal = stateSel ? stateSel.value : appState.mandiBoard.state || '';
  if (compareNearby && distSel) {
    distSel.value = '';
    if (marketSel) marketSel.value = '';
  }

  const district = compareNearby ? '' : distSel ? distSel.value : appState.mandiBoard.district;
  const market = compareNearby ? '' : marketSel ? marketSel.value : '';

  appState.mandiBoard.commodity = commodity;
  appState.mandiBoard.state = stateVal;
  appState.mandiBoard.district = district;
  appState.mandiBoard.market = market;
  appState.mandiBoard.compareNearby = compareNearby;
  appState.mandiBoard.isOffline = false;
  appState.mandiBoard.loading = true;
  renderMandiQuickChips();
  renderMandiDashboard();

  const apiBase = getMarketApiBase();
  if (apiBase === null || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    appState.mandiBoard.loading = false;
    appState.mandiBoard.isOffline = true;
    appState.mandiBoard.records = [];
    appState.mandiBoard.historyRecords = [];
    appState.mandiBoard.dailyStatus = 'unavailable';
    appState.mandiBoard.message = (getLangPack() && getLangPack().offline_banner) || '';
    renderMandiDashboard();
    return;
  }

  const qp = new URLSearchParams({ commodity, limit: '50' });
  if (stateVal) qp.set('state', stateVal);
  if (district) qp.set('district', district);
  if (market) qp.set('market', market);

  const hp = new URLSearchParams({ commodity });
  if (stateVal) hp.set('state', stateVal);
  if (district) hp.set('district', district);
  if (market) hp.set('market', market);
  if (appState.mandiBoard.dateFrom) hp.set('date_from', appState.mandiBoard.dateFrom);
  if (appState.mandiBoard.dateTo) hp.set('date_to', appState.mandiBoard.dateTo);

  const [dailyRes, histRes] = await Promise.all([
    fetchMarketJson(`${apiBase}/api/markets/prices?${qp.toString()}`),
    fetchMarketJson(`${apiBase}/api/markets/prices/history?${hp.toString()}`)
  ]);

  appState.mandiBoard.loading = false;
  if (dailyRes.body) {
    appState.mandiBoard.records = Array.isArray(dailyRes.body.records) ? dailyRes.body.records : [];
    appState.mandiBoard.dailyStatus = dailyRes.body.data_status || 'unavailable';
    appState.mandiBoard.isDelayed = Boolean(dailyRes.body.is_delayed || dailyRes.body.data_status === 'delayed');
    appState.mandiBoard.reportingDate = dailyRes.body.reporting_date || '';
    appState.mandiBoard.message = dailyRes.body.message || '';
  } else {
    appState.mandiBoard.records = [];
    appState.mandiBoard.dailyStatus = 'unavailable';
    appState.mandiBoard.isDelayed = false;
    appState.mandiBoard.message = '';
  }

  if (histRes.body) {
    appState.mandiBoard.historyRecords = Array.isArray(histRes.body.records) ? histRes.body.records : [];
    appState.mandiBoard.historyStatus = histRes.body.data_status || 'unavailable';
    appState.mandiBoard.historyMessage = histRes.body.message || '';
  } else {
    appState.mandiBoard.historyRecords = [];
    appState.mandiBoard.historyStatus = 'unavailable';
    appState.mandiBoard.historyMessage = '';
  }

  const retrievedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const boardStatus = appState.mandiBoard.dailyStatus;
  if (boardStatus === 'live' && appState.mandiBoard.records.length > 0) {
    appState.marketMode = 'live';
    sourceRegistry.market = {
      statusKey: 'status_live',
      chipKey: 'source_chip_market_live',
      sourceName: (dailyRes.body && dailyRes.body.source) || 'Agmarknet (data.gov.in)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: appState.mandiBoard.reportingDate || '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (
    (boardStatus === 'delayed' || (boardStatus === 'stored' && appState.mandiBoard.isDelayed)) &&
    appState.mandiBoard.records.length > 0
  ) {
    appState.marketMode = 'delayed';
    sourceRegistry.market = {
      statusKey: 'status_delayed',
      chipKey: 'source_chip_delayed',
      sourceName: (dailyRes.body && dailyRes.body.source) || 'Agmarknet / Official Market Report',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: appState.mandiBoard.reportingDate || '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (boardStatus === 'stored' && appState.mandiBoard.records.length > 0) {
    appState.marketMode = 'historical';
    sourceRegistry.market = {
      statusKey: 'status_historical',
      chipKey: 'source_chip_historical',
      sourceName: (dailyRes.body && dailyRes.body.source) || 'Agmarknet / Official Stored CSV',
      sourceUrl: 'https://agmarknet.gov.in/',
      reportingDate: appState.mandiBoard.reportingDate || '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else if (boardStatus === 'cached' && appState.mandiBoard.records.length > 0) {
    appState.marketMode = 'cached';
    sourceRegistry.market = {
      statusKey: 'status_cached',
      chipKey: 'source_chip_cached',
      sourceName: (dailyRes.body && dailyRes.body.source) || 'Agmarknet (Server cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: appState.mandiBoard.reportingDate || '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  } else {
    appState.marketMode = 'unavailable';
    sourceRegistry.market = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Agmarknet (data.gov.in) & Official CSV',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: '',
      retrievedAt,
      licence: 'Government Open Data License - India (GODL)'
    };
  }
  refreshSourceChips();

  await refreshMandiMarketOptions(appState.mandiBoard.records);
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

  const sowInput = document.getElementById('stage2-sowing-date');
  if (sowInput && sowInput.value !== appState.sowingDate) {
    sowInput.value = appState.sowingDate;
  }

  const cropName =
    (t.crops && t.crops[crop.id] && t.crops[crop.id].name) ||
    (crop.names && crop.names[appState.lang]) ||
    (crop.names && crop.names.en) ||
    crop.id;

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

  // Day Tracker summary
  const dayBadgeEl = document.getElementById('stage2-day-badge');
  const stageNameEl = document.getElementById('stage2-current-stage-name');
  if (dayBadgeEl) {
    dayBadgeEl.textContent =
      cal.daysSinceSowing < 0
        ? formatTemplate(t.stage2_day_before_tpl, { days: Math.abs(cal.daysSinceSowing) })
        : formatTemplate(t.stage2_day_elapsed_tpl, { days: cal.daysSinceSowing });
  }
  if (stageNameEl) {
    if (cal.currentStage) {
      stageNameEl.textContent = formatTemplate(t.stage2_phase_current_tpl, {
        stage: cal.currentStage.title
      });
    } else if (cal.phaseStatus === 'pre_sowing') {
      stageNameEl.textContent = t.stage2_phase_pre_sowing;
    } else if (cal.phaseStatus === 'harvest_window') {
      stageNameEl.textContent = t.stage2_phase_harvest_ready;
    } else if (cal.nextStage) {
      stageNameEl.textContent = formatTemplate(t.stage2_phase_between_tpl, {
        stage: cal.nextStage.title,
        day: cal.nextStage.startDay
      });
    } else {
      stageNameEl.textContent = '—';
    }
  }

  // Growth Calendar Card
  const calTypeTag = document.getElementById('stage2-cal-type-tag');
  if (calTypeTag) {
    calTypeTag.textContent = cal.isFallbackSchedule
      ? t.stage2_cal_tag_generic
      : formatTemplate(t.stage2_cal_tag_crop, { crop: cropName });
    calTypeTag.className = 'status-tag is-cached';
  }

  const guidePack =
    (t.calendar_stage_guides && t.calendar_stage_guides[crop.id]) ||
    (t.calendar_stage_guides && t.calendar_stage_guides.default) ||
    {};

  const addDaysSafeISO = (iso, delta) => {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const [yy, mm, dd] = iso.split('-').map(Number);
    return new Date(Date.UTC(yy, mm - 1, dd) + Math.round(delta) * 86400000).toISOString().slice(0, 10);
  };

  let displayStages = cal.stages;
  let displayProgressPct = cal.progressPct;
  if (cal.isFallbackSchedule && cal.stages.length > 0 && crop.durationDays && crop.durationDays.max) {
    const avgDur = Math.round(((crop.durationDays.min || crop.durationDays.max) + crop.durationDays.max) / 2);
    const baseMax = Math.max(1, cal.stages[cal.stages.length - 1].endDay || 110);
    const scale = avgDur / baseMax;
    displayStages = cal.stages.map((st, idx) => {
      const sDay = idx === 0 ? st.startDay : Math.round(st.startDay * scale);
      const eDay = idx === cal.stages.length - 1 ? avgDur : Math.max(sDay + 1, Math.round(st.endDay * scale));
      let status = 'upcoming';
      if (cal.daysSinceSowing > eDay) status = 'done';
      else if (cal.daysSinceSowing >= sDay && cal.daysSinceSowing <= eDay) status = 'current';
      return {
        ...st,
        startDay: sDay,
        endDay: eDay,
        startDateISO: addDaysSafeISO(cal.sowingDateISO, sDay),
        endDateISO: addDaysSafeISO(cal.sowingDateISO, eDay),
        status
      };
    });
    displayProgressPct = Math.max(0, Math.min(100, Math.round((cal.daysSinceSowing / Math.max(1, avgDur)) * 100)));
  }

  const localizedStages = displayStages.map((st) => {
    const loc = guidePack[st.stage] || {};
    return {
      ...st,
      title: loc.title || st.title,
      work: loc.work || '',
      caution: loc.caution || ''
    };
  });

  const activeLocalizedStage = localizedStages.find((s) => s.status === 'current') || null;
  const nextLocalizedStage = localizedStages.find((s) => s.status === 'upcoming') || null;
  if (stageNameEl) {
    if (activeLocalizedStage) {
      stageNameEl.textContent = formatTemplate(t.stage2_phase_current_tpl, {
        stage: activeLocalizedStage.title
      });
    } else if (cal.phaseStatus === 'pre_sowing') {
      stageNameEl.textContent = t.stage2_phase_pre_sowing;
    } else if (cal.phaseStatus === 'harvest_window' || cal.daysSinceSowing > (displayStages[displayStages.length - 1]?.endDay || 110)) {
      stageNameEl.textContent = t.stage2_phase_harvest_ready;
    } else if (nextLocalizedStage) {
      stageNameEl.textContent = formatTemplate(t.stage2_phase_between_tpl, {
        stage: nextLocalizedStage.title,
        day: nextLocalizedStage.startDay
      });
    } else {
      stageNameEl.textContent = '—';
    }
  }

  const calProgressEl = document.getElementById('stage2-calendar-progress');
  if (calProgressEl) {
    const startLabel = formatShortLocalDate(cal.sowingDateISO, appState.lang);
    const harvMinDays = (crop.durationDays && crop.durationDays.min) || (displayStages[displayStages.length - 1]?.endDay || 100);
    const harvMaxDays = (crop.durationDays && crop.durationDays.max) || harvMinDays;
    const harvStartLabel = formatShortLocalDate(addDaysSafeISO(cal.sowingDateISO, harvMinDays), appState.lang);
    const harvEndLabel = formatShortLocalDate(addDaysSafeISO(cal.sowingDateISO, harvMaxDays), appState.lang);
    const harvRangeText =
      harvStartLabel === harvEndLabel ? harvStartLabel : `${harvStartLabel} – ${harvEndLabel}`;
    calProgressEl.innerHTML = `
      <div class="stage2-progress-head">
        <span>${escapeHtml(formatTemplate(t.stage2_cal_progress_tpl, { pct: displayProgressPct }))}</span>
        <span><strong>${escapeHtml(t.stage2_sowing_period_label)}</strong> ${escapeHtml(startLabel)} · <strong>${escapeHtml(t.stage2_harvest_period_label)}</strong> ${escapeHtml(harvRangeText)}</span>
      </div>
      <div class="stage2-progress-track" role="progressbar" aria-valuenow="${displayProgressPct}" aria-valuemin="0" aria-valuemax="100">
        <div class="stage2-progress-fill" style="width: ${displayProgressPct}%;"></div>
      </div>
    `;
  }

  const calListEl = document.getElementById('stage2-calendar-stages');
  if (calListEl) {
    calListEl.innerHTML = localizedStages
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
              ${st.work ? `<span class="stage2-stage-work"><strong>${escapeHtml(t.stage2_cal_activities_label)}</strong> ${escapeHtml(st.work)}</span>` : ''}
              ${st.caution ? `<span class="field-hint"><strong>${escapeHtml(t.stage2_cal_precautions_label)}</strong> ${escapeHtml(st.caution)}</span>` : ''}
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
  const locIrrigCrop = t.irrigation_crops && t.irrigation_crops[crop.id];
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

    const practiceList =
      (locIrrigCrop && Array.isArray(locIrrigCrop.practices) && locIrrigCrop.practices) ||
      irrig.waterSavingPractices;
    const practices = practiceList.length
      ? `<span><strong>${escapeHtml(t.detail_irrigation_practices_label)}</strong> ${escapeHtml(
          practiceList.join(' · ')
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
    const localizedIrrigStages = (locIrrigCrop && locIrrigCrop.stages) || irrig.stages;
    if (localizedIrrigStages) {
      irrigStagesEl.innerHTML = Object.entries(localizedIrrigStages)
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
  const symCropTag = document.getElementById('stage2-sym-crop-tag');
  if (symCropTag) {
    symCropTag.textContent = formatTemplate(t.stage2_sym_checked_for_tpl, { crop: cropName });
  }

  document.querySelectorAll('#stage2-symptom-form .symptom-checkbox').forEach((cb) => {
    cb.checked = appState.stage2.selectedSymptoms.includes(cb.value);
  });

  const symResultsEl = document.getElementById('stage2-symptom-results');
  if (symResultsEl) {
    if (symReport.selectedCount === 0) {
      symResultsEl.innerHTML = `<p class="field-hint">${escapeHtml(t.stage2_sym_none_selected)}</p>`;
    } else {
      const cardsHtml = symReport.findings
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
      const uncertaintyHtml = t.stage2_sym_uncertainty_note
        ? `<p class="field-hint">${escapeHtml(t.stage2_sym_uncertainty_note)}</p>`
        : '';
      symResultsEl.innerHTML = `${cardsHtml}${uncertaintyHtml}`;
    }
  }

  // Listen button visibility & handler
  const listenBtn = document.getElementById('stage2-listen-btn');
  if (listenBtn) {
    const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
    const hasVoice = Boolean(getVoiceForSpeechLang(speechLang));
    listenBtn.hidden = !hasVoice;
    listenBtn.onclick = () => {
      speakText(getLocalizedStage2Speech(cropName, cal, irrig, t), null);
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

async function fetchStage3NearbyApmcForCrop(crop) {
  if (!crop) return;
  const apiBase = getMarketApiBase();
  const stateName = appState.state === 'other' ? '' : getStateDisplayName(appState.state);
  const commodityName = (crop.names && crop.names.en) || crop.id;

  if (apiBase === null || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    renderStage3();
    renderStage4();
    return;
  }

  const qp = new URLSearchParams({ commodity: commodityName, limit: '20' });
  if (stateName) qp.set('state', stateName);
  const res = await fetchMarketJson(`${apiBase}/api/markets/prices?${qp.toString()}`);
  const j = res.body;
  if (res.ok && j && Array.isArray(j.records)) {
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
    const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
    const hasVoice = Boolean(getVoiceForSpeechLang(speechLang));
    listenBtn.hidden = !hasVoice;
    listenBtn.onclick = () => {
      const mktSpeech = marketSummary.hasMarketRecords
        ? formatTemplate(t.stage3_best_market_tpl, {
            market: marketSummary.bestMarket.market,
            price: formatINR(marketSummary.bestMarket.modal_price)
          })
        : formatTemplate(t.stage3_market_unavailable, { crop: cropName });
      const text = formatTemplate(t.stage3_speech_tpl, {
        crop: cropName,
        window: badgeEl ? badgeEl.textContent : '',
        weather: weatherSpeechText,
        market: mktSpeech
      });
      speakText(text, null);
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

  // Optional 1-tap Govt MSP & Reported APMC Rate buttons
  const useMspBtn = document.getElementById('stage4-use-msp-btn');
  const useApmcBtn = document.getElementById('stage4-use-apmc-btn');
  const priceInput = document.getElementById('stage4-price-qtl');
  if (useMspBtn) {
    if (mspVal && mspVal > 0) {
      useMspBtn.textContent = formatTemplate(t.stage4_use_msp_btn_tpl, {
        msp: formatINR(mspVal)
      });
      useMspBtn.hidden = false;
      useMspBtn.onclick = () => {
        appState.stage4.priceQtl = mspVal;
        appState.stage4.rateSource = 'entered';
        if (priceInput) priceInput.value = String(mspVal);
        saveFarmerProfile();
        renderStage4();
      };
    } else {
      useMspBtn.hidden = true;
    }
  }

  const bestModal =
    marketSummary.bestMarket && Number(marketSummary.bestMarket.modal_price) > 0
      ? Number(marketSummary.bestMarket.modal_price)
      : null;
  if (useApmcBtn) {
    if (bestModal) {
      useApmcBtn.textContent = formatTemplate(t.stage4_use_apmc_btn_tpl, {
        rate: formatINR(bestModal)
      });
      useApmcBtn.hidden = false;
      useApmcBtn.onclick = () => {
        appState.stage4.priceQtl = bestModal;
        appState.stage4.rateSource = 'apmc_btn';
        if (priceInput) priceInput.value = String(bestModal);
        saveFarmerProfile();
        renderStage4();
      };
    } else {
      useApmcBtn.hidden = true;
    }
  }

  // Populate placeholder from verified APMC rate or MSP without auto-filling value
  if (priceInput) {
    priceInput.placeholder = bestModal
      ? String(bestModal)
      : mspVal
      ? String(mspVal)
      : 'e.g. 3400';
  }

  const effectiveRate =
    appState.stage4.priceQtl !== '' && Number(appState.stage4.priceQtl) > 0
      ? Number(appState.stage4.priceQtl)
      : 0;

  const netCalc = calculateNetSaleComparison({
    quantityQtl: appState.stage4.qtyQtl,
    pricePerQtl: effectiveRate,
    transportCostINR: Number(appState.stage4.transportINR) || 0,
    mandiFeeINR: Number(appState.stage4.feesINR) || 0,
    storageCostINR: Number(appState.stage4.storageINR) || 0,
    markets: marketSummary.sortedMarkets
  });

  const netBox = document.getElementById('stage4-net-results');
  if (netBox) {
    if (!netCalc.hasValidInputs) {
      netBox.innerHTML = `<p class="field-hint">${escapeHtml(t.stage4_enter_rate_prompt)}</p>`;
    } else {
      const rateSourceNote =
        appState.stage4.rateSource === 'apmc_btn' && marketSummary.bestMarket
          ? formatTemplate(t.stage4_rate_source_apmc_btn, {
              market: marketSummary.bestMarket.market || ''
            })
          : t.stage4_rate_source_entered;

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
    const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
    const hasVoice = Boolean(getVoiceForSpeechLang(speechLang));
    listenBtn.hidden = !hasVoice;
    listenBtn.onclick = () => {
      const calcText = netCalc.hasValidInputs
        ? formatTemplate(t.stage4_speech_net_tpl, {
            qty: netCalc.quantityQtl,
            gross: formatINR(netCalc.grossRevenueINR),
            costs: formatINR(netCalc.totalPostHarvestCostINR),
            net: formatINR(netCalc.netProceedsINR)
          })
        : t.stage4_enter_rate_prompt;
      const text = formatTemplate(t.stage4_speech_tpl, {
        crop: cropName,
        calc: calcText
      });
      speakText(text, null);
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
      appState.customLocation = null;
      populateDistrictSelect(appState.state, appState.district);
      appState.mandiBoard.state = appState.state === 'other' ? '' : getStateDisplayName(appState.state);
      appState.mandiBoard.district = appState.district === 'Other' ? '' : appState.district;
      appState.mandiBoard.market = '';
      populateMandiDistrictSelect();
      saveFarmerProfile();
      updateDashboardSummary();
      runRecommendation(false, false);
      fetchWeatherForecast();
      loadMandiDashboard({ compareNearby: false });
    });
  }

  if (districtSelect) {
    districtSelect.addEventListener('change', (e) => {
      appState.district = e.target.value;
      appState.customLocation = null;
      saveFarmerProfile();
      updateDashboardSummary();
      runRecommendation(false, false);
      fetchWeatherForecast();
      appState.mandiBoard.state = appState.state === 'other' ? '' : getStateDisplayName(appState.state);
      appState.mandiBoard.district = appState.district === 'Other' ? '' : appState.district;
      appState.mandiBoard.market = '';
      populateMandiDistrictSelect();
      loadMandiDashboard({ compareNearby: false });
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

  const profileListenBtn = document.getElementById('profile-listen-btn');
  if (profileListenBtn) {
    profileListenBtn.addEventListener('click', () => {
      const t = getLangPack();
      if (!t) return;
      const text = formatTemplate(t.profile_speech_tpl, {
        district: appState.district,
        state: (t.states && t.states[appState.state]) || appState.state,
        acres: appState.landSize
      });
      speakText(text, null);
    });
  }

  const dashListenBtn = document.getElementById('dash-listen-btn');
  if (dashListenBtn) {
    dashListenBtn.addEventListener('click', () => {
      const t = getLangPack();
      if (!t) return;
      const forecast = appState.weatherForecast;
      const weatherText =
        forecast && appState.weatherMode !== 'unavailable'
          ? formatTemplate(t.dash_weather_live_tpl, {
              temp: forecast.currentTemp !== null ? forecast.currentTemp : forecast.maxTemp7d,
              rain: forecast.totalRain7d,
              loc: forecast.locationLabel
            })
          : t.dash_weather_unavailable;
      const dashMarketEl = document.getElementById('dash-market-summary');
      const marketSummaryText =
        (dashMarketEl && dashMarketEl.textContent && dashMarketEl.textContent.trim()) ||
        t.dash_market_unavailable;
      const text = formatTemplate(t.dash_speech_tpl, {
        district: appState.district,
        state: (t.states && t.states[appState.state]) || appState.state,
        acres: appState.landSize,
        weather: weatherText,
        market: marketSummaryText
      });
      speakText(text, null);
    });
  }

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
      if (weatherVillageInput) weatherVillageInput.value = '';
      const fb = document.getElementById('weather-loc-feedback');
      if (fb) fb.hidden = true;
      saveFarmerProfile();
      fetchWeatherForecast();
    });
  }

  const weatherRefreshBtn = document.getElementById('weather-refresh-btn');
  if (weatherRefreshBtn) {
    weatherRefreshBtn.addEventListener('click', () => {
      fetchWeatherForecast();
    });
  }

  const weatherListenBtn = document.getElementById('weather-listen-btn');
  if (weatherListenBtn) {
    weatherListenBtn.addEventListener('click', () => {
      const t = getLangPack();
      const forecast = appState.weatherForecast;
      if (!t || !forecast) return;
      const adv = evaluateSowingAdvisory(forecast);
      const text = formatTemplate(t.weather_speech_tpl, {
        loc: forecast.locationLabel,
        temp: forecast.currentTemp !== null ? forecast.currentTemp : forecast.maxTemp7d,
        rain: forecast.totalRain7d,
        advisory: adv.advisoryText,
        reason: adv.reasonText
      });
      speakText(text, null);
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

  if (stage2SowInput) {
    stage2SowInput.addEventListener('change', (e) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
        appState.sowingDate = e.target.value;
        if (sowingInput) sowingInput.value = e.target.value;
        saveFarmerProfile();
        runRecommendation(false, true);
        renderStage2();
        renderStage3();
      }
    });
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
      fetchStage3NearbyApmcForCrop(resolveStage2Crop());
    });
  }
  const stage3OpenMandiLink = document.getElementById('stage3-open-mandi-link');
  if (stage3OpenMandiLink) {
    stage3OpenMandiLink.addEventListener('click', () => {
      const crop = resolveStage2Crop();
      const cropInput = document.getElementById('mandi-crop-input');
      if (crop && cropInput) {
        cropInput.value = (crop.names && crop.names.en) || crop.id;
        loadMandiDashboard({ compareNearby: true });
      }
    });
  }

  // Stage 4 Net Sale Calculator & Schemes Category Controls
  [
    ['stage4-qty-qtl', 'qtyQtl'],
    ['stage4-price-qtl', 'priceQtl'],
    ['stage4-transport-inr', 'transportINR'],
    ['stage4-fees-inr', 'feesINR'],
    ['stage4-storage-inr', 'storageINR']
  ].forEach(([elId, fieldKey]) => {
    const el = document.getElementById(elId);
    if (el) {
      el.addEventListener('input', (e) => {
        const raw = e.target.value;
        if (raw === '') {
          appState.stage4[fieldKey] = '';
        } else {
          const clean = Math.max(0, Number(raw) || 0);
          if (/^0\d+/.test(raw)) {
            e.target.value = String(clean);
          }
          appState.stage4[fieldKey] = clean;
        }
        if (fieldKey === 'priceQtl') {
          appState.stage4.rateSource = 'entered';
        }
        saveFarmerProfile();
        renderStage4();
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
      runRecommendation(false, false);
    });
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      if (appState.recommendations.length > 0) {
        renderResults(appState.recommendations);
      }
      syncVoiceAssistantUI();
    });
  }

  // Mandi Dashboard filters & nearby comparison handlers
  const mandiForm = document.getElementById('mandi-filter-form');
  const mandiStateSel = document.getElementById('mandi-state-select');
  const mandiDistrictSel = document.getElementById('mandi-district-select');
  const mandiMarketSel = document.getElementById('mandi-market-select');
  const mandiCompareBtn = document.getElementById('mandi-compare-btn');
  const mandiRetryBtn = document.getElementById('mandi-retry-btn');

  if (mandiForm) {
    mandiForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiStateSel) {
    mandiStateSel.addEventListener('change', (e) => {
      appState.mandiBoard.state = e.target.value;
      appState.mandiBoard.district = '';
      appState.mandiBoard.market = '';
      populateMandiDistrictSelect();
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiDistrictSel) {
    mandiDistrictSel.addEventListener('change', () => {
      if (mandiMarketSel) mandiMarketSel.value = '';
      appState.mandiBoard.market = '';
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiMarketSel) {
    mandiMarketSel.addEventListener('change', () => {
      loadMandiDashboard({ compareNearby: false });
    });
  }
  if (mandiCompareBtn) {
    mandiCompareBtn.addEventListener('click', () => {
      loadMandiDashboard({ compareNearby: true });
    });
  }
  if (mandiRetryBtn) {
    mandiRetryBtn.addEventListener('click', () => {
      loadMandiDashboard({ compareNearby: appState.mandiBoard.compareNearby });
    });
  }

  const mandiHistFrom = document.getElementById('mandi-hist-from');
  const mandiHistTo = document.getElementById('mandi-hist-to');
  const mandiHistApply = document.getElementById('mandi-hist-apply-btn');
  const mandiHistReset = document.getElementById('mandi-hist-reset-btn');

  if (mandiHistFrom) {
    mandiHistFrom.addEventListener('change', (e) => {
      appState.mandiBoard.dateFrom = e.target.value || '';
    });
  }
  if (mandiHistTo) {
    mandiHistTo.addEventListener('change', (e) => {
      appState.mandiBoard.dateTo = e.target.value || '';
    });
  }
  if (mandiHistApply) {
    mandiHistApply.addEventListener('click', () => {
      appState.mandiBoard.dateFrom = mandiHistFrom ? mandiHistFrom.value || '' : '';
      appState.mandiBoard.dateTo = mandiHistTo ? mandiHistTo.value || '' : '';
      loadMandiDashboard({ compareNearby: appState.mandiBoard.compareNearby });
    });
  }
  if (mandiHistReset) {
    mandiHistReset.addEventListener('click', () => {
      appState.mandiBoard.dateFrom = '';
      appState.mandiBoard.dateTo = '';
      if (mandiHistFrom) mandiHistFrom.value = '';
      if (mandiHistTo) mandiHistTo.value = '';
      loadMandiDashboard({ compareNearby: appState.mandiBoard.compareNearby });
    });
  }

  initAdminUploadDialog();
  initVoiceAssistant();
  await Promise.all([
    loadCropsData(),
    loadDistrictsData(),
    loadMarketConfig(),
    loadCalendarData(),
    loadIrrigationData(),
    loadDiseasesData(),
    loadSchemesData()
  ]);
  populateDistrictSelect(appState.state, appState.district);
  appState.mandiBoard.state = appState.state === 'other' ? '' : getStateDisplayName(appState.state);
  appState.mandiBoard.district = appState.district === 'Other' ? '' : appState.district;
  populateMandiDistrictSelect();
  renderMandiQuickChips();
  syncFormControlsFromState();
  renderSoilHealthInterpreter();
  runRecommendation(false, false);
  applyLanguage(appState.lang);
  renderStage2();
  renderStage3();
  renderStage4();
  fetchWeatherForecast();
  loadMandiDashboard({ compareNearby: false });
}

function initAdminUploadDialog() {
  const openBtn = document.getElementById('admin-upload-open-btn');
  const dialog = document.getElementById('admin-upload-dialog');
  const closeX = document.getElementById('admin-close-x');
  const summaryEl = document.getElementById('admin-storage-summary');
  const msgEl = document.getElementById('admin-status-msg');
  const setupForm = document.getElementById('admin-setup-form');
  const setupPass = document.getElementById('admin-setup-pass');
  const loginForm = document.getElementById('admin-login-form');
  const loginPass = document.getElementById('admin-login-pass');
  const uploadForm = document.getElementById('admin-upload-form');
  const sourceSelect = document.getElementById('admin-source-select');
  const csvFileInput = document.getElementById('admin-csv-file');
  const clearBtn = document.getElementById('admin-clear-btn');
  const clearConfirmBtn = document.getElementById('admin-clear-confirm-btn');
  const logoutBtn = document.getElementById('admin-logout-btn');

  if (!openBtn || !dialog) return;

  let adminSessionToken = '';

  const showAdminMsg = (text) => {
    if (!msgEl) return;
    if (!text) {
      msgEl.hidden = true;
      msgEl.textContent = '';
    } else {
      msgEl.textContent = text;
      msgEl.hidden = false;
    }
  };

  const renderStorageSummary = (storage) => {
    const t = getLangPack();
    if (!summaryEl || !t) return;
    const count = Number(storage && storage.count) || 0;
    const latest = (storage && storage.latest_reporting_date) || '—';
    summaryEl.textContent =
      count > 0
        ? formatTemplate(t.admin_records_count_tpl, { count, date: latest })
        : t.admin_no_records;
  };

  const refreshAdminStatus = async () => {
    const apiBase = getMarketApiBase();
    const t = getLangPack();
    if (clearConfirmBtn) clearConfirmBtn.hidden = true;
    if (clearBtn) clearBtn.hidden = false;

    if (apiBase === null) {
      if (setupForm) setupForm.hidden = true;
      if (loginForm) loginForm.hidden = true;
      if (uploadForm) uploadForm.hidden = true;
      showAdminMsg(t ? t.offline_banner : 'Unavailable offline.');
      return;
    }

    try {
      const headers = adminSessionToken ? { Authorization: `Bearer ${adminSessionToken}` } : {};
      const res = await fetch(`${apiBase}/api/admin/status`, { headers, cache: 'no-cache' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        showAdminMsg(t ? t.admin_upload_error : 'Unable to reach server.');
        return;
      }

      renderStorageSummary(data.storage);
      const needsSetup = Boolean(data.setup_required);
      const isAuth = Boolean(data.authenticated);

      if (setupForm) setupForm.hidden = !needsSetup;
      if (loginForm) loginForm.hidden = needsSetup || isAuth;
      if (uploadForm) uploadForm.hidden = needsSetup || !isAuth;

      if (!needsSetup && !isAuth) {
        adminSessionToken = '';
      }
    } catch (_) {
      showAdminMsg(t ? t.admin_upload_error : 'Unable to reach admin status.');
    }
  };

  window.__refreshAdminDialogStatus = refreshAdminStatus;

  const openDialog = () => {
    showAdminMsg('');
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    refreshAdminStatus();
  };

  const closeDialog = () => {
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  };

  openBtn.addEventListener('click', openDialog);
  if (closeX) closeX.addEventListener('click', closeDialog);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closeDialog();
  });

  if (setupForm && setupPass) {
    setupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = getLangPack();
      const apiBase = getMarketApiBase();
      if (apiBase === null) return;
      showAdminMsg('');
      try {
        const res = await fetch(`${apiBase}/api/admin/setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: setupPass.value })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.token) {
          showAdminMsg((data && data.message) || (t ? t.admin_upload_error : 'Setup failed.'));
          return;
        }
        adminSessionToken = data.token;
        setupPass.value = '';
        await refreshAdminStatus();
      } catch (_) {
        showAdminMsg(t ? t.admin_upload_error : 'Setup failed.');
      }
    });
  }

  if (loginForm && loginPass) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = getLangPack();
      const apiBase = getMarketApiBase();
      if (apiBase === null) return;
      showAdminMsg('');
      try {
        const res = await fetch(`${apiBase}/api/admin/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: loginPass.value })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.token) {
          showAdminMsg((data && data.message) || (t ? t.admin_auth_required : 'Sign-in failed.'));
          return;
        }
        adminSessionToken = data.token;
        loginPass.value = '';
        await refreshAdminStatus();
      } catch (_) {
        showAdminMsg(t ? t.admin_upload_error : 'Sign-in failed.');
      }
    });
  }

  if (uploadForm && csvFileInput) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = getLangPack();
      const apiBase = getMarketApiBase();
      const file = csvFileInput.files && csvFileInput.files[0];
      if (apiBase === null || !file) return;
      showAdminMsg('');
      try {
        const csvText = await file.text();
        const res = await fetch(`${apiBase}/api/admin/mandi/upload`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminSessionToken}`
          },
          body: JSON.stringify({
            csv: csvText,
            source_type: sourceSelect ? sourceSelect.value : 'agmarknet_csv'
          })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) {
          if (res.status === 401) adminSessionToken = '';
          showAdminMsg((data && data.message) || (t ? t.admin_upload_error : 'Upload failed.'));
          await refreshAdminStatus();
          return;
        }
        csvFileInput.value = '';
        showAdminMsg(
          t
            ? formatTemplate(t.admin_upload_success_tpl, {
                accepted: data.accepted_count ?? 0,
                date: data.latest_reporting_date || '—'
              })
            : `Published ${data.accepted_count ?? 0} records.`
        );
        renderStorageSummary(data.storage);
        loadMandiDashboard({ compareNearby: appState.mandiBoard.compareNearby });
        runRecommendation(false, false);
      } catch (_) {
        showAdminMsg(t ? t.admin_upload_error : 'Upload failed.');
      }
    });
  }

  if (clearBtn && clearConfirmBtn) {
    clearBtn.addEventListener('click', () => {
      clearBtn.hidden = true;
      clearConfirmBtn.hidden = false;
    });

    clearConfirmBtn.addEventListener('click', async () => {
      const t = getLangPack();
      const apiBase = getMarketApiBase();
      if (apiBase === null) return;
      showAdminMsg('');
      try {
        const res = await fetch(`${apiBase}/api/admin/mandi/clear`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminSessionToken}`
          },
          body: JSON.stringify({})
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.ok) {
          if (res.status === 401) adminSessionToken = '';
          showAdminMsg((data && data.message) || (t ? t.admin_upload_error : 'Clear failed.'));
          await refreshAdminStatus();
          return;
        }
        clearConfirmBtn.hidden = true;
        clearBtn.hidden = false;
        showAdminMsg(t ? t.admin_cleared_msg : 'Cleared.');
        renderStorageSummary(data.storage);
        loadMandiDashboard({ compareNearby: appState.mandiBoard.compareNearby });
        runRecommendation(false, false);
      } catch (_) {
        showAdminMsg(t ? t.admin_upload_error : 'Clear failed.');
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      adminSessionToken = '';
      showAdminMsg('');
      refreshAdminStatus();
    });
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

export { CROPS, formatINR, formatIndianNumber, scoreCrop, getTopRecommendations, applyLanguage };
