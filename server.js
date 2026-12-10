import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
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

export function buildConfig(overrides = {}) {
  const merged = {
    host: process.env.HOST || '0.0.0.0',
    port: Number.parseInt(process.env.PORT || '3000', 10) || 3000,
    dataGovInApiKey: process.env.DATA_GOV_IN_API_KEY || '',
    dataGovInResourceId:
      process.env.DATA_GOV_IN_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070',
    dataGovInBaseUrl: 'https://api.data.gov.in/resource',
    // CEDA is strictly optional; never required for AgroGuide to function
    cedaApiKey: process.env.CEDA_API_KEY || '',
    cedaBaseUrl: process.env.CEDA_BASE_URL || 'https://api.ceda.ashoka.edu.in/v1',
    adminPasscode: process.env.ADMIN_PASSCODE || '',
    geminiApiKey: process.env.GEMINI_API_KEY || process.env.AGROGUIDE || '',
    sessionSecret: process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET,
    storedPricesPath: path.join(PROJECT_ROOT, 'data', 'stored_mandi_prices.json'),
    adminAuthPath: path.join(PROJECT_ROOT, 'data', '.admin_auth.json'),
    cedaMetaCachePath: overrides.storedPricesPath
      ? path.join(path.dirname(overrides.storedPricesPath), '.ceda_meta_cache.json')
      : path.join(PROJECT_ROOT, 'data', '.ceda_meta_cache.json'),
    dbPath: overrides.storedPricesPath
      ? path.join(path.dirname(overrides.storedPricesPath), '.agroguide.db')
      : path.join(PROJECT_ROOT, 'data', '.agroguide.db'),
    requestTimeoutMs: Math.round(
      (Number.parseFloat(process.env.REQUEST_TIMEOUT_SECONDS || '8.0') || 8.0) * 1000
    ),
    dailyCacheTtlSeconds:
      Number.parseInt(process.env.DAILY_CACHE_TTL_SECONDS || '3600', 10) || 3600,
    historicalCacheTtlSeconds:
      Number.parseInt(process.env.HISTORICAL_CACHE_TTL_SECONDS || '604800', 10) || 604800,
    allowedOrigins: process.env.ALLOWED_ORIGINS || '*',
    resendApiKey: process.env.RESEND_API_KEY || '',
    otpFromEmail: process.env.OTP_FROM_EMAIL || '',
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587,
    smtpSecure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
    twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
    otpWebhookUrl: process.env.OTP_WEBHOOK_URL || '',
    otpWebhookSecret: process.env.OTP_WEBHOOK_SECRET || '',
    ...overrides
  };
  merged.dataGovInApiKey = String(merged.dataGovInApiKey || '').trim();
  merged.dataGovInResourceId = String(
    merged.dataGovInResourceId || '9ef84268-d588-465a-a308-a864a43d0070'
  ).trim();
  merged.cedaApiKey = String(merged.cedaApiKey || '')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .trim();
  merged.cedaBaseUrl = String(merged.cedaBaseUrl || 'https://api.ceda.ashoka.edu.in/v1')
    .trim()
    .replace(/\/+$/, '');
  merged.adminPasscode = String(merged.adminPasscode || '').trim();
  merged.geminiApiKey = String(merged.geminiApiKey || '').trim();
  merged.resendApiKey = String(merged.resendApiKey || '').trim();
  merged.otpFromEmail = String(merged.otpFromEmail || '').trim();
  merged.smtpHost = String(merged.smtpHost || '').trim();
  merged.smtpUser = String(merged.smtpUser || '').trim();
  merged.smtpPass = String(merged.smtpPass || '').trim();
  merged.twilioAccountSid = String(merged.twilioAccountSid || '').trim();
  merged.twilioAuthToken = String(merged.twilioAuthToken || '').trim();
  merged.twilioFromNumber = String(merged.twilioFromNumber || '').trim();
  merged.otpWebhookUrl = String(merged.otpWebhookUrl || '').trim();
  merged.otpWebhookSecret = String(merged.otpWebhookSecret || '').trim();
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
  rice: ['Rice', 'Paddy(Dhan)(Common)', 'Paddy(Dhan)(Basmati)', 'Paddy'],
  paddy: ['Paddy(Dhan)(Common)', 'Rice', 'Paddy'],
  wheat: ['Wheat', 'Wheat Atta'],
  maize: ['Maize'],
  cotton: ['Cotton'],
  sugarcane: ['Sugarcane'],
  groundnut: ['Groundnut', 'Groundnut (Split)', 'Groundnut pods (raw)'],
  ragi: ['Ragi (Finger Millet)', 'Ragi'],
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
  'bengaluru rural': ['Bengaluru Rural', 'Bangalore Rural', 'Bengaluru'],
  bengaluru: ['Bengaluru', 'Bangalore', 'Bengaluru Urban'],
  mysuru: ['Mysuru', 'Mysore'],
  belagavi: ['Belagavi', 'Belgaum'],
  kalaburagi: ['Kalaburagi', 'Gulbarga'],
  ballari: ['Ballari', 'Bellary'],
  shivamogga: ['Shivamogga', 'Shimoga'],
  tumakuru: ['Tumakuru', 'Tumkur'],
  chikkamagaluru: ['Chikkamagaluru', 'Chikmagalur', 'Chikkamagalur'],
  'dakshina kannada': ['Dakshina Kannada', 'Dakshin Kannad'],
  vijayapura: ['Vijayapura', 'Bijapur']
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
    min_price: parsePrice(min_price),
    max_price: parsePrice(max_price),
    modal_price: parsePrice(modal_price),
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

function commoditySearchCandidates(commodity) {
  if (!commodity) return [];
  const low = commodity.trim().toLowerCase();
  return Array.from(new Set([low, ...(COMMODITY_ALIASES[low] || []).map((x) => x.toLowerCase())]));
}

function districtSearchCandidates(district) {
  if (!district) return [];
  const low = district.trim().toLowerCase();
  return Array.from(new Set([low, ...(DISTRICT_ALIASES[low] || []).map((x) => x.toLowerCase())]));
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

    const commCands = commoditySearchCandidates(commodity);
    const distCands = districtSearchCandidates(district);
    const stateLow = stateFilter ? stateFilter.trim().toLowerCase() : '';
    const mktLow = market ? market.trim().toLowerCase() : '';

    const matched = [];
    for (const rec of data.records) {
      if (!rec || !rec.modal_price) continue;
      if (stateLow && !String(rec.state || '').toLowerCase().includes(stateLow)) continue;
      if (distCands.length > 0) {
        const rd = String(rec.district || '').toLowerCase();
        if (!distCands.some((dc) => rd === dc || rd.includes(dc))) continue;
      }
      if (mktLow && !String(rec.market || '').toLowerCase().includes(mktLow)) continue;
      if (commCands.length > 0) {
        const rc = String(rec.commodity || '').toLowerCase();
        if (!commCands.some((cc) => rc === cc || rc.includes(cc) || cc.includes(rc))) continue;
      }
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

function cedaUnavailable(reason, { httpStatus = null, errorCode = 'ceda_unavailable' } = {}) {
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
    message: reason
  };
}

async function sendSmtpEmail({ host, port = 587, secure = false, user = '', pass = '', from, to, subject, text, timeoutMs = 10000 }) {
  const safePort = Number(port) || (secure ? 465 : 587);
  const useImplicitTls = Boolean(secure || safePort === 465);

  return new Promise((resolve, reject) => {
    let socket = useImplicitTls
      ? tls.connect({ host, port: safePort, servername: host })
      : net.connect({ host, port: safePort });
    let buffer = '';
    let settled = false;
    let waitQueue = [];

    const cleanup = () => {
      try {
        socket.removeAllListeners();
        socket.destroy();
      } catch {
        // ignore cleanup error
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      const pending = waitQueue;
      waitQueue = [];
      for (const p of pending) p.reject(err);
      reject(err);
    };

    const attachSocket = (sock) => {
      sock.setEncoding('utf8');
      sock.setTimeout(timeoutMs, () => fail(new Error('SMTP connection timed out')));
      sock.on('error', (err) => fail(err));
      sock.on('data', (chunk) => {
        buffer += chunk;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (/^\d{3}\s/.test(line)) {
            const code = Number.parseInt(line.slice(0, 3), 10);
            const current = waitQueue.shift();
            if (current) current.resolve({ code, line });
          }
        }
      });
    };

    const nextReply = () =>
      new Promise((resReply, rejReply) => {
        waitQueue.push({ resolve: resReply, reject: rejReply });
      });

    const cmd = async (line, expectedCodes = [250]) => {
      const replyPromise = nextReply();
      socket.write(`${line}\r\n`);
      const reply = await replyPromise;
      if (!expectedCodes.includes(reply.code)) {
        throw new Error(`SMTP error (${reply.code}): ${reply.line}`);
      }
      return reply;
    };

    attachSocket(socket);

    (async () => {
      const greeting = await nextReply();
      if (greeting.code !== 220) {
        throw new Error(`Unexpected SMTP greeting (${greeting.code})`);
      }

      const ehlo = await cmd('EHLO agroguide.local', [250]);
      if (!useImplicitTls && (safePort === 587 || /STARTTLS/i.test(ehlo.line))) {
        await cmd('STARTTLS', [220]);
        socket = await new Promise((resTls, rejTls) => {
          const tlsSock = tls.connect({ socket, servername: host }, () => resTls(tlsSock));
          tlsSock.once('error', rejTls);
        });
        buffer = '';
        attachSocket(socket);
        await cmd('EHLO agroguide.local', [250]);
      }

      if (user && pass) {
        await cmd('AUTH LOGIN', [334]);
        await cmd(Buffer.from(user, 'utf8').toString('base64'), [334]);
        await cmd(Buffer.from(pass, 'utf8').toString('base64'), [235]);
      }

      await cmd(`MAIL FROM:<${from}>`, [250]);
      await cmd(`RCPT TO:<${to}>`, [250, 251]);
      await cmd('DATA', [354]);
      const msgLines = [
        `From: AgroGuide <${from}>`,
        `To: <${to}>`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        '',
        text,
        '.'
      ]
        .join('\r\n');
      await cmd(msgLines, [250]);
      await cmd('QUIT', [221]).catch(() => {});
      if (!settled) {
        settled = true;
        cleanup();
        resolve({ ok: true });
      }
    })().catch(fail);
  });
}

export function createApp({
  config: configOverrides = {},
  fetchImpl = globalThis.fetch,
  aiClientFactory = null,
  otpSender = null
} = {}) {
  const config = buildConfig(configOverrides);
  const marketCache = new InMemoryMarketCache();
  const storedStore = new StoredMandiStore(config.storedPricesPath);
  const farmerDb = new AgroGuideDatabase(config.dbPath, config.sessionSecret);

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
  let cedaRateLimitUntilMs = 0;

  function checkCedaRateLimitCooldown() {
    const remainingSec = Math.ceil((cedaRateLimitUntilMs - Date.now()) / 1000);
    if (remainingSec > 0) {
      return cedaUnavailable(
        `CEDA API rate limit cooldown active. Please retry in ~${remainingSec} seconds.`,
        { httpStatus: 429, errorCode: 'rate_limited_429' }
      );
    }
    return null;
  }

  function noteCedaRateLimitResponse(resp) {
    const retryAfter = Number.parseInt(resp?.headers?.get?.('retry-after') || '', 10);
    const cooldownSec = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 120) : 35;
    cedaRateLimitUntilMs = Date.now() + cooldownSec * 1000;
  }

  function readCedaDiskMeta(key, maxAgeSeconds = 86400) {
    try {
      if (!config.cedaMetaCachePath || !fs.existsSync(config.cedaMetaCachePath)) return null;
      const raw = JSON.parse(fs.readFileSync(config.cedaMetaCachePath, 'utf-8'));
      const entry = raw && raw[key];
      if (!entry || !entry.savedAtMs || !entry.payload) return null;
      if ((Date.now() - entry.savedAtMs) / 1000 > maxAgeSeconds) return null;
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

  async function fetchCedaCommodities() {
    const cacheParams = { endpoint: 'ceda_commodities' };
    const cached = marketCache.get('ceda_meta', cacheParams, config.historicalCacheTtlSeconds);
    if (cached) {
      return { ...cached.payload, data_status: 'cached' };
    }
    const diskCached = readCedaDiskMeta('commodities');
    if (diskCached && Array.isArray(diskCached.commodities) && diskCached.commodities.length > 0) {
      marketCache.set('ceda_meta', cacheParams, diskCached);
      return { ...diskCached, data_status: 'cached' };
    }

    if (!config.cedaApiKey) {
      return cedaUnavailable('CEDA_API_KEY is not configured.', { errorCode: 'missing_key' });
    }
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) return cooldownErr;

    if (cedaInFlight.has('commodities')) {
      return cedaInFlight.get('commodities');
    }

    const work = (async () => {
      let resp;
      try {
        resp = await fetchImpl(`${config.cedaBaseUrl}/agmarknet/commodities`, {
          headers: cedaHeaders(),
          signal: AbortSignal.timeout(config.requestTimeoutMs)
        });
      } catch (err) {
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          return cedaUnavailable('CEDA API request timed out.', { errorCode: 'timeout' });
        }
        return cedaUnavailable('CEDA API is unreachable.', { errorCode: 'network_unreachable' });
      }

      if (resp.status === 401 || resp.status === 403) {
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA API key rejected or expired (${resp.status}${msg ? `: ${msg}` : ''}).`,
          { httpStatus: resp.status, errorCode: `auth_failed_${resp.status}` }
        );
      }
      if (resp.status === 429) {
        noteCedaRateLimitResponse(resp);
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA API rate limit exceeded (429${msg ? `: ${msg}` : ''}).`,
          { httpStatus: 429, errorCode: 'rate_limited_429' }
        );
      }
      if (resp.status >= 400) {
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

      const items = extractCedaList(body, 'commodities');
      if (!items) {
        return cedaUnavailable(
          `Unexpected CEDA commodities response shape (${describeJsonShape(body)}).`,
          { errorCode: 'unexpected_shape' }
        );
      }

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

    cedaInFlight.set('commodities', work);
    try {
      return await work;
    } finally {
      cedaInFlight.delete('commodities');
    }
  }

  async function fetchCedaGeographies() {
    const cacheParams = { endpoint: 'ceda_geographies' };
    const cached = marketCache.get('ceda_meta', cacheParams, config.historicalCacheTtlSeconds);
    if (cached) {
      return { ...cached.payload, data_status: 'cached' };
    }
    const diskCached = readCedaDiskMeta('geographies');
    if (diskCached && Array.isArray(diskCached.geographies) && diskCached.geographies.length > 0) {
      marketCache.set('ceda_meta', cacheParams, diskCached);
      return { ...diskCached, data_status: 'cached' };
    }

    if (!config.cedaApiKey) {
      return cedaUnavailable('CEDA_API_KEY is not configured.', { errorCode: 'missing_key' });
    }
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) return cooldownErr;

    if (cedaInFlight.has('geographies')) {
      return cedaInFlight.get('geographies');
    }

    const work = (async () => {
      let resp;
      try {
        resp = await fetchImpl(`${config.cedaBaseUrl}/agmarknet/geographies`, {
          headers: cedaHeaders(),
          signal: AbortSignal.timeout(config.requestTimeoutMs)
        });
      } catch (err) {
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          return cedaUnavailable('CEDA geographies request timed out.', { errorCode: 'timeout' });
        }
        return cedaUnavailable('CEDA geographies endpoint unreachable.', { errorCode: 'network_unreachable' });
      }

      if (resp.status === 429) {
        noteCedaRateLimitResponse(resp);
        const msg = await safeParseJsonMessage(resp);
        return cedaUnavailable(
          `CEDA API rate limit exceeded (429${msg ? `: ${msg}` : ''}).`,
          { httpStatus: 429, errorCode: 'rate_limited_429' }
        );
      }
      if (resp.status >= 400) {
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

      const geographies = extractCedaList(body, 'geographies');
      if (!geographies) {
        return cedaUnavailable(
          `Unexpected CEDA geographies response shape (${describeJsonShape(body)}).`,
          { errorCode: 'unexpected_shape' }
        );
      }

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

    cedaInFlight.set('geographies', work);
    try {
      return await work;
    } finally {
      cedaInFlight.delete('geographies');
    }
  }

  function resolveCedaCommodity(commodities, queryName) {
    if (!Array.isArray(commodities) || !queryName) return null;
    const clean = queryName.trim().toLowerCase();
    const candidates = [queryName.trim(), ...(COMMODITY_ALIASES[clean] || [])];
    for (const cand of candidates) {
      const cl = cand.toLowerCase();
      const exact = commodities.find((c) => String(c.name || '').trim().toLowerCase() === cl);
      if (exact) return exact;
    }
    for (const cand of candidates) {
      const cl = cand.toLowerCase();
      const matches = commodities
        .filter((c) => String(c.name || '').toLowerCase().includes(cl))
        .sort((a, b) => String(a.name).length - String(b.name).length);
      if (matches.length > 0) return matches[0];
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
      const dl = districtName.trim().toLowerCase();
      const aliases = DISTRICT_ALIASES[dl] || [districtName.trim()];
      for (const alias of aliases) {
        const al = alias.toLowerCase();
        districtObj =
          districts.find((d) => String(d.district_name || '').trim().toLowerCase() === al) ||
          districts.find((d) => String(d.district_name || '').toLowerCase().includes(al));
        if (districtObj) break;
      }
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
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) return { ok: false, markets: [], http_status: 429, error_code: 'rate_limited_429', message: cooldownErr.message };
    try {
      const resp = await fetchImpl(`${config.cedaBaseUrl}/agmarknet/markets`, {
        method: 'POST',
        headers: cedaHeaders(),
        body: JSON.stringify({
          commodity_id: Number(commodityId),
          state_id: Number(stateId),
          district_id: Number(districtId),
          indicator: 'price'
        }),
        signal: AbortSignal.timeout(config.requestTimeoutMs)
      });
      if (resp.status === 429) {
        noteCedaRateLimitResponse(resp);
      }
      if (!resp.ok) {
        const msg = await safeParseJsonMessage(resp);
        return {
          ok: false,
          markets: [],
          http_status: resp.status,
          error_code: resp.status === 429 ? 'rate_limited_429' : `http_${resp.status}`,
          message: msg || `CEDA markets returned HTTP ${resp.status}.`
        };
      }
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
    fromDate,
    toDate,
    mode
  }) {
    const cooldownErr = checkCedaRateLimitCooldown();
    if (cooldownErr) return cooldownErr;

    const bodyPayload = {
      commodity_id: Number(matchedCommodity.id),
      state_id: Number(geo.stateId),
      from_date: fromDate,
      to_date: toDate
    };
    if (districtIds && districtIds.length > 0) bodyPayload.district_id = districtIds;
    if (marketIdsFilter && marketIdsFilter.length > 0) bodyPayload.market_id = marketIdsFilter;

    let resp;
    try {
      resp = await fetchImpl(`${config.cedaBaseUrl}/agmarknet/prices`, {
        method: 'POST',
        headers: cedaHeaders(),
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(config.requestTimeoutMs)
      });
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        return cedaUnavailable('CEDA prices request timed out.', { errorCode: 'timeout' });
      }
      return cedaUnavailable('CEDA price endpoint unreachable.', { errorCode: 'network_unreachable' });
    }

    if (resp.status === 429) {
      noteCedaRateLimitResponse(resp);
      const msg = await safeParseJsonMessage(resp);
      return cedaUnavailable(
        `CEDA API rate limit exceeded (429${msg ? `: ${msg}` : ''}).`,
        { httpStatus: 429, errorCode: 'rate_limited_429' }
      );
    }
    if (resp.status >= 400) {
      const msg = await safeParseJsonMessage(resp);
      return cedaUnavailable(
        `CEDA prices returned HTTP ${resp.status}${msg ? `: ${msg}` : ''}.`,
        { httpStatus: resp.status, errorCode: `http_${resp.status}` }
      );
    }

    let rawJson;
    try {
      rawJson = await resp.json();
    } catch {
      return cedaUnavailable('CEDA returned invalid JSON.', { errorCode: 'invalid_json' });
    }

    const rawRows = extractCedaList(rawJson, 'data');
    if (!rawRows) {
      return cedaUnavailable(
        `Unexpected CEDA prices structure (${describeJsonShape(rawJson)}).`,
        { errorCode: 'unexpected_shape' }
      );
    }

    const retrievedAt = utcNowIso();
    const normalized = [];
    for (const row of rawRows) {
      if (!row || typeof row !== 'object') continue;
      const repDate = String(row.date || row.arrival_date || row.month || '').trim();
      const sid = Number(row.census_state_id);
      const did = Number(row.census_district_id);
      const mid = Number(row.market_id);
      const resolvedState =
        row.state ||
        stateNameById.get(sid) ||
        (geo.stateId > 0 ? geo.stateName : '') ||
        stateLabel ||
        '';
      const resolvedDistrict =
        row.district || districtNameById.get(did) || (geo.districtObj && geo.districtObj.district_name) || districtLabel || '';
      const resolvedMarket =
        row.market ||
        marketNameById.get(mid) ||
        (mid ? `APMC #${mid}` : resolvedDistrict ? `${resolvedDistrict} Aggregated` : 'State Aggregated');

      const freshness =
        mode === 'daily_recent' ? classifyDailyFreshness(repDate) : { status: 'historical', isDelayed: true };

      normalized.push(
        normalizeMarketRecord({
          commodity: String(row.commodity || matchedCommodity.name || commodityLabel),
          variety: row.variety || null,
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
        })
      );
    }

    const sorted = sortMarketRecords(normalized);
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
    mode = 'historical'
  }) {
    if (!config.cedaApiKey) {
      return cedaUnavailable('CEDA_API_KEY is not configured.', { errorCode: 'missing_key' });
    }

    const effectiveFrom = dateFrom || isoDateDaysAgo(mode === 'daily_recent' ? 30 : 365);
    const effectiveTo = dateTo || isoDateDaysAgo(0);

    const cacheParams = {
      mode,
      commodity: commodity.trim().toLowerCase(),
      state: (state || '').trim().toLowerCase(),
      district: (district || '').trim().toLowerCase(),
      market: (market || '').trim().toLowerCase(),
      date_from: effectiveFrom,
      date_to: effectiveTo,
      limit
    };

    const ttl = mode === 'daily_recent' ? config.dailyCacheTtlSeconds : config.historicalCacheTtlSeconds;
    const namespace = mode === 'daily_recent' ? 'ceda_daily' : 'ceda_history';
    const cached = marketCache.get(namespace, cacheParams, ttl);
    if (cached) {
      return {
        ...cached.payload,
        data_status: 'cached',
        cached_at: cached.cached_at,
        records: (cached.payload.records || []).slice(0, limit).map((r) => ({ ...r, data_status: 'cached' }))
      };
    }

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
    const districtNameById = new Map(geo.districtNameById);
    for (const d of geo.allDistricts) {
      districtNameById.set(Number(d.district_id), d.district_name);
    }

    let districtIds = geo.districtObj ? [Number(geo.districtObj.district_id)] : undefined;
    if (!districtIds && mode === 'daily_recent' && geo.allDistricts.length > 0) {
      const nearbyTargets = ['Mandya', 'Mysuru', 'Mysore', 'Hassan', 'Tumakuru', 'Tumkur', 'Bangalore Rural', 'Bengaluru Rural'];
      const picked = geo.allDistricts
        .filter((d) => nearbyTargets.some((t) => String(d.district_name || '').toLowerCase() === t.toLowerCase()))
        .map((d) => Number(d.district_id));
      if (picked.length > 0) districtIds = picked;
    }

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
        const ml = market.trim().toLowerCase();
        const matchingIds = [];
        for (const [mid, mname] of marketNameById.entries()) {
          if (String(mname).toLowerCase().includes(ml)) matchingIds.push(mid);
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
      fromDate: effectiveFrom,
      toDate: effectiveTo,
      mode
    });

    // If recent 30-day window returned 0 records and user did not restrict dateFrom/dateTo,
    // widen to 365 days and try statewide if district filter was auto-picked or empty
    if (result.ok && result.records.length === 0 && !dateFrom && !dateTo && mode === 'daily_recent') {
      const widerFrom = isoDateDaysAgo(365);
      const widerRes = await fetchCedaPricesOnce({
        matchedCommodity,
        geo,
        districtIds: geo.districtObj ? [Number(geo.districtObj.district_id)] : undefined,
        marketIdsFilter,
        districtNameById,
        marketNameById,
        stateNameById: geo.stateNameById,
        commodityLabel: commodity,
        stateLabel: state,
        districtLabel: district,
        fromDate: widerFrom,
        toDate: effectiveTo,
        mode: 'daily_recent'
      });
      if (widerRes.ok && widerRes.records.length > 0) {
        result = widerRes;
      } else if (widerRes.ok && widerRes.records.length === 0 && geo.districtObj) {
        // Fallback within the same state across all districts when selected district had zero rows
        const stateWideRes = await fetchCedaPricesOnce({
          matchedCommodity,
          geo,
          districtIds: undefined,
          marketIdsFilter: undefined,
          districtNameById,
          marketNameById,
          stateNameById: geo.stateNameById,
          commodityLabel: commodity,
          stateLabel: state,
          districtLabel: '',
          fromDate: widerFrom,
          toDate: effectiveTo,
          mode: 'daily_recent'
        });
        if (stateWideRes.ok && stateWideRes.records.length > 0) {
          stateWideRes.warning = `No CEDA price rows matched ${district} alone; showing latest verified ${geo.stateName} APMC records instead.`;
          result = stateWideRes;
        }
      }
    }

    if (!result.ok) return result;
    if (result.records.length > 0) {
      const sliced = result.records.slice(0, limit);
      const finalRes = { ...result, count: sliced.length, records: sliced };
      marketCache.set(namespace, cacheParams, finalRes);
      return finalRes;
    }

    return {
      ...result,
      message: `CEDA API responded successfully, but returned 0 market price records for ${matchedCommodity.name} (${geo.stateName}) in ${effectiveFrom} to ${effectiveTo}.`
    };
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

  async function queryDataGovInOnce({ state, district, market, commodity, limit }) {
    const url = new URL(`${config.dataGovInBaseUrl}/${config.dataGovInResourceId}`);
    url.searchParams.set('api-key', config.dataGovInApiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(limit));
    if (state) url.searchParams.set('filters[state]', state.trim());
    if (district) url.searchParams.set('filters[district]', district.trim());
    if (market) url.searchParams.set('filters[market]', market.trim());
    if (commodity) url.searchParams.set('filters[commodity]', commodity.trim());

    return fetchImpl(url.toString(), {
      signal: AbortSignal.timeout(config.requestTimeoutMs)
    });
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
    limit = 50
  }) {
    const cacheParams = {
      resource_id: config.dataGovInResourceId,
      state: (state || '').trim().toLowerCase(),
      district: (district || '').trim().toLowerCase(),
      market: (market || '').trim().toLowerCase(),
      commodity: (commodity || '').trim().toLowerCase(),
      date_from: dateFrom || '',
      date_to: dateTo || '',
      limit
    };

    const fresh = marketCache.get('agmarknet_daily', cacheParams, config.dailyCacheTtlSeconds);
    if (fresh) {
      return {
        ...fresh.payload,
        data_status: 'cached',
        cached_at: fresh.cached_at,
        records: (fresh.payload.records || []).map((r) => ({ ...r, data_status: 'cached' }))
      };
    }

    const diagnostics = {
      agmarknet_data_gov_in: 'not_attempted',
      stored_official_records: 'not_checked',
      ceda_optional: config.cedaApiKey ? 'configured_optional' : 'not_configured_optional'
    };
    let lastReason = '';

    // 1. Prioritize official automated data.gov.in AGMARKNET daily feed
    if (!config.dataGovInApiKey) {
      diagnostics.agmarknet_data_gov_in = 'missing_api_key';
      lastReason = 'DATA_GOV_IN_API_KEY is not configured.';
    } else {
      try {
        const candidates = commodity
          ? [commodity, ...(COMMODITY_ALIASES[commodity.trim().toLowerCase()] || [])]
          : [null];
        const uniqueCandidates = Array.from(new Set(candidates));

        let chosenRecords = null;

        for (const candCommodity of uniqueCandidates) {
          const resp = await queryDataGovInOnce({
            state,
            district,
            market,
            commodity: candCommodity,
            limit
          });

          if (resp.status === 429) {
            lastReason = 'data.gov.in API rate limit exceeded (HTTP 429).';
            diagnostics.agmarknet_data_gov_in = 'rate_limited_429';
            break;
          }
          if (resp.status === 401 || resp.status === 403) {
            lastReason = `data.gov.in rejected authentication (HTTP ${resp.status}).`;
            diagnostics.agmarknet_data_gov_in = `auth_failed_${resp.status}`;
            break;
          }
          if (resp.status >= 400) {
            lastReason = `data.gov.in returned HTTP ${resp.status}.`;
            diagnostics.agmarknet_data_gov_in = `http_${resp.status}`;
            break;
          }

          let rawJson;
          try {
            rawJson = await resp.json();
          } catch {
            lastReason = 'data.gov.in returned invalid JSON.';
            diagnostics.agmarknet_data_gov_in = 'invalid_json';
            break;
          }

          if (!rawJson || !Array.isArray(rawJson.records)) {
            lastReason = 'Unexpected response structure from data.gov.in (missing records list).';
            diagnostics.agmarknet_data_gov_in = 'unexpected_shape';
            break;
          }

          chosenRecords = rawJson.records;
          diagnostics.agmarknet_data_gov_in = 'ok';
          if (chosenRecords.length > 0) break;
        }

        if (chosenRecords !== null) {
          const retrievedAt = utcNowIso();
          const normalized = [];
          let skippedNonQuintal = 0;

          for (const item of chosenRecords) {
            if (!item || typeof item !== 'object') continue;
            const rawUnit = String(item.unit || item.price_unit || 'Rs/Quintal').trim();
            if (!rawUnit.toLowerCase().includes('quintal')) {
              skippedNonQuintal += 1;
              continue;
            }
            const rawRep = String(item.arrival_date || item.reported_date || '').trim();
            const parsedRep = parseFlexibleDate(rawRep);
            const repDate = formatIsoDate(parsedRep) || rawRep;
            if (!matchesDateRange(repDate, dateFrom, dateTo)) continue;

            const freshness = classifyDailyFreshness(repDate);
            normalized.push(
              normalizeMarketRecord({
                commodity: String(item.commodity || ''),
                variety: item.variety,
                state: String(item.state || ''),
                district: String(item.district || ''),
                market: String(item.market || ''),
                min_price: item.min_price,
                max_price: item.max_price,
                modal_price: item.modal_price,
                unit: 'INR/quintal',
                reporting_date: repDate,
                source: AGMARKNET_SOURCE,
                retrieved_at: retrievedAt,
                is_uploaded: false,
                data_status: freshness.status,
                is_delayed: freshness.isDelayed
              })
            );
          }

          const sorted = sortMarketRecords(normalized);
          if (sorted.length > 0) {
            // Persist real verified data.gov.in records for offline/outage continuity
            storedStore.upsertRecords(
              sorted.map((r) => ({ ...r, source: 'Agmarknet via data.gov.in (Stored)' }))
            );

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
              source: AGMARKNET_SOURCE,
              source_url: AGMARKNET_URL,
              licence: AGMARKNET_LICENCE,
              reporting_date: latestReportingDate,
              retrieved_at: retrievedAt,
              unit: 'INR/quintal',
              count: sorted.length,
              records: sorted
            };
            if (skippedNonQuintal) result.skipped_incompatible_units = skippedNonQuintal;
            marketCache.set('agmarknet_daily', cacheParams, result);
            return result;
          }
          lastReason = 'No matching AGMARKNET quintal records returned by data.gov.in for the selected filters.';
        }
      } catch (err) {
        lastReason =
          err && (err.name === 'TimeoutError' || err.name === 'AbortError')
            ? 'data.gov.in request timed out.'
            : 'Could not reach api.data.gov.in from this server.';
        diagnostics.agmarknet_data_gov_in =
          err && (err.name === 'TimeoutError' || err.name === 'AbortError')
            ? 'timeout'
            : 'network_unreachable';
      }
    }

    // 2. Fallback to stale in-memory cache if data.gov.in previously succeeded
    const stale = agmarknetFallbackToStale(cacheParams, lastReason);
    if (stale) return stale;

    // 3. Fallback to verified stored records (uploaded official AGMARKNET/data.gov.in CSV or saved API snapshots)
    const storedRecords = storedStore.query({
      commodity,
      state,
      district,
      market,
      dateFrom,
      dateTo,
      limit
    });
    if (storedRecords.length > 0) {
      diagnostics.stored_official_records = `matched_${storedRecords.length}`;
      return buildStoredFallbackResponse({
        records: storedRecords,
        fallbackReason: lastReason || 'Automated official feed unavailable.',
        diagnostics,
        mode: 'daily'
      });
    }
    diagnostics.stored_official_records = 'no_matching_records';

    // 4. CEDA Agri Market Data API fallback when data.gov.in / stored CSV are unavailable
    let cedaFailureMessage = '';
    if (config.cedaApiKey && commodity) {
      const cedaRecent = await fetchOptionalCedaPrices({
        commodity,
        state: state || 'Karnataka',
        district,
        market,
        dateFrom,
        dateTo,
        limit,
        mode: 'daily_recent'
      });
      if (cedaRecent.ok && cedaRecent.records.length > 0) {
        diagnostics.ceda_optional = 'ok';
        cedaRecent.provider_diagnostics = diagnostics;
        return cedaRecent;
      }
      diagnostics.ceda_optional = cedaRecent.error_code || (cedaRecent.ok ? 'empty_results' : 'unavailable');
      cedaFailureMessage = cedaRecent.message || '';
    } else if (config.cedaApiKey && !commodity) {
      diagnostics.ceda_optional = 'requires_commodity';
    }

    // 5. Honest unavailable response (no fabricated prices, farmer-friendly wording)
    const guidance = cedaFailureMessage
      ? `Verified live APMC market prices could not be retrieved right now. ${cedaFailureMessage}`
      : !config.dataGovInApiKey && !config.cedaApiKey
      ? 'Neither DATA_GOV_IN_API_KEY nor CEDA_API_KEY is configured, so verified mandi prices are currently unavailable for this query.'
      : 'Verified live APMC market prices are temporarily unavailable for this query right now.';

    return agmarknetUnavailable(guidance, diagnostics);
  }

  const app = express();

  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', config.allowedOrigins);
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

  function extractFarmerToken(req) {
    const authHeader = String(req.headers.authorization || '').trim();
    const bearer = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(authHeader);
    if (bearer) return bearer[1];
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies.agroguide_session) return cookies.agroguide_session;
    return '';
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
    if (isHttps) parts.push('Secure');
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
    if (isHttps) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function requireFarmer(req, res, next) {
    const token = extractFarmerToken(req);
    const decoded = farmerDb.verifySessionToken(token);
    if (!decoded) {
      return res.status(401).json({
        ok: false,
        message: 'Please sign in to access your farmer profile and saved chats.'
      });
    }
    const farmer = farmerDb.getFarmerById(decoded.sub);
    if (!farmer) {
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
        timeout: 25000,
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

  app.get('/api/health', (req, res) => {
    const storeSummary = storedStore.summary();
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
          configured: Boolean(config.dataGovInApiKey),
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
        otp_delivery: getOtpProviderStatus()
      }
    });
  });

  function getOtpProviderStatus() {
    const hasEmailResend = Boolean(config.resendApiKey && config.otpFromEmail);
    const hasEmailSmtp = Boolean(config.smtpHost && config.otpFromEmail);
    const hasSmsTwilio = Boolean(
      config.twilioAccountSid && config.twilioAuthToken && config.twilioFromNumber
    );
    const hasSmsWebhook = Boolean(config.otpWebhookUrl);
    const hasCustom = typeof otpSender === 'function';
    return {
      emailConfigured: hasCustom || hasEmailResend || hasEmailSmtp,
      smsConfigured: hasCustom || hasSmsTwilio || hasSmsWebhook,
      deliveryReady: hasCustom || hasEmailResend || hasEmailSmtp || hasSmsTwilio || hasSmsWebhook
    };
  }

  function maskOtpRecipient(channel, identifier) {
    if (channel === 'email') {
      const [localPart, domain] = String(identifier).split('@');
      if (!domain) return identifier;
      const shown = localPart.length <= 2 ? localPart.slice(0, 1) : localPart.slice(0, 2);
      return `${shown}***@${domain}`;
    }
    const digits = String(identifier || '');
    return digits.length >= 4 ? `******${digits.slice(-4)}` : digits;
  }

  async function deliverOtpMessage({ channel, identifier, otpCode, purpose }) {
    const actionLabel =
      purpose === 'reset_password'
        ? 'reset your AgroGuide account password'
        : 'complete your AgroGuide farmer registration';
    const messageBody = `Your AgroGuide verification OTP is ${otpCode}. Use it within 10 minutes to ${actionLabel}. Do not share this code with anyone.`;
    const subject = 'AgroGuide Verification OTP';

    if (typeof otpSender === 'function') {
      await otpSender({ channel, identifier, otpCode, purpose, subject, text: messageBody });
      return { ok: true, provider: 'custom' };
    }

    if (channel === 'email') {
      if (config.resendApiKey && config.otpFromEmail) {
        const resp = await fetchImpl('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.resendApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: config.otpFromEmail,
            to: [identifier],
            subject,
            text: messageBody
          }),
          signal: AbortSignal.timeout(config.requestTimeoutMs)
        });
        if (!resp.ok) {
          throw new Error(`Email OTP provider returned HTTP ${resp.status}`);
        }
        return { ok: true, provider: 'resend' };
      }

      if (config.smtpHost && config.otpFromEmail) {
        await sendSmtpEmail({
          host: config.smtpHost,
          port: config.smtpPort,
          secure: config.smtpSecure,
          user: config.smtpUser,
          pass: config.smtpPass,
          from: config.otpFromEmail,
          to: identifier,
          subject,
          text: messageBody,
          timeoutMs: config.requestTimeoutMs
        });
        return { ok: true, provider: 'smtp' };
      }

      return {
        ok: false,
        httpStatus: 503,
        errorCode: 'OTP_PROVIDER_NOT_CONFIGURED',
        configured: false,
        channel: 'email',
        requiredEnvVars: ['RESEND_API_KEY + OTP_FROM_EMAIL (or SMTP_HOST + SMTP_USER + SMTP_PASS + OTP_FROM_EMAIL)'],
        message:
          'Real Email OTP delivery is not configured on this server. Configure SMTP or Resend credentials in server secrets, or verify with a 10-digit mobile number if SMS OTP is configured.'
      };
    }

    if (config.twilioAccountSid && config.twilioAuthToken && config.twilioFromNumber) {
      const toE164 = identifier.startsWith('+') ? identifier : `+91${identifier}`;
      const formBody = new URLSearchParams({
        To: toE164,
        From: config.twilioFromNumber,
        Body: messageBody
      });
      const basicAuth = Buffer.from(
        `${config.twilioAccountSid}:${config.twilioAuthToken}`,
        'utf8'
      ).toString('base64');
      const resp = await fetchImpl(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.twilioAccountSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: formBody.toString(),
          signal: AbortSignal.timeout(config.requestTimeoutMs)
        }
      );
      if (!resp.ok) {
        throw new Error(`SMS OTP provider returned HTTP ${resp.status}`);
      }
      return { ok: true, provider: 'twilio' };
    }

    if (config.otpWebhookUrl) {
      const headers = { 'Content-Type': 'application/json' };
      if (config.otpWebhookSecret) {
        headers.Authorization = `Bearer ${config.otpWebhookSecret}`;
      }
      const resp = await fetchImpl(config.otpWebhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: 'mobile',
          to: identifier.startsWith('+') ? identifier : `+91${identifier}`,
          purpose,
          otp: otpCode,
          message: messageBody
        }),
        signal: AbortSignal.timeout(config.requestTimeoutMs)
      });
      if (!resp.ok) {
        throw new Error(`SMS OTP webhook returned HTTP ${resp.status}`);
      }
      return { ok: true, provider: 'webhook' };
    }

    return {
      ok: false,
      httpStatus: 503,
      errorCode: 'OTP_PROVIDER_NOT_CONFIGURED',
      configured: false,
      channel: 'mobile',
      requiredEnvVars: ['TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_FROM_NUMBER (or OTP_WEBHOOK_URL)'],
      message:
        'Real SMS OTP delivery is not configured on this server. Configure Twilio credentials or OTP_WEBHOOK_URL in server secrets, or verify with an email address if Email OTP is configured.'
    };
  }

  // Farmer Authentication & Profile Routes
  app.get('/api/auth/otp/status', (req, res) => {
    return res.json({
      ok: true,
      ...getOtpProviderStatus()
    });
  });

  app.post('/api/auth/otp/send', express.json({ limit: '16kb' }), async (req, res) => {
    const identifier = req.body?.identifier ?? req.body?.mobileOrEmail;
    const purpose = req.body?.purpose || 'register';
    const created = farmerDb.createOtpChallenge({ identifier, purpose });
    if (!created.ok) {
      return res.status(created.status).json({
        ok: false,
        errorCode: created.errorCode || 'OTP_SEND_REJECTED',
        message: created.message
      });
    }

    try {
      const delivery = await deliverOtpMessage({
        channel: created.channel,
        identifier: created.identifier,
        otpCode: created.otpCode,
        purpose: created.purpose
      });
      if (!delivery.ok) {
        farmerDb.deleteOtpChallenge(created.challengeId);
        return res.status(delivery.httpStatus || 503).json({
          ok: false,
          configured: false,
          errorCode: delivery.errorCode,
          channel: delivery.channel,
          requiredEnvVars: delivery.requiredEnvVars,
          message: delivery.message
        });
      }

      return res.status(200).json({
        ok: true,
        channel: created.channel,
        maskedRecipient: maskOtpRecipient(created.channel, created.identifier),
        purpose: created.purpose,
        expiresInSeconds: created.expiresInSeconds,
        message:
          created.channel === 'email'
            ? `A 6-digit verification OTP has been sent to ${maskOtpRecipient(created.channel, created.identifier)}.`
            : `A 6-digit verification OTP has been sent via SMS to ${maskOtpRecipient(created.channel, created.identifier)}.`
      });
    } catch {
      farmerDb.deleteOtpChallenge(created.challengeId);
      return res.status(502).json({
        ok: false,
        errorCode: 'OTP_DELIVERY_FAILED',
        message: 'Could not deliver OTP right now. Check the recipient address/number or server messaging configuration and retry.'
      });
    }
  });

  app.post('/api/auth/otp/verify', express.json({ limit: '16kb' }), (req, res) => {
    const identifier = req.body?.identifier ?? req.body?.mobileOrEmail;
    const purpose = req.body?.purpose || 'register';
    const otpCode = req.body?.otpCode ?? req.body?.otp;
    const verified = farmerDb.verifyOtpChallenge({ identifier, purpose, otpCode });
    if (!verified.ok) {
      return res.status(verified.status).json({
        ok: false,
        errorCode: verified.errorCode || 'OTP_VERIFY_FAILED',
        message: verified.message
      });
    }
    return res.status(200).json({
      ok: true,
      verified: true,
      otpToken: verified.otpToken,
      channel: verified.channel,
      purpose: verified.purpose,
      expiresAt: verified.expiresAt,
      message: 'OTP verified successfully.'
    });
  });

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

  app.post('/api/auth/reset-password', express.json({ limit: '16kb' }), (req, res) => {
    const result = farmerDb.resetPasswordWithOtp(req.body || {});
    return res.status(result.status).json({
      ok: result.ok,
      errorCode: result.errorCode || undefined,
      message: result.message
    });
  });

  app.post('/api/auth/forgot-password', express.json({ limit: '16kb' }), (req, res) => {
    const otpStatus = getOtpProviderStatus();
    return res.status(503).json({
      ok: false,
      configured: otpStatus.deliveryReady,
      errorCode: 'USE_OTP_RESET_ENDPOINT',
      message: otpStatus.deliveryReady
        ? 'Use /api/auth/otp/send with purpose="reset_password", verify the OTP, and call /api/auth/reset-password.'
        : 'Real SMS/Email OTP delivery is not configured on this server. Configure SMTP/Resend or Twilio/Webhook secrets to enable Forgot Password recovery.'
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

    let replyText = '';
    let lastClassifiedError = null;
    const retryDelaysMs = [800, 1600];
    for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
          }
        });
        replyText = String(response?.text || '').trim();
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
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!rawMessage || rawMessage.length > 2000) {
      return res.status(400).json({ ok: false, message: 'Enter a question between 1 and 2000 characters.' });
    }

    const result = await requestGeminiReply({
      rawMessage,
      reqLang,
      context,
      farmer: req.farmer || null,
      history
    });

    if (!result.ok) {
      const kbResult = searchFarmingKnowledge({
        message: rawMessage,
        language: reqLang,
        context
      });
      if (kbResult.matched) {
        const ts = utcNowIso();
        return res.status(200).json({
          ok: true,
          fallbackUsed: true,
          fallbackReason: result.errorCode,
          userMessage: { role: 'user', content: rawMessage, language: reqLang, createdAt: ts },
          assistantMessage: {
            role: 'assistant',
            content: kbResult.replyText,
            language: reqLang,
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
        message: formatOfflineUnavailableReply(reqLang)
      });
    }

    const ts = utcNowIso();
    return res.status(200).json({
      ok: true,
      userMessage: { role: 'user', content: rawMessage, language: reqLang, createdAt: ts },
      assistantMessage: { role: 'assistant', content: result.replyText, language: reqLang, source: GEMINI_MODEL, createdAt: ts }
    });
  });

  app.post('/api/chat/conversations/:id/messages', requireFarmer, express.json({ limit: '32kb' }), async (req, res) => {
    const conv = farmerDb.getConversationWithMessages(req.farmer.id, req.params.id);
    if (!conv) {
      return res.status(404).json({ ok: false, message: 'Conversation not found.' });
    }

    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const reqLang = ['en', 'kn', 'hi'].includes(req.body?.language) ? req.body.language : 'en';
    const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};

    if (!rawMessage || rawMessage.length > 2000) {
      return res.status(400).json({ ok: false, message: 'Enter a question between 1 and 2000 characters.' });
    }

    const result = await requestGeminiReply({
      rawMessage,
      reqLang,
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
        language: reqLang,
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
          message: formatOfflineUnavailableReply(reqLang)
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

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat.toFixed(6)
      )}&lon=${encodeURIComponent(lon.toFixed(6))}&zoom=14&addressdetails=1`;
      const resp = await fetchImpl(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AgroGuide-FarmerPlatform/1.0'
        },
        signal: AbortSignal.timeout(config.requestTimeoutMs)
      });
      if (!resp.ok) {
        return res.status(502).json({
          ok: false,
          message: 'Could not look up district and village name from coordinates.'
        });
      }
      const data = await resp.json();
      const addr = (data && data.address) || {};
      const state = String(addr.state || '').trim();
      const rawDistrict = addr.state_district || addr.district || addr.county || '';
      const district = String(rawDistrict).replace(/\s+District$/i, '').trim();
      const taluk = String(addr.subdistrict || addr.county || '').trim();
      const village = String(
        addr.village || addr.town || addr.hamlet || addr.suburb || addr.city || ''
      ).trim();

      if (!state && !district && !village) {
        return res.status(502).json({
          ok: false,
          message: 'Reverse geocoding returned incomplete address details for these coordinates.'
        });
      }

      return res.json({
        ok: true,
        location: {
          lat,
          lon,
          state,
          district,
          taluk: taluk !== district ? taluk : '',
          village,
          displayName: data.display_name || ''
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

    const result = await fetchDailyPrices({
      state,
      district,
      market,
      commodity,
      dateFrom,
      dateTo,
      limit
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

    // 1. Check verified stored records (from official AGMARKNET CSV uploads or saved official fetches)
    const storedHistory = storedStore.query({
      commodity,
      state,
      district,
      market,
      dateFrom,
      dateTo,
      limit: 5000
    });
    if (storedHistory.length > 0) {
      return res.status(200).json(
        buildStoredFallbackResponse({
          records: storedHistory,
          fallbackReason: 'Using verified stored official AGMARKNET records.',
          diagnostics: { stored_official_records: `matched_${storedHistory.length}` },
          mode: 'history'
        })
      );
    }

    // 2. CEDA Agri Market Data API history
    let cedaFailureMessage = '';
    if (config.cedaApiKey) {
      const cedaRes = await fetchOptionalCedaPrices({
        commodity,
        state,
        district,
        market,
        dateFrom,
        dateTo,
        limit: 500,
        mode: 'historical'
      });
      if (cedaRes.ok && cedaRes.records.length > 0) {
        return res.status(200).json(cedaRes);
      }
      cedaFailureMessage = cedaRes.message || '';
    }

    return res.status(503).json({
      ok: false,
      data_status: 'unavailable',
      is_delayed: false,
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

    const commRes = await fetchCedaCommodities();
    if (!commRes.ok) {
      return res.status(commRes.http_status === 401 || commRes.http_status === 403 ? 502 : 503).json({
        ok: false,
        configured: true,
        data_status: 'unavailable',
        error_code: commRes.error_code || 'ceda_unavailable',
        upstream_status: commRes.http_status || null,
        source: CEDA_SOURCE,
        source_url: CEDA_PORTAL_URL,
        message: commRes.message
      });
    }
    const geoRes = await fetchCedaGeographies();
    if (!geoRes.ok) {
      return res.status(geoRes.http_status === 401 || geoRes.http_status === 403 ? 502 : 503).json({
        ok: false,
        configured: true,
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

    const storedMarkets = new Set();
    for (const r of storedStore.query({ state: stateFilter, district, limit: 200 })) {
      if (r.market) storedMarkets.add(r.market);
    }

    const stateEntries = stateFilter
      ? Object.entries(APMC_REFERENCE_BY_STATE).filter(
          ([s]) => s.toLowerCase() === stateFilter.toLowerCase()
        )
      : Object.entries(APMC_REFERENCE_BY_STATE);

    if (district) {
      let matchedDistrictName = district;
      const districtMarkets = new Set(storedMarkets);
      for (const [, distMap] of stateEntries) {
        const entry = Object.entries(distMap).find(
          ([d]) => d.toLowerCase() === district.toLowerCase()
        );
        if (entry) {
          matchedDistrictName = entry[0];
          for (const m of entry[1]) districtMarkets.add(m);
        }
      }
      if (districtMarkets.size > 0) {
        return res.json({
          ok: true,
          data_status: 'reference',
          source: stateEntries.length === 1 ? `${stateEntries[0][0]} APMC Market Directory` : 'AgroGuide APMC Market Directory',
          retrieved_at: utcNowIso(),
          state: stateEntries.length === 1 ? stateEntries[0][0] : stateFilter || 'All States',
          district: matchedDistrictName,
          markets: Array.from(districtMarkets)
        });
      }
    }

    const stateMarkets = new Set(storedMarkets);
    for (const [, distMap] of stateEntries) {
      for (const m of Object.values(distMap).flat()) {
        stateMarkets.add(m);
      }
    }
    const resolvedState = stateEntries.length === 1 ? stateEntries[0][0] : stateFilter || 'All States';
    return res.json({
      ok: true,
      data_status: 'reference',
      source: stateEntries.length === 1 ? `${stateEntries[0][0]} APMC Market Directory` : 'AgroGuide APMC Market Directory',
      retrieved_at: utcNowIso(),
      state: resolvedState,
      district: district || `All ${resolvedState}`,
      markets: Array.from(stateMarkets)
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

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const { app, config } = createApp();
  app.listen(config.port, config.host, () => {
    console.log(`AgroGuide server listening on http://${config.host}:${config.port}`);
  });
}
