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
  rankSuitableCrops
} from './market_intel.js';

import {
  matchVoiceIntent,
  buildVoiceAssistantAnswer
} from './voice_assistant.js';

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
const chartInstances = new Map();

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
    sourceName: 'Agmarknet / CEDA (Part 2 backend pending)',
    sourceUrl: 'https://data.gov.in/',
    reportingDate: '',
    retrievedAt: '',
    licence: 'Government Open Data Licence (to verify in Part 2)'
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
  sowingDate: getTodayISO(),
  soilHealthCard: { n: '', p: '', k: '', ph: '' },
  cropAssumptions: {},
  speakingCropId: null,
  recommendations: [],
  excludedRecommendations: [],
  marketDataByCrop: {},
  marketMode: 'unavailable', // 'live' | 'historical' | 'cached' | 'unavailable'
  marketUpdatedAt: '',
  weatherForecast: null,
  weatherMode: 'unavailable' // 'live' | 'cached' | 'unavailable'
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
  if (typeof saved.sowingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.sowingDate)) {
    appState.sowingDate = saved.sowingDate;
  }
  if (saved.soilHealthCard && typeof saved.soilHealthCard === 'object') {
    appState.soilHealthCard = {
      n: saved.soilHealthCard.n ?? '',
      p: saved.soilHealthCard.p ?? '',
      k: saved.soilHealthCard.k ?? '',
      ph: saved.soilHealthCard.ph ?? ''
    };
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
    sowingDate: appState.sowingDate,
    soilHealthCard: appState.soilHealthCard,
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
    if (bestDaily && appState.marketMode !== 'unavailable') {
      dashMarket.textContent = formatTemplate(t.dash_market_live_tpl, {
        crop: bestDaily.cropName,
        price: formatINR(bestDaily.rec.modal_price),
        market: bestDaily.rec.market || bestDaily.rec.district || appState.district,
        date: bestDaily.rec.reporting_date || ''
      });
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
  if (typeof window === 'undefined' || !window.location) return null;
  if (window.location.port === '5000') return '';
  if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') {
    return 'http://127.0.0.1:5000';
  }
  return null;
}

