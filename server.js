import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { AgroGuideDatabase } from './db.js';
import { searchFarmingKnowledge, formatOfflineUnavailableReply } from './knowledge_base.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = __dirname;

function loadDotenvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  try {
    const raw = fs.readFileSync(envPath, 'utf-8');
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // ignore dotenv read failures
  }
}

loadDotenvFile(path.join(PROJECT_ROOT, '.env'));

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function parsePortEnv(rawPort, fallback = 3000) {
  const parsed = Number.parseInt(String(rawPort ?? '').trim(), 10);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  return fallback;
}

function resolveBindHost(rawHost) {
  const cleaned = String(rawHost || '').trim();
  const low = cleaned.toLowerCase();
  if (!cleaned || low === 'localhost' || low === '127.0.0.1' || low === '::1' || low === '0:0:0:0:0:0:0:1') {
    return '0.0.0.0';
  }
  return cleaned;
}

function isWritablePath(targetPath) {
  try {
    fs.accessSync(targetPath, fs.constants.R_OK | fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveRuntimeDataDir(defaultDir) {
  const explicitDir = String(process.env.AGROGUIDE_DATA_DIR || '').trim();
  const candidateDir = explicitDir || defaultDir;
  const runtimeFiles = ['.agroguide.db', 'stored_mandi_prices.json', '.admin_auth.json', '.ceda_meta_cache.json'];
  if (explicitDir) {
    try {
      fs.mkdirSync(explicitDir, { recursive: true });
    } catch {
      // fall through to tmpdir fallback if unwritable
    }
  }
  const dirWritable = isWritablePath(candidateDir);
  const existingFilesWritable =
    dirWritable &&
    runtimeFiles.every((fname) => {
      const full = path.join(candidateDir, fname);
      return !fs.existsSync(full) || isWritablePath(full);
    });
  if (existingFilesWritable) {
    return candidateDir;
  }

  const fallbackDir = path.join(os.tmpdir(), 'agroguide-data');
  try {
    fs.mkdirSync(fallbackDir, { recursive: true });
    for (const fname of runtimeFiles) {
      const src = path.join(defaultDir, fname);
      const dest = path.join(fallbackDir, fname);
      if (fs.existsSync(src) && !fs.existsSync(dest)) {
        try {
          fs.copyFileSync(src, dest);
        } catch {
          // ignore read-only seed copy failures
        }
      }
    }
  } catch {
    // ignore tmpdir setup failures; DB initializer has :memory: fallback
  }
  return fallbackDir;
}

export function buildConfig(overrides = {}) {
  const projectDataDir = path.join(PROJECT_ROOT, 'data');
  const hasPathOverride = Boolean(overrides.storedPricesPath || overrides.dbPath);
  const runtimeDataDir = hasPathOverride ? projectDataDir : resolveRuntimeDataDir(projectDataDir);
  const explicitDbPath = !hasPathOverride ? String(process.env.DB_PATH || '').trim() : '';

  const merged = {
    host: resolveBindHost(process.env.HOST),
    port: parsePortEnv(process.env.PORT, 3000),
    dataGovInApiKey: process.env.DATA_GOV_API_KEY || process.env.DATA_GOV_IN_API_KEY || '',
    dataGovInApiKey2: process.env.DATA_GOV_API_KEY_2 || '',
    dataGovInApiKey3: process.env.DATA_GOV_API_KEY_3 || '',
    dataGovInApiKey4: process.env.DATA_GOV_API_KEY_4 || '',
    dataGovInResourceId:
      process.env.DATA_GOV_IN_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070',
    dataGovInBaseUrl: 'https://api.data.gov.in/resource',
    // CEDA is strictly optional; never required for AgroGuide to function
    cedaApiKey: process.env.CEDA_API_KEY || '',
    cedaBaseUrl: process.env.CEDA_BASE_URL || 'https://api.ceda.ashoka.edu.in/v1',
    adminPasscode: process.env.ADMIN_PASSCODE || '',
    geminiApiKey: process.env.GEMINI_API_KEY || process.env.AGROGUIDE || '',
    googleCloudTtsApiKey: process.env.GOOGLE_CLOUD_TTS_API_KEY || '',
    googleCloudTtsVoice: process.env.GOOGLE_CLOUD_TTS_VOICE || 'kn-IN-Standard-A',
    googleApplicationCredentials: process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
    sessionSecret: process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET,
    storedPricesPath: path.join(runtimeDataDir, 'stored_mandi_prices.json'),
    adminAuthPath: path.join(runtimeDataDir, '.admin_auth.json'),
    cedaMetaCachePath: overrides.storedPricesPath
      ? path.join(path.dirname(overrides.storedPricesPath), '.ceda_meta_cache.json')
      : path.join(runtimeDataDir, '.ceda_meta_cache.json'),
    dbPath: explicitDbPath
      ? explicitDbPath
      : overrides.storedPricesPath
      ? path.join(path.dirname(overrides.storedPricesPath), '.agroguide.db')
      : path.join(runtimeDataDir, '.agroguide.db'),
    requestTimeoutMs: Math.round(
      (Number.parseFloat(process.env.REQUEST_TIMEOUT_SECONDS || '8.0') || 8.0) * 1000
    ),
    dailyCacheTtlSeconds:
      Number.parseInt(process.env.DAILY_CACHE_TTL_SECONDS || '3600', 10) || 3600,
    historicalCacheTtlSeconds:
      Number.parseInt(process.env.HISTORICAL_CACHE_TTL_SECONDS || '604800', 10) || 604800,
    allowedOrigins: process.env.ALLOWED_ORIGINS || '*',
    ...overrides
  };
  const cleanDataGovKey = (rawVal) =>
    String(rawVal || '')
      .trim()
      .replace(/^DATA_GOV(?:_IN)?_API_KEY(?:_\d)?\s*=\s*/i, '')
      .replace(/^["']+|["']+$/g, '')
      .replace(/^api-key\s*=\s*/i, '')
      .trim();
  merged.dataGovInApiKey = cleanDataGovKey(merged.dataGovInApiKey);
  merged.dataGovInApiKey2 = cleanDataGovKey(merged.dataGovInApiKey2);
  merged.dataGovInApiKey3 = cleanDataGovKey(merged.dataGovInApiKey3);
  merged.dataGovInApiKey4 = cleanDataGovKey(merged.dataGovInApiKey4);
  merged.dataGovInResourceId = String(
    merged.dataGovInResourceId || '9ef84268-d588-465a-a308-a864a43d0070'
  ).trim();
  merged.cedaApiKey = String(merged.cedaApiKey || '')
    .trim()
    .replace(/^CEDA_API_KEY\s*=\s*/i, '')
    .replace(/^["']+|["']+$/g, '')
    .replace(/^Bearer\s+/i, '')
    .replace(/^["']+|["']+$/g, '')
    .trim();
  merged.cedaBaseUrl = String(merged.cedaBaseUrl || 'https://api.ceda.ashoka.edu.in/v1')
    .trim()
    .replace(/\/+$/, '');
  merged.adminPasscode = String(merged.adminPasscode || '').trim();
  merged.geminiApiKey = String(merged.geminiApiKey || '').trim();
  merged.googleCloudTtsApiKey = String(merged.googleCloudTtsApiKey || '').trim();
  merged.googleCloudTtsVoice = String(merged.googleCloudTtsVoice || 'kn-IN-Standard-A').trim();
  merged.googleApplicationCredentials = String(merged.googleApplicationCredentials || '').trim();
  return merged;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_TEXT_RE = /^[A-Za-z0-9\s\-_().&/,]{1,80}$/;

export const KNOWN_LOCATIONS = {
  Karnataka: [
    'Mandya',
    'Mysuru',
    'Hassan',
    'Tumakuru',
    'Bengaluru Rural',
    'Chikkamagaluru',
    'Kolar',
    'Ballari',
    'Belagavi',
    'Dakshina Kannada',
    'Dharwad',
    'Kalaburagi',
    'Raichur',
    'Shivamogga',
    'Udupi'
  ],
  Maharashtra: ['Pune', 'Nashik', 'Nagpur', 'Kolhapur', 'Solapur', 'Satara'],
  'Andhra Pradesh': ['Guntur', 'Krishna', 'Kurnool', 'Anantapur', 'East Godavari'],
  Telangana: ['Nizamabad', 'Warangal', 'Karimnagar', 'Nalgonda', 'Khammam'],
  'Tamil Nadu': ['Thanjavur', 'Coimbatore', 'Erode', 'Madurai', 'Salem']
};

const KARNATAKA_DISTRICT_PRIORITY = new Map([
  ['mandya', 1],
  ['mysuru', 2],
  ['mysore', 2],
  ['hassan', 3],
  ['tumakuru', 4],
  ['tumkur', 4],
  ['ramanagara', 5],
  ['chamarajanagar', 6],
  ['bengaluru rural', 7],
  ['bangalore rural', 7],
  ['bengaluru', 8],
  ['bangalore', 8],
  ['chikkamagaluru', 9],
  ['chikmagalur', 9],
  ['kolar', 10],
  ['shivamogga', 11],
  ['shimoga', 11],
  ['belagavi', 12],
  ['belgaum', 12],
  ['dharwad', 13],
  ['ballari', 14],
  ['bellary', 14],
  ['kalaburagi', 15],
  ['gulbarga', 15],
  ['raichur', 16],
  ['dakshina kannada', 17],
  ['udupi', 18]
]);

const KARNATAKA_APMC_REFERENCE = {
  Mandya: ['Mandya', 'Maddur', 'Malavalli', 'Krishnarajapet (K.R. Pet)', 'Pandavapura', 'Nagamangala', 'Srirangapatna'],
  Mysuru: ['Mysuru (Bandipalya)', 'Nanjangud', 'Hunsur', 'Krishnarajanagara (K.R. Nagar)', 'T. Narasipura'],
  Hassan: ['Hassan', 'Arsikere', 'Channarayapatna', 'Holenarasipura', 'Sakleshpur'],
  Tumakuru: ['Tumakuru', 'Tiptur', 'Sira', 'Kunigal', 'Gubbi', 'Madhugiri'],
  'Bengaluru Rural': ['Doddaballapur', 'Devanahalli', 'Hoskote', 'Nelamangala'],
  Chikkamagaluru: ['Chikkamagaluru', 'Kadur', 'Tarikere', 'Mudigere'],
  Kolar: ['Kolar', 'Bangarapet', 'Malur', 'Mulbagal', 'Srinivaspur'],
  Ballari: ['Ballari', 'Hosapete', 'Siruguppa'],
  Belagavi: ['Belagavi', 'Gokak', 'Bailhongal', 'Athani', 'Sankeshwar'],
  'Dakshina Kannada': ['Mangaluru', 'Bantwal', 'Puttur', 'Sullia'],
  Dharwad: ['Hubballi', 'Dharwad', 'Kundgol', 'Annigeri'],
  Kalaburagi: ['Kalaburagi', 'Sedam', 'Chittapur', 'Aland'],
  Raichur: ['Raichur', 'Sindhanur', 'Manvi', 'Lingasugur'],
  Shivamogga: ['Shivamogga', 'Sagara', 'Shikaripura', 'Bhadravathi'],
  Udupi: ['Udupi', 'Kundapura', 'Karkala']
};

const APMC_REFERENCE_BY_STATE = {
  Karnataka: KARNATAKA_APMC_REFERENCE,
  Maharashtra: {
    Pune: ['Pune (Gultekdi)', 'Baramati', 'Junnar', 'Manchar'],
    Nashik: ['Lasalgaon', 'Pimpalgaon Baswant', 'Nashik', 'Malegaon'],
    Nagpur: ['Nagpur (Kalamna)', 'Kamptee', 'Katol'],
    Kolhapur: ['Kolhapur', 'Gadhinglaj', 'Jaysingpur'],
    Solapur: ['Solapur', 'Barshi', 'Pandharpur', 'Akluj'],
    Satara: ['Satara', 'Karad', 'Phaltan']
  },
  'Andhra Pradesh': {
    Guntur: ['Guntur', 'Tenali', 'Piduguralla', 'Duggirala'],
    Krishna: ['Vijayawada', 'Gudivada', 'Machilipatnam', 'Nuzvid'],
    Kurnool: ['Kurnool', 'Adoni', 'Nandyal', 'Yemmiganur'],
    Anantapur: ['Anantapur', 'Hindupur', 'Tadipatri', 'Dharmavaram'],
    'East Godavari': ['Rajahmundry', 'Kakinada', 'Ravulapalem']
  },
  Telangana: {
    Nizamabad: ['Nizamabad', 'Bodhan', 'Armoor'],
    Warangal: ['Warangal (Enumamula)', 'Jangaon', 'Mahabubabad'],
    Karimnagar: ['Karimnagar', 'Jammikunta', 'Peddapalli'],
    Nalgonda: ['Nalgonda', 'Suryapet', 'Miryalaguda'],
    Khammam: ['Khammam', 'Kothagudem', 'Madhira']
  },
  'Tamil Nadu': {
    Thanjavur: ['Thanjavur', 'Kumbakonam', 'Pattukkottai'],
    Coimbatore: ['Coimbatore', 'Pollachi', 'Mettupalayam'],
    Erode: ['Erode', 'Gobichettipalayam', 'Perundurai'],
    Madurai: ['Madurai', 'Melur', 'Thirumangalam'],
    Salem: ['Salem', 'Attur', 'Mettur']
  }
};

const COMMODITY_ALIASES = {
  rice: ['Rice', 'Paddy(Common)', 'Paddy(Fine/Superfine/Grade A)', 'Paddy(Dhan)(Common)', 'Paddy(Dhan)(Basmati)', 'Paddy'],
  paddy: ['Paddy(Common)', 'Paddy(Fine/Superfine/Grade A)', 'Paddy(Dhan)(Common)', 'Rice', 'Paddy'],
  wheat: ['Wheat', 'Wheat Atta'],
  maize: ['Maize'],
  cotton: ['Cotton'],
  sugarcane: ['Sugarcane'],
  groundnut: [
    'Groundnut',
    'Ground Nut',
    'Groundnut (Split)',
    'Groundnut(Split)',
    'Groundnut (With Shell)',
    'Groundnut(With Shell)',
    'Groundnut pods (raw)',
    'Groundnut pods(raw)',
    'Groundnut Seed'
  ],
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

const DISTRICT_ALIASES = {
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

const OFFICIAL_UPLOAD_SOURCES = new Map([
  ['agmarknet_csv', 'AGMARKNET Official CSV (Uploaded)'],
  ['data_gov_in_csv', 'data.gov.in Daily Mandi CSV (Uploaded)'],
  ['enam_csv', 'e-NAM Official Portal CSV (Uploaded)']
]);

const AGMARKNET_SOURCE = 'Agmarknet via data.gov.in';
const AGMARKNET_LICENCE = 'Government Open Data License - India (GODL)';
const AGMARKNET_URL =
  'https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi';

const CEDA_SOURCE = 'CEDA Ashoka Agri Market Data API (Agmarknet)';
const CEDA_PORTAL_URL = 'https://api.ceda.ashoka.edu.in/';

const MONTH_ABBR = new Map([
  ['jan', 1], ['feb', 2], ['mar', 3], ['apr', 4], ['may', 5], ['jun', 6],
  ['jul', 7], ['aug', 8], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12]
]);

export function utcNowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function isoDateDaysAgo(daysAgo) {
  const dt = new Date(Date.now() - daysAgo * 86400000);
  return dt.toISOString().slice(0, 10);
}

export function parsePrice(rawVal) {
  if (rawVal === null || rawVal === undefined || rawVal === '') return null;
  const cleaned = String(rawVal).replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function parsePositiveMarketPrice(rawVal) {
  const num = parsePrice(rawVal);
  if (num === null || num <= 0) return null;
  return num;
}

function sanitizeStoredMarketRecordPrices(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  return {
    ...rec,
    min_price: parsePositiveMarketPrice(rec.min_price),
    max_price: parsePositiveMarketPrice(rec.max_price),
    modal_price: parsePositiveMarketPrice(rec.modal_price)
  };
}

function parseStrictCsvPrice(rawCell, { allowBlank = true } = {}) {
  const cleaned = String(rawCell ?? '').replace(/,/g, '').trim();
  if (!cleaned) {
    return allowBlank ? { ok: true, value: null } : { ok: false, reason: 'missing' };
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return { ok: false, reason: 'non_numeric' };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 1000000) {
    return { ok: false, reason: num <= 0 ? 'non_positive' : 'out_of_range' };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

export function normalizeMarketRecord({
  commodity,
  variety,
  state,
  district,
  market,
  min_price,
  max_price,
  modal_price,
  unit,
  reporting_date,
  source,
  retrieved_at,
  uploaded_at = null,
  is_uploaded = false,
  data_status,
  is_delayed = false
}) {
  return {
    commodity: (commodity || '').trim(),
    variety: typeof variety === 'string' && variety.trim() ? variety.trim() : null,
    state: (state || '').trim(),
    district: (district || '').trim(),
    market: (market || '').trim(),
    min_price: parsePositiveMarketPrice(min_price),
    max_price: parsePositiveMarketPrice(max_price),
    modal_price: parsePositiveMarketPrice(modal_price),
    unit,
    reporting_date: (reporting_date || '').trim(),
    source,
    retrieved_at,
    uploaded_at: uploaded_at || null,
    is_uploaded: Boolean(is_uploaded),
    data_status,
    is_delayed: Boolean(is_delayed)
  };
}

export class InMemoryMarketCache {
  constructor() {
    this.store = new Map();
  }

  static makeKey(namespace, params) {
    const sorted = Object.keys(params)
      .sort()
      .reduce((acc, k) => {
        acc[k] = params[k];
        return acc;
      }, {});
    const serialized = JSON.stringify(sorted);
    const digest = crypto
      .createHash('sha256')
      .update(`${namespace}:${serialized}`, 'utf-8')
      .digest('hex')
      .slice(0, 24);
    return `${namespace}_${digest}`;
  }

  get(namespace, params, ttlSeconds, allowStale = false) {
    const key = InMemoryMarketCache.makeKey(namespace, params);
    const entry = this.store.get(key);
    if (!entry) return null;
    const ageSeconds = (Date.now() - entry.storedEpochMs) / 1000;
    if (ageSeconds <= ttlSeconds || allowStale) {
      return entry;
    }
    return null;
  }

  set(namespace, params, payload) {
    const key = InMemoryMarketCache.makeKey(namespace, params);
    this.store.set(key, {
      storedEpochMs: Date.now(),
      cached_at: utcNowIso(),
      payload
    });
  }

  hasNamespace(namespace) {
    const prefix = `${namespace}_`;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) return true;
    }
    return false;
  }
}

function validUtcDate(y, m, d) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

export function parseFlexibleDate(rawDate) {
  if (!rawDate) return null;
  const s = String(rawDate).trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) {
    return validUtcDate(Number(m[3]), Number(m[2]), Number(m[1]));
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    return validUtcDate(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
  if (m) {
    return validUtcDate(Number(m[3]), Number(m[2]), Number(m[1]));
  }
  m = /^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-](\d{4})$/.exec(s);
  if (m) {
    const monthNum = MONTH_ABBR.get(m[2].slice(0, 3).toLowerCase());
    if (monthNum) {
      return validUtcDate(Number(m[3]), monthNum, Number(m[1]));
    }
  }
  return null;
}

export function formatIsoDate(dt) {
  if (!dt || Number.isNaN(dt.getTime())) return null;
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ageDaysFromToday(rawDate) {
  const dt = parseFlexibleDate(rawDate);
  if (!dt || Number.isNaN(dt.getTime())) return null;
  const istNow = new Date(Date.now() + 5.5 * 3600 * 1000);
  const istTodayUtc = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
  return Math.round((istTodayUtc - dt.getTime()) / 86400000);
}

export function classifyDailyFreshness(rawDate) {
  const daysOld = ageDaysFromToday(rawDate);
  if (daysOld === null) {
    return { status: 'delayed', isDelayed: true };
  }
  if (daysOld >= 0 && daysOld <= 1) {
    return { status: 'live', isDelayed: false };
  }
  return { status: 'delayed', isDelayed: true };
}

function matchesDateRange(rawDate, dateFrom, dateTo) {
  if (!dateFrom && !dateTo) return true;
  const parsed = parseFlexibleDate(rawDate);
  if (!parsed || Number.isNaN(parsed.getTime())) return false;
  if (dateFrom) {
    const fromDt = parseFlexibleDate(dateFrom);
    if (!fromDt || parsed.getTime() < fromDt.getTime()) return false;
  }
  if (dateTo) {
    const toDt = parseFlexibleDate(dateTo);
    if (!toDt || parsed.getTime() > toDt.getTime()) return false;
  }
  return true;
}

function validateOptionalText(val, field) {
  if (!val) return [null, null];
  const cleaned = String(val).trim();
  if (!cleaned) return [null, null];
  if (!SAFE_TEXT_RE.test(cleaned)) {
    return [null, `Invalid characters or length in '${field}'.`];
  }
  return [cleaned, null];
}

function validateOptionalDate(val, field) {
  if (!val) return [null, null];
  const cleaned = String(val).trim();
  if (!cleaned) return [null, null];
  if (!DATE_RE.test(cleaned)) {
    return [null, `Invalid '${field}' format; expected YYYY-MM-DD.`];
  }
  const [y, m, d] = cleaned.split('-').map(Number);
  if (!validUtcDate(y, m, d)) {
    return [null, `Invalid calendar date in '${field}'.`];
  }
  return [cleaned, null];
}

function sanitizeSafeField(val, maxLen = 120) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function loadSupportedCommodities() {
  const cropsFile = path.join(PROJECT_ROOT, 'data', 'crops.json');
  if (!fs.existsSync(cropsFile)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(cropsFile, 'utf-8'));
    return (data.crops || [])
      .filter((c) => c && typeof c === 'object')
      .map((c) => ({
        id: c.id,
        name: (c.names && c.names.en) || c.id,
        names: c.names || {}
      }));
  } catch {
    return [];
  }
}

function getDistrictPriorityRank(districtName) {
  if (!districtName) return 999;
  const low = String(districtName).trim().toLowerCase();
  if (KARNATAKA_DISTRICT_PRIORITY.has(low)) {
    return KARNATAKA_DISTRICT_PRIORITY.get(low);
  }
  return 100;
}

function sortMarketRecords(records) {
  return [...records].sort((a, b) => {
    const da = parseFlexibleDate(a.reporting_date)?.getTime() || 0;
    const db = parseFlexibleDate(b.reporting_date)?.getTime() || 0;
    if (db !== da) return db - da;
    const pa = getDistrictPriorityRank(a.district);
    const pb = getDistrictPriorityRank(b.district);
    if (pa !== pb) return pa - pb;
    return String(a.market || '').localeCompare(String(b.market || ''));
  });
}

export function normalizeMarketText(val) {
  return String(val || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizeDistrictKey(val) {
  return normalizeMarketText(val)
    .replace(/\b(?:district|dist\.?)\s*$/i, '')
    .trim();
}

export function normalizeMarketKey(val) {
  return normalizeMarketText(val)
    .replace(/\s*\(\s*/g, ' (')
    .replace(/\s*\)\s*/g, ')')
    .trim();
}

export function stripMarketApmcSuffix(val) {
  return normalizeMarketKey(val)
    .replace(/\b(?:apmc|agricultural\s+produce\s+market\s+committee|regulated\s+market|sub[\s-]*market|market|mandi)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function coreMarketComparisonKey(val) {
  return stripMarketApmcSuffix(val)
    .replace(/[().,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDistrictAliasKeySet(district) {
  const key = normalizeDistrictKey(district);
  if (!key) return new Set();
  const out = new Set([key]);
  const direct = DISTRICT_ALIASES[key] || [];
  for (const alias of direct) {
    out.add(normalizeDistrictKey(alias));
  }
  for (const [canon, aliases] of Object.entries(DISTRICT_ALIASES)) {
    const allKeys = [canon, ...aliases.map((a) => normalizeDistrictKey(a))];
    if (allKeys.includes(key)) {
      for (const ak of allKeys) out.add(ak);
    }
  }
  return out;
}

export function matchesStateFilter(recState, queryState) {
  const q = normalizeMarketText(queryState);
  if (!q || /^all(?:\s+india|\s+states)?$/i.test(q)) return true;
  const r = normalizeMarketText(recState);
  if (!r) return false;
  return r === q;
}

export function matchesDistrictFilter(recDistrict, queryDistrict) {
  const q = normalizeDistrictKey(queryDistrict);
  if (!q) return true;
  const r = normalizeDistrictKey(recDistrict);
  if (!r) return false;
  return getDistrictAliasKeySet(q).has(r);
}

export function matchesMarketFilter(recMarket, queryMarket) {
  const qNorm = normalizeMarketKey(queryMarket);
  if (!qNorm) return true;
  const rNorm = normalizeMarketKey(recMarket);
  if (!rNorm) return false;
  if (rNorm === qNorm) return true;
  const qCore = coreMarketComparisonKey(queryMarket);
  const rCore = coreMarketComparisonKey(recMarket);
  return Boolean(qCore && rCore && qCore === rCore);
}

function commoditySearchCandidates(commodity) {
  if (!commodity) return [];
  const low = normalizeMarketText(commodity);
  return Array.from(new Set([low, ...(COMMODITY_ALIASES[low] || []).map((x) => normalizeMarketText(x))]));
}

export function matchesCommodityFilter(recCommodity, queryCommodity) {
  if (!queryCommodity) return true;
  const rc = normalizeMarketText(recCommodity);
  if (!rc) return false;
  const candidates = commoditySearchCandidates(queryCommodity);
  return candidates.some((cc) => {
    if (rc === cc) return true;
    const escaped = cc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(rc) || rc.includes(cc);
  });
}

export function filterMarketRecordsByQuery(records, { state, district, market, commodity, dateFrom, dateTo } = {}) {
  if (!Array.isArray(records)) return [];
  return records.filter((rec) => {
    if (!rec || typeof rec !== 'object') return false;
    if (!matchesStateFilter(rec.state, state)) return false;
    if (!matchesDistrictFilter(rec.district, district)) return false;
    if (!matchesMarketFilter(rec.market, market)) return false;
    if (!matchesCommodityFilter(rec.commodity, commodity)) return false;
    if (!matchesDateRange(rec.reporting_date, dateFrom, dateTo)) return false;
    return true;
  });
}

function districtSearchCandidates(district) {
  if (!district) return [];
  const key = normalizeDistrictKey(district);
  const set = new Set([String(district).trim()]);
  for (const [canon, aliases] of Object.entries(DISTRICT_ALIASES)) {
    const allNames = [canon, ...aliases];
    if (allNames.some((n) => normalizeDistrictKey(n) === key)) {
      for (const n of allNames) set.add(n);
    }
  }
  return Array.from(set).filter(Boolean);
}

/* ============================================================================
   CSV PARSER & OFFICIAL AGMARKNET / data.gov.in NORMALIZER
   ============================================================================ */
function parseCsvRows(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quoted field.');
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  }
  return rows;
}

function canonicalHeader(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function mapCsvColumnIndices(headers) {
  const idx = {
    state: -1,
    district: -1,
    market: -1,
    commodity: -1,
    variety: -1,
    grade: -1,
    reporting_date: -1,
    min_price: -1,
    max_price: -1,
    modal_price: -1,
    unit: -1
  };

  headers.forEach((h, i) => {
    const c = canonicalHeader(h);
    if (!c) return;
    if (idx.state === -1 && (c === 'state' || c === 'statename')) idx.state = i;
    else if (idx.district === -1 && (c === 'district' || c === 'districtname')) idx.district = i;
    else if (
      idx.market === -1 &&
      (c === 'market' || c === 'marketname' || c === 'apmc' || c === 'apmcmarket' || c === 'mandi')
    ) {
      idx.market = i;
    } else if (idx.commodity === -1 && (c === 'commodity' || c === 'commodityname')) {
      idx.commodity = i;
    } else if (idx.variety === -1 && c === 'variety') idx.variety = i;
    else if (idx.grade === -1 && c === 'grade') idx.grade = i;
    else if (
      idx.reporting_date === -1 &&
      (c === 'arrivaldate' ||
        c === 'pricedate' ||
        c === 'reporteddate' ||
        c === 'reportingdate' ||
        c === 'date')
    ) {
      idx.reporting_date = i;
    } else if (idx.min_price === -1 && (c === 'minprice' || c.startsWith('minpricers') || c === 'minimumprice')) {
      idx.min_price = i;
    } else if (idx.max_price === -1 && (c === 'maxprice' || c.startsWith('maxpricers') || c === 'maximumprice')) {
      idx.max_price = i;
    } else if (idx.modal_price === -1 && (c === 'modalprice' || c.startsWith('modalpricers'))) {
      idx.modal_price = i;
    } else if (idx.unit === -1 && (c === 'unit' || c === 'priceunit' || c === 'unitofprice')) {
      idx.unit = i;
    }
  });

  return idx;
}

export function parseAgmarknetCsv(csvText, { sourceLabel, uploadedAt } = {}) {
  const safeSource =
    sourceLabel && OFFICIAL_UPLOAD_SOURCES.has(sourceLabel)
      ? OFFICIAL_UPLOAD_SOURCES.get(sourceLabel)
      : 'AGMARKNET / data.gov.in CSV (Uploaded)';

  let rows;
  try {
    rows = parseCsvRows(csvText);
  } catch (err) {
    return {
      ok: false,
      message: err.message || 'Could not parse CSV.',
      accepted_count: 0,
      rejected_count: 0,
      skipped_incompatible_units: 0,
      records: [],
      sample_errors: []
    };
  }

  if (rows.length < 2) {
    return {
      ok: false,
      message: 'CSV file must contain a header row and at least one data row.',
      accepted_count: 0,
      rejected_count: 0,
      skipped_incompatible_units: 0,
      records: [],
      sample_errors: []
    };
  }

  if (rows.length > 10001) {
    return {
      ok: false,
      message: 'CSV exceeds maximum 10,000 rows per upload.',
      accepted_count: 0,
      rejected_count: 0,
      skipped_incompatible_units: 0,
      records: [],
      sample_errors: []
    };
  }

  const colMap = mapCsvColumnIndices(rows[0]);
  const missingCols = [];
  if (colMap.commodity === -1) missingCols.push('Commodity');
  if (colMap.market === -1) missingCols.push('Market');
  if (colMap.reporting_date === -1) missingCols.push('Arrival_Date / Price Date');
  if (colMap.modal_price === -1) missingCols.push('Modal_Price');

  if (missingCols.length > 0) {
    return {
      ok: false,
      message: `Missing required official AGMARKNET CSV columns: ${missingCols.join(', ')}.`,
      accepted_count: 0,
      rejected_count: 0,
      skipped_incompatible_units: 0,
      records: [],
      sample_errors: []
    };
  }

  const nowIso = uploadedAt || utcNowIso();
  const dedupMap = new Map();
  let rejected = 0;
  let duplicatesSkipped = 0;
  let skippedUnits = 0;
  const sampleErrors = [];

  const pushErr = (lineNum, reason) => {
    rejected += 1;
    if (sampleErrors.length < 5) {
      sampleErrors.push(`Row ${lineNum}: ${reason}`);
    }
  };

  for (let i = 1; i < rows.length; i += 1) {
    const cells = rows[i];
    const lineNum = i + 1;

    const unitRaw = colMap.unit !== -1 ? sanitizeSafeField(cells[colMap.unit], 40) : 'Rs/Quintal';
    const unitCheck = (unitRaw || 'Rs/Quintal').toLowerCase();
    if (!unitCheck.includes('quintal') && !unitCheck.includes('qtl')) {
      skippedUnits += 1;
      continue;
    }

    const commodity = sanitizeSafeField(cells[colMap.commodity], 80);
    const market = sanitizeSafeField(cells[colMap.market], 80);
    const district = colMap.district !== -1 ? sanitizeSafeField(cells[colMap.district], 80) : '';
    const state =
      colMap.state !== -1 ? sanitizeSafeField(cells[colMap.state], 80) || 'Karnataka' : 'Karnataka';
    const varietyRaw =
      colMap.variety !== -1
        ? sanitizeSafeField(cells[colMap.variety], 80)
        : colMap.grade !== -1
        ? sanitizeSafeField(cells[colMap.grade], 80)
        : '';

    const rawDate = sanitizeSafeField(cells[colMap.reporting_date], 40);
    const parsedDate = parseFlexibleDate(rawDate);
    const isoDate = formatIsoDate(parsedDate);

    if (!commodity || !market) {
      pushErr(lineNum, 'Missing Commodity or Market name.');
      continue;
    }
    if (!isoDate) {
      pushErr(lineNum, `Unrecognized or invalid reporting date '${rawDate}'.`);
      continue;
    }

    const daysOld = ageDaysFromToday(isoDate);
    if (daysOld !== null && daysOld < -1) {
      pushErr(lineNum, `Reporting date '${isoDate}' cannot be in the future.`);
      continue;
    }

    const modalCheck = parseStrictCsvPrice(colMap.modal_price !== -1 ? cells[colMap.modal_price] : '', {
      allowBlank: false
    });
    const minCheck = parseStrictCsvPrice(colMap.min_price !== -1 ? cells[colMap.min_price] : '', {
      allowBlank: true
    });
    const maxCheck = parseStrictCsvPrice(colMap.max_price !== -1 ? cells[colMap.max_price] : '', {
      allowBlank: true
    });

    if (!modalCheck.ok || modalCheck.value === null) {
      pushErr(lineNum, 'Modal price must be a positive INR/quintal number (<= 1000000).');
      continue;
    }
    if (!minCheck.ok) {
      pushErr(lineNum, 'Min price must be blank or a positive INR/quintal number.');
      continue;
    }
    if (!maxCheck.ok) {
      pushErr(lineNum, 'Max price must be blank or a positive INR/quintal number.');
      continue;
    }

    const modalPrice = modalCheck.value;
    const minPrice = minCheck.value;
    const maxPrice = maxCheck.value;

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      pushErr(lineNum, 'Min price cannot exceed Max price.');
      continue;
    }
    if (minPrice !== null && modalPrice < minPrice) {
      pushErr(lineNum, 'Modal price cannot be lower than Min price.');
      continue;
    }
    if (maxPrice !== null && modalPrice > maxPrice) {
      pushErr(lineNum, 'Modal price cannot exceed Max price.');
      continue;
    }

    const normalizedRec = normalizeMarketRecord({
      commodity,
      variety: varietyRaw || null,
      state,
      district,
      market,
      min_price: minPrice,
      max_price: maxPrice,
      modal_price: modalPrice,
      unit: 'INR/quintal',
      reporting_date: isoDate,
      source: safeSource,
      retrieved_at: nowIso,
      uploaded_at: nowIso,
      is_uploaded: true,
      // Uploaded official CSV records are never labeled as today's live automated feed
      data_status: 'stored',
      is_delayed: daysOld === null || daysOld > 1
    });

    const dedupKey = [
      normalizedRec.commodity.toLowerCase(),
      normalizedRec.state.toLowerCase(),
      normalizedRec.district.toLowerCase(),
      normalizedRec.market.toLowerCase(),
      String(normalizedRec.variety || '').toLowerCase(),
      normalizedRec.reporting_date
    ].join('|');

    if (dedupMap.has(dedupKey)) {
      duplicatesSkipped += 1;
    }
    dedupMap.set(dedupKey, normalizedRec);
  }

  const records = Array.from(dedupMap.values());

  if (records.length === 0) {
    return {
      ok: false,
      message: 'No valid quintal mandi rows could be imported from this CSV.',
      accepted_count: 0,
      rejected_count: rejected,
      duplicate_count: duplicatesSkipped,
      skipped_incompatible_units: skippedUnits,
      records: [],
      sample_errors: sampleErrors
    };
  }

  const sorted = sortMarketRecords(records);
  const reportingDates = Array.from(new Set(sorted.map((r) => r.reporting_date))).sort();

  return {
    ok: true,
    accepted_count: sorted.length,
    rejected_count: rejected,
    duplicate_count: duplicatesSkipped,
    skipped_incompatible_units: skippedUnits,
    reporting_dates: reportingDates,
    latest_reporting_date: reportingDates[reportingDates.length - 1],
    uploaded_at: nowIso,
    source: safeSource,
    records: sorted,
    sample_errors: sampleErrors
  };
}

/* ============================================================================
   PERSISTENT VERIFIED MANDI RECORD STORE (NO MOCK/SAMPLE DATA EVER SEEDED)
   ============================================================================ */
export class StoredMandiStore {
  constructor(filePath) {
    this.filePath = filePath;
  }

  read() {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { updated_at: null, uploads: [], records: [] };
      }
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.records)) {
        return { updated_at: null, uploads: [], records: [] };
      }
      return {
        updated_at: parsed.updated_at || null,
        uploads: Array.isArray(parsed.uploads) ? parsed.uploads : [],
        records: parsed.records
      };
    } catch {
      return { updated_at: null, uploads: [], records: [] };
    }
  }

  write(data) {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, this.filePath);
  }

  upsertRecords(incoming, uploadMeta = null) {
    const state = this.read();
    const map = new Map();

    const makeKey = (r) =>
      [
        String(r.commodity || '').trim().toLowerCase(),
        String(r.state || '').trim().toLowerCase(),
        String(r.district || '').trim().toLowerCase(),
        String(r.market || '').trim().toLowerCase(),
        String(r.variety || '').trim().toLowerCase(),
        String(r.reporting_date || '').trim()
      ].join('|');

    for (const existing of state.records) {
      if (existing && existing.commodity && existing.reporting_date) {
        map.set(makeKey(existing), existing);
      }
    }
    for (const rec of incoming) {
      if (rec && rec.commodity && rec.reporting_date && rec.modal_price > 0) {
        map.set(makeKey(rec), rec);
      }
    }

    const merged = sortMarketRecords(Array.from(map.values())).slice(0, 50000);
    const uploads = [...state.uploads];
    if (uploadMeta) {
      uploads.unshift(uploadMeta);
    }

    const next = {
      updated_at: utcNowIso(),
      uploads: uploads.slice(0, 25),
      records: merged
    };
    this.write(next);
    return next;
  }

  clear() {
    const empty = { updated_at: utcNowIso(), uploads: [], records: [] };
    this.write(empty);
    return empty;
  }

  summary() {
    const state = this.read();
    const dates = state.records.map((r) => r.reporting_date).filter(Boolean).sort();
    const latestUpload = state.uploads[0] || null;
    return {
      count: state.records.length,
      latest_reporting_date: dates.length > 0 ? dates[dates.length - 1] : null,
      earliest_reporting_date: dates.length > 0 ? dates[0] : null,
      latest_uploaded_at: latestUpload ? latestUpload.uploaded_at : null,
      latest_upload_source: latestUpload ? latestUpload.source : null,
      recent_uploads: state.uploads.slice(0, 5)
    };
  }

  query({ commodity, state: stateFilter, district, market, dateFrom, dateTo, limit = 50 }) {
    const data = this.read();
    if (!data.records.length) return [];

    const matched = [];
    for (const rawRec of data.records) {
      const rec = sanitizeStoredMarketRecordPrices(rawRec);
      if (!rec || !rec.modal_price || rec.modal_price <= 0) continue;
      if (!matchesStateFilter(rec.state, stateFilter)) continue;
      if (!matchesDistrictFilter(rec.district, district)) continue;
      if (!matchesMarketFilter(rec.market, market)) continue;
      if (!matchesCommodityFilter(rec.commodity, commodity)) continue;
      if (!matchesDateRange(rec.reporting_date, dateFrom, dateTo)) continue;

      const daysOld = ageDaysFromToday(rec.reporting_date);
      matched.push({
        ...rec,
        // Never mark stored/uploaded fallback records as today's live feed
        data_status: 'stored',
        is_delayed: rec.is_uploaded ? daysOld === null || daysOld > 1 : daysOld === null || daysOld > 1
      });
    }

    return sortMarketRecords(matched).slice(0, limit);
  }
}

/* ============================================================================
   ADMIN PASSCODE & STATELESS HMAC SESSION HELPERS
   ============================================================================ */
function sha256Digest(val) {
  return crypto.createHash('sha256').update(String(val), 'utf-8').digest();
}

function constantTimeEquals(a, b) {
  return crypto.timingSafeEqual(sha256Digest(a), sha256Digest(b));
}

function readClaimedAdminAuth(authPath) {
  try {
    if (!fs.existsSync(authPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(authPath, 'utf-8'));
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeClaimedAdminAuth(authPath, passcode) {
  const dir = path.dirname(authPath);
  fs.mkdirSync(dir, { recursive: true });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(passcode), salt, 64).toString('hex');
  const payload = { salt, hash, claimed_at: utcNowIso() };
  const tmp = `${authPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tmp, authPath);
  return payload;
}

function verifyClaimedPasscode(claimed, passcode) {
  if (!claimed || !passcode) return false;
  try {
    const derived = crypto.scryptSync(String(passcode), claimed.salt, 64);
    const stored = Buffer.from(claimed.hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function issueAdminToken(secret) {
  const payload = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + 2 * 3600 * 1000
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(authHeader, secret) {
  if (!authHeader || typeof authHeader !== 'string') return false;
  const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(authHeader.trim());
  if (!m) return false;
  const [encoded, sig] = m[1].split('.');
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!constantTimeEquals(sig, expectedSig)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
    return Boolean(payload && payload.role === 'admin' && Number(payload.exp) > Date.now());
  } catch {
    return false;
  }
}

function agmarknetUnavailable(reason, diagnostics = null) {
  const payload = {
    ok: false,
    data_status: 'unavailable',
    is_delayed: false,
    source: AGMARKNET_SOURCE,
    source_url: AGMARKNET_URL,
    licence: AGMARKNET_LICENCE,
    reporting_date: null,
    retrieved_at: utcNowIso(),
    unit: 'INR/quintal',
    count: 0,
    records: [],
    message: reason
  };
  if (diagnostics) payload.provider_diagnostics = diagnostics;
  return payload;
}

function cedaUnavailable(reason, { httpStatus = null, errorCode = 'ceda_unavailable', retryAfterSeconds = null } = {}) {
  return {
    ok: false,
    data_status: 'unavailable',
    is_delayed: false,
    source: CEDA_SOURCE,
    source_url: CEDA_PORTAL_URL,
    reporting_date: null,
    retrieved_at: utcNowIso(),
    unit: 'INR/quintal',
    count: 0,
    records: [],
    http_status: httpStatus,
    error_code: errorCode,
    ...(retryAfterSeconds ? { retry_after_seconds: retryAfterSeconds } : {}),
    message: reason
  };
}

function scrubSecretText(raw, secrets = []) {
  let out = String(raw || '');
  out = out.replace(/([?&]api-key=)[^&\s]+/gi, '$1REDACTED');
  out = out.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1REDACTED');
  for (const s of secrets) {
    if (s && s.length >= 4) {
      out = out.split(s).join('REDACTED');
    }
  }
  return out;
}

function stripMarkdownForTts(rawText) {
  let text = String(rawText || '');
  if (!text.trim()) return '';
  text = text.replace(/```[^\n]*\n?([\s\S]*?)```/g, ' $1 ');
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  text = text.replace(/`([^`]*)`/g, '$1');

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines = [];
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;
    if (/^[-*_]{3,}$/.test(line)) continue;
    line = line.replace(/^#{1,6}\s+/, '').replace(/^>+\s*/, '');
    line = line.replace(/^[-*+•]\s+/, '');
    line = line
      .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/___([^_]+)___/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/(^|[\s(])_([^_\n]+)_([\s).,!?:;]|$)/g, '$1$2$3')
      .replace(/~~([^~]+)~~/g, '$1');
    line = line.replace(/[*`]+/g, ' ').replace(/(^|\s)#+(?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (line) cleanedLines.push(line);
  }
  return cleanedLines
    .map((line) => (/[.!?।॥,:;]$/.test(line) ? line : `${line}.`))
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function truncateUtf8ToSentenceLimit(text, maxBytes = 4500) {
  const input = String(text || '').trim();
  if (Buffer.byteLength(input, 'utf8') <= maxBytes) return input;
  const sentences = input.split(/(?<=[.!?।॥])\s+/);
  let out = '';
  for (const s of sentences) {
    const candidate = out ? `${out} ${s}` : s;
    if (Buffer.byteLength(candidate, 'utf8') > maxBytes) break;
    out = candidate;
  }
  if (out) return out;
  let trimmed = '';
  for (const ch of input) {
    if (Buffer.byteLength(trimmed + ch, 'utf8') > maxBytes) break;
    trimmed += ch;
  }
  return trimmed.trim();
}

function splitTextForTtsChunks(rawText, maxChars = 180) {
  const normalized = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const primaryParts = normalized
    .split(/(?<=[.!?।॥])\s+/)
    .flatMap((part) => (part.length <= maxChars ? [part] : part.split(/(?<=[,;:])\s+/)))
    .map((part) => part.trim())
    .filter(Boolean);

  const atomicSegments = [];
  for (const part of primaryParts) {
    if (part.length <= maxChars) {
      atomicSegments.push(part);
      continue;
    }
    const words = part.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      if (word.length > maxChars) {
        if (current) {
          atomicSegments.push(current);
          current = '';
        }
        const chars = Array.from(word);
        for (let i = 0; i < chars.length; i += maxChars) {
          atomicSegments.push(chars.slice(i, i + maxChars).join(''));
        }
        continue;
      }
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxChars) {
        if (current) atomicSegments.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) atomicSegments.push(current);
  }

  const chunks = [];
  let buf = '';
  for (const seg of atomicSegments) {
    const candidate = buf ? `${buf} ${seg}` : seg;
    if (candidate.length <= maxChars) {
      buf = candidate;
    } else {
      if (buf) chunks.push(buf);
      buf = seg;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

function stripLeadingId3Tag(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 10) return buf;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const flags = buf[5] || 0;
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    const footerBytes = (flags & 0x10) !== 0 ? 10 : 0;
    const totalHeader = 10 + tagSize + footerBytes;
    if (totalHeader > 0 && totalHeader < buf.length) {
      return buf.subarray(totalHeader);
    }
  }
  return buf;
}

export function extractNominatimAddress(addr = {}, displayName = '') {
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

export function createApp({
  config: configOverrides = {},
  fetchImpl = globalThis.fetch,
  aiClientFactory = null,
  ttsSynthesizer = null
} = {}) {
  const config = buildConfig(configOverrides);
  const marketCache = new InMemoryMarketCache();
  const storedStore = new StoredMandiStore(config.storedPricesPath);
  const reverseGeoCache = new Map();
  const inFlightReverseGeo = new Map();
  let lastNominatimCallMs = 0;
  const scrubSecrets = (txt) =>
    scrubSecretText(txt, [
      config.dataGovInApiKey,
      config.dataGovInApiKey2,
      config.dataGovInApiKey3,
      config.dataGovInApiKey4,
      process.env.DATA_GOV_API_KEY,
      process.env.DATA_GOV_API_KEY_2,
      process.env.DATA_GOV_API_KEY_3,
      process.env.DATA_GOV_API_KEY_4,
      process.env.DATA_GOV_IN_API_KEY,
      config.cedaApiKey,
      config.geminiApiKey,
      config.googleCloudTtsApiKey
    ]);
  const dataGovSlotCooldownUntil = new Map();
  const getAllDataGovKeySlots = () => [
    { slot: 'primary', key: config.dataGovInApiKey },
    { slot: 'backup 1', key: config.dataGovInApiKey2 },
    { slot: 'backup 2', key: config.dataGovInApiKey3 },
    { slot: 'backup 3', key: config.dataGovInApiKey4 }
  ];
  const getConfiguredDataGovKeySlots = () => getAllDataGovKeySlots().filter((s) => Boolean(s.key));
  let farmerDb;
  try {
    farmerDb = new AgroGuideDatabase(config.dbPath, config.sessionSecret);
    if (
      (process.env.RENDER || process.env.NODE_ENV === 'production') &&
      !String(process.env.DB_PATH || '').trim() &&
      !String(process.env.AGROGUIDE_DATA_DIR || '').trim()
    ) {
      console.warn(
        'AgroGuide SQLite is using default project storage without DB_PATH or AGROGUIDE_DATA_DIR. On ephemeral hosts such as Render, mount a persistent disk and set DB_PATH or AGROGUIDE_DATA_DIR so farmer accounts survive redeploys.'
      );
    }
  } catch (err) {
    const tmpDbPath = path.join(os.tmpdir(), 'agroguide-data', '.agroguide.db');
    if (config.dbPath !== tmpDbPath && config.dbPath !== ':memory:') {
      try {
        farmerDb = new AgroGuideDatabase(tmpDbPath, config.sessionSecret);
      } catch {
        farmerDb = new AgroGuideDatabase(':memory:', config.sessionSecret);
      }
    } else {
      farmerDb = new AgroGuideDatabase(':memory:', config.sessionSecret);
    }
    console.warn(`AgroGuide SQLite fallback active (${err?.message || 'disk storage unavailable'}).`);
  }

  function cedaHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.cedaApiKey}`
    };
  }

  async function safeParseJsonMessage(resp) {
    try {
      const body = await resp.json();
      if (body && typeof body.message === 'string') return body.message;
    } catch {
      // ignore non-json error body
    }
    return '';
  }

  const cedaInFlight = new Map();
  const cedaPriceInFlight = new Map();
  let cedaRateLimitUntilMs = 0;
  let cedaConsecutive429s = 0;
  let cedaPriceQueue = Promise.resolve();
  let lastCedaAuthCheck = { ok: null, httpStatus: null, message: '', checkedAtMs: 0 };

  function scheduleCedaPriceRequest(task) {
    const run = cedaPriceQueue.then(async () => {
      const out = await task();
      if (fetchImpl === globalThis.fetch) {
        await new Promise((r) => setTimeout(r, 150));
      }
      return out;
    });
    cedaPriceQueue = run.catch(() => {});
    return run;
  }

  function checkCedaRateLimitCooldown() {
    const remainingSec = Math.ceil((cedaRateLimitUntilMs - Date.now()) / 1000);
    if (remainingSec > 0) {
      return cedaUnavailable(
        `CEDA API rate limit cooldown active. Please retry in ~${remainingSec} seconds.`,
        { httpStatus: 429, errorCode: 'rate_limited_429', retryAfterSeconds: remainingSec }
      );
    }
    return null;
  }

  function noteCedaRateLimitResponse(resp) {
    cedaConsecutive429s = Math.min(cedaConsecutive429s + 1, 5);
    const retryAfterHeader = parseRetryAfterSeconds(resp?.headers?.get?.('retry-after'));
    const backoffSec = Math.min(25 * 2 ** (cedaConsecutive429s - 1), 300);
    const cooldownSec = retryAfterHeader ? Math.min(Math.max(retryAfterHeader, 5), 300) : backoffSec;
    cedaRateLimitUntilMs = Date.now() + cooldownSec * 1000;
    return cooldownSec;
  }

  function noteCedaRequestSucceeded() {
    cedaConsecutive429s = 0;
  }

  function readCedaDiskMeta(key, maxAgeSeconds = 86400, allowStale = false) {
    try {
      if (!config.cedaMetaCachePath || !fs.existsSync(config.cedaMetaCachePath)) return null;
      const raw = JSON.parse(fs.readFileSync(config.cedaMetaCachePath, 'utf-8'));
      const entry = raw && raw[key];
      if (!entry || !entry.savedAtMs || !entry.payload) return null;
      if (!allowStale && (Date.now() - entry.savedAtMs) / 1000 > maxAgeSeconds) return null;
      return entry.payload;
    } catch {
      return null;
    }
  }

  function writeCedaDiskMeta(key, payload) {
    if (!config.cedaMetaCachePath) return;
    try {
      let existing = {};
      if (fs.existsSync(config.cedaMetaCachePath)) {
        try {
          existing = JSON.parse(fs.readFileSync(config.cedaMetaCachePath, 'utf-8')) || {};
        } catch {
          existing = {};
        }
      }
      existing[key] = { savedAtMs: Date.now(), payload };
      fs.mkdirSync(path.dirname(config.cedaMetaCachePath), { recursive: true });
      const tmp = `${config.cedaMetaCachePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(existing), 'utf-8');
      fs.renameSync(tmp, config.cedaMetaCachePath);
    } catch {
      // ignore optional disk metadata cache errors
    }
  }

  function cedaPriceCacheFilePath() {
    if (!config.cedaMetaCachePath) return '';
    return path.join(path.dirname(config.cedaMetaCachePath), '.ceda_price_cache.json');
  }

  function readCedaDiskPrice(cacheKey, maxAgeSeconds, allowStale = false) {
    try {
      const filePath = cedaPriceCacheFilePath();
      if (!filePath || !fs.existsSync(filePath)) return null;
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const entry = raw && raw[cacheKey];
      if (!entry || !entry.savedAtMs || !entry.payload) return null;
      const ageSec = (Date.now() - entry.savedAtMs) / 1000;
      if (!allowStale && ageSec > maxAgeSeconds) return null;
      return { payload: entry.payload, cached_at: new Date(entry.savedAtMs).toISOString() };
    } catch {
      return null;
    }
  }

  function writeCedaDiskPrice(cacheKey, payload) {
    const filePath = cedaPriceCacheFilePath();
    if (!filePath) return;
    try {
      let existing = {};
      if (fs.existsSync(filePath)) {
        try {
          existing = JSON.parse(fs.readFileSync(filePath, 'utf-8')) || {};
        } catch {
          existing = {};
        }
      }
      // Keep disk cache bounded to most recent 80 entries
      const keys = Object.keys(existing);
      if (keys.length >= 80) {
        keys
          .sort((a, b) => (existing[a]?.savedAtMs || 0) - (existing[b]?.savedAtMs || 0))
          .slice(0, keys.length - 79)
          .forEach((k) => delete existing[k]);
      }
      existing[cacheKey] = { savedAtMs: Date.now(), payload };
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(existing), 'utf-8');
      fs.renameSync(tmp, filePath);
    } catch {
      // ignore optional disk price cache errors
    }
  }

  function extractCedaList(body, primaryKey) {
    if (Array.isArray(body)) return body;
    if (!body || typeof body !== 'object') return null;
    if (Array.isArray(body[primaryKey])) return body[primaryKey];
    if (Array.isArray(body.data)) return body.data;
    if (body.output && typeof body.output === 'object') {
      if (Array.isArray(body.output[primaryKey])) return body.output[primaryKey];
      if (Array.isArray(body.output.data)) return body.output.data;
      if (Array.isArray(body.output)) return body.output;
    }
    if (body.data && typeof body.data === 'object') {
      if (Array.isArray(body.data[primaryKey])) return body.data[primaryKey];
      if (Array.isArray(body.data.data)) return body.data.data;
    }
    if (body.result && typeof body.result === 'object') {
      if (Array.isArray(body.result[primaryKey])) return body.result[primaryKey];
      if (Array.isArray(body.result.data)) return body.result.data;
    }
    return null;
  }

  function describeJsonShape(body) {
    if (body === null) return 'null';
    if (Array.isArray(body)) return `array(${body.length})`;
    if (typeof body !== 'object') return typeof body;
    const parts = Object.keys(body).slice(0, 8).map((k) => {
      const v = body[k];
      if (Array.isArray(v)) return `${k}:array(${v.length})`;
      if (v && typeof v === 'object') return `${k}:{${Object.keys(v).slice(0, 5).join(',')}}`;
      return `${k}:${typeof v}`;
    });
    return `{${parts.join(', ')}}`;
  }

  function normalizeCedaCommodityItem(c) {
    if (!c || typeof c !== 'object') return null;
    const id = Number(c.id ?? c.commodity_id);
    const name = String(c.name ?? c.commodity_name ?? '').trim();
    if (!Number.isFinite(id) || id <= 0 || !name) return null;
    return {
      ...c,
      id,
      name,
      commodity_id: id,
      commodity_name: name
    };
  }

  function normalizeCedaCommoditiesList(items) {
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of items) {
      const item = normalizeCedaCommodityItem(raw);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  }

  function normalizeCedaGeographiesList(geographies) {
    if (!Array.isArray(geographies)) return [];
    const byState = new Map();
    for (const entry of geographies) {
      if (!entry || typeof entry !== 'object') continue;
      const sid = Number(entry.state_id ?? entry.census_state_id);
      const sname = String(entry.state_name ?? entry.census_state_name ?? '').trim();
      if (!Number.isFinite(sid) || sid <= 0 || !sname) continue;
      if (!byState.has(sid)) {
        byState.set(sid, { state_id: sid, state_name: sname, districts: [], _seenDistricts: new Set() });
      }
      const st = byState.get(sid);
      if (Array.isArray(entry.districts)) {
        for (const d of entry.districts) {
          if (!d || typeof d !== 'object') continue;
          const did = Number(d.district_id ?? d.census_district_id);
          const dname = String(d.district_name ?? d.census_district_name ?? '').trim();
          if (!Number.isFinite(did) || did <= 0 || !dname || st._seenDistricts.has(did)) continue;
          st._seenDistricts.add(did);
          st.districts.push({ district_id: did, district_name: dname });
        }
      } else {
        const did = Number(entry.district_id ?? entry.census_district_id);
        const dname = String(entry.district_name ?? entry.census_district_name ?? '').trim();
        if (Number.isFinite(did) && did > 0 && dname && !st._seenDistricts.has(did)) {
          st._seenDistricts.add(did);
          st.districts.push({ district_id: did, district_name: dname });
        }
      }
    }
    return Array.from(byState.values()).map(({ state_id, state_name, districts }) => ({
      state_id,
      state_name,
      districts: districts.sort((a, b) => a.district_name.localeCompare(b.district_name))
    }));
  }

  async function fetchCedaCommodities({ forceRefresh = false } = {}) {
    const cacheParams = { endpoint: 'ceda_commodities' };
    const loadStaleCommodities = () => {
      const diskStale = readCedaDiskMeta('commodities', 86400, true);
      if (diskStale && Array.isArray(diskStale.commodities) && diskStale.commodities.length > 0) {
        const commodities = normalizeCedaCommoditiesList(diskStale.commodities);
        if (commodities.length > 0) {
          return { ...diskStale, commodities, data_status: 'cached', is_delayed: true };
        }
      }
      return null;
    };

    if (!forceRefresh) {
      const cached = marketCache.get('ceda_meta', cacheParams, config.historicalCacheTtlSeconds);
      if (cached) {
        return { ...cached.payload, data_status: 'cached' };
      }
      const diskCached = readCedaDiskMeta('commodities', 86400);
      if (diskCached && Array.isArray(diskCached.commodities) && diskCached.commodities.length > 0) {
        const normalizedDisk = {
          ...diskCached,
          commodities: normalizeCedaCommoditiesList(diskCached.commodities)
        };
        if (normalizedDisk.commodities.length > 0) {
          marketCache.set('ceda_meta', cacheParams, normalizedDisk);
          return { ...normalizedDisk, data_status: 'cached' };
        }
      }
    }

    if (!config.cedaApiKey) {
      return cedaUnavailable('CEDA_API_KEY is not configured.', { errorCode: 'missing_key' });
    }
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) {
      if (!forceRefresh) {
        const staleFallback = loadStaleCommodities();
        if (staleFallback) return staleFallback;
      }
      return cooldownErr;
    }

    const flightKey = forceRefresh ? 'commodities:live' : 'commodities';
    if (cedaInFlight.has(flightKey)) {
      return cedaInFlight.get(flightKey);
    }

    const work = (async () => {
      let resp;
      try {
        resp = await scheduleCedaPriceRequest(() =>
          fetchImpl(`${config.cedaBaseUrl}/agmarknet/commodities`, {
            headers: cedaHeaders(),
            signal: AbortSignal.timeout(config.requestTimeoutMs)
          })
        );
      } catch (err) {
        if (!forceRefresh) {
          const staleFallback = loadStaleCommodities();
          if (staleFallback) return staleFallback;
        }
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          return cedaUnavailable('CEDA API request timed out.', { errorCode: 'timeout' });
        }
        return cedaUnavailable('CEDA API is unreachable.', { errorCode: 'network_unreachable' });
      }

      if (resp.status === 401 || resp.status === 403) {
        const msg = await safeParseJsonMessage(resp);
        const errMsg = `CEDA API key rejected or expired (${resp.status}${msg ? `: ${msg}` : ''}).`;
        lastCedaAuthCheck = { ok: false, httpStatus: resp.status, message: errMsg, checkedAtMs: Date.now() };
        return cedaUnavailable(errMsg, { httpStatus: resp.status, errorCode: `auth_failed_${resp.status}` });
      }
      if (resp.status === 429) {
        const retryAfterSeconds = noteCedaRateLimitResponse(resp);
        if (!forceRefresh) {
          const staleFallback = loadStaleCommodities();
          if (staleFallback) return staleFallback;
        }
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA API rate limit exceeded (429${msg ? `: ${msg}` : ''}).`,
          { httpStatus: 429, errorCode: 'rate_limited_429', retryAfterSeconds }
        );
      }
      if (resp.status >= 400) {
        if (!forceRefresh && resp.status >= 500) {
          const staleFallback = loadStaleCommodities();
          if (staleFallback) return staleFallback;
        }
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA API returned HTTP ${resp.status}${msg ? `: ${msg}` : ''}.`,
          { httpStatus: resp.status, errorCode: `http_${resp.status}` }
        );
      }

      let body;
      try {
        body = await resp.json();
      } catch {
        return cedaUnavailable('CEDA returned invalid JSON.', { errorCode: 'invalid_json' });
      }

      const rawItems = extractCedaList(body, 'commodities');
      if (!rawItems) {
        return cedaUnavailable(
          `Unexpected CEDA commodities response shape (${describeJsonShape(body)}).`,
          { errorCode: 'unexpected_shape' }
        );
      }
      const items = normalizeCedaCommoditiesList(rawItems);
      noteCedaRequestSucceeded();
      lastCedaAuthCheck = { ok: true, httpStatus: resp.status, message: 'Authenticated', checkedAtMs: Date.now() };

      const result = {
        ok: true,
        data_status: 'historical',
        source: CEDA_SOURCE,
        source_url: CEDA_PORTAL_URL,
        retrieved_at: utcNowIso(),
        commodities: items
      };
      marketCache.set('ceda_meta', cacheParams, result);
      writeCedaDiskMeta('commodities', result);
      return result;
    })();

    cedaInFlight.set(flightKey, work);
    try {
      return await work;
    } finally {
      cedaInFlight.delete(flightKey);
    }
  }

  async function fetchCedaGeographies({ forceRefresh = false } = {}) {
    const cacheParams = { endpoint: 'ceda_geographies' };
    const loadStaleGeographies = () => {
      const diskStale = readCedaDiskMeta('geographies', 86400, true);
      if (diskStale && Array.isArray(diskStale.geographies) && diskStale.geographies.length > 0) {
        const geographies = normalizeCedaGeographiesList(diskStale.geographies);
        if (geographies.length > 0) {
          return { ...diskStale, geographies, data_status: 'cached', is_delayed: true };
        }
      }
      return null;
    };

    if (!forceRefresh) {
      const cached = marketCache.get('ceda_meta', cacheParams, config.historicalCacheTtlSeconds);
      if (cached) {
        return { ...cached.payload, data_status: 'cached' };
      }
      const diskCached = readCedaDiskMeta('geographies', 86400);
      if (diskCached && Array.isArray(diskCached.geographies) && diskCached.geographies.length > 0) {
        const normalizedDisk = {
          ...diskCached,
          geographies: normalizeCedaGeographiesList(diskCached.geographies)
        };
        if (normalizedDisk.geographies.length > 0) {
          marketCache.set('ceda_meta', cacheParams, normalizedDisk);
          return { ...normalizedDisk, data_status: 'cached' };
        }
      }
    }

    if (!config.cedaApiKey) {
      return cedaUnavailable('CEDA_API_KEY is not configured.', { errorCode: 'missing_key' });
    }
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) {
      if (!forceRefresh) {
        const staleFallback = loadStaleGeographies();
        if (staleFallback) return staleFallback;
      }
      return cooldownErr;
    }

    const flightKey = forceRefresh ? 'geographies:live' : 'geographies';
    if (cedaInFlight.has(flightKey)) {
      return cedaInFlight.get(flightKey);
    }

    const work = (async () => {
      let resp;
      try {
        resp = await scheduleCedaPriceRequest(() =>
          fetchImpl(`${config.cedaBaseUrl}/agmarknet/geographies`, {
            headers: cedaHeaders(),
            signal: AbortSignal.timeout(config.requestTimeoutMs)
          })
        );
      } catch (err) {
        if (!forceRefresh) {
          const staleFallback = loadStaleGeographies();
          if (staleFallback) return staleFallback;
        }
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          return cedaUnavailable('CEDA geographies request timed out.', { errorCode: 'timeout' });
        }
        return cedaUnavailable('CEDA geographies endpoint unreachable.', { errorCode: 'network_unreachable' });
      }

      if (resp.status === 401 || resp.status === 403) {
        const msg = await safeParseJsonMessage(resp);
        const errMsg = `CEDA API key rejected or expired (${resp.status}${msg ? `: ${msg}` : ''}).`;
        lastCedaAuthCheck = { ok: false, httpStatus: resp.status, message: errMsg, checkedAtMs: Date.now() };
        return cedaUnavailable(errMsg, { httpStatus: resp.status, errorCode: `auth_failed_${resp.status}` });
      }
      if (resp.status === 429) {
        const retryAfterSeconds = noteCedaRateLimitResponse(resp);
        if (!forceRefresh) {
          const staleFallback = loadStaleGeographies();
          if (staleFallback) return staleFallback;
        }
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA API rate limit exceeded (429${msg ? `: ${msg}` : ''}).`,
          { httpStatus: 429, errorCode: 'rate_limited_429', retryAfterSeconds }
        );
      }
      if (resp.status >= 400) {
        if (!forceRefresh && resp.status >= 500) {
          const staleFallback = loadStaleGeographies();
          if (staleFallback) return staleFallback;
        }
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA geographies failed (${resp.status}${msg ? `: ${msg}` : ''}).`,
          { httpStatus: resp.status, errorCode: `http_${resp.status}` }
        );
      }

      let body;
      try {
        body = await resp.json();
      } catch {
        return cedaUnavailable('CEDA geographies returned invalid JSON.', { errorCode: 'invalid_json' });
      }

      const rawGeos = extractCedaList(body, 'geographies');
      if (!rawGeos) {
        return cedaUnavailable(
          `Unexpected CEDA geographies response shape (${describeJsonShape(body)}).`,
          { errorCode: 'unexpected_shape' }
        );
      }
      const geographies = normalizeCedaGeographiesList(rawGeos);
      noteCedaRequestSucceeded();

      const result = {
        ok: true,
        data_status: 'historical',
        source: CEDA_SOURCE,
        source_url: CEDA_PORTAL_URL,
        retrieved_at: utcNowIso(),
        geographies
      };
      marketCache.set('ceda_meta', cacheParams, result);
      writeCedaDiskMeta('geographies', result);
      return result;
    })();

    cedaInFlight.set(flightKey, work);
    try {
      return await work;
    } finally {
      cedaInFlight.delete(flightKey);
    }
  }

  function resolveCedaCommodity(commodities, queryName) {
    if (!Array.isArray(commodities) || !queryName) return null;
    const clean = queryName.trim().toLowerCase();
    const candidates = [queryName.trim(), ...(COMMODITY_ALIASES[clean] || [])];
    for (const cand of candidates) {
      const cl = cand.toLowerCase();
      const exact = commodities.find(
        (c) => String(c.name ?? c.commodity_name ?? '').trim().toLowerCase() === cl
      );
      if (exact) return normalizeCedaCommodityItem(exact) || exact;
    }
    for (const cand of candidates) {
      const cl = cand.toLowerCase();
      const matches = commodities
        .filter((c) => String(c.name ?? c.commodity_name ?? '').toLowerCase().includes(cl))
        .sort(
          (a, b) =>
            String(a.name ?? a.commodity_name ?? '').length -
            String(b.name ?? b.commodity_name ?? '').length
        );
      if (matches.length > 0) return normalizeCedaCommodityItem(matches[0]) || matches[0];
    }
    return null;
  }

  function resolveCedaGeography(geographies, stateName, districtName) {
    const stateNameById = new Map();
    const districtNameById = new Map();
    if (!Array.isArray(geographies)) {
      return {
        stateId: 0,
        stateName: stateName || 'All India',
        districtObj: null,
        allDistricts: [],
        stateNameById,
        districtNameById
      };
    }

    for (const st of geographies) {
      if (!st) continue;
      const sid = Number(st.state_id);
      if (Number.isFinite(sid) && st.state_name) stateNameById.set(sid, st.state_name);
      for (const d of st.districts || []) {
        const did = Number(d.district_id);
        if (Number.isFinite(did) && d.district_name) districtNameById.set(did, d.district_name);
      }
    }

    const rawState = String(stateName || '').trim();
    if (!rawState || /^all(\s+india|\s+states)?$/i.test(rawState)) {
      return {
        stateId: 0,
        stateName: 'All India',
        districtObj: null,
        allDistricts: [],
        stateNameById,
        districtNameById
      };
    }

    const targetState = rawState.toLowerCase();
    const stateObj =
      geographies.find((s) => String(s.state_name || '').trim().toLowerCase() === targetState) ||
      geographies.find((s) => String(s.state_name || '').toLowerCase().includes(targetState));

    if (!stateObj) {
      return {
        stateId: 0,
        stateName: rawState,
        districtObj: null,
        allDistricts: [],
        stateNameById,
        districtNameById
      };
    }

    const districts = Array.isArray(stateObj.districts) ? stateObj.districts : [];
    let districtObj = null;
    if (districtName) {
      const aliasKeys = getDistrictAliasKeySet(districtName);
      districtObj =
        districts.find((d) => aliasKeys.has(normalizeDistrictKey(d.district_name))) ||
        null;
    }
    return {
      stateId: Number(stateObj.state_id),
      stateName: stateObj.state_name,
      districtObj,
      allDistricts: districts,
      stateNameById,
      districtNameById
    };
  }

  async function fetchCedaMarkets({ commodityId, stateId, districtId }) {
    const cacheParams = { commodityId, stateId, districtId, indicator: 'price' };
    const cached = marketCache.get('ceda_markets', cacheParams, config.historicalCacheTtlSeconds);
    if (cached) return cached.payload;
    if (!config.cedaApiKey || !commodityId || !stateId || !districtId) {
      return { ok: false, markets: [], error_code: 'invalid_params' };
    }
    const flightKey = `markets:${commodityId}:${stateId}:${districtId}`;
    if (cedaInFlight.has(flightKey)) {
      return cedaInFlight.get(flightKey);
    }
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) return { ok: false, markets: [], http_status: 429, error_code: 'rate_limited_429', message: cooldownErr.message };
    const p = (async () => {
      try {
        const resp = await scheduleCedaPriceRequest(() =>
          fetchImpl(`${config.cedaBaseUrl}/agmarknet/markets`, {
            method: 'POST',
            headers: cedaHeaders(),
            body: JSON.stringify({
              commodity_id: Number(commodityId),
              state_id: Number(stateId),
              district_id: Number(districtId),
              indicator: 'price'
            }),
            signal: AbortSignal.timeout(config.requestTimeoutMs)
          })
        );
        if (resp.status === 429) {
          const retryAfterSeconds = noteCedaRateLimitResponse(resp);
          const msg = await safeParseJsonMessage(resp);
          return {
            ok: false,
            markets: [],
            http_status: 429,
            error_code: 'rate_limited_429',
            retry_after_seconds: retryAfterSeconds,
            message: msg || `CEDA markets returned HTTP 429.`
          };
        }
        if (!resp.ok) {
          const msg = await safeParseJsonMessage(resp);
          return {
            ok: false,
            markets: [],
            http_status: resp.status,
            error_code: `http_${resp.status}`,
            message: msg || `CEDA markets returned HTTP ${resp.status}.`
          };
        }
        noteCedaRequestSucceeded();
        const json = await resp.json();
        const markets = extractCedaList(json, 'data') || [];
        const result = { ok: true, markets };
        if (markets.length > 0) {
          marketCache.set('ceda_markets', cacheParams, result);
        }
        return result;
      } catch (err) {
        return {
          ok: false,
          markets: [],
          error_code: err && (err.name === 'TimeoutError' || err.name === 'AbortError') ? 'timeout' : 'network_unreachable',
          message: 'Could not reach CEDA markets endpoint.'
        };
      }
    })();
    cedaInFlight.set(flightKey, p);
    try {
      return await p;
    } finally {
      cedaInFlight.delete(flightKey);
    }
  }

  async function fetchCedaPricesOnce({
    matchedCommodity,
    geo,
    districtIds,
    marketIdsFilter,
    districtNameById,
    marketNameById,
    stateNameById,
    commodityLabel,
    stateLabel,
    districtLabel,
    marketLabel = '',
    fromDate,
    toDate,
    mode
  }) {
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) return cooldownErr;

    const basePayload = {
      commodity_id: Number(matchedCommodity.id ?? matchedCommodity.commodity_id),
      from_date: fromDate,
      to_date: toDate
    };
    if (geo && Number(geo.stateId) > 0) basePayload.state_id = Number(geo.stateId);
    if (districtIds && districtIds.length > 0) basePayload.district_id = districtIds;
    if (marketIdsFilter && marketIdsFilter.length > 0) basePayload.market_id = marketIdsFilter;

    const fetchPage = async (pageNum = null) => {
      const bodyPayload = pageNum && pageNum > 1 ? { ...basePayload, page: pageNum } : basePayload;
      let resp;
      try {
        resp = await scheduleCedaPriceRequest(() =>
          fetchImpl(`${config.cedaBaseUrl}/agmarknet/prices`, {
            method: 'POST',
            headers: cedaHeaders(),
            body: JSON.stringify(bodyPayload),
            signal: AbortSignal.timeout(config.requestTimeoutMs)
          })
        );
      } catch (err) {
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          return { error: cedaUnavailable('CEDA prices request timed out.', { errorCode: 'timeout' }) };
        }
        return { error: cedaUnavailable('CEDA price endpoint unreachable.', { errorCode: 'network_unreachable' }) };
      }

      if (resp.status === 401 || resp.status === 403) {
        const msg = await safeParseJsonMessage(resp);
        const errMsg = `CEDA prices rejected or expired (${resp.status}${msg ? `: ${msg}` : ''}).`;
        lastCedaAuthCheck = { ok: false, httpStatus: resp.status, message: errMsg, checkedAtMs: Date.now() };
        return { error: cedaUnavailable(errMsg, { httpStatus: resp.status, errorCode: `auth_failed_${resp.status}` }) };
      }
      if (resp.status === 429) {
        const retryAfterSeconds = noteCedaRateLimitResponse(resp);
        const msg = await safeParseJsonMessage(resp);
        return {
          error: cedaUnavailable(
            `CEDA API rate limit exceeded (429${msg ? `: ${msg}` : ''}).`,
            { httpStatus: 429, errorCode: 'rate_limited_429', retryAfterSeconds }
          )
        };
      }
      if (resp.status >= 400) {
        const msg = await safeParseJsonMessage(resp);
        return {
          error: cedaUnavailable(
            `CEDA prices returned HTTP ${resp.status}${msg ? `: ${msg}` : ''}.`,
            { httpStatus: resp.status, errorCode: `http_${resp.status}` }
          )
        };
      }

      let rawJson;
      try {
        rawJson = await resp.json();
      } catch {
        return { error: cedaUnavailable('CEDA returned invalid JSON.', { errorCode: 'invalid_json' }) };
      }

      const rawRows = extractCedaList(rawJson, 'data');
      if (!rawRows) {
        return {
          error: cedaUnavailable(
            `Unexpected CEDA prices structure (${describeJsonShape(rawJson)}).`,
            { errorCode: 'unexpected_shape' }
          )
        };
      }
      noteCedaRequestSucceeded();
      lastCedaAuthCheck = { ok: true, httpStatus: resp.status, message: 'Authenticated', checkedAtMs: Date.now() };
      return { rawJson, rawRows };
    };

    const firstPage = await fetchPage(null);
    if (firstPage.error) return firstPage.error;

    const rawRows = [...firstPage.rawRows];
    const paginationSource = firstPage.rawJson?.output || firstPage.rawJson?.pagination || firstPage.rawJson;
    const totalPages = Number(paginationSource?.total_pages ?? paginationSource?.totalPages ?? 1);
    const hasNextFlag = Boolean(paginationSource?.next_page ?? paginationSource?.next);
    if ((Number.isFinite(totalPages) && totalPages > 1) || hasNextFlag) {
      const capPages = Number.isFinite(totalPages) && totalPages > 1 ? Math.min(totalPages, 5) : 5;
      for (let p = 2; p <= capPages; p += 1) {
        const nextRes = await fetchPage(p);
        if (nextRes.error || !Array.isArray(nextRes.rawRows) || nextRes.rawRows.length === 0) break;
        rawRows.push(...nextRes.rawRows);
        const nextMeta = nextRes.rawJson?.output || nextRes.rawJson?.pagination || nextRes.rawJson;
        if (nextMeta && nextMeta.next_page === null && nextMeta.next === null) break;
      }
    }

    const retrievedAt = utcNowIso();
    const normalized = [];
    for (const row of rawRows) {
      if (!row || typeof row !== 'object') continue;
      const rawRepDate = String(row.date || row.arrival_date || row.reported_date || row.month || '').trim();
      const repDate = /^\d{4}-\d{2}-\d{2}/.test(rawRepDate)
        ? rawRepDate.slice(0, 10)
        : formatIsoDate(parseFlexibleDate(rawRepDate)) || rawRepDate;
      const sid = Number(row.census_state_id ?? row.state_id);
      const did = Number(row.census_district_id ?? row.district_id);
      const mid = Number(row.market_id);
      const resolvedState =
        row.state ||
        row.state_name ||
        row.census_state_name ||
        stateNameById.get(sid) ||
        (geo.stateId > 0 ? geo.stateName : '') ||
        stateLabel ||
        '';
      const resolvedDistrict =
        row.district ||
        row.district_name ||
        row.census_district_name ||
        (Number.isFinite(did) ? districtNameById.get(did) : '') ||
        (!Number.isFinite(did) && geo.districtObj ? geo.districtObj.district_name : '') ||
        '';
      const resolvedMarket =
        row.market ||
        row.market_name ||
        marketNameById.get(mid) ||
        (mid ? `APMC #${mid}` : resolvedDistrict ? `${resolvedDistrict} Aggregated` : 'State Aggregated');

      const freshness =
        mode === 'daily_recent' ? classifyDailyFreshness(repDate) : { status: 'historical', isDelayed: true };

      const rec = normalizeMarketRecord({
        commodity: String(row.commodity || row.commodity_name || matchedCommodity.name || matchedCommodity.commodity_name || commodityLabel),
        variety: row.variety || row.grade || null,
        state: String(resolvedState),
        district: String(resolvedDistrict),
        market: String(resolvedMarket),
        min_price: row.min_price,
        max_price: row.max_price,
        modal_price: row.modal_price,
        unit: 'INR/quintal',
        reporting_date: repDate,
        source: CEDA_SOURCE,
        retrieved_at: retrievedAt,
        data_status: freshness.status,
        is_delayed: freshness.isDelayed
      });
      if (rec.modal_price !== null && rec.modal_price > 0) {
        normalized.push(rec);
      }
    }

    const strictlyFiltered = filterMarketRecordsByQuery(normalized, {
      state: stateLabel,
      district: districtLabel,
      market: marketLabel,
      commodity: commodityLabel,
      dateFrom: fromDate,
      dateTo: toDate
    });
    const sorted = sortMarketRecords(strictlyFiltered);
    const dates = Array.from(new Set(sorted.map((r) => r.reporting_date).filter(Boolean))).sort();
    const latestDate = dates.length > 0 ? dates[dates.length - 1] : null;
    const topStatus =
      sorted.length === 0
        ? 'unavailable'
        : mode === 'daily_recent'
        ? sorted.some((r) => r.data_status === 'live')
          ? 'live'
          : 'delayed'
        : 'historical';

    return {
      ok: true,
      data_status: topStatus,
      is_live: topStatus === 'live',
      is_cached: false,
      is_delayed: topStatus !== 'live',
      source: CEDA_SOURCE,
      source_url: CEDA_PORTAL_URL,
      attribution: 'Data source: CEDA Ashoka Agri Market Data API (Agmarknet), for informational / non-commercial farmer use.',
      reporting_date: latestDate,
      retrieved_at: retrievedAt,
      unit: 'INR/quintal',
      date_window: { from_date: fromDate, to_date: toDate },
      count: sorted.length,
      records: sorted
    };
  }

  async function fetchOptionalCedaPrices({
    commodity,
    state,
    district,
    market,
    dateFrom,
    dateTo,
    limit = 100,
    mode = 'historical',
    forceRefresh = false,
    cacheOnly = false
  }) {
    if (!config.cedaApiKey) {
      return cedaUnavailable('CEDA_API_KEY is not configured.', { errorCode: 'missing_key' });
    }

    const effectiveFrom = dateFrom || isoDateDaysAgo(mode === 'daily_recent' ? 730 : 365 * 4);
    const effectiveTo = dateTo || isoDateDaysAgo(0);

    const cacheParams = {
      mode,
      commodity: normalizeMarketText(commodity),
      state: normalizeMarketText(state),
      district: normalizeDistrictKey(district),
      market: normalizeMarketKey(market),
      date_from: effectiveFrom,
      date_to: effectiveTo
    };

    const ttl = mode === 'daily_recent' ? config.dailyCacheTtlSeconds : config.historicalCacheTtlSeconds;
    const namespace = mode === 'daily_recent' ? 'ceda_daily' : 'ceda_history';
    const diskCacheKey = `${namespace}:${JSON.stringify(cacheParams)}`;
    const cached = !forceRefresh
      ? marketCache.get(namespace, cacheParams, ttl) || readCedaDiskPrice(diskCacheKey, ttl, false)
      : null;
    if (cached) {
      const cachedRecs = filterMarketRecordsByQuery(
        (cached.payload.records || []).map((r) => ({ ...sanitizeStoredMarketRecordPrices(r), data_status: 'cached' })),
        { state, district, market, commodity, dateFrom, dateTo }
      ).slice(0, limit);
      if (cachedRecs.length > 0 || (cached.payload.records || []).length === 0) {
        marketCache.set(namespace, cacheParams, cached.payload);
        return {
          ...cached.payload,
          data_status: 'cached',
          is_live: false,
          is_cached: true,
          is_delayed: true,
          cached_at: cached.cached_at,
          count: cachedRecs.length,
          records: cachedRecs
        };
      }
    }
    if (cacheOnly) {
      return null;
    }

    const inFlightKey = !forceRefresh ? diskCacheKey : '';
    if (inFlightKey && cedaPriceInFlight.has(inFlightKey)) {
      return cedaPriceInFlight.get(inFlightKey);
    }

    const execPromise = (async () => {
      const commResp = await fetchCedaCommodities();
      if (!commResp.ok) return commResp;
      const geoResp = await fetchCedaGeographies();
      if (!geoResp.ok) return geoResp;

      const matchedCommodity = resolveCedaCommodity(commResp.commodities, commodity);
      if (!matchedCommodity) {
        return cedaUnavailable(`Commodity '${commodity}' was not found in CEDA commodity directory.`, {
          errorCode: 'commodity_not_matched'
        });
      }

      const geo = resolveCedaGeography(geoResp.geographies, state === undefined ? 'Karnataka' : state, district);
      if (district && !geo.districtObj) {
        return {
          ok: true,
          data_status: 'empty',
          is_delayed: false,
          source: CEDA_SOURCE,
          source_url: CEDA_PORTAL_URL,
          reporting_date: null,
          retrieved_at: utcNowIso(),
          unit: 'INR/quintal',
          date_window: { from_date: effectiveFrom, to_date: effectiveTo },
          count: 0,
          records: [],
          message: `No verified live APMC market prices are available for ${matchedCommodity.name} in ${district} (${geo.stateName}).`
        };
      }

      const districtNameById = new Map(geo.districtNameById);
      for (const d of geo.allDistricts) {
        districtNameById.set(Number(d.district_id), d.district_name);
      }

      const districtIds = geo.districtObj ? [Number(geo.districtObj.district_id)] : undefined;

      const marketNameById = new Map();
      let marketIdsFilter;
      if (geo.stateId > 0 && Array.isArray(districtIds) && districtIds.length === 1) {
        const mr = await fetchCedaMarkets({
          commodityId: matchedCommodity.id,
          stateId: geo.stateId,
          districtId: districtIds[0]
        });
        for (const m of mr.markets || []) {
          marketNameById.set(Number(m.market_id), m.market_name);
        }
        if (market) {
          const matchingIds = [];
          for (const [mid, mname] of marketNameById.entries()) {
            if (matchesMarketFilter(mname, market)) matchingIds.push(mid);
          }
          if (matchingIds.length > 0) marketIdsFilter = matchingIds;
        }
      }

      let result = await fetchCedaPricesOnce({
        matchedCommodity,
        geo,
        districtIds,
        marketIdsFilter,
        districtNameById,
        marketNameById,
        stateNameById: geo.stateNameById,
        commodityLabel: commodity,
        stateLabel: state,
        districtLabel: district,
        marketLabel: market,
        fromDate: effectiveFrom,
        toDate: effectiveTo,
        mode
      });

      if (result.ok && result.records.length > 0 && mode === 'daily_recent' && result.is_delayed && !result.warning && result.reporting_date) {
        result.warning = `Showing latest verified ${matchedCommodity.name} APMC prices from CEDA (latest available reporting date: ${result.reporting_date}).`;
      }

      if (!result.ok) {
        if (result.error_code === 'rate_limited_429') {
          const stale =
            marketCache.get(namespace, cacheParams, ttl, true) ||
            readCedaDiskPrice(diskCacheKey, ttl, true);
          if (stale && Array.isArray(stale.payload?.records) && stale.payload.records.length > 0) {
            const filteredStale = filterMarketRecordsByQuery(
              stale.payload.records.map((r) => ({ ...sanitizeStoredMarketRecordPrices(r), data_status: 'cached' })),
              { state, district, market, commodity, dateFrom, dateTo }
            ).slice(0, limit);
            if (filteredStale.length > 0) {
              return {
                ...stale.payload,
                data_status: 'cached',
                is_live: false,
                is_cached: true,
                is_delayed: true,
                cached_at: stale.cached_at,
                warning: `${result.message} Showing previously cached CEDA prices.`,
                count: filteredStale.length,
                records: filteredStale
              };
            }
          }
        }
        return result;
      }

      if (result.records.length > 0) {
        marketCache.set(namespace, cacheParams, result);
        writeCedaDiskPrice(diskCacheKey, result);
        storedStore.upsertRecords(
          result.records.map((r) => ({ ...r, source: `${CEDA_SOURCE} (Stored)` }))
        );
        const sliced = result.records.slice(0, limit);
        return { ...result, count: sliced.length, records: sliced };
      }

      return {
        ...result,
        data_status: 'empty',
        is_delayed: false,
        message: `No verified live APMC market prices are available for ${matchedCommodity.name} in ${[market, district, geo.stateName].filter(Boolean).join(', ')} (${effectiveFrom} to ${effectiveTo}).`
      };
    })();

    if (inFlightKey) {
      cedaPriceInFlight.set(inFlightKey, execPromise);
    }
    try {
      return await execPromise;
    } finally {
      if (inFlightKey && cedaPriceInFlight.get(inFlightKey) === execPromise) {
        cedaPriceInFlight.delete(inFlightKey);
      }
    }
  }

  function agmarknetFallbackToStale(cacheParams, reason) {
    const stale = marketCache.get(
      'agmarknet_daily',
      cacheParams,
      config.dailyCacheTtlSeconds,
      true
    );
    if (stale) {
      const payload = { ...stale.payload };
      payload.data_status = 'cached';
      payload.cached_at = stale.cached_at;
      payload.warning = `${reason} Returning previously cached mandi prices.`;
      payload.records = (payload.records || []).map((r) => ({ ...r, data_status: 'cached' }));
      return payload;
    }
    return null;
  }

  function parseRetryAfterSeconds(rawHeader) {
    const raw = String(rawHeader || '').trim();
    if (!raw) return null;
    if (/^\d+(?:\.\d+)?$/.test(raw)) {
      const secs = Math.ceil(Number.parseFloat(raw));
      return Number.isFinite(secs) && secs > 0 ? Math.min(secs, 3600) : null;
    }
    const ts = Date.parse(raw);
    if (Number.isFinite(ts)) {
      const diffSec = Math.ceil((ts - Date.now()) / 1000);
      return diffSec > 0 ? Math.min(diffSec, 3600) : null;
    }
    return null;
  }

  async function probeDataGovInWithKey(
    slotEntry,
    { state = '', district = '', market = '', commodity = '', limit = 1, offset = 0 } = {}
  ) {
    const slot = (slotEntry && slotEntry.slot) || 'primary';
    const apiKey = (slotEntry && slotEntry.key) || '';
    if (!apiKey) {
      return {
        rawJson: null,
        shouldRotate: false,
        permissionError: false,
        detail: {
          slot,
          configured: false,
          attempted: false,
          succeeded: false,
          resource_id: config.dataGovInResourceId,
          reachable: false,
          classification: 'missing_api_key',
          http_status: null,
          content_type: null,
          response_fields: [],
          record_count: 0,
          total: null,
          retry_after_seconds: null,
          error_code: 'missing_api_key',
          error_message: 'DATA_GOV_IN_API_KEY / DATA_GOV_API_KEY is not configured.'
        }
      };
    }

    const url = new URL(`${config.dataGovInBaseUrl}/${config.dataGovInResourceId}`);
    url.searchParams.set('api-key', apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(limit));
    if (Number.isInteger(offset) && offset > 0) {
      url.searchParams.set('offset', String(offset));
    }
    if (state) url.searchParams.set('filters[state]', String(state).trim());
    if (district) url.searchParams.set('filters[district]', String(district).trim());
    if (market) url.searchParams.set('filters[market]', String(market).trim());
    if (commodity) url.searchParams.set('filters[commodity]', String(commodity).trim());

    let resp;
    try {
      resp = await fetchImpl(url.toString(), {
        signal: AbortSignal.timeout(config.requestTimeoutMs)
      });
    } catch (err) {
      const causeCode = String(err?.cause?.code || err?.code || '').trim();
      const rawMsg = String(err?.cause?.message || err?.message || 'Network connection failure');
      const isTimeout =
        err?.name === 'TimeoutError' ||
        err?.name === 'AbortError' ||
        causeCode === 'ETIMEDOUT' ||
        causeCode === 'UND_ERR_CONNECT_TIMEOUT';
      let classification = 'network_connection_failure';
      if (isTimeout) classification = 'network_timeout';
      else if (causeCode === 'ECONNREFUSED' || /ECONNREFUSED/i.test(rawMsg)) classification = 'network_econnrefused';
      else if (causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN' || /ENOTFOUND|EAI_AGAIN/i.test(rawMsg)) {
        classification = 'network_dns_error';
      }
      return {
        rawJson: null,
        shouldRotate: true,
        permissionError: false,
        detail: {
          slot,
          configured: true,
          attempted: true,
          succeeded: false,
          resource_id: config.dataGovInResourceId,
          reachable: false,
          classification,
          http_status: null,
          content_type: null,
          response_fields: [],
          record_count: 0,
          total: null,
          retry_after_seconds: null,
          error_code: causeCode || classification,
          error_message: scrubSecrets(rawMsg)
        }
      };
    }

    const httpStatus = resp.status;
    const contentType =
      (resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get('content-type') : '') || null;
    const retryAfterSec =
      resp.headers && typeof resp.headers.get === 'function'
        ? parseRetryAfterSeconds(resp.headers.get('retry-after'))
        : null;

    let rawJson = null;
    let rawText = '';
    try {
      if (typeof resp.text === 'function') {
        rawText = await resp.text();
        rawJson = rawText ? JSON.parse(rawText) : null;
      } else if (typeof resp.json === 'function') {
        rawJson = await resp.json();
      }
    } catch {
      rawJson = null;
    }

    const responseFields =
      rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson) ? Object.keys(rawJson) : [];
    const recordCount = Array.isArray(rawJson?.records) ? rawJson.records.length : 0;
    const upstreamMsg = scrubSecrets(
      String(rawJson?.message || rawJson?.error || rawJson?.title || rawJson?.detail || '')
    ).trim();

    let classification = 'ok';
    let errorCode = null;
    let errorMessage = null;
    let shouldRotate = false;
    let permissionError = false;

    if (httpStatus === 401) {
      classification = 'invalid_api_key';
      errorCode = 'http_401';
      errorMessage = upstreamMsg || `data.gov.in rejected ${slot} key as invalid or unauthorised (HTTP 401).`;
      shouldRotate = true;
    } else if (httpStatus === 403) {
      classification = 'invalid_api_key';
      errorCode = 'http_403';
      permissionError = true;
      errorMessage =
        upstreamMsg ||
        `data.gov.in denied access for ${slot} key (HTTP 403; could indicate key permissions or resource-level restriction).`;
      shouldRotate = true;
    } else if (httpStatus === 400) {
      classification = 'malformed_request';
      errorCode = 'http_400';
      errorMessage = upstreamMsg || 'Malformed request or invalid filter parameters sent to data.gov.in (HTTP 400).';
      shouldRotate = false;
    } else if (httpStatus === 404) {
      classification = 'incorrect_resource_id';
      errorCode = 'http_404';
      errorMessage = upstreamMsg || `Resource ID ${config.dataGovInResourceId} was not found (HTTP 404).`;
      shouldRotate = false;
    } else if (httpStatus === 429) {
      classification = 'rate_limited';
      errorCode = 'http_429';
      const waitSec = retryAfterSec || 30;
      dataGovSlotCooldownUntil.set(slot, { untilMs: Date.now() + waitSec * 1000, retryAfterSeconds: waitSec });
      errorMessage =
        upstreamMsg ||
        `data.gov.in rate limit exceeded on ${slot} key (HTTP 429${retryAfterSec ? `; Retry-After: ${retryAfterSec}s` : ''}).`;
      shouldRotate = true;
    } else if (httpStatus >= 500) {
      classification = 'upstream_http_error';
      errorCode = `http_${httpStatus}`;
      errorMessage = upstreamMsg || `data.gov.in upstream server error (HTTP ${httpStatus}).`;
      shouldRotate = true;
    } else if (httpStatus >= 400) {
      if (/api[-_\s]?key|invalid key|unauthorized/i.test(upstreamMsg)) {
        classification = 'invalid_api_key';
        shouldRotate = true;
      } else if (/resource|index.*not found|invalid resource/i.test(upstreamMsg)) {
        classification = 'incorrect_resource_id';
        shouldRotate = false;
      } else if (/malformed|bad request|invalid param|invalid filter/i.test(upstreamMsg)) {
        classification = 'malformed_request';
        shouldRotate = false;
      } else {
        classification = 'upstream_http_error';
        shouldRotate = false;
      }
      errorCode = `http_${httpStatus}`;
      errorMessage = upstreamMsg || `data.gov.in returned HTTP ${httpStatus}.`;
    } else if (!rawJson || typeof rawJson !== 'object') {
      classification = 'invalid_response_format';
      errorCode = 'invalid_json';
      errorMessage = 'data.gov.in returned a non-JSON response.';
      shouldRotate = true;
    } else if (rawJson.status === 'error' && /api[-_\s]?key|unauthorized|forbidden|not authorised/i.test(upstreamMsg)) {
      classification = 'invalid_api_key';
      errorCode = 'api_key_rejected';
      shouldRotate = true;
      errorMessage = upstreamMsg || 'data.gov.in rejected the API key.';
    } else if (rawJson.status === 'error' && /resource|not found|invalid index/i.test(upstreamMsg)) {
      classification = 'incorrect_resource_id';
      errorCode = 'invalid_resource_id';
      shouldRotate = false;
      errorMessage = upstreamMsg || `Invalid resource ID ${config.dataGovInResourceId}.`;
    } else if (rawJson.status === 'error' && /malformed|invalid filter|invalid parameter/i.test(upstreamMsg)) {
      classification = 'malformed_request';
      errorCode = 'malformed_request';
      shouldRotate = false;
      errorMessage = upstreamMsg || 'Malformed query parameters reported by data.gov.in.';
    } else if (!Array.isArray(rawJson.records)) {
      classification = 'unexpected_response_shape';
      errorCode = 'missing_records';
      shouldRotate = true;
      errorMessage = upstreamMsg || 'Unexpected response structure from data.gov.in (missing records list).';
    }

    const succeeded = classification === 'ok';
    return {
      rawJson,
      shouldRotate: succeeded ? false : shouldRotate,
      permissionError,
      detail: {
        slot,
        configured: true,
        attempted: true,
        succeeded,
        resource_id: config.dataGovInResourceId,
        reachable: true,
        classification,
        http_status: httpStatus,
        content_type: contentType,
        response_fields: responseFields,
        record_count: recordCount,
        total: rawJson && rawJson.total !== undefined ? rawJson.total : null,
        retry_after_seconds: retryAfterSec,
        error_code: errorCode,
        error_message: errorMessage
      }
    };
  }

  function toSafeAttemptDiagnostic(detail, extra = {}) {
    return {
      slot: detail.slot,
      attempted: Boolean(detail.attempted),
      http_status: detail.http_status ?? null,
      classification: detail.classification,
      succeeded: Boolean(detail.succeeded),
      ...(detail.retry_after_seconds !== null && detail.retry_after_seconds !== undefined
        ? { retry_after_seconds: detail.retry_after_seconds }
        : {}),
      ...(detail.error_code ? { error_code: detail.error_code } : {}),
      ...(detail.error_message ? { error_message: scrubSecrets(detail.error_message) } : {}),
      ...extra
    };
  }

  async function probeDataGovInOnce(queryParams = {}) {
    const configuredSlots = getConfiguredDataGovKeySlots();
    if (configuredSlots.length === 0) {
      return probeDataGovInWithKey({ slot: 'primary', key: '' }, queryParams);
    }
    return probeDataGovInWithKey(configuredSlots[0], queryParams);
  }

  async function probeAllDataGovKeySlots(queryParams = {}) {
    const allSlots = getAllDataGovKeySlots();
    const configuredSlots = allSlots.filter((s) => Boolean(s.key));
    if (configuredSlots.length === 0) {
      const missing = await probeDataGovInWithKey({ slot: 'primary', key: '' }, queryParams);
      return {
        ok: false,
        active_slot: null,
        detail: missing.detail,
        key_slots: allSlots.map((s) => ({
          slot: s.slot,
          configured: false,
          attempted: false,
          succeeded: false,
          http_status: null,
          classification: 'missing_api_key',
          record_count: 0,
          error_code: 'missing_api_key',
          error_message: `${s.slot} key slot is not configured.`
        }))
      };
    }

    const keySlots = [];
    let firstSuccessDetail = null;
    let lastAttemptDetail = null;

    for (const entry of allSlots) {
      if (!entry.key) {
        keySlots.push({
          slot: entry.slot,
          configured: false,
          attempted: false,
          succeeded: false,
          http_status: null,
          classification: 'not_configured',
          record_count: 0,
          error_code: null,
          error_message: null
        });
        continue;
      }
      const probe = await probeDataGovInWithKey(entry, queryParams);
      lastAttemptDetail = probe.detail;
      if (probe.detail.succeeded && !firstSuccessDetail) {
        firstSuccessDetail = probe.detail;
      }
      keySlots.push({
        slot: probe.detail.slot,
        configured: true,
        attempted: true,
        reachable: probe.detail.reachable,
        succeeded: probe.detail.succeeded,
        http_status: probe.detail.http_status,
        classification: probe.detail.classification,
        record_count: probe.detail.record_count,
        retry_after_seconds: probe.detail.retry_after_seconds ?? null,
        error_code: probe.detail.error_code,
        error_message: probe.detail.error_message
      });
    }

    const summaryDetail = firstSuccessDetail || lastAttemptDetail;
    return {
      ok: Boolean(firstSuccessDetail),
      active_slot: firstSuccessDetail ? firstSuccessDetail.slot : null,
      detail: summaryDetail,
      key_slots: keySlots
    };
  }

  async function queryDataGovWithFallback(
    queryParams = {},
    { preferredSlot = 'primary', skipSlots = new Set(), respectCooldown = true } = {}
  ) {
    const configuredSlots = getConfiguredDataGovKeySlots();
    if (configuredSlots.length === 0) {
      const missing = await probeDataGovInWithKey({ slot: 'primary', key: '' }, queryParams);
      return {
        ok: false,
        rawJson: null,
        activeSlot: null,
        detail: missing.detail,
        attempts: [toSafeAttemptDiagnostic(missing.detail)],
        nonRotatable: true,
        all403: false
      };
    }

    // Put preferred slot first while preserving natural sequential order for remaining slots
    const orderedSlots = [...configuredSlots].sort((a, b) => {
      if (a.slot === preferredSlot) return -1;
      if (b.slot === preferredSlot) return 1;
      return 0;
    });

    const attempts = [];
    let lastDetail = null;
    let nonRotatable = false;
    let permission403Count = 0;
    let attemptedCount = 0;
    const maxAttempts = orderedSlots.length; // capped at max 3 configured slots (no infinite loop)

    for (const slotEntry of orderedSlots) {
      if (attempts.length >= maxAttempts) break;
      if (skipSlots.has(slotEntry.slot)) {
        continue;
      }

      if (respectCooldown) {
        const cd = dataGovSlotCooldownUntil.get(slotEntry.slot);
        if (cd && Date.now() < cd.untilMs) {
          const remainingSec = Math.max(1, Math.ceil((cd.untilMs - Date.now()) / 1000));
          const cdDetail = {
            slot: slotEntry.slot,
            configured: true,
            attempted: false,
            succeeded: false,
            resource_id: config.dataGovInResourceId,
            reachable: true,
            classification: 'rate_limited',
            http_status: 429,
            content_type: null,
            response_fields: [],
            record_count: 0,
            total: null,
            retry_after_seconds: remainingSec,
            error_code: 'rate_limit_cooldown',
            error_message: `Skipped ${slotEntry.slot} key during Retry-After cooldown (${remainingSec}s remaining).`
          };
          lastDetail = cdDetail;
          attempts.push(toSafeAttemptDiagnostic(cdDetail, { skipped: true, reason: 'rate_limit_cooldown' }));
          continue;
        }
        if (cd && Date.now() >= cd.untilMs) {
          dataGovSlotCooldownUntil.delete(slotEntry.slot);
        }
      }

      attemptedCount += 1;
      const probe = await probeDataGovInWithKey(slotEntry, queryParams);
      lastDetail = probe.detail;
      attempts.push(toSafeAttemptDiagnostic(probe.detail));

      if (probe.detail.classification === 'ok') {
        return {
          ok: true,
          rawJson: probe.rawJson,
          activeSlot: slotEntry.slot,
          detail: probe.detail,
          attempts,
          nonRotatable: false,
          all403: false
        };
      }

      if (probe.detail.http_status === 403 || probe.permissionError) {
        permission403Count += 1;
      }

      if (
        probe.detail.classification === 'invalid_api_key' ||
        probe.detail.classification === 'rate_limited'
      ) {
        skipSlots.add(slotEntry.slot);
      }

      if (!probe.shouldRotate) {
        nonRotatable = true;
        break;
      }
    }

    const all403 = attemptedCount > 0 && permission403Count === attemptedCount;
    return {
      ok: false,
      rawJson: null,
      activeSlot: null,
      detail: lastDetail,
      attempts,
      nonRotatable,
      all403
    };
  }

  function buildStoredFallbackResponse({
    records,
    fallbackReason,
    diagnostics,
    mode = 'daily'
  }) {
    const dates = records.map((r) => r.reporting_date).filter(Boolean).sort();
    const latestDate = dates.length > 0 ? dates[dates.length - 1] : null;
    const latestRec = records[0];
    const uploadedAt =
      records.map((r) => r.uploaded_at).filter(Boolean).sort().pop() || null;

    return {
      ok: true,
      data_status: mode === 'history' ? 'stored' : 'stored',
      is_delayed: true,
      is_stored_fallback: true,
      is_uploaded: Boolean(latestRec && latestRec.is_uploaded),
      uploaded_at: uploadedAt,
      source: (latestRec && latestRec.source) || 'Verified Stored Official AGMARKNET Records',
      source_url: AGMARKNET_URL,
      licence: AGMARKNET_LICENCE,
      reporting_date: latestDate,
      retrieved_at: utcNowIso(),
      unit: 'INR/quintal',
      count: records.length,
      records,
      fallback_reason: fallbackReason,
      provider_diagnostics: diagnostics
    };
  }

  async function fetchDailyPrices({
    state,
    district,
    market,
    commodity,
    dateFrom,
    dateTo,
    limit = 50,
    forceRefresh = false
  }) {
    const cacheParams = {
      resource_id: config.dataGovInResourceId,
      state: normalizeMarketText(state),
      district: normalizeDistrictKey(district),
      market: normalizeMarketKey(market),
      commodity: normalizeMarketText(commodity),
      date_from: dateFrom || '',
      date_to: dateTo || '',
      limit
    };

    const emitMandiDevDiag = (payload) => {
      if (process.env.AGROGUIDE_MANDI_DIAG !== '1') return;
      try {
        console.info('[MandiDiag]', JSON.stringify(payload));
      } catch {}
    };

    const fresh = !forceRefresh ? marketCache.get('agmarknet_daily', cacheParams, config.dailyCacheTtlSeconds) : null;
    if (fresh) {
      const cachedRecs = filterMarketRecordsByQuery(
        (fresh.payload.records || []).map((r) => ({ ...r, data_status: 'cached', is_delayed: true })),
        { state, district, market, commodity, dateFrom, dateTo }
      );
      emitMandiDevDiag({
        stage: 'cache_hit',
        query: { state, district, market, commodity, dateFrom, dateTo },
        cache_hit: true,
        cached_total: (fresh.payload.records || []).length,
        after_filter: cachedRecs.length
      });
      if (cachedRecs.length > 0 || (fresh.payload.records || []).length === 0) {
        return {
          ...fresh.payload,
          data_status: cachedRecs.length > 0 ? 'cached' : 'empty',
          is_cached: true,
          is_live: false,
          cached_at: fresh.cached_at,
          count: cachedRecs.length,
          records: cachedRecs
        };
      }
    }

    const configuredSlots = getConfiguredDataGovKeySlots();
    const diagnostics = {
      agmarknet_data_gov_in: 'not_attempted',
      agmarknet_active_slot: null,
      agmarknet_attempts: [],
      agmarknet_detail: null,
      agmarknet_pagination: {
        pages_fetched: 0,
        page_limit: 0,
        upstream_total: null,
        truncated: false,
        used_state_recovery: false
      },
      resource_restriction_suspected: false,
      stored_official_records: 'not_checked',
      ceda_optional: config.cedaApiKey ? 'configured_optional' : 'not_configured_optional'
    };
    let lastReason = '';
    let dataGovSucceededEmpty = false;

    const readRawField = (item, keys, fallback = '') => {
      for (const k of keys) {
        if (item[k] !== undefined && item[k] !== null && String(item[k]).trim() !== '') {
          return item[k];
        }
      }
      return fallback;
    };

    // 1. Prioritize official automated data.gov.in AGMARKNET daily feed (strictly isolated by state/district/market)
    if (configuredSlots.length === 0) {
      diagnostics.agmarknet_data_gov_in = 'missing_api_key';
      diagnostics.agmarknet_detail = {
        configured: false,
        resource_id: config.dataGovInResourceId,
        reachable: false,
        classification: 'missing_api_key',
        http_status: null,
        content_type: null,
        response_fields: [],
        record_count: 0,
        total: null,
        error_code: 'missing_api_key',
        error_message: 'DATA_GOV_IN_API_KEY / DATA_GOV_API_KEY is not configured.'
      };
      lastReason = 'DATA_GOV_IN_API_KEY is not configured.';
    } else {
      const commodityCandidates = commodity
        ? Array.from(new Set([commodity.trim(), ...(COMMODITY_ALIASES[commodity.trim().toLowerCase()] || [])]))
        : [null];
      const districtCandidates = district ? districtSearchCandidates(district) : [null];
      const cleanMarket = market ? market.trim() : '';
      const strippedMarket = cleanMarket ? cleanMarket.replace(/\s+\bapmc\b\s*$/i, '').trim() : '';
      const marketCandidates = cleanMarket
        ? Array.from(new Set([cleanMarket, strippedMarket].filter(Boolean)))
        : [null];

      const effectiveQueryState =
        state && !/^all(?:\s+india|\s+states)?$/i.test(state.trim()) ? state.trim() : '';
      const pageLimit = Math.min(Math.max(limit * 2, 100), 200);
      const maxPages = 10;

      let chosenRecords = null;
      let lastStateRecoveryRecords = [];
      let lastStateRecoveryDetail = null;
      let lastStateRecoveryPagination = null;
      let activeSlot = configuredSlots[0].slot;
      const failedSlotsThisRequest = new Set();

      const queryPairPaginated = async (candCommodity, candDistrict, candMarket, { isStateRecovery = false } = {}) => {
        const allRaw = [];
        let pagesFetched = 0;
        let upstreamTotal = null;
        let truncated = false;

        for (let page = 0; page < maxPages; page += 1) {
          const offset = page * pageLimit;
          const res = await queryDataGovWithFallback(
            {
              state: effectiveQueryState,
              district: candDistrict,
              market: candMarket,
              commodity: candCommodity,
              limit: pageLimit,
              offset
            },
            {
              preferredSlot: activeSlot,
              skipSlots: failedSlotsThisRequest,
              respectCooldown: true
            }
          );

          if (res.attempts.length > 0) {
            diagnostics.agmarknet_attempts.push(...res.attempts);
          }
          if (res.detail) {
            diagnostics.agmarknet_detail = res.detail;
            diagnostics.agmarknet_data_gov_in = res.detail.classification;
          }
          if (res.all403) {
            diagnostics.resource_restriction_suspected = true;
          }

          if (!res.ok) {
            if (page > 0 && allRaw.length > 0) {
              truncated = true;
              break;
            }
            const baseErr =
              (res.detail && res.detail.error_message) ||
              `data.gov.in failed (${(res.detail && res.detail.classification) || 'unavailable'}).`;
            lastReason = res.all403
              ? `${baseErr} All tried keys returned HTTP 403, which may reflect resource-level access restrictions on ${config.dataGovInResourceId}.`
              : baseErr;
            return { stop: true, records: null };
          }

          activeSlot = res.activeSlot;
          diagnostics.agmarknet_active_slot = res.activeSlot;

          const pageRecords = Array.isArray(res.rawJson?.records) ? res.rawJson.records : [];
          pagesFetched += 1;
          allRaw.push(...pageRecords);

          const rawTotalNum = Number(res.rawJson?.total);
          if (Number.isFinite(rawTotalNum) && rawTotalNum >= 0) {
            upstreamTotal = rawTotalNum;
          }

          const reachedEnd =
            pageRecords.length === 0 ||
            pageRecords.length < pageLimit ||
            (upstreamTotal !== null && allRaw.length >= upstreamTotal);
          if (reachedEnd) break;

          if (page === maxPages - 1) {
            truncated = true;
          }
        }

        diagnostics.agmarknet_pagination = {
          pages_fetched: pagesFetched,
          page_limit: pageLimit,
          upstream_total: upstreamTotal,
          truncated,
          used_state_recovery: isStateRecovery
        };

        return { stop: false, records: allRaw };
      };

      outerLoop:
      for (const candCommodity of commodityCandidates) {
        for (const candDistrict of districtCandidates) {
          for (const candMarket of marketCandidates) {
            const res = await queryPairPaginated(candCommodity, candDistrict, candMarket);
            if (res.stop) break outerLoop;
            if (Array.isArray(res.records) && res.records.length > 0) {
              chosenRecords = res.records;
              break outerLoop;
            }
            chosenRecords = res.records;
          }
          // If market filter returned 0 upstream rows ONLY because of market naming format (e.g. "Hassan" vs "Hassan (Sub)"),
          // retry strictly within the SAME district (candDistrict) and filter strictly by market in JS.
          if (Array.isArray(chosenRecords) && chosenRecords.length === 0 && cleanMarket && candDistrict) {
            const distOnlyRes = await queryPairPaginated(candCommodity, candDistrict, null);
            if (distOnlyRes.stop) break outerLoop;
            if (Array.isArray(distOnlyRes.records) && distOnlyRes.records.length > 0) {
              chosenRecords = distOnlyRes.records;
              break outerLoop;
            }
          }
        }
        // If server-side filters[district] returned 0 rows (e.g. trailing whitespace or spelling variance like "HASSAN " / "Hassan District"),
        // fetch state+commodity pages ONLY to inspect whether genuine matching-district rows exist; strict JS filtering still excludes all other districts.
        if (
          Array.isArray(chosenRecords) &&
          chosenRecords.length === 0 &&
          district &&
          effectiveQueryState
        ) {
          const stateRecoveryRes = await queryPairPaginated(candCommodity, null, null, {
            isStateRecovery: true
          });
          if (stateRecoveryRes.stop) break outerLoop;
          if (Array.isArray(stateRecoveryRes.records) && stateRecoveryRes.records.length > 0) {
            if (stateRecoveryRes.records.length >= lastStateRecoveryRecords.length) {
              lastStateRecoveryRecords = stateRecoveryRes.records;
              lastStateRecoveryDetail = diagnostics.agmarknet_detail;
              lastStateRecoveryPagination = diagnostics.agmarknet_pagination;
            }
            const matchedInState = stateRecoveryRes.records.filter((item) => {
              if (!item || typeof item !== 'object') return false;
              const rawDist = String(
                readRawField(item, ['district', 'District', 'district_name', 'District_Name', 'state_district'])
              );
              return matchesDistrictFilter(rawDist, district);
            });
            if (matchedInState.length > 0) {
              chosenRecords = matchedInState;
              break outerLoop;
            }
          }
        }
      }

      if (chosenRecords && chosenRecords.length === 0 && lastStateRecoveryRecords.length > 0) {
        if (lastStateRecoveryDetail) diagnostics.agmarknet_detail = lastStateRecoveryDetail;
        if (lastStateRecoveryPagination) diagnostics.agmarknet_pagination = lastStateRecoveryPagination;
      }

      if (chosenRecords !== null) {
        const retrievedAt = utcNowIso();
        const normalized = [];
        let skippedNonQuintal = 0;
        let skippedDate = 0;
        let skippedZeroPrice = 0;

        // Raw diagnostic counts before filtering (use state-recovery rows when strict district filter matched 0 rows,
        // strictly for diagnostics — never returned as prices for another district).
        const diagSourceRecords =
          chosenRecords.length > 0 ? chosenRecords : lastStateRecoveryRecords;
        const usedStateRecoveryForSummary =
          chosenRecords.length === 0 && lastStateRecoveryRecords.length > 0;
        let rawKarnatakaCount = 0;
        let rawTargetDistrictCount = 0;
        const rawDistrictSet = new Set();
        const rawTargetMarketSet = new Set();
        const rawTargetCommoditySet = new Set();
        const targetDistKey = normalizeDistrictKey(district);
        const rawFieldNames =
          diagSourceRecords[0] && typeof diagSourceRecords[0] === 'object' ? Object.keys(diagSourceRecords[0]) : [];

        for (const item of diagSourceRecords) {
          if (!item || typeof item !== 'object') continue;
          const rawState = String(readRawField(item, ['state', 'State', 'state_name', 'State_Name'])).trim();
          const rawDist = String(
            readRawField(item, ['district', 'District', 'district_name', 'District_Name', 'state_district'])
          ).trim();
          const rawMkt = String(
            readRawField(item, ['market', 'Market', 'market_name', 'Market_Name', 'apmc', 'APMC'])
          ).trim();
          const rawComm = String(
            readRawField(item, ['commodity', 'Commodity', 'commodity_name', 'Commodity_Name'])
          ).trim();

          if (/karnataka/i.test(rawState)) rawKarnatakaCount += 1;
          if (rawDist) rawDistrictSet.add(rawDist);
          if (targetDistKey && normalizeMarketText(rawDist).includes(targetDistKey)) {
            rawTargetDistrictCount += 1;
            if (rawMkt) rawTargetMarketSet.add(rawMkt);
            if (rawComm) rawTargetCommoditySet.add(rawComm);
          }
        }

        for (const item of chosenRecords) {
          if (!item || typeof item !== 'object') continue;
          const rawState = String(readRawField(item, ['state', 'State', 'state_name', 'State_Name'])).trim();
          const rawDist = String(
            readRawField(item, ['district', 'District', 'district_name', 'District_Name', 'state_district'])
          ).trim();
          const rawMkt = String(
            readRawField(item, ['market', 'Market', 'market_name', 'Market_Name', 'apmc', 'APMC'])
          ).trim();

          const rawUnit = String(readRawField(item, ['unit', 'Unit', 'price_unit'], 'Rs/Quintal')).trim();
          const unitLow = rawUnit.toLowerCase();
          if (!unitLow.includes('quintal') && !unitLow.includes('qtl')) {
            skippedNonQuintal += 1;
            continue;
          }
          const rawRep = String(
            readRawField(item, ['arrival_date', 'Arrival_Date', 'reported_date', 'price_date', 'date', 'Date'])
          ).trim();
          const parsedRep = parseFlexibleDate(rawRep);
          const repDate = formatIsoDate(parsedRep) || rawRep;
          if (!matchesDateRange(repDate, dateFrom, dateTo)) {
            skippedDate += 1;
            continue;
          }

          const freshness = classifyDailyFreshness(repDate);
          const rec = normalizeMarketRecord({
            commodity: String(readRawField(item, ['commodity', 'Commodity', 'commodity_name', 'Commodity_Name'])),
            variety: readRawField(item, ['variety', 'Variety', 'grade', 'Grade'], null),
            state: rawState,
            district: rawDist,
            market: rawMkt,
            min_price: readRawField(item, ['min_price', 'Min_Price', 'min_x0020_price', 'min_price_rs'], null),
            max_price: readRawField(item, ['max_price', 'Max_Price', 'max_x0020_price', 'max_price_rs'], null),
            modal_price: readRawField(item, ['modal_price', 'Modal_Price', 'modal_x0020_price', 'modal_price_rs'], null),
            unit: 'INR/quintal',
            reporting_date: repDate,
            source: AGMARKNET_SOURCE,
            retrieved_at: retrievedAt,
            is_uploaded: false,
            data_status: freshness.status,
            is_delayed: freshness.isDelayed
          });
          if (rec.modal_price !== null && rec.modal_price > 0) {
            normalized.push(rec);
          } else {
            skippedZeroPrice += 1;
          }
        }

        // Persist valid upstream rows in storedStore before strict query filtering so legitimate rows are archived,
        // then return ONLY records strictly matching state, district, market, commodity, and date.
        if (normalized.length > 0) {
          storedStore.upsertRecords(
            normalized.map((r) => ({ ...r, source: 'Agmarknet via data.gov.in (Stored)' }))
          );
        }

        const afterState = normalized.filter((r) => matchesStateFilter(r.state, state));
        const afterDistrict = afterState.filter((r) => matchesDistrictFilter(r.district, district));
        const afterMarket = afterDistrict.filter((r) => matchesMarketFilter(r.market, market));
        const afterCommodity = afterMarket.filter((r) => matchesCommodityFilter(r.commodity, commodity));
        const strictlyFiltered = afterCommodity.filter((r) => matchesDateRange(r.reporting_date, dateFrom, dateTo));
        const sorted = sortMarketRecords(strictlyFiltered).slice(0, limit);

        diagnostics.fetch_summary = {
          raw_records_received: diagSourceRecords.length,
          used_state_recovery_for_summary: usedStateRecoveryForSummary,
          karnataka_records: rawKarnatakaCount,
          target_district_before_filter: rawTargetDistrictCount,
          skipped: { non_quintal: skippedNonQuintal, date: skippedDate, zero_price: skippedZeroPrice },
          after_filters: {
            after_unit_date_price: normalized.length,
            after_state: afterState.length,
            after_district: afterDistrict.length,
            after_market: afterMarket.length,
            after_commodity: afterCommodity.length,
            final_returned: sorted.length
          },
          raw_field_names: rawFieldNames,
          distinct_districts: Array.from(rawDistrictSet).slice(0, 35),
          available_target_markets: Array.from(rawTargetMarketSet).slice(0, 35),
          target_district_commodities: Array.from(rawTargetCommoditySet).slice(0, 35)
        };

        emitMandiDevDiag({
          stage: 'data_gov_in_filtered',
          query: { state, district, market, commodity, dateFrom, dateTo },
          cache_hit: false,
          active_slot: diagnostics.agmarknet_active_slot,
          pagination: diagnostics.agmarknet_pagination,
          ...diagnostics.fetch_summary
        });

        if (sorted.length > 0) {
          const reportingDates = sorted
            .map((r) => ({ raw: r.reporting_date, ts: parseFlexibleDate(r.reporting_date)?.getTime() || 0 }))
            .filter((x) => x.raw)
            .sort((a, b) => a.ts - b.ts);
          const latestReportingDate =
            reportingDates.length > 0 ? reportingDates[reportingDates.length - 1].raw : null;

          const topStatus = sorted.some((r) => r.data_status === 'live') ? 'live' : 'delayed';
          const result = {
            ok: true,
            data_status: topStatus,
            is_delayed: topStatus === 'delayed',
            is_live: topStatus === 'live',
            is_cached: false,
            source: AGMARKNET_SOURCE,
            source_url: AGMARKNET_URL,
            licence: AGMARKNET_LICENCE,
            reporting_date: latestReportingDate,
            retrieved_at: retrievedAt,
            unit: 'INR/quintal',
            count: sorted.length,
            records: sorted,
            provider_diagnostics: diagnostics
          };
          if (skippedNonQuintal) result.skipped_incompatible_units = skippedNonQuintal;
          marketCache.set('agmarknet_daily', cacheParams, result);
          return result;
        }
        dataGovSucceededEmpty = true;
        lastReason = 'No verified live APMC market prices matched the selected state, district, market, commodity, and date.';
      } else {
        emitMandiDevDiag({
          stage: 'data_gov_in_failed',
          query: { state, district, market, commodity, dateFrom, dateTo },
          cache_hit: false,
          classification: diagnostics.agmarknet_data_gov_in,
          http_status: diagnostics.agmarknet_detail ? diagnostics.agmarknet_detail.http_status : null,
          error_message: diagnostics.agmarknet_detail ? diagnostics.agmarknet_detail.error_message : lastReason,
          pagination: diagnostics.agmarknet_pagination
        });
      }
    }

    // 2. Fallback to stale in-memory cache ONLY for exact query (unless explicitly refreshing)
    if (!forceRefresh) {
      const stale = agmarknetFallbackToStale(cacheParams, lastReason);
      if (stale) {
        const filteredStale = filterMarketRecordsByQuery(
          (stale.records || []).map((r) => ({ ...r, data_status: 'cached', is_delayed: true })),
          { state, district, market, commodity, dateFrom, dateTo }
        );
        if (filteredStale.length > 0) {
          return {
            ...stale,
            is_cached: true,
            is_live: false,
            count: filteredStale.length,
            records: filteredStale
          };
        }
      }

      if (config.cedaApiKey && commodity) {
        const cedaCached = await fetchOptionalCedaPrices({
          commodity,
          state: state || 'Karnataka',
          district,
          market,
          dateFrom,
          dateTo,
          limit,
          mode: 'daily_recent',
          cacheOnly: true
        });
        if (cedaCached && cedaCached.ok && cedaCached.records.length > 0) {
          diagnostics.ceda_optional = 'cached';
          cedaCached.provider_diagnostics = diagnostics;
          return cedaCached;
        }
      }
    }

    // Helper to query stored verified records strictly for the requested query (NEVER substituting another district or state)
    const findExactStoredRecords = () =>
      storedStore.query({
        commodity,
        state,
        district,
        market,
        dateFrom,
        dateTo,
        limit
      });

    // 3. CEDA Agri Market Data API fallback when data.gov.in is unavailable or empty (for exact same district/market)
    let cedaFailureMessage = '';
    let cedaSucceededEmpty = false;
    if (config.cedaApiKey && commodity) {
      const cedaRecent = await fetchOptionalCedaPrices({
        commodity,
        state: state || 'Karnataka',
        district,
        market,
        dateFrom,
        dateTo,
        limit,
        mode: 'daily_recent',
        forceRefresh
      });
      if (cedaRecent.ok && cedaRecent.records.length > 0) {
        diagnostics.ceda_optional = 'ok';
        cedaRecent.provider_diagnostics = diagnostics;
        return cedaRecent;
      }
      if (cedaRecent.ok && cedaRecent.records.length === 0) {
        cedaSucceededEmpty = true;
      }
      diagnostics.ceda_optional = cedaRecent.error_code || (cedaRecent.ok ? 'empty_results' : 'unavailable');
      cedaFailureMessage = cedaRecent.message || '';
    } else if (config.cedaApiKey && !commodity) {
      diagnostics.ceda_optional = 'requires_commodity';
    }

    // 4. Fallback to verified stored records matching the exact query (never another district)
    const storedExact = findExactStoredRecords();
    if (storedExact.length > 0) {
      diagnostics.stored_official_records = `matched_${storedExact.length}`;
      return buildStoredFallbackResponse({
        records: storedExact,
        fallbackReason: cedaFailureMessage || lastReason || 'Live market API temporarily unavailable.',
        diagnostics,
        mode: 'daily'
      });
    }
    diagnostics.stored_official_records = 'no_matching_records';

    // 5. If an upstream API succeeded cleanly and reported 0 matching rows for this specific query, return empty (not cross-district data)
    if (dataGovSucceededEmpty || cedaSucceededEmpty) {
      const queryLabel = [commodity, market, district, state].filter(Boolean).join(' · ') || 'selected query';
      return {
        ok: true,
        data_status: 'empty',
        is_delayed: false,
        is_live: false,
        is_cached: false,
        source: cedaSucceededEmpty && !dataGovSucceededEmpty ? CEDA_SOURCE : AGMARKNET_SOURCE,
        source_url: cedaSucceededEmpty && !dataGovSucceededEmpty ? CEDA_PORTAL_URL : AGMARKNET_URL,
        licence: AGMARKNET_LICENCE,
        reporting_date: null,
        retrieved_at: utcNowIso(),
        unit: 'INR/quintal',
        count: 0,
        records: [],
        message: `No verified live APMC prices are available for ${queryLabel}${dateFrom ? ` on ${dateFrom}` : ''}.`,
        provider_diagnostics: diagnostics
      };
    }

    // 6. Honest unavailable response (no fabricated prices, no cross-district substitution)
    const guidance = cedaFailureMessage
      ? `Verified live APMC market prices could not be retrieved right now. ${cedaFailureMessage}`
      : configuredSlots.length === 0 && !config.cedaApiKey
      ? 'Neither DATA_GOV_IN_API_KEY nor CEDA_API_KEY is configured, so verified mandi prices are currently unavailable for this query.'
      : 'Verified live APMC market prices are temporarily unavailable for this query right now.';

    return agmarknetUnavailable(guidance, diagnostics);
  }

  const app = express();
  app.set('trust proxy', 1);

  const explicitOriginAllowlist = String(config.allowedOrigins || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== '*');

  app.use((req, res, next) => {
    const reqOrigin = String(req.headers.origin || '').trim();
    const isAuthRoute = req.path.startsWith('/api/auth') || req.path.startsWith('/api/farmer') || req.path.startsWith('/api/chat/conversations') || req.path.startsWith('/api/admin');
    let allowedOriginHeader = '';

    if (reqOrigin) {
      if (explicitOriginAllowlist.length > 0) {
        if (explicitOriginAllowlist.includes(reqOrigin)) {
          allowedOriginHeader = reqOrigin;
        }
      } else {
        try {
          const parsedOrigin = new URL(reqOrigin);
          const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].toLowerCase();
          const originHost = parsedOrigin.hostname.toLowerCase();
          const isSameHost = Boolean(reqHost && originHost === reqHost);
          const isKnownHosting =
            originHost === 'sahanakrishna1530-alt.github.io' ||
            originHost === 'localhost' ||
            originHost === '127.0.0.1' ||
            originHost.endsWith('.run.app');
          if (isSameHost || isKnownHosting) {
            allowedOriginHeader = reqOrigin;
          } else if (!isAuthRoute && config.allowedOrigins === '*') {
            allowedOriginHeader = '*';
          }
        } catch {
          // ignore malformed Origin header
        }
      }
    } else if (!isAuthRoute && config.allowedOrigins === '*') {
      allowedOriginHeader = '*';
    }

    if (allowedOriginHeader) {
      res.setHeader('Access-Control-Allow-Origin', allowedOriginHeader);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  function parseCookieHeader(rawCookie) {
    const map = {};
    if (!rawCookie || typeof rawCookie !== 'string') return map;
    for (const part of rawCookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        map[k] = decodeURIComponent(v);
      } catch {
        map[k] = v;
      }
    }
    return map;
  }

  function isAllowedOriginForCookieMutation(req) {
    const reqOrigin = String(req.headers.origin || '').trim();
    if (!reqOrigin) return true;
    if (explicitOriginAllowlist.length > 0) {
      return explicitOriginAllowlist.includes(reqOrigin);
    }
    try {
      const parsedOrigin = new URL(reqOrigin);
      const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].toLowerCase();
      const originHost = parsedOrigin.hostname.toLowerCase();
      const isSameHost = Boolean(reqHost && originHost === reqHost);
      const isKnownHosting =
        originHost === 'sahanakrishna1530-alt.github.io' ||
        originHost === 'localhost' ||
        originHost === '127.0.0.1' ||
        originHost.endsWith('.run.app');
      return isSameHost || isKnownHosting;
    } catch {
      return false;
    }
  }

  function extractFarmerAuth(req) {
    const authHeader = String(req.headers.authorization || '').trim();
    const bearer = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(authHeader);
    if (bearer) return { token: bearer[1], source: 'bearer' };
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies.agroguide_session) return { token: cookies.agroguide_session, source: 'cookie' };
    return { token: '', source: 'none' };
  }

  function setSessionCookie(req, res, token) {
    const isHttps =
      req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');
    const parts = [
      `agroguide_session=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'Max-Age=604800',
      isHttps ? 'SameSite=None' : 'SameSite=Lax'
    ];
    if (isHttps) {
      parts.push('Secure', 'Partitioned');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function clearSessionCookie(req, res) {
    const isHttps =
      req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');
    const parts = [
      'agroguide_session=',
      'Path=/',
      'HttpOnly',
      'Max-Age=0',
      isHttps ? 'SameSite=None' : 'SameSite=Lax'
    ];
    if (isHttps) {
      parts.push('Secure', 'Partitioned');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function requireFarmer(req, res, next) {
    const { token, source } = extractFarmerAuth(req);
    const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    if (source === 'cookie' && isStateChanging && !isAllowedOriginForCookieMutation(req)) {
      return res.status(403).json({
        ok: false,
        message: 'Cross-origin session request denied.'
      });
    }
    const decoded = farmerDb.verifySessionToken(token);
    if (!decoded) {
      if (source === 'cookie') {
        clearSessionCookie(req, res);
      }
      return res.status(401).json({
        ok: false,
        message: 'Please sign in to access your farmer profile and saved chats.'
      });
    }
    const farmer = farmerDb.getFarmerById(decoded.sub);
    if (!farmer) {
      if (source === 'cookie') {
        clearSessionCookie(req, res);
      }
      return res.status(401).json({
        ok: false,
        message: 'Farmer session expired or account not found.'
      });
    }
    req.farmer = farmer;
    return next();
  }

  function requireAdmin(req, res, next) {
    if (!verifyAdminToken(req.headers.authorization, config.sessionSecret)) {
      return res.status(401).json({
        ok: false,
        message: 'Admin sign-in required to upload or modify stored mandi records.'
      });
    }
    return next();
  }

  const GEMINI_MODEL = 'gemini-4-hydrogen';

  function createGeminiClient() {
    if (typeof aiClientFactory === 'function') {
      return aiClientFactory(config.geminiApiKey);
    }
    if (!config.geminiApiKey) return null;
    return new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: {
        timeout: 5000,
        retryOptions: { attempts: 1 },
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });
  }

  function parseRetryDelaySeconds(rawDelay) {
    if (typeof rawDelay === 'number' && Number.isFinite(rawDelay)) {
      return Math.max(1, Math.ceil(rawDelay));
    }
    const str = String(rawDelay || '').trim();
    const m = str.match(/^(\d+(?:\.\d+)?)s$/i);
    if (m) return Math.max(1, Math.ceil(Number.parseFloat(m[1])));
    return null;
  }

  function extractGoogleRpcErrorDetails(err, rawMsg) {
    const out = {
      rpcStatus: '',
      rpcMessage: '',
      reason: '',
      domain: '',
      quotaMetrics: [],
      quotaIds: [],
      quotaDimensions: [],
      retryAfterSeconds: null
    };

    let parsed = null;
    if (err && typeof err.error === 'object') {
      parsed = err;
    } else if (rawMsg && rawMsg.trim().startsWith('{')) {
      try {
        parsed = JSON.parse(rawMsg);
      } catch {
        parsed = null;
      }
    }

    const body = parsed && parsed.error ? parsed.error : parsed;
    if (body && typeof body === 'object') {
      out.rpcStatus = String(body.status || '');
      out.rpcMessage = String(body.message || '').replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
      const details = Array.isArray(body.details) ? body.details : [];
      for (const d of details) {
        if (!d || typeof d !== 'object') continue;
        const typeStr = String(d['@type'] || '');
        if (typeStr.includes('ErrorInfo')) {
          if (d.reason) out.reason = String(d.reason);
          if (d.domain) out.domain = String(d.domain);
        } else if (typeStr.includes('RetryInfo') && d.retryDelay) {
          const sec = parseRetryDelaySeconds(d.retryDelay);
          if (sec) out.retryAfterSeconds = sec;
        } else if (typeStr.includes('QuotaFailure') && Array.isArray(d.violations)) {
          for (const v of d.violations) {
            if (!v || typeof v !== 'object') continue;
            if (v.quotaMetric) out.quotaMetrics.push(String(v.quotaMetric));
            if (v.quotaId) out.quotaIds.push(String(v.quotaId));
            if (v.quotaDimensions && typeof v.quotaDimensions === 'object') {
              out.quotaDimensions.push(v.quotaDimensions);
            }
          }
        }
      }
    }

    // Also parse textual hints like "Please retry in 38.4s"
    if (!out.retryAfterSeconds && out.rpcMessage) {
      const m = out.rpcMessage.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i);
      if (m) out.retryAfterSeconds = Math.max(1, Math.ceil(Number.parseFloat(m[1])));
    }
    return out;
  }

  function inferQuotaReason(rpcInfo, combinedMsg) {
    const joined = `${rpcInfo.quotaIds.join(' ')} ${rpcInfo.quotaMetrics.join(' ')} ${rpcInfo.rpcMessage} ${combinedMsg}`.toLowerCase();
    if (/perday|per_day|rpd|requestsperday|tokensperday/.test(joined)) return 'requests_per_day';
    if (/tokensperminute|tpm|input_token|output_token/.test(joined)) return 'tokens_per_minute';
    if (/requestsperminute|perminute|rpm/.test(joined)) return 'requests_per_minute';
    if (/free_tier|billing|spend|tier/.test(joined)) return 'tier_or_billing';
    return 'rate_limit';
  }

  function classifyGeminiError(err) {
    let status = Number(err?.status || err?.statusCode || 0);
    const errCodeRaw = String(err?.code || err?.cause?.code || '');
    const rawMsg = String(err?.message || '');
    if (!status && rawMsg.includes('"code":')) {
      const m = rawMsg.match(/"code"\s*:\s*(\d{3})/);
      if (m) status = Number(m[1]);
    }
    const rpcInfo = extractGoogleRpcErrorDetails(err, rawMsg);
    let safeMsg = (rpcInfo.rpcMessage || rawMsg)
      .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
      .replace(/AIza[0-9A-Za-z_-]{12,}/g, '[REDACTED]')
      .slice(0, 600);
    if (config.geminiApiKey) {
      safeMsg = safeMsg.split(config.geminiApiKey).join('[REDACTED]');
    }
    const combined = `${errCodeRaw} ${rpcInfo.rpcStatus} ${rpcInfo.reason} ${safeMsg}`;

    if (
      status === 401 ||
      status === 403 ||
      (status === 400 && /api[_\s]?key|invalid.*key|permission/i.test(combined)) ||
      /API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|invalid api key|API key not valid/i.test(combined)
    ) {
      return {
        httpStatus: 502,
        upstreamStatus: status || 403,
        errorCode: 'INVALID_API_KEY',
        retryable: false,
        message:
          'The server Gemini API key was rejected or lacks permission. Please verify the secret in Settings > Secrets.'
      };
    }

    if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate[\s_-]?limit|too many requests/i.test(combined)) {
      const quotaReason = inferQuotaReason(rpcInfo, combined);
      const sec = rpcInfo.retryAfterSeconds;
      let retryHint = ' Please wait a moment and try again.';
      if (sec && sec >= 3600) {
        const hrs = Math.round(sec / 3600);
        retryHint = ` Daily quota reset is estimated in ~${hrs} hour${hrs > 1 ? 's' : ''}.`;
      } else if (sec && sec >= 90) {
        const mins = Math.ceil(sec / 60);
        retryHint = ` Please wait ~${mins} minutes and retry.`;
      } else if (sec) {
        retryHint = ` Please wait ~${sec} seconds and retry.`;
      }
      return {
        httpStatus: 429,
        upstreamStatus: 429,
        errorCode: 'QUOTA_EXCEEDED',
        retryable: false,
        retryAfterSeconds: sec || null,
        quotaReason,
        quotaMetrics: rpcInfo.quotaMetrics,
        quotaIds: rpcInfo.quotaIds,
        message: `Gemini AI rate limit or quota has been reached.${retryHint}`
      };
    }

    if (status === 404 || /NOT_FOUND|not found|not supported for generateContent/i.test(combined)) {
      return {
        httpStatus: 502,
        upstreamStatus: 404,
        errorCode: 'MODEL_UNAVAILABLE',
        retryable: false,
        message: `The configured Gemini model (${GEMINI_MODEL}) is currently unavailable on the API.`
      };
    }

    if (
      err?.name === 'AbortError' ||
      /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|ECONNRESET|fetch failed|network|socket|timeout/i.test(
        combined
      )
    ) {
      return {
        httpStatus: 504,
        errorCode: 'NETWORK_ERROR',
        retryable: true,
        message: 'Network error or timeout while reaching the Gemini AI service. Please try again.'
      };
    }

    if (status === 503 || status === 504 || /UNAVAILABLE|DEADLINE_EXCEEDED|overloaded/i.test(combined)) {
      return {
        httpStatus: 503,
        upstreamStatus: status || 503,
        errorCode: 'SERVICE_BUSY',
        retryable: true,
        message: 'The Gemini AI service is temporarily busy. Please try again in a moment.'
      };
    }

    return {
      httpStatus: 502,
      upstreamStatus: status || null,
      errorCode: 'UPSTREAM_ERROR',
      retryable: status >= 500 || status === 0,
      message: 'The AI assistant could not answer right now. Please try again in a moment.'
    };
  }

  let cachedSaToken = { token: '', expiresAtMs: 0, mode: 'none' };

  async function resolveGoogleCloudTtsAuth() {
    if (config.googleCloudTtsApiKey) {
      return { mode: 'api_key', apiKey: config.googleCloudTtsApiKey };
    }

    const nowMs = Date.now();
    if (cachedSaToken.token && cachedSaToken.expiresAtMs - 60000 > nowMs) {
      return { mode: cachedSaToken.mode, accessToken: cachedSaToken.token };
    }

    // Service account JSON via GOOGLE_APPLICATION_CREDENTIALS
    if (config.googleApplicationCredentials && fs.existsSync(config.googleApplicationCredentials)) {
      try {
        const sa = JSON.parse(fs.readFileSync(config.googleApplicationCredentials, 'utf8'));
        if (sa && sa.client_email && sa.private_key) {
          const iat = Math.floor(nowMs / 1000);
          const exp = iat + 3600;
          const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
          const claim = Buffer.from(
            JSON.stringify({
              iss: sa.client_email,
              scope: 'https://www.googleapis.com/auth/cloud-platform',
              aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
              exp,
              iat
            })
          ).toString('base64url');
          const signer = crypto.createSign('RSA-SHA256');
          signer.update(`${header}.${claim}`);
          const sig = signer.sign(sa.private_key, 'base64url');
          const jwt = `${header}.${claim}.${sig}`;
          const tokResp = await fetchImpl(sa.token_uri || 'https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(jwt)}`,
            signal: AbortSignal.timeout(4000)
          });
          if (tokResp.ok) {
            const tokJson = await tokResp.json();
            if (tokJson && tokJson.access_token) {
              cachedSaToken = {
                token: tokJson.access_token,
                expiresAtMs: nowMs + (Number(tokJson.expires_in || 3600) * 1000),
                mode: 'service_account'
              };
              return { mode: 'service_account', accessToken: cachedSaToken.token };
            }
          }
        }
      } catch {
        // fall through to metadata check if running in GCP
      }
    }

    // Cloud Run / GCE Metadata Server OAuth token
    if (process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCE_METADATA_HOST) {
      try {
        const metaHost = String(process.env.GCE_METADATA_HOST || 'metadata.google.internal').trim();
        const metaResp = await fetchImpl(
          `http://${metaHost}/computeMetadata/v1/instance/service-accounts/default/token`,
          {
            headers: { 'Metadata-Flavor': 'Google' },
            signal: AbortSignal.timeout(1500)
          }
        );
        if (metaResp.ok) {
          const metaJson = await metaResp.json();
          if (metaJson && metaJson.access_token) {
            cachedSaToken = {
              token: metaJson.access_token,
              expiresAtMs: nowMs + (Number(metaJson.expires_in || 1800) * 1000),
              mode: 'cloud_run_metadata'
            };
            return { mode: 'cloud_run_metadata', accessToken: cachedSaToken.token };
          }
        }
      } catch {
        // metadata server unreachable
      }
    }

    return { mode: 'none' };
  }

  async function synthesizeFreeKannadaSpeech({ text, timeoutMs = 12000 }) {
    const limitedText = truncateUtf8ToSentenceLimit(text, 3000);
    const chunks = splitTextForTtsChunks(limitedText, 180);
    if (!chunks.length) {
      return {
        ok: false,
        httpStatus: 400,
        errorCode: 'TTS_EMPTY_TEXT',
        message: 'Text is required for Kannada speech synthesis.'
      };
    }

    const buffers = new Array(chunks.length);
    const concurrency = Math.min(3, chunks.length);
    let nextIdx = 0;

    async function fetchChunk(chunkIndex) {
      const chunkText = chunks[chunkIndex];
      const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunkText)}&tl=kn&client=tw-ob`;
      const resp = await fetchImpl(ttsUrl, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.8',
          Referer: 'https://translate.google.com/'
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!resp.ok) {
        const err = new Error(`Free Kannada TTS returned HTTP ${resp.status}`);
        err.httpStatus = resp.status;
        throw err;
      }
      const arrBuf = await resp.arrayBuffer();
      const rawBuf = Buffer.from(arrBuf);
      if (!rawBuf.length) {
        throw new Error('Free Kannada TTS returned empty audio');
      }
      buffers[chunkIndex] = chunkIndex === 0 ? rawBuf : stripLeadingId3Tag(rawBuf);
    }

    try {
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (nextIdx < chunks.length) {
            const idx = nextIdx;
            nextIdx += 1;
            await fetchChunk(idx);
          }
        })
      );
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      return {
        ok: false,
        httpStatus: isTimeout ? 504 : 503,
        errorCode: isTimeout ? 'TTS_TIMEOUT' : 'TTS_UNAVAILABLE',
        message: 'Kannada voice audio could not be generated right now. Please try again.'
      };
    }

    const combined = Buffer.concat(buffers.filter((b) => Buffer.isBuffer(b) && b.length > 0));
    if (!combined.length) {
      return {
        ok: false,
        httpStatus: 503,
        errorCode: 'TTS_EMPTY_AUDIO',
        message: 'Kannada voice audio could not be generated right now.'
      };
    }

    return {
      ok: true,
      lang: 'kn-IN',
      voice: 'kn-IN-Free-Neural',
      provider: 'free_kannada_tts',
      mimeType: 'audio/mpeg',
      audioContent: combined.toString('base64'),
      chunkCount: chunks.length,
      authMode: 'free_no_billing'
    };
  }

  async function synthesizeKannadaSpeech({ text }) {
    const cleanedText = truncateUtf8ToSentenceLimit(stripMarkdownForTts(text), 4500);
    if (!cleanedText) {
      return {
        ok: false,
        httpStatus: 400,
        errorCode: 'TTS_EMPTY_TEXT',
        message: 'Text is required for Kannada speech synthesis.'
      };
    }

    const voiceName = config.googleCloudTtsVoice || 'kn-IN-Standard-A';

    if (typeof ttsSynthesizer === 'function') {
      const custom = await ttsSynthesizer({
        text: cleanedText,
        languageCode: 'kn-IN',
        voiceName
      });
      if (custom && custom.audioContent) {
        return {
          ok: true,
          lang: 'kn-IN',
          voice: custom.voice || voiceName,
          provider: custom.provider || 'custom',
          mimeType: custom.mimeType || 'audio/mpeg',
          audioContent: custom.audioContent,
          authMode: custom.authMode || 'custom'
        };
      }
      return {
        ok: false,
        httpStatus: custom?.httpStatus || 503,
        errorCode: custom?.errorCode || 'TTS_UPSTREAM_ERROR',
        message: custom?.message || 'Kannada voice synthesis failed to generate audio.'
      };
    }

    const auth = await resolveGoogleCloudTtsAuth();
    let cloudFailure = null;

    if (auth.mode !== 'none') {
      const headers = { 'Content-Type': 'application/json' };
      if (auth.mode === 'api_key') {
        headers['X-Goog-Api-Key'] = auth.apiKey;
      } else {
        headers.Authorization = `Bearer ${auth.accessToken}`;
      }

      let resp = null;
      try {
        resp = await fetchImpl('https://texttospeech.googleapis.com/v1/text:synthesize', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            input: { text: cleanedText },
            voice: {
              languageCode: 'kn-IN',
              name: voiceName
            },
            audioConfig: {
              audioEncoding: 'MP3',
              speakingRate: 0.95
            }
          }),
          signal: AbortSignal.timeout(Math.max(config.requestTimeoutMs, 10000))
        });
      } catch (err) {
        const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
        cloudFailure = {
          ok: false,
          httpStatus: 504,
          errorCode: isTimeout ? 'TTS_TIMEOUT' : 'TTS_NETWORK_ERROR',
          message: isTimeout
            ? 'Google Cloud Text-to-Speech request timed out.'
            : 'Network error reaching Google Cloud Text-to-Speech.'
        };
      }

      if (resp) {
        const payload = await resp.json().catch(() => null);
        if (resp.ok && payload && payload.audioContent) {
          return {
            ok: true,
            lang: 'kn-IN',
            voice: voiceName,
            provider: 'google_cloud_tts',
            mimeType: 'audio/mpeg',
            audioContent: payload.audioContent,
            authMode: auth.mode
          };
        }
        const errObj = payload?.error || {};
        const errMsg = scrubSecrets(errObj.message || `Google Cloud TTS returned HTTP ${resp.status}.`);
        const details = Array.isArray(errObj.details) ? errObj.details : [];
        const errorInfo = details.find((d) => d && d.reason) || {};
        const reason = String(errorInfo.reason || errObj.status || '');
        const projectId = errorInfo?.metadata?.consumer
          ? String(errorInfo.metadata.consumer).replace(/^projects\//, '')
          : null;
        const activationUrl = errorInfo?.metadata?.activationUrl || null;

        if (reason === 'SERVICE_DISABLED' || /has not been used in project|is disabled/i.test(errMsg)) {
          cloudFailure = {
            ok: false,
            httpStatus: 503,
            errorCode: 'TTS_SERVICE_DISABLED',
            projectId,
            activationUrl,
            message: errMsg
          };
        } else if (resp.status === 401 || resp.status === 403 || reason === 'API_KEY_INVALID') {
          cloudFailure = {
            ok: false,
            httpStatus: 503,
            errorCode: 'TTS_INVALID_CREDENTIALS',
            message: errMsg
          };
        } else if (resp.status === 429 || errObj.status === 'RESOURCE_EXHAUSTED') {
          cloudFailure = {
            ok: false,
            httpStatus: 429,
            errorCode: 'TTS_RATE_LIMITED',
            message: 'Google Cloud Text-to-Speech quota or rate limit was reached.'
          };
        } else {
          cloudFailure = {
            ok: false,
            httpStatus: 502,
            errorCode: payload && !payload.audioContent ? 'TTS_EMPTY_AUDIO' : 'TTS_UPSTREAM_ERROR',
            message: errMsg
          };
        }
      }
    }

    // Zero-billing automatic Kannada TTS path (used when Cloud TTS creds are absent or Cloud billing/API is disabled)
    const freeResult = await synthesizeFreeKannadaSpeech({
      text: cleanedText,
      timeoutMs: Math.max(config.requestTimeoutMs, 12000)
    });
    if (freeResult.ok) {
      return freeResult;
    }

    if (cloudFailure) {
      return cloudFailure;
    }
    return {
      ok: false,
      httpStatus: freeResult.httpStatus || 503,
      errorCode: freeResult.errorCode || 'TTS_CREDENTIALS_MISSING',
      message: freeResult.message || 'Kannada speech synthesis is unavailable right now.'
    };
  }

  app.get('/api/health', (req, res) => {
    const storeSummary = storedStore.summary();
    const ttsAuthMode = config.googleCloudTtsApiKey
      ? 'api_key'
      : config.googleApplicationCredentials
      ? 'service_account'
      : process.env.K_SERVICE || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCE_METADATA_HOST
      ? 'cloud_run_metadata'
      : 'free_no_billing';
    res.json({
      status: 'ok',
      service: 'AgroGuide Backend (Node.js)',
      timestamp: utcNowIso(),
      cache: {
        has_daily:
          marketCache.hasNamespace('agmarknet_daily') ||
          storeSummary.count > 0 ||
          marketCache.hasNamespace('ceda_daily'),
        has_history: storeSummary.count > 0 || marketCache.hasNamespace('ceda_history')
      },
      stored_official_records: storeSummary,
      providers: {
        agmarknet_data_gov_in: {
          configured: getConfiguredDataGovKeySlots().length > 0,
          configured_slots: getConfiguredDataGovKeySlots().map((s) => s.slot),
          resource_id: config.dataGovInResourceId
        },
        official_csv_upload: {
          enabled: true,
          records_stored: storeSummary.count
        },
        ceda_ashoka: {
          optional: true,
          configured: Boolean(config.cedaApiKey)
        },
        gemini_ai: {
          configured: Boolean(config.geminiApiKey || typeof aiClientFactory === 'function')
        },
        kannada_tts: {
          configured: true,
          billing_required: false,
          free_fallback_available: true,
          auth_mode: ttsAuthMode,
          language_code: 'kn-IN',
          voice: ttsAuthMode === 'free_no_billing' ? 'kn-IN-Free-Neural' : config.googleCloudTtsVoice
        }
      }
    });
  });

  app.get('/api/tts/status', async (req, res) => {
    const auth = typeof ttsSynthesizer === 'function' ? { mode: 'custom' } : await resolveGoogleCloudTtsAuth();
    const effectiveProvider = auth.mode !== 'none' ? 'google_cloud_tts' : 'free_kannada_tts';
    return res.json({
      ok: true,
      provider: effectiveProvider,
      freeFallbackAvailable: true,
      billingRequired: false,
      languageCode: 'kn-IN',
      voice: auth.mode !== 'none' ? config.googleCloudTtsVoice : 'kn-IN-Free-Neural',
      configured: true,
      authMode: auth.mode === 'none' ? 'free_no_billing' : auth.mode
    });
  });

  app.post('/api/tts', express.json({ limit: '64kb' }), async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const langRaw = String(req.body?.lang || 'kn-IN').trim().toLowerCase();
    if (!rawText.trim()) {
      return res.status(400).json({
        ok: false,
        errorCode: 'TTS_EMPTY_TEXT',
        message: 'Text is required for Kannada audio synthesis.'
      });
    }
    if (rawText.length > 6000) {
      return res.status(400).json({
        ok: false,
        errorCode: 'TTS_TEXT_TOO_LONG',
        message: 'Text exceeds the 6,000-character audio synthesis limit.'
      });
    }
    if (langRaw && !langRaw.startsWith('kn')) {
      return res.status(400).json({
        ok: false,
        errorCode: 'TTS_LANGUAGE_UNSUPPORTED',
        message: 'Server-side speech synthesis is dedicated to Kannada (kn-IN).'
      });
    }

    const result = await synthesizeKannadaSpeech({ text: rawText });
    if (!result.ok) {
      return res.status(result.httpStatus || 503).json({
        ok: false,
        errorCode: result.errorCode,
        projectId: result.projectId || undefined,
        activationUrl: result.activationUrl || undefined,
        message: result.message
      });
    }
    return res.json(result);
  });

  // Farmer Authentication & Profile Routes
  app.post('/api/auth/register', express.json({ limit: '32kb' }), (req, res) => {
    const result = farmerDb.registerFarmer(req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({
        ok: false,
        errorCode: result.errorCode || undefined,
        message: result.message
      });
    }
    return res.status(201).json({
      ok: true,
      registered: true,
      farmer: result.farmer,
      message: 'Account created successfully. Please proceed to Sign In.'
    });
  });

  app.post('/api/auth/login', express.json({ limit: '32kb' }), (req, res) => {
    const result = farmerDb.loginFarmer(req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, message: result.message });
    }
    setSessionCookie(req, res, result.token);
    return res.json({
      ok: true,
      token: result.token,
      farmer: result.farmer
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  app.get('/api/auth/me', requireFarmer, (req, res) => {
    return res.json({ ok: true, farmer: req.farmer });
  });

  app.post('/api/auth/change-password', requireFarmer, express.json({ limit: '16kb' }), (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    const result = farmerDb.changeFarmerPassword(
      req.farmer.id,
      currentPassword,
      newPassword,
      confirmPassword
    );
    return res.status(result.status).json({ ok: result.ok, message: result.message });
  });

  app.post('/api/auth/forgot-password', express.json({ limit: '16kb' }), (req, res) => {
    return res.status(400).json({
      ok: false,
      errorCode: 'SELF_RESET_UNAVAILABLE',
      message:
        'Automated password reset without verification is disabled for account safety. If you are signed in on a device, update your password under Change Password; otherwise contact your AgroGuide administrator or register a new account.'
    });
  });

  app.get('/api/farmer/profile', requireFarmer, (req, res) => {
    return res.json({ ok: true, farmer: req.farmer });
  });

  app.put('/api/farmer/profile', requireFarmer, express.json({ limit: '32kb' }), (req, res) => {
    const result = farmerDb.updateFarmerProfile(req.farmer.id, req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, message: result.message });
    }
    return res.json({ ok: true, farmer: result.farmer });
  });

  // Multilingual Gemini Farmer Chatbot Routes (Layer 1: Gemini -> Layer 2: AgroGuide Offline KB)
  app.get('/api/chat/status', (req, res) => {
    return res.json({
      ok: true,
      geminiConfigured: Boolean(config.geminiApiKey || typeof aiClientFactory === 'function'),
      offlineKnowledgeAvailable: true,
      model: GEMINI_MODEL
    });
  });

  app.get('/api/chat/conversations', requireFarmer, (req, res) => {
    const conversations = farmerDb.listConversations(req.farmer.id);
    return res.json({ ok: true, conversations });
  });

  app.post('/api/chat/conversations', requireFarmer, express.json({ limit: '16kb' }), (req, res) => {
    const { language = 'en', title = '', cropId = '' } = req.body || {};
    const conversation = farmerDb.createConversation(req.farmer.id, { language, title, cropId });
    return res.status(201).json({ ok: true, conversation });
  });

  app.get('/api/chat/conversations/:id', requireFarmer, (req, res) => {
    const conv = farmerDb.getConversationWithMessages(req.farmer.id, req.params.id);
    if (!conv) {
      return res.status(404).json({ ok: false, message: 'Conversation not found.' });
    }
    return res.json({ ok: true, conversation: conv });
  });

  app.delete('/api/chat/conversations/:id', requireFarmer, (req, res) => {
    const deleted = farmerDb.deleteConversation(req.farmer.id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ ok: false, message: 'Conversation not found.' });
    }
    return res.json({ ok: true });
  });

  async function requestGeminiReply({ rawMessage, reqLang, context = {}, farmer = null, history = [] }) {
    const ai = createGeminiClient();
    if (!ai) {
      return {
        ok: false,
        httpStatus: 503,
        configured: false,
        errorCode: 'MISSING_API_KEY',
        message: 'Gemini AI assistant is unavailable right now because the server API key secret is not configured.'
      };
    }

    const langDirective =
      reqLang === 'kn'
        ? 'Reply strictly in clear Kannada (ಕನ್ನಡ script) appropriate for farmers in Karnataka.'
        : reqLang === 'hi'
        ? 'Reply strictly in simple conversational Hindi (देवनागरी लिपि) appropriate for Indian farmers.'
        : 'Reply strictly in clear, practical English suited to Indian small and marginal farmers.';

    const farmerContextLines = [
      farmer && farmer.name ? `Farmer: ${farmer.name}` : '',
      farmer
        ? `Location: ${[farmer.village, farmer.taluk, farmer.district, farmer.state].filter(Boolean).join(', ')}`
        : context.locationLabel
        ? `Location: ${String(context.locationLabel)}`
        : '',
      farmer && farmer.landSizeAcres ? `Land: ${farmer.landSizeAcres} acres` : '',
      context.soil ? `Soil: ${String(context.soil)}` : '',
      context.season ? `Season: ${String(context.season)}` : '',
      context.water ? `Water availability: ${String(context.water)}` : '',
      context.selectedCrop ? `Active/Recommended Crop: ${String(context.selectedCrop)}` : '',
      context.weatherSummary ? `Current Weather Context: ${String(context.weatherSummary)}` : ''
    ].filter(Boolean);

    const systemInstruction = [
      'You are AgroGuide Assistant, a practical agricultural advisor for Indian small and marginal farmers.',
      langDirective,
      'Format answers clearly with short headings, concise bullet points, and under ~220 words unless step-by-step detail is required.',
      'Be concise, actionable, and honest.',
      'Never invent daily APMC mandi prices, exact live weather observations not provided in context, guaranteed yields, or specific chemical pesticide brand dosages.',
      'For suspected plant pests/diseases or chemical sprays, explicitly advise consulting a local Raitha Samparka Kendra (RSK), agriculture officer, or Kisan Call Centre (1800-180-1551).',
      'Farmer Context:',
      ...(farmerContextLines.length ? farmerContextLines : ['General Indian farm inquiry'])
    ].join('\n');

    // Sensible history trimming (at most 8 recent messages and <= 4800 total chars) to protect TPM/TPD quota
    const candidateHistory = (Array.isArray(history) ? history : [])
      .filter((m) => m && typeof m.content === 'string' && m.content.trim())
      .slice(-8);
    const trimmedReversed = [];
    let historyCharBudget = 4800;
    for (let idx = candidateHistory.length - 1; idx >= 0; idx -= 1) {
      const m = candidateHistory[idx];
      const clippedText = String(m.content).trim().slice(0, 1200);
      if (trimmedReversed.length > 0 && historyCharBudget - clippedText.length < 0) break;
      historyCharBudget -= clippedText.length;
      trimmedReversed.push({
        role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
        parts: [{ text: clippedText }]
      });
    }
    const rawSafeHistory = trimmedReversed.reverse();
    while (rawSafeHistory.length > 0 && rawSafeHistory[0].role === 'model') {
      rawSafeHistory.shift();
    }
    const safeHistory = [];
    for (const turn of rawSafeHistory) {
      const prev = safeHistory[safeHistory.length - 1];
      if (prev && prev.role === turn.role) {
        prev.parts[0].text = `${prev.parts[0].text}\n${turn.parts[0].text}`.slice(0, 1400);
      } else {
        safeHistory.push(turn);
      }
    }
    if (safeHistory.length > 0 && safeHistory[safeHistory.length - 1].role === 'user') {
      safeHistory.pop();
    }

    const contents = [
      ...safeHistory,
      { role: 'user', parts: [{ text: rawMessage }] }
    ];

    const extractInteractionText = (interaction) => {
      if (!interaction || typeof interaction !== 'object') return '';
      if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
        return interaction.output_text.trim();
      }
      if (Array.isArray(interaction.outputs)) {
        for (let i = interaction.outputs.length - 1; i >= 0; i -= 1) {
          const out = interaction.outputs[i];
          if (out && out.type === 'text' && typeof out.text === 'string' && out.text.trim()) {
            return out.text.trim();
          }
        }
      }
      if (Array.isArray(interaction.steps)) {
        for (let i = interaction.steps.length - 1; i >= 0; i -= 1) {
          const st = interaction.steps[i];
          if (st && st.type === 'model_output' && Array.isArray(st.content)) {
            const joined = st.content
              .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
              .map((c) => c.text)
              .join('')
              .trim();
            if (joined) return joined;
          }
        }
      }
      return '';
    };

    const callModelOnce = async () => {
      const canUseInteractions = Boolean(
        ai && ai.interactions && typeof ai.interactions.create === 'function'
      );
      if (canUseInteractions) {
        const interactionInput =
          safeHistory.length === 0
            ? rawMessage
            : [
                ...safeHistory.map((turn) => ({
                  role: turn.role === 'model' ? 'model' : 'user',
                  content: turn.parts[0].text
                })),
                { role: 'user', content: rawMessage }
              ];
        try {
          const interPayload = {
            model: GEMINI_MODEL,
            input: interactionInput,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false
          };
          const interaction =
            typeof aiClientFactory === 'function'
              ? await ai.interactions.create(interPayload)
              : await ai.interactions.create(interPayload, {
                  timeout_ms: 5000,
                  retries: { strategy: 'none' }
                });
          const textOut = extractInteractionText(interaction);
          if (textOut) return textOut;
        } catch (interErr) {
          const classifiedInter = classifyGeminiError(interErr);
          if (
            classifiedInter.errorCode === 'INVALID_API_KEY' ||
            classifiedInter.errorCode === 'QUOTA_EXCEEDED'
          ) {
            throw interErr;
          }
          if (
            typeof aiClientFactory === 'function' &&
            GEMINI_MODEL !== 'gemini-2.5-flash' &&
            (classifiedInter.errorCode === 'MODEL_UNAVAILABLE' ||
              classifiedInter.errorCode === 'SERVICE_BUSY' ||
              classifiedInter.errorCode === 'NETWORK_ERROR')
          ) {
            const flashInteraction = await ai.interactions.create({
              model: 'gemini-2.5-flash',
              input: interactionInput,
              system_instruction: systemInstruction,
              store: false
            });
            const flashOut = extractInteractionText(flashInteraction);
            if (flashOut) return flashOut;
          }
          if (
            typeof aiClientFactory !== 'function' &&
            ai &&
            ai.models &&
            typeof ai.models.generateContent === 'function' &&
            (classifiedInter.errorCode === 'MODEL_UNAVAILABLE' ||
              classifiedInter.errorCode === 'SERVICE_BUSY' ||
              classifiedInter.errorCode === 'NETWORK_ERROR')
          ) {
            const fallbackResp = await ai.models.generateContent({
              model: 'gemini-2.5-flash',
              contents,
              config: { systemInstruction }
            });
            const fbText = String(fallbackResp?.text || '').trim();
            if (fbText) return fbText;
          }
          throw interErr;
        }
      }

      if (ai && ai.models && typeof ai.models.generateContent === 'function') {
        try {
          const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
            }
          });
          const primaryText = String(response?.text || '').trim();
          if (primaryText) return primaryText;
        } catch (genErr) {
          const classifiedGen = classifyGeminiError(genErr);
          const allowFlashFallback =
            typeof aiClientFactory !== 'function' &&
            GEMINI_MODEL !== 'gemini-2.5-flash' &&
            (classifiedGen.errorCode === 'MODEL_UNAVAILABLE' ||
              classifiedGen.errorCode === 'SERVICE_BUSY' ||
              classifiedGen.errorCode === 'NETWORK_ERROR');
          if (!allowFlashFallback) throw genErr;
          const fallbackResp = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents,
            config: { systemInstruction }
          });
          return String(fallbackResp?.text || '').trim();
        }
      }
      return '';
    };

    let replyText = '';
    let lastClassifiedError = null;
    const retryDelaysMs = typeof aiClientFactory === 'function' ? [250] : [];
    for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
      try {
        replyText = await callModelOnce();
        lastClassifiedError = null;
        break;
      } catch (err) {
        lastClassifiedError = classifyGeminiError(err);
        if (!lastClassifiedError.retryable || attempt >= retryDelaysMs.length) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
      }
    }

    if (lastClassifiedError) {
      return {
        ok: false,
        httpStatus: lastClassifiedError.httpStatus,
        configured: true,
        errorCode: lastClassifiedError.errorCode,
        upstreamStatus: lastClassifiedError.upstreamStatus || null,
        retryAfterSeconds: lastClassifiedError.retryAfterSeconds || null,
        quotaReason: lastClassifiedError.quotaReason || null,
        quotaMetrics: Array.isArray(lastClassifiedError.quotaMetrics) ? lastClassifiedError.quotaMetrics : [],
        quotaIds: Array.isArray(lastClassifiedError.quotaIds) ? lastClassifiedError.quotaIds : [],
        message: lastClassifiedError.message
      };
    }

    if (!replyText) {
      return {
        ok: false,
        httpStatus: 502,
        configured: true,
        errorCode: 'EMPTY_RESPONSE',
        message: 'Empty response received from the AI service.'
      };
    }

    return { ok: true, replyText };
  }

  // Optional guest multi-turn endpoint (does not persist history; signed-in farmers use /api/chat/conversations)
  app.post('/api/chat/ask', express.json({ limit: '32kb' }), async (req, res) => {
    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const reqLang = ['en', 'kn', 'hi'].includes(req.body?.language) ? req.body.language : 'en';
    const effectiveLang = /[\u0C80-\u0CFF]/.test(rawMessage)
      ? 'kn'
      : /[\u0900-\u097F]/.test(rawMessage)
      ? 'hi'
      : reqLang;
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!rawMessage || rawMessage.length > 2000) {
      return res.status(400).json({ ok: false, message: 'Enter a question between 1 and 2000 characters.' });
    }

    const result = await requestGeminiReply({
      rawMessage,
      reqLang: effectiveLang,
      context,
      farmer: req.farmer || null,
      history
    });

    if (!result.ok) {
      const kbResult = searchFarmingKnowledge({
        message: rawMessage,
        language: effectiveLang,
        context
      });
      if (kbResult.matched) {
        const ts = utcNowIso();
        return res.status(200).json({
          ok: true,
          fallbackUsed: true,
          fallbackReason: result.errorCode,
          userMessage: { role: 'user', content: rawMessage, language: effectiveLang, createdAt: ts },
          assistantMessage: {
            role: 'assistant',
            content: kbResult.replyText,
            language: effectiveLang,
            source: kbResult.source,
            sourceLabel: kbResult.sourceLabel,
            topicId: kbResult.topicId,
            createdAt: ts
          }
        });
      }

      if (result.retryAfterSeconds) {
        res.set('Retry-After', String(result.retryAfterSeconds));
      }
      return res.status(result.httpStatus).json({
        ok: false,
        configured: result.configured,
        offlineFallbackAttempted: true,
        offlineMatched: false,
        errorCode: result.errorCode,
        upstreamStatus: result.upstreamStatus || null,
        retryAfterSeconds: result.retryAfterSeconds || null,
        quotaReason: result.quotaReason || null,
        quotaMetrics: result.quotaMetrics || [],
        quotaIds: result.quotaIds || [],
        message: formatOfflineUnavailableReply(effectiveLang, rawMessage)
      });
    }

    const ts = utcNowIso();
    return res.status(200).json({
      ok: true,
      fallbackUsed: false,
      userMessage: { role: 'user', content: rawMessage, language: effectiveLang, createdAt: ts },
      assistantMessage: { role: 'assistant', content: result.replyText, language: effectiveLang, source: GEMINI_MODEL, createdAt: ts }
    });
  });

  app.post('/api/chat/conversations/:id/messages', requireFarmer, express.json({ limit: '32kb' }), async (req, res) => {
    const conv = farmerDb.getConversationWithMessages(req.farmer.id, req.params.id);
    if (!conv) {
      return res.status(404).json({ ok: false, message: 'Conversation not found.' });
    }

    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const reqLang = ['en', 'kn', 'hi'].includes(req.body?.language) ? req.body.language : 'en';
    const effectiveLang = /[\u0C80-\u0CFF]/.test(rawMessage)
      ? 'kn'
      : /[\u0900-\u097F]/.test(rawMessage)
      ? 'hi'
      : reqLang;
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};

    if (!rawMessage || rawMessage.length > 2000) {
      return res.status(400).json({ ok: false, message: 'Enter a question between 1 and 2000 characters.' });
    }

    const result = await requestGeminiReply({
      rawMessage,
      reqLang: effectiveLang,
      context,
      farmer: req.farmer,
      history: conv.messages
    });

    let assistantContent = '';
    let replySource = GEMINI_MODEL;
    let sourceLabel = null;
    let topicId = null;
    let fallbackUsed = false;
    let fallbackReason = null;

    if (result.ok) {
      assistantContent = result.replyText;
    } else {
      const kbResult = searchFarmingKnowledge({
        message: rawMessage,
        language: effectiveLang,
        context: {
          ...context,
          locationLabel:
            context.locationLabel ||
            [req.farmer.village, req.farmer.taluk, req.farmer.district].filter(Boolean).join(', ')
        }
      });
      if (!kbResult.matched) {
        if (result.retryAfterSeconds) {
          res.set('Retry-After', String(result.retryAfterSeconds));
        }
        return res.status(result.httpStatus).json({
          ok: false,
          configured: result.configured,
          offlineFallbackAttempted: true,
          offlineMatched: false,
          errorCode: result.errorCode,
          upstreamStatus: result.upstreamStatus || null,
          retryAfterSeconds: result.retryAfterSeconds || null,
          quotaReason: result.quotaReason || null,
          quotaMetrics: result.quotaMetrics || [],
          quotaIds: result.quotaIds || [],
          message: formatOfflineUnavailableReply(effectiveLang, rawMessage)
        });
      }
      assistantContent = kbResult.replyText;
      replySource = kbResult.source;
      sourceLabel = kbResult.sourceLabel;
      topicId = kbResult.topicId;
      fallbackUsed = true;
      fallbackReason = result.errorCode;
    }

    const nextTitle =
      conv.messages.length === 0
        ? rawMessage.replace(/\s+/g, ' ').slice(0, 56) + (rawMessage.length > 56 ? '…' : '')
        : '';

    const saved = farmerDb.appendConversationTurn(req.farmer.id, conv.id, {
      userContent: rawMessage,
      assistantContent,
      language: reqLang,
      source: replySource,
      nextTitle
    });

    const updatedConv = farmerDb.getConversationWithMessages(req.farmer.id, conv.id);
    return res.status(201).json({
      ok: true,
      fallbackUsed,
      fallbackReason,
      sourceLabel,
      topicId,
      conversation: updatedConv,
      userMessage: saved.userMessage,
      assistantMessage: {
        ...saved.assistantMessage,
        ...(sourceLabel ? { sourceLabel } : {}),
        ...(topicId ? { topicId } : {})
      }
    });
  });

  // Location Hierarchy, Reverse Geocoding & Village Search Routes
  app.get('/api/locations/hierarchy', (req, res) => {
    const locFile = path.join(PROJECT_ROOT, 'data', 'locations.json');
    if (!fs.existsSync(locFile)) {
      return res.status(404).json({ ok: false, message: 'Location directory not found.' });
    }
    try {
      const payload = JSON.parse(fs.readFileSync(locFile, 'utf-8'));
      return res.json({ ok: true, ...payload });
    } catch {
      return res.status(500).json({ ok: false, message: 'Invalid locations directory.' });
    }
  });

  app.get('/api/locations/reverse', async (req, res) => {
    const lat = Number.parseFloat(String(req.query.lat ?? ''));
    const lon = Number.parseFloat(String(req.query.lon ?? ''));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ ok: false, message: 'Valid lat and lon coordinates are required.' });
    }

    const roundedLat = Number(lat.toFixed(4));
    const roundedLon = Number(lon.toFixed(4));
    const cacheKey = `${roundedLat.toFixed(4)},${roundedLon.toFixed(4)}`;
    const nowMs = Date.now();
    const cached = reverseGeoCache.get(cacheKey);
    if (cached && nowMs - cached.storedAt < 30 * 60 * 1000) {
      return res.json({
        ok: true,
        cached: true,
        location: {
          lat,
          lon,
          ...cached.location
        }
      });
    }

    try {
      let lookupPromise = inFlightReverseGeo.get(cacheKey);
      if (!lookupPromise) {
        lookupPromise = (async () => {
          if (fetchImpl === globalThis.fetch && lastNominatimCallMs > 0) {
            const elapsed = Date.now() - lastNominatimCallMs;
            if (elapsed < 1050) {
              await new Promise((r) => setTimeout(r, 1050 - elapsed));
            }
          }
          lastNominatimCallMs = Date.now();

          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
            roundedLat.toFixed(4)
          )}&lon=${encodeURIComponent(roundedLon.toFixed(4))}&zoom=14&addressdetails=1`;
          const resp = await fetchImpl(url, {
            headers: {
              Accept: 'application/json',
              'Accept-Language': 'en',
              'User-Agent': 'AgroGuide-FarmerPlatform/1.0 (+https://agroguide.app)'
            },
            signal: AbortSignal.timeout(config.requestTimeoutMs)
          });
          if (!resp.ok) {
            return {
              status: resp.status === 429 ? 429 : 502,
              ok: false,
              message:
                resp.status === 429
                  ? 'Location lookup service is busy right now. Please try again in a moment.'
                  : 'Could not look up district and village name from coordinates.'
            };
          }

          const data = await resp.json();
          const addr = (data && data.address) || {};
          const parsed = extractNominatimAddress(addr, data?.display_name || '');

          if (!parsed.state && !parsed.district && !parsed.taluk && !parsed.village) {
            return {
              status: 502,
              ok: false,
              message: 'Reverse geocoding returned incomplete address details for these coordinates.'
            };
          }

          if (reverseGeoCache.size >= 250) {
            const oldestKey = reverseGeoCache.keys().next().value;
            if (oldestKey) reverseGeoCache.delete(oldestKey);
          }
          reverseGeoCache.set(cacheKey, {
            storedAt: Date.now(),
            location: parsed
          });

          return {
            status: 200,
            ok: true,
            location: parsed
          };
        })().finally(() => {
          inFlightReverseGeo.delete(cacheKey);
        });
        inFlightReverseGeo.set(cacheKey, lookupPromise);
      }

      const result = await lookupPromise;
      if (!result.ok) {
        return res.status(result.status || 502).json({
          ok: false,
          message: result.message
        });
      }

      return res.json({
        ok: true,
        cached: false,
        location: {
          lat,
          lon,
          ...result.location
        }
      });
    } catch {
      return res.status(503).json({
        ok: false,
        message: 'Reverse geocoding service could not be reached right now.'
      });
    }
  });

  app.get('/api/locations/search', async (req, res) => {
    const rawQuery = String(req.query.q || '').trim();
    if (rawQuery.length < 2 || rawQuery.length > 80) {
      return res.status(400).json({ ok: false, message: 'Enter at least 2 characters to search.' });
    }
    const primaryTerm = rawQuery.split(',')[0].trim() || rawQuery;
    const hintDistrict = String(req.query.district || '').trim().toLowerCase();
    const hintState = String(req.query.state || '').trim().toLowerCase();

    try {
      const params = new URLSearchParams({
        name: primaryTerm,
        count: '10',
        countryCode: 'IN',
        language: 'en'
      });
      const resp = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
        signal: AbortSignal.timeout(config.requestTimeoutMs)
      });
      if (!resp.ok) {
        return res.status(502).json({ ok: false, message: 'Location search failed upstream.' });
      }
      const data = await resp.json();
      let results = (data.results || []).map((r) => ({
        name: r.name,
        admin1: r.admin1 || '',
        admin2: r.admin2 || '',
        lat: r.latitude,
        lon: r.longitude
      }));

      if (hintState || hintDistrict) {
        results = results.sort((a, b) => {
          const scoreItem = (it) => {
            let s = 0;
            if (hintDistrict && String(it.admin2 || '').toLowerCase().includes(hintDistrict)) s += 4;
            if (hintState && String(it.admin1 || '').toLowerCase().includes(hintState)) s += 2;
            if (String(it.name || '').toLowerCase() === primaryTerm.toLowerCase()) s += 1;
            return s;
          };
          return scoreItem(b) - scoreItem(a);
        });
      }

      return res.json({ ok: true, results: results.slice(0, 6) });
    } catch {
      return res.status(503).json({ ok: false, message: 'Location search service unreachable.' });
    }
  });

  app.get('/api/admin/status', (req, res) => {
    const claimed = readClaimedAdminAuth(config.adminAuthPath);
    const hasEnvPasscode = Boolean(config.adminPasscode);
    const configured = hasEnvPasscode || Boolean(claimed);
    const authenticated = verifyAdminToken(req.headers.authorization, config.sessionSecret);
    res.json({
      ok: true,
      configured,
      setup_required: !configured,
      auth_source: hasEnvPasscode ? 'env' : claimed ? 'claimed_local' : 'unclaimed',
      authenticated,
      storage: storedStore.summary()
    });
  });

  app.post('/api/admin/setup', express.json({ limit: '16kb' }), (req, res) => {
    if (config.adminPasscode) {
      return res.status(409).json({
        ok: false,
        message: 'ADMIN_PASSCODE is already configured in server environment variables.'
      });
    }
    if (readClaimedAdminAuth(config.adminAuthPath)) {
      return res.status(409).json({
        ok: false,
        message: 'Admin passcode has already been claimed on this server. Please sign in.'
      });
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 128) {
      return res.status(400).json({
        ok: false,
        message: 'Passcode must be between 6 and 128 characters.'
      });
    }

    writeClaimedAdminAuth(config.adminAuthPath, passcode);
    const token = issueAdminToken(config.sessionSecret);
    return res.status(201).json({
      ok: true,
      token,
      expires_in: 7200,
      message: 'Admin passcode set for this instance.'
    });
  });

  app.post('/api/admin/login', express.json({ limit: '16kb' }), (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      return res.status(400).json({ ok: false, message: 'Passcode is required.' });
    }

    let valid = false;
    if (config.adminPasscode) {
      valid = constantTimeEquals(passcode, config.adminPasscode);
    } else {
      const claimed = readClaimedAdminAuth(config.adminAuthPath);
      if (!claimed) {
        return res.status(400).json({
          ok: false,
          setup_required: true,
          message: 'No admin passcode configured yet. Complete first-run admin setup first.'
        });
      }
      valid = verifyClaimedPasscode(claimed, passcode);
    }

    if (!valid) {
      return res.status(401).json({ ok: false, message: 'Invalid admin passcode.' });
    }

    const token = issueAdminToken(config.sessionSecret);
    return res.json({
      ok: true,
      token,
      expires_in: 7200
    });
  });

  app.post('/api/admin/mandi/upload', requireAdmin, express.json({ limit: '2mb' }), (req, res) => {
    const csvText = typeof req.body?.csv === 'string' ? req.body.csv : '';
    const sourceKey = typeof req.body?.source_type === 'string' ? req.body.source_type : 'agmarknet_csv';
    if (!csvText.trim()) {
      return res.status(400).json({ ok: false, message: 'CSV file content is empty.' });
    }

    const parsed = parseAgmarknetCsv(csvText, {
      sourceLabel: sourceKey,
      uploadedAt: utcNowIso()
    });
    if (!parsed.ok) {
      return res.status(400).json(parsed);
    }

    const uploadMeta = {
      upload_id: crypto.randomBytes(6).toString('hex'),
      source: parsed.source,
      uploaded_at: parsed.uploaded_at,
      accepted_count: parsed.accepted_count,
      rejected_count: parsed.rejected_count,
      duplicate_count: parsed.duplicate_count || 0,
      skipped_incompatible_units: parsed.skipped_incompatible_units,
      latest_reporting_date: parsed.latest_reporting_date
    };

    storedStore.upsertRecords(parsed.records, uploadMeta);
    return res.status(201).json({
      ok: true,
      ...uploadMeta,
      reporting_dates: parsed.reporting_dates,
      sample_errors: parsed.sample_errors,
      storage: storedStore.summary()
    });
  });

  app.post('/api/admin/mandi/clear', requireAdmin, express.json({ limit: '8kb' }), (req, res) => {
    storedStore.clear();
    return res.json({
      ok: true,
      message: 'Stored official mandi records cleared.',
      storage: storedStore.summary()
    });
  });

  app.get('/api/markets/data-gov-in/status', async (req, res) => {
    const [state, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) return res.status(400).json({ ok: false, message: errState });
    const [district, errDistrict] = validateOptionalText(req.query.district, 'district');
    if (errDistrict) return res.status(400).json({ ok: false, message: errDistrict });
    const [commodity, errCommodity] = validateOptionalText(req.query.commodity, 'commodity');
    if (errCommodity) return res.status(400).json({ ok: false, message: errCommodity });

    const probeAll = await probeAllDataGovKeySlots({
      state: state || '',
      district: district || '',
      commodity: commodity || '',
      limit: 1
    });
    return res.status(200).json({
      ok: probeAll.ok,
      checked_at: utcNowIso(),
      active_slot: probeAll.active_slot,
      key_slots: probeAll.key_slots,
      env_vars_present: {
        DATA_GOV_API_KEY: Boolean(process.env.DATA_GOV_API_KEY && String(process.env.DATA_GOV_API_KEY).trim()),
        DATA_GOV_API_KEY_2: Boolean(process.env.DATA_GOV_API_KEY_2 && String(process.env.DATA_GOV_API_KEY_2).trim()),
        DATA_GOV_API_KEY_3: Boolean(process.env.DATA_GOV_API_KEY_3 && String(process.env.DATA_GOV_API_KEY_3).trim()),
        DATA_GOV_API_KEY_4: Boolean(process.env.DATA_GOV_API_KEY_4 && String(process.env.DATA_GOV_API_KEY_4).trim()),
        DATA_GOV_IN_API_KEY: Boolean(process.env.DATA_GOV_IN_API_KEY && String(process.env.DATA_GOV_IN_API_KEY).trim())
      },
      ...probeAll.detail
    });
  });

  app.get('/api/markets/prices', async (req, res) => {
    const [state, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errState });
    const [district, errDistrict] = validateOptionalText(req.query.district, 'district');
    if (errDistrict) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDistrict });
    const [market, errMarket] = validateOptionalText(req.query.market, 'market');
    if (errMarket) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errMarket });
    let [commodity, errCommodity] = validateOptionalText(req.query.commodity, 'commodity');
    if (errCommodity) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errCommodity });
    const [dateFrom, errDateFrom] = validateOptionalDate(req.query.date_from, 'date_from');
    if (errDateFrom) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDateFrom });
    const [dateTo, errDateTo] = validateOptionalDate(req.query.date_to, 'date_to');
    if (errDateTo) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDateTo });

    const rawLimit = req.query.limit !== undefined ? String(req.query.limit) : '50';
    const limit = Number.parseInt(rawLimit, 10);
    if (!/^\d+$/.test(rawLimit) || !Number.isFinite(limit) || limit < 1 || limit > 200) {
      return res.status(400).json({
        ok: false,
        data_status: 'unavailable',
        message: "Invalid 'limit'; must be 1..200."
      });
    }

    const known = loadSupportedCommodities();
    const knownNames = new Map();
    const knownIds = new Map();
    for (const c of known) {
      if (c.name) knownNames.set(c.name.toLowerCase(), c.name);
      if (c.id) knownIds.set(String(c.id).toLowerCase(), c.name);
    }

    if (commodity) {
      const low = commodity.toLowerCase();
      if (knownIds.has(low)) {
        commodity = knownIds.get(low);
      } else if (knownNames.has(low)) {
        commodity = knownNames.get(low);
      } else if (req.query.strict_commodity === 'true') {
        return res.status(404).json({
          ok: false,
          data_status: 'unavailable',
          message: `Unsupported commodity '${commodity}'.`,
          records: []
        });
      }
    }

    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const result = await fetchDailyPrices({
      state,
      district,
      market,
      commodity,
      dateFrom,
      dateTo,
      limit,
      forceRefresh
    });
    const statusCode = result.data_status !== 'unavailable' || result.ok ? 200 : 503;
    return res.status(statusCode).json(result);
  });

  app.get('/api/markets/prices/history', async (req, res) => {
    const [commodity, errCommodity] = validateOptionalText(req.query.commodity, 'commodity');
    if (errCommodity) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errCommodity });
    if (!commodity) {
      return res.status(400).json({
        ok: false,
        data_status: 'unavailable',
        message: "Query parameter 'commodity' is required."
      });
    }

    const [state, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errState });
    const [district, errDistrict] = validateOptionalText(req.query.district, 'district');
    if (errDistrict) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDistrict });
    const [market, errMarket] = validateOptionalText(req.query.market, 'market');
    if (errMarket) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errMarket });
    const [dateFrom, errDateFrom] = validateOptionalDate(req.query.date_from, 'date_from');
    if (errDateFrom) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDateFrom });
    const [dateTo, errDateTo] = validateOptionalDate(req.query.date_to, 'date_to');
    if (errDateTo) return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDateTo });
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

    // 1. Prefer user-uploaded official CSV history when not explicitly forcing refresh
    const storedHistory = storedStore.query({
      commodity,
      state,
      district,
      market,
      dateFrom,
      dateTo,
      limit: 5000
    });
    const hasUploadedHistory = storedHistory.some((r) => r.is_uploaded);
    if (hasUploadedHistory && !forceRefresh) {
      return res.status(200).json(
        buildStoredFallbackResponse({
          records: storedHistory,
          fallbackReason: 'Using verified uploaded official AGMARKNET records.',
          diagnostics: { stored_official_records: `matched_${storedHistory.length}` },
          mode: 'history'
        })
      );
    }

    // 2. CEDA Agri Market Data API history (uses 7-day cache unless ?refresh=1)
    let cedaFailureMessage = '';
    let cedaFailureCode = '';
    let cedaRetryAfterSeconds = null;
    if (config.cedaApiKey) {
      const cedaRes = await fetchOptionalCedaPrices({
        commodity,
        state,
        district,
        market,
        dateFrom,
        dateTo,
        limit: 500,
        mode: 'historical',
        forceRefresh
      });
      if (cedaRes.ok && cedaRes.records.length > 0) {
        return res.status(200).json(cedaRes);
      }
      cedaFailureMessage = cedaRes.message || '';
      cedaFailureCode = cedaRes.error_code || '';
      cedaRetryAfterSeconds = cedaRes.retry_after_seconds || null;
    }

    if (storedHistory.length > 0) {
      return res.status(200).json(
        buildStoredFallbackResponse({
          records: storedHistory,
          fallbackReason: cedaFailureMessage || 'Using verified stored official AGMARKNET records.',
          diagnostics: { stored_official_records: `matched_${storedHistory.length}` },
          mode: 'history'
        })
      );
    }

    if (cedaRetryAfterSeconds) {
      res.setHeader('Retry-After', String(cedaRetryAfterSeconds));
    }
    return res.status(503).json({
      ok: false,
      data_status: 'unavailable',
      is_delayed: false,
      error_code: cedaFailureCode || undefined,
      retry_after_seconds: cedaRetryAfterSeconds || undefined,
      source: 'Official AGMARKNET / CEDA Historical Records',
      source_url: CEDA_PORTAL_URL,
      reporting_date: null,
      retrieved_at: utcNowIso(),
      unit: 'INR/quintal',
      count: 0,
      records: [],
      message:
        cedaFailureMessage ||
        'Verified historical mandi records are not available for this crop and filter yet.'
    });
  });

  app.get('/api/markets/ceda/status', async (req, res) => {
    if (!config.cedaApiKey) {
      return res.status(503).json({
        ok: false,
        configured: false,
        data_status: 'unavailable',
        source: CEDA_SOURCE,
        source_url: CEDA_PORTAL_URL,
        message: 'CEDA_API_KEY is not configured in server environment variables.'
      });
    }

    const forceLiveCheck =
      req.query.refresh === '1' ||
      req.query.refresh === 'true' ||
      lastCedaAuthCheck.checkedAtMs === 0 ||
      lastCedaAuthCheck.ok === false;

    const commRes = await fetchCedaCommodities({ forceRefresh: forceLiveCheck });
    if (!commRes.ok) {
      return res.status(commRes.http_status === 401 || commRes.http_status === 403 ? 502 : 503).json({
        ok: false,
        configured: true,
        authenticated: false,
        data_status: 'unavailable',
        error_code: commRes.error_code || 'ceda_unavailable',
        upstream_status: commRes.http_status || null,
        source: CEDA_SOURCE,
        source_url: CEDA_PORTAL_URL,
        message: commRes.message
      });
    }
    const geoRes = await fetchCedaGeographies({ forceRefresh: req.query.refresh === '1' || req.query.refresh === 'true' });
    if (!geoRes.ok) {
      return res.status(geoRes.http_status === 401 || geoRes.http_status === 403 ? 502 : 503).json({
        ok: false,
        configured: true,
        authenticated: geoRes.http_status === 401 || geoRes.http_status === 403 ? false : true,
        data_status: 'unavailable',
        error_code: geoRes.error_code || 'ceda_unavailable',
        upstream_status: geoRes.http_status || null,
        source: CEDA_SOURCE,
        source_url: CEDA_PORTAL_URL,
        message: geoRes.message
      });
    }

    return res.json({
      ok: true,
      configured: true,
      authenticated: lastCedaAuthCheck.ok !== false,
      data_status: 'verified',
      source: CEDA_SOURCE,
      source_url: CEDA_PORTAL_URL,
      commodity_count: commRes.commodities.length,
      state_count: geoRes.geographies.length,
      retrieved_at: utcNowIso()
    });
  });

  app.get('/api/markets/ceda/commodities', async (req, res) => {
    const commRes = await fetchCedaCommodities();
    if (!commRes.ok) {
      if (commRes.retry_after_seconds) {
        res.setHeader('Retry-After', String(commRes.retry_after_seconds));
      }
      return res.status(commRes.http_status === 401 || commRes.http_status === 403 ? 502 : 503).json(commRes);
    }
    return res.json({
      ok: true,
      data_status: commRes.data_status,
      source: CEDA_SOURCE,
      source_url: CEDA_PORTAL_URL,
      retrieved_at: commRes.retrieved_at,
      commodities: commRes.commodities
    });
  });

  app.get('/api/markets/ceda/geographies', async (req, res) => {
    const [stateFilter, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) {
      return res.status(400).json({ ok: false, data_status: 'unavailable', message: errState });
    }
    const geoRes = await fetchCedaGeographies();
    if (!geoRes.ok) {
      if (geoRes.retry_after_seconds) {
        res.setHeader('Retry-After', String(geoRes.retry_after_seconds));
      }
      return res.status(geoRes.http_status === 401 || geoRes.http_status === 403 ? 502 : 503).json(geoRes);
    }

    let list = [...geoRes.geographies].sort((a, b) => {
      const an = String(a.state_name || '').toLowerCase();
      const bn = String(b.state_name || '').toLowerCase();
      if (an === 'karnataka') return -1;
      if (bn === 'karnataka') return 1;
      return an.localeCompare(bn);
    });
    if (stateFilter) {
      const low = stateFilter.toLowerCase();
      list = list.filter((s) => String(s.state_name || '').toLowerCase().includes(low));
    }

    return res.json({
      ok: true,
      data_status: geoRes.data_status,
      source: CEDA_SOURCE,
      source_url: CEDA_PORTAL_URL,
      retrieved_at: geoRes.retrieved_at,
      geographies: list
    });
  });

  app.get('/api/markets/ceda/markets', async (req, res) => {
    const [commodity, errComm] = validateOptionalText(req.query.commodity, 'commodity');
    if (errComm) return res.status(400).json({ ok: false, message: errComm });
    const [state, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) return res.status(400).json({ ok: false, message: errState });
    const [district, errDist] = validateOptionalText(req.query.district, 'district');
    if (errDist) return res.status(400).json({ ok: false, message: errDist });

    if (!commodity || !district) {
      return res.status(400).json({
        ok: false,
        message: "Query parameters 'commodity' and 'district' are required."
      });
    }

    const commResp = await fetchCedaCommodities();
    if (!commResp.ok) return res.status(503).json(commResp);
    const geoResp = await fetchCedaGeographies();
    if (!geoResp.ok) return res.status(503).json(geoResp);

    const matchedCommodity = resolveCedaCommodity(commResp.commodities, commodity);
    const geo = resolveCedaGeography(geoResp.geographies, state || 'Karnataka', district);
    if (!matchedCommodity || !geo.stateId || !geo.districtObj) {
      return res.status(404).json({
        ok: false,
        message: 'Could not map commodity, state, and district to CEDA IDs.',
        markets: []
      });
    }

    const mRes = await fetchCedaMarkets({
      commodityId: matchedCommodity.id,
      stateId: geo.stateId,
      districtId: Number(geo.districtObj.district_id)
    });
    if (!mRes.ok) {
      return res.status(503).json({
        ok: false,
        source: CEDA_SOURCE,
        message: mRes.message || 'CEDA markets lookup failed.',
        markets: []
      });
    }
    return res.json({
      ok: true,
      source: CEDA_SOURCE,
      commodity: matchedCommodity,
      state: { state_id: geo.stateId, state_name: geo.stateName },
      district: geo.districtObj,
      markets: mRes.markets
    });
  });

  app.get('/api/markets/commodities', async (req, res) => {
    const localCommodities = loadSupportedCommodities();
    return res.json({
      ok: true,
      data_status: 'sample',
      source: 'data/crops.json (Local starter crop list)',
      retrieved_at: utcNowIso(),
      local_crops: localCommodities
    });
  });

  app.get('/api/markets/locations', (req, res) => {
    const [stateFilter, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) {
      return res.status(400).json({ ok: false, data_status: 'unavailable', message: errState });
    }

    let matched = KNOWN_LOCATIONS;
    if (stateFilter) {
      matched = {};
      for (const [k, v] of Object.entries(KNOWN_LOCATIONS)) {
        if (k.toLowerCase() === stateFilter.toLowerCase()) matched[k] = v;
      }
    }

    return res.json({
      ok: true,
      data_status: 'verified',
      source: 'AgroGuide State & District APMC Directory (Karnataka priority)',
      retrieved_at: utcNowIso(),
      states: matched
    });
  });

  app.get('/api/markets/apmc', async (req, res) => {
    const [stateFilter, errState] = validateOptionalText(req.query.state, 'state');
    if (errState) {
      return res.status(400).json({ ok: false, data_status: 'unavailable', message: errState });
    }
    const [district, errDistrict] = validateOptionalText(req.query.district, 'district');
    if (errDistrict) {
      return res.status(400).json({ ok: false, data_status: 'unavailable', message: errDistrict });
    }
    const [commodity, errCommodity] = validateOptionalText(req.query.commodity, 'commodity');
    if (errCommodity) {
      return res.status(400).json({ ok: false, data_status: 'unavailable', message: errCommodity });
    }
    const actualOnly = req.query.actual_only === '1' || req.query.actual_only === 'true';
    const isAllStates = !stateFilter || /^all(?:\s+india|\s+states)?$/i.test(stateFilter.trim());
    const effectiveState = isAllStates ? '' : stateFilter.trim();

    const actualMarkets = new Set();
    let activeSource = '';
    let activeStatus = 'unavailable';
    let discoverySucceeded = false;
    let discoveryFailed = false;

    const locLabel = [district, effectiveState].filter(Boolean).join(', ') || 'the selected query';

    // 1. Primary (actual_only): discover actual markets from existing data.gov.in API across ALL commodities for this state/district
    if (actualOnly && (district || effectiveState) && getConfiguredDataGovKeySlots().length > 0) {
      const distRes = await fetchDailyPrices({
        state: effectiveState || 'Karnataka',
        district: district || '',
        commodity: '',
        limit: 100,
        forceRefresh: false
      });
      if (distRes && distRes.ok && Array.isArray(distRes.records)) {
        discoverySucceeded = true;
        const filtered = filterMarketRecordsByQuery(distRes.records, {
          state: effectiveState,
          district
        });
        for (const r of filtered) {
          if (r && r.market) actualMarkets.add(String(r.market).trim());
        }
        if (actualMarkets.size > 0) {
          activeSource = distRes.source || AGMARKNET_SOURCE;
          activeStatus = distRes.data_status || 'live';
        }
      } else {
        discoveryFailed = true;
      }
    }

    // 2. Stored verified APMC records strictly matching (state, district) across ALL commodities
    for (const r of storedStore.query({ state: effectiveState, district, commodity: '', limit: 200 })) {
      if (r && r.market) actualMarkets.add(String(r.market).trim());
    }
    if (actualMarkets.size > 0 && !activeSource) {
      activeSource = 'Verified Stored Official AGMARKNET Records';
      activeStatus = 'stored';
    }

    // 3. Optional CEDA fallback (CEDA /agmarknet/markets requires a commodity_id):
    //    never short-circuits or restricts all-commodity discovery above.
    if (actualMarkets.size === 0 && config.cedaApiKey && district && commodity && effectiveState) {
      try {
        const commResp = await fetchCedaCommodities();
        const geoResp = await fetchCedaGeographies();
        if (commResp.ok && geoResp.ok) {
          const matchedCommodity = resolveCedaCommodity(commResp.commodities, commodity);
          const geo = resolveCedaGeography(geoResp.geographies, effectiveState, district);
          if (matchedCommodity && geo.stateId && geo.districtObj) {
            const cedaMkts = await fetchCedaMarkets({
              commodityId: matchedCommodity.id,
              stateId: geo.stateId,
              districtId: Number(geo.districtObj.district_id)
            });
            if (cedaMkts.ok && Array.isArray(cedaMkts.markets)) {
              discoverySucceeded = true;
              for (const m of cedaMkts.markets) {
                const name = sanitizeSafeField(m && (m.market_name || m.market || m.name));
                if (name) actualMarkets.add(name);
              }
              if (actualMarkets.size > 0) {
                activeSource = CEDA_SOURCE;
                activeStatus = 'live';
              }
            } else if (!discoverySucceeded) {
              discoveryFailed = true;
            }
          }
        } else if (!discoverySucceeded) {
          discoveryFailed = true;
        }
      } catch {
        if (!discoverySucceeded) {
          discoveryFailed = true;
        }
      }
    }

    if (actualOnly) {
      let sortedMarkets = Array.from(actualMarkets).sort((a, b) => a.localeCompare(b));
      let usedReferenceDirectory = false;

      // 4. Verified built-in APMC directory strictly scoped to the selected state & district (never another district)
      //    only when live API and stored records returned no markets for this district.
      if (sortedMarkets.length === 0 && district) {
        const refStateEntries = effectiveState
          ? Object.entries(APMC_REFERENCE_BY_STATE).filter(
              ([s]) => s.toLowerCase() === effectiveState.toLowerCase()
            )
          : Object.entries(APMC_REFERENCE_BY_STATE);
        const districtAliases = getDistrictAliasKeySet(district);
        const refMarkets = new Set();
        for (const [, distMap] of refStateEntries) {
          const entry = Object.entries(distMap).find(([d]) =>
            districtAliases.has(normalizeDistrictKey(d))
          );
          if (entry) {
            for (const m of entry[1]) {
              if (m) refMarkets.add(String(m).trim());
            }
          }
        }
        if (refMarkets.size > 0) {
          sortedMarkets = Array.from(refMarkets).sort((a, b) => a.localeCompare(b));
          usedReferenceDirectory = true;
          activeStatus = 'reference';
          activeSource =
            refStateEntries.length === 1
              ? `${refStateEntries[0][0]} APMC Market Directory`
              : 'AgroGuide APMC Market Directory';
        }
      }

      if (sortedMarkets.length > 0) {
        return res.json({
          ok: true,
          data_status: activeStatus,
          discovery_failed: false,
          live_api_unavailable: usedReferenceDirectory && discoveryFailed,
          source: activeSource || 'AgroGuide APMC Market Discovery',
          retrieved_at: utcNowIso(),
          state: effectiveState || 'All States',
          district: district || (effectiveState ? `All ${effectiveState}` : 'All Districts'),
          markets: sortedMarkets,
          message:
            usedReferenceDirectory && discoveryFailed
              ? `Showing ${activeSource} for ${locLabel} (live market feed temporarily unavailable).`
              : ''
        });
      }
      if (discoverySucceeded && !discoveryFailed) {
        return res.json({
          ok: true,
          data_status: 'empty',
          discovery_failed: false,
          source: activeSource || 'AgroGuide APMC Market Discovery',
          retrieved_at: utcNowIso(),
          state: effectiveState || 'All States',
          district: district || (effectiveState ? `All ${effectiveState}` : 'All Districts'),
          markets: [],
          message: `No verified APMC market data is available for ${locLabel} right now.`
        });
      }
      return res.status(503).json({
        ok: false,
        data_status: 'unavailable',
        discovery_failed: true,
        source: activeSource || 'AgroGuide APMC Market Discovery',
        retrieved_at: utcNowIso(),
        state: effectiveState || 'All States',
        district: district || (effectiveState ? `All ${effectiveState}` : 'All Districts'),
        markets: [],
        message: `Unable to load APMC markets for ${locLabel} right now due to a market service error. Please try again.`
      });
    }

    // Legacy compatibility (without actual_only=1): never mix another district's markets when district is specified
    const stateEntries = effectiveState
      ? Object.entries(APMC_REFERENCE_BY_STATE).filter(
          ([s]) => s.toLowerCase() === effectiveState.toLowerCase()
        )
      : Object.entries(APMC_REFERENCE_BY_STATE);

    if (district) {
      const districtAliases = getDistrictAliasKeySet(district);
      let matchedDistrictName = district;
      const districtMarkets = new Set(actualMarkets);
      for (const [, distMap] of stateEntries) {
        const entry = Object.entries(distMap).find(([d]) =>
          districtAliases.has(normalizeDistrictKey(d))
        );
        if (entry) {
          matchedDistrictName = entry[0];
          for (const m of entry[1]) districtMarkets.add(m);
        }
      }
      const list = Array.from(districtMarkets).sort((a, b) => a.localeCompare(b));
      return res.json({
        ok: true,
        data_status: list.length > 0 ? (actualMarkets.size > 0 ? activeStatus : 'reference') : 'unavailable',
        source:
          list.length > 0
            ? actualMarkets.size > 0
              ? activeSource
              : stateEntries.length === 1
              ? `${stateEntries[0][0]} APMC Market Directory`
              : 'AgroGuide APMC Market Directory'
            : 'AgroGuide APMC Market Directory',
        retrieved_at: utcNowIso(),
        state: stateEntries.length === 1 ? stateEntries[0][0] : effectiveState || 'All States',
        district: matchedDistrictName,
        markets: list
      });
    }

    const stateMarkets = new Set(actualMarkets);
    for (const [, distMap] of stateEntries) {
      for (const m of Object.values(distMap).flat()) {
        stateMarkets.add(m);
      }
    }
    const resolvedState = stateEntries.length === 1 ? stateEntries[0][0] : effectiveState || 'All States';
    return res.json({
      ok: true,
      data_status: actualMarkets.size > 0 ? activeStatus : 'reference',
      source:
        actualMarkets.size > 0
          ? activeSource
          : stateEntries.length === 1
          ? `${stateEntries[0][0]} APMC Market Directory`
          : 'AgroGuide APMC Market Directory',
      retrieved_at: utcNowIso(),
      state: resolvedState,
      district: `All ${resolvedState}`,
      markets: Array.from(stateMarkets).sort((a, b) => a.localeCompare(b))
    });
  });

  app.get('/api/markets/config', (req, res) => {
    const configFile = path.join(PROJECT_ROOT, 'data', 'market_config.json');
    if (!fs.existsSync(configFile)) {
      return res.status(404).json({
        ok: false,
        data_status: 'unavailable',
        message: 'Market config file not found.'
      });
    }
    try {
      const payload = JSON.parse(fs.readFileSync(configFile, 'utf-8'));
      return res.json({ ok: true, data_status: 'verified', config: payload });
    } catch {
      return res.status(500).json({
        ok: false,
        data_status: 'unavailable',
        message: 'Invalid market config JSON.'
      });
    }
  });

  const BLOCKED_ROOT_SEGMENTS = new Set([
    'server',
    'tests',
    'docs',
    'node_modules',
    'package.json',
    'package-lock.json',
    'bun.lock',
    'server.js',
    'db.js',
    'knowledge_base.js',
    'metadata.json'
  ]);

  const BLOCKED_DATA_FILES = new Set([
    'stored_mandi_prices.json',
    'agroguide.db',
    '.ceda_meta_cache.json',
    'farming_knowledge.json'
  ]);

  const SPA_PAGE_ROUTES = new Set([
    '',
    'find-crop',
    'crop-guide',
    'before-cultivation',
    'during-cultivation',
    'before-harvest',
    'after-harvest',
    'calendar',
    'location-weather',
    'market',
    'chatbot',
    'farm',
    'account'
  ]);

  app.get('/', (req, res) => {
    res.sendFile(path.join(PROJECT_ROOT, 'index.html'));
  });

  app.get('*', (req, res) => {
    const reqPath = req.path.replace(/^\/+|\/+$/g, '');
    if (!reqPath || SPA_PAGE_ROUTES.has(reqPath)) {
      if (reqPath && req.path.endsWith('/')) {
        const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
        return res.redirect(302, `/${reqPath}${qs}`);
      }
      return res.sendFile(path.join(PROJECT_ROOT, 'index.html'));
    }

    const segments = reqPath.split('/').filter(Boolean);
    const firstPart = segments[0] || '';
    if (
      firstPart.startsWith('.') ||
      segments.some((s) => s.startsWith('.') || s === '..') ||
      BLOCKED_ROOT_SEGMENTS.has(firstPart) ||
      (firstPart === 'data' && BLOCKED_DATA_FILES.has(segments[1]))
    ) {
      return res.status(404).json({ error: 'Not found' });
    }

    const resolved = path.resolve(PROJECT_ROOT, reqPath);
    if (!resolved.startsWith(PROJECT_ROOT + path.sep) && resolved !== PROJECT_ROOT) {
      return res.status(404).json({ error: 'Not found' });
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return res.status(404).json({ error: 'Not found' });
    }

    return res.sendFile(resolved);
  });

  return { app, config, marketCache, storedStore, farmerDb };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(__filename);
  }
}

if (isMainModule()) {
  const { app, config, farmerDb } = createApp();
  const server = app.listen(config.port, config.host, () => {
    console.log(`AgroGuide server listening on http://${config.host}:${config.port}`);
  });
  server.on('error', (err) => {
    console.error(`AgroGuide server failed to bind on ${config.host}:${config.port}:`, err?.message || err);
    process.exit(1);
  });
  const shutdown = () => {
    server.close(() => {
      try {
        farmerDb?.db?.close?.();
      } catch {
        // ignore close error on shutdown
      }
      process.exit(0);
    });
    server.closeAllConnections?.();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