async function fetchMarketIntelForCrops(cropIds = []) {
  const t = getLangPack();
  const apiBase = getMarketApiBase();
  const stateName = getStateDisplayName(appState.state);
  const districtName = appState.district === 'Other' ? '' : appState.district;
  const targetCrops = (cropIds || [])
    .map((id) => CROPS.find((c) => c.id === id))
    .filter(Boolean);

  const localCache = readStorageJSON(MARKET_CACHE_KEY, null);

  if (apiBase === null || typeof navigator !== 'undefined' && !navigator.onLine) {
    applyMarketFallbackCache(localCache);
    renderMarketNotice();
    updateSourceChips();
    updateDashboardSummary();
    runRecommendation(false, true);
    return;
  }

  let health = null;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? window.setTimeout(() => ctrl.abort(), 3000) : null;
    const healthResp = await fetch(`${apiBase}/api/health`, {
      cache: 'no-cache',
      signal: ctrl ? ctrl.signal : undefined
    });
    if (tid) window.clearTimeout(tid);
    if (healthResp.ok) health = await healthResp.json();
  } catch (_) {
    health = null;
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
        sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka via Flask backend',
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
          const r = await fetch(`${apiBase}/api/markets/prices?${qp.toString()}`, { cache: 'no-cache' });
          if (r.ok) {
            const j = await r.json();
            entry.dailyRecords = Array.isArray(j.records) ? j.records : [];
            entry.dailyStatus = j.data_status || 'unavailable';
            if (entry.dailyStatus === 'live') sawLive = true;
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
          const r = await fetch(`${apiBase}/api/markets/prices/history?${hp.toString()}`, { cache: 'no-cache' });
          if (r.ok) {
            const j = await r.json();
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
  appState.marketDataByCrop = fetchedByCrop;
  appState.marketUpdatedAt = retrievedAt;

  if (sawLive) {
    appState.marketMode = 'live';
    sourceRegistry.market = {
      statusKey: 'status_live',
      chipKey: 'source_chip_market_live',
      sourceName: 'Agmarknet (data.gov.in) & CEDA Historical API',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'GODL (Agmarknet) / CEDA Terms'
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
      licence: 'GODL / CEDA Terms'
    };
  } else if (sawCached) {
    appState.marketMode = 'cached';
    sourceRegistry.market = {
      statusKey: 'status_cached',
      chipKey: 'source_chip_cached',
      sourceName: 'Agmarknet / CEDA (Server cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: latestReportingDate,
      retrievedAt,
      licence: 'GODL / CEDA Terms'
    };
  } else {
    appState.marketMode = 'unavailable';
  }

  if (appState.marketMode !== 'unavailable') {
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
      sourceName: 'Agmarknet / CEDA (Saved offline cache)',
      sourceUrl: 'https://data.gov.in/',
      reportingDate: localCache.reportingDate || '',
      retrievedAt: localCache.retrievedAt || '',
      licence: 'GODL / CEDA Terms'
    };
  } else {
    appState.marketDataByCrop = {};
    appState.marketMode = 'unavailable';
    appState.marketUpdatedAt = '';
    sourceRegistry.market = {
      statusKey: 'status_unavailable',
      chipKey: 'source_chip_unavailable',
      sourceName: 'Agmarknet (data.gov.in) & CEDA Ashoka',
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
  const hasAny = [shc.n, shc.p, shc.k, shc.ph].some((v) => v !== '' && v !== null && v !== undefined);
  if (!hasAny) return '';

  const parts = [
    formatTemplate(t.shc_summary_tpl, {
      ph: shc.ph || '—',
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

  return {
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
    profit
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
        reason,
        harvestInfo,
        dailyRecords,
        histSummary,
        harvestEstimate,
        riskInfo,
        backtestInfo,
        assumption,
        profit
      } = item;
      const cropInfo = (t.crops && t.crops[crop.id]) || {
        name: (crop.names && crop.names[appState.lang]) || (crop.names && crop.names.en) || crop.id,
        duration: crop.duration,
        tip: ''
      };
      const isSpeaking = appState.speakingCropId === crop.id;

      const card = document.createElement('article');
      card.className = 'card result-card';
      card.setAttribute('role', 'listitem');

      const rankText = index === 0 ? t.rank_best : formatTemplate(t.rank_other, { rank: index + 1 });
      const matchText = formatTemplate(t.match_suffix, { score });
      const harvestMonthLabel = harvestInfo
        ? formatHarvestMonthLabel(harvestInfo.harvestYear, harvestInfo.harvestMonth, appState.lang)
        : '—';

      // Daily market price formatting (honest status label; never 'live' for old dates)
      const latestRec = dailyRecords && dailyRecords[0];
      const dailyStatusKey = latestRec ? `status_${latestRec.data_status || 'historical'}` : 'status_unavailable';
      const dailyStatusClass = latestRec ? `is-${latestRec.data_status || 'historical'}` : '';
      const mspInfo = crop.mspINR;
      const mspText =
        mspInfo && mspInfo.value
          ? `${formatINR(mspInfo.value)}/qtl (${mspInfo.year})`
          : t.msp_none_crop;

      // Risk formatting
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

      // Backtest formatting
      const backtestText =
        backtestInfo && backtestInfo.available
          ? formatTemplate(t.backtest_result_tpl, {
              err: backtestInfo.meanAbsErrorPct,
              years: backtestInfo.testedYears
            })
          : t.backtest_insufficient;

      // Harvest forecast formatting
      let estimateHTML = `<p class="field-hint">${t.estimate_insufficient}</p>`;
      if (harvestEstimate && harvestEstimate.available) {
        const methodTextKey =
          harvestEstimate.methodKey === 'method_harvest_yoy'
            ? 'estimate_method_yoy'
            : harvestEstimate.methodKey === 'method_harvest_recent'
            ? 'estimate_method_recent'
            : 'estimate_method_mean';
        estimateHTML = `
          <div><strong>${t.label_harvest_estimate}</strong></div>
          <div class="intel-price-big">${formatTemplate(t.estimate_range_tpl, {
            low: formatINR(harvestEstimate.low),
            expected: formatINR(harvestEstimate.expected),
            high: formatINR(harvestEstimate.high)
          })}</div>
          <div class="field-hint">${formatTemplate(t[methodTextKey], {
            period: harvestEstimate.periodLabel
          })}</div>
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
          ? `<span class="status-tag is-verified">${t.badge_farmer_edited}</span>`
          : `<span class="status-tag is-unverified">${t.badge_unverified_assumption}</span>`;

      card.innerHTML = `
        <span class="rank-pill">${rankText}</span>

        <div class="crop-header">
          <span class="crop-swatch" style="background-color: ${crop.colour};" aria-hidden="true"></span>
          <h4 class="crop-name">${cropInfo.name}</h4>
        </div>

        <div>
          <div class="match-row">
            <span>${t.label_suitability}</span>
            <span class="match-percent">${matchText}</span>
          </div>
          <div
            class="match-bar-track"
            role="progressbar"
            aria-valuenow="${score}"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label="${cropInfo.name} ${matchText}"
          >
            <div class="match-bar-fill" style="width: ${score}%;"></div>
          </div>
        </div>

        <p class="crop-reason">${reason}</p>

        <div class="crop-meta">
          <span><strong>${t.label_duration}</strong> ${cropInfo.duration}</span>
          <span><strong>${t.label_harvest_month}</strong> ${harvestMonthLabel}</span>
          <span><strong>${t.label_tip}</strong> ${cropInfo.tip}</span>
        </div>

        <!-- Mandi Price & Verified MSP -->
        <div class="intel-block">
          <div class="intel-head">
            <span class="intel-title">${t.mandi_section_title}</span>
            <span class="status-tag ${dailyStatusClass}">${t[dailyStatusKey] || t.status_unavailable}</span>
          </div>
          <div class="intel-kv-list">
            ${
              latestRec
                ? `<span><strong>${t.label_modal_price}</strong> ${formatINR(latestRec.modal_price)}/qtl</span>
                   <span><strong>${t.label_price_range}</strong> ${formatINR(latestRec.min_price)} – ${formatINR(latestRec.max_price)}/qtl</span>
                   <span><strong>${t.label_mandi_market}</strong> ${latestRec.market || '—'}, ${latestRec.district || '—'}</span>
                   <span><strong>${t.label_report_date}</strong> ${latestRec.reporting_date || '—'} (${latestRec.source || 'Agmarknet'})</span>`
                : `<span>${t.status_unavailable}</span>`
            }
            <span><strong>${t.label_verified_msp}</strong> ${mspText}</span>
          </div>
        </div>

        <!-- Historical Trend, Harvest Estimate, Risk & Backtest -->
        <div class="intel-block">
          <div class="intel-head">
            <span class="intel-title">${t.harvest_history_title}</span>
            <span class="risk-badge ${riskBadgeClass}">${riskBadgeText}</span>
          </div>
          <div class="intel-kv-list">
            ${
              histSummary && histSummary.hasData
                ? `<span><strong>${t.label_hist_avg}</strong> ${formatINR(histSummary.historicalAverage)}/qtl · <strong>${t.label_coverage}</strong> ${histSummary.firstMonthKey} → ${histSummary.lastMonthKey}</span>
                   <span><strong>${t.label_yoy_change}</strong> ${histSummary.yoyChangePct !== null ? `${histSummary.yoyChangePct > 0 ? '+' : ''}${histSummary.yoyChangePct}%` : '—'} · <strong>${t.label_recent_trend}</strong> ${histSummary.recentTrendPct !== null ? `${histSummary.recentTrendPct > 0 ? '+' : ''}${histSummary.recentTrendPct}%` : '—'}</span>`
                : ''
            }
            ${estimateHTML}
            <span class="field-hint">${riskInfo.yearsCount > 0 ? formatTemplate(t.risk_explain_tpl, { years: riskInfo.yearsCount }) : ''}</span>
            <span class="field-hint">${backtestText}</span>
          </div>
          ${showChart ? `<div class="chart-wrap"><canvas class="price-chart-canvas" aria-label="${cropInfo.name} historical price chart"></canvas></div>` : ''}
        </div>

        <!-- Editable Yield, Cost & Profit Calculator -->
        <div class="intel-block">
          <div class="intel-head">
            <span class="intel-title">${t.profit_section_title}</span>
            ${assumptionBadge}
          </div>
          <div class="profit-inputs-grid">
            <div>
              <label class="shc-mini-label">${t.label_yield_input}</label>
              <input type="number" step="0.5" min="0" class="form-input profit-input" data-assumption-field="yieldPerAcre" data-crop-id="${crop.id}" value="${assumption.yieldPerAcre}" placeholder="e.g. 16" />
            </div>
            <div>
              <label class="shc-mini-label">${t.label_cost_input}</label>
              <input type="number" step="500" min="0" class="form-input profit-input" data-assumption-field="costPerAcreINR" data-crop-id="${crop.id}" value="${assumption.costPerAcreINR}" placeholder="e.g. 22000" />
            </div>
            ${
              harvestEstimate && harvestEstimate.available
                ? ''
                : `<div class="profit-full-col">
                     <label class="shc-mini-label">${t.label_custom_price_input}</label>
                     <input type="number" step="50" min="0" class="form-input profit-input" data-assumption-field="customPriceINR" data-crop-id="${crop.id}" value="${assumption.customPriceINR}" placeholder="${mspInfo && mspInfo.value ? mspInfo.value : '3000'}" />
                   </div>`
            }
          </div>
          <div class="profit-figures">
            <div>
              <span class="shc-mini-label">${t.label_revenue_acre}</span>
              <strong class="profit-val" data-profit-rev>${profit && profit.complete ? formatINR(profit.revenuePerAcre) : '—'}</strong>
            </div>
            <div>
              <span class="shc-mini-label">${t.label_profit_acre}</span>
              <strong class="profit-val" data-profit-acre>${profit && profit.complete ? formatINR(profit.profitPerAcre) : '—'}</strong>
            </div>
            <div class="profit-total-box">
              <span class="shc-mini-label">${formatTemplate(t.label_total_profit, { acres: formatIndianNumber(appState.landSize) })}</span>
              <strong class="profit-val" data-profit-total>${profit && profit.complete ? formatINR(profit.totalProfit) : '—'}</strong>
            </div>
          </div>
          <p class="field-hint" data-profit-msg ${profit && profit.complete ? 'hidden' : ''}>${t.profit_incomplete}</p>
          <p class="field-hint">${t.profit_disclaimer}</p>
        </div>

        <div class="result-footer-row">
          ${
            showListenBtn
              ? `<button type="button" class="listen-btn${isSpeaking ? ' is-speaking' : ''}" aria-label="${t.btn_listen}: ${cropInfo.name}">
                   <span aria-hidden="true">🔊</span>
                   <span>${isSpeaking ? t.btn_listening : t.btn_listen}</span>
                 </button>`
              : ''
          }
        </div>
      `;

      if (showChart) {
        renderPriceChart(card.querySelector('.price-chart-canvas'), item, t);
      }

      // Live editable assumption handlers without breaking input focus
      card.querySelectorAll('.profit-input').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          const cid = e.target.dataset.cropId;
          const field = e.target.dataset.assumptionField;
          if (!appState.cropAssumptions[cid]) appState.cropAssumptions[cid] = {};
          appState.cropAssumptions[cid][field] = e.target.value;
          saveCropAssumptions();
          const refreshed = evaluateCropIntelligence({ crop, score, reason, metrics: item.metrics });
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
          const refreshed = evaluateCropIntelligence({ crop, score, reason, metrics: item.metrics });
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
    const chip = document.createElement('span');
    chip.className = 'crop-chip';
    chip.setAttribute('role', 'listitem');
    chip.innerHTML = `
      <span class="chip-dot" style="background-color: ${crop.colour};" aria-hidden="true"></span>
      <span>${cropInfo.name}</span>
    `;
    container.appendChild(chip);
  });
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

  syncLandSizeUI();
  updateSourceChips();
  renderWeatherUI();

  if (appState.recommendations.length > 0) {
    appState.recommendations = appState.recommendations.map((item) => ({
      ...item,
      reason: buildLocalizedReason(item.crop, appState, item.metrics, safeLang)
    }));
  }
  renderResults(appState.recommendations);
  renderCropChips();
  updateDashboardSummary();
  syncVoiceAssistantUI();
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

  renderResults(topSuitable);
  renderCropChips();
  updateDashboardSummary();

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

  const shc = appState.soilHealthCard || {};
  const shcN = document.getElementById('shc-n');
  const shcP = document.getElementById('shc-p');
  const shcK = document.getElementById('shc-k');
  const shcPh = document.getElementById('shc-ph');
  if (shcN) shcN.value = shc.n ?? '';
  if (shcP) shcP.value = shc.p ?? '';
  if (shcK) shcK.value = shc.k ?? '';
  if (shcPh) shcPh.value = shc.ph ?? '';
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
      saveFarmerProfile();
      updateDashboardSummary();
      runRecommendation(false, false);
      fetchWeatherForecast();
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
      const text = formatTemplate(t.dash_speech_tpl, {
        district: appState.district,
        state: (t.states && t.states[appState.state]) || appState.state,
        acres: appState.landSize,
        weather: weatherText,
        market: t.dash_market_unavailable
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
  if (sowingInput) {
    sowingInput.addEventListener('change', (e) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) {
        appState.sowingDate = e.target.value;
        saveFarmerProfile();
        runRecommendation(false, true);
      }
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
    ['shc-ph', 'ph']
  ].forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', (e) => {
        appState.soilHealthCard[key] = e.target.value;
        saveFarmerProfile();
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

  initVoiceAssistant();
  await Promise.all([loadCropsData(), loadDistrictsData(), loadMarketConfig()]);
  populateDistrictSelect(appState.state, appState.district);
  syncFormControlsFromState();
  runRecommendation(false, false);
  applyLanguage(appState.lang);
  fetchWeatherForecast();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

export { CROPS, formatINR, formatIndianNumber, scoreCrop, getTopRecommendations, applyLanguage };
