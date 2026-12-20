import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_DIGITS_RE = /^(?:(?:\+|00)?91|0)?([6-9]\d{9})$/;
const ALLOWED_LANGS = new Set(['en', 'kn', 'hi']);
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function normalizeAsciiDigits(str) {
  return String(str || '')
    // Kannada digits ೦-೯ (U+0CE6..U+0CEF)
    .replace(/[\u0CE6-\u0CEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0ce6))
    // Devanagari digits ०-९ (U+0966..U+096F)
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

export function normalizeIdentifier(raw) {
  const value = String(raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!value) return null;

  if (value.includes('@')) {
    const email = value.toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 120) return null;
    return {
      identifier: email,
      type: 'email',
      email,
      mobileNumber: ''
    };
  }

  const ascii = normalizeAsciiDigits(value);
  const compact = ascii.replace(/[\s\u00A0\-()./]/g, '');
  const phoneMatch = PHONE_DIGITS_RE.exec(compact);
  if (!phoneMatch) return null;
  const mobile10 = phoneMatch[1];
  return {
    identifier: mobile10,
    type: 'mobile',
    email: '',
    mobileNumber: mobile10
  };
}

function hashPassword(password, saltHex = null) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password, salt, expectedHashHex) {
  try {
    const actual = crypto.scryptSync(String(password), String(salt), 64);
    const expected = Buffer.from(String(expectedHashHex), 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function sanitizeFarmerRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    identifier: row.identifier,
    identifierType: row.identifier_type,
    mobileNumber: row.mobile_number || '',
    email: row.email || '',
    state: row.state,
    district: row.district,
    taluk: row.taluk || '',
    village: row.village || '',
    landSizeAcres: Number(row.land_size_acres || 2),
    soilType: row.soil_type || 'red',
    season: row.season || 'kharif',
    waterLevel: Number(row.water_level || 2),
    irrigationMethod: row.irrigation_method || '',
    preferredLang: row.preferred_lang || 'en',
    lat: row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
    lon: row.lon !== null && row.lon !== undefined ? Number(row.lon) : null,
    locationSource: row.location_source || 'district',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class AgroGuideDatabase {
  constructor(dbPath, sessionSecret) {
    if (dbPath && dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath || ':memory:');
    this.sessionSecret = String(sessionSecret || crypto.randomBytes(32).toString('hex'));
    this.initSchema();
  }

  initSchema() {
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS farmers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        identifier TEXT NOT NULL UNIQUE,
        identifier_type TEXT NOT NULL,
        mobile_number TEXT DEFAULT '',
        email TEXT DEFAULT '',
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        state TEXT NOT NULL,
        district TEXT NOT NULL,
        taluk TEXT DEFAULT '',
        village TEXT NOT NULL,
        land_size_acres REAL DEFAULT 2,
        soil_type TEXT DEFAULT 'red',
        season TEXT DEFAULT 'kharif',
        water_level INTEGER DEFAULT 2,
        irrigation_method TEXT DEFAULT '',
        preferred_lang TEXT DEFAULT 'en',
        lat REAL,
        lon REAL,
        location_source TEXT DEFAULT 'district',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chat_conversations (
        id TEXT PRIMARY KEY,
        farmer_id TEXT NOT NULL,
        title TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        crop_id TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_chat_conv_farmer
        ON chat_conversations (farmer_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        farmer_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        source TEXT DEFAULT 'gemini',
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
        FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_chat_msg_conv
        ON chat_messages (conversation_id, created_at ASC);

      DROP TABLE IF EXISTS otp_challenges;
    `);
  }

  signSessionToken(farmer) {
    const payload = {
      sub: farmer.id,
      ident: farmer.identifier,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifySessionToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');

    try {
      const a = Buffer.from(sig);
      const b = Buffer.from(expectedSig);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
      const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
      if (!decoded || !decoded.sub || !decoded.exp) return null;
      if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
      return decoded;
    } catch {
      return null;
    }
  }

  registerFarmer({
    name,
    mobileOrEmail,
    identifier,
    password,
    confirmPassword,
    state,
    district,
    city,
    taluk = '',
    village,
    preferredLang,
    preferredLanguage
  } = {}) {
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      return { ok: false, status: 400, message: 'Farmer name must be 2 to 80 characters.' };
    }

    const parsedIdent = normalizeIdentifier(mobileOrEmail ?? identifier);
    if (!parsedIdent) {
      return {
        ok: false,
        status: 400,
        message: 'Enter a valid 10-digit mobile number or email address.'
      };
    }

    const pwd = String(password || '');
    const confirmPwd = String(confirmPassword || '');
    if (pwd.length < 8 || pwd.length > 128) {
      return {
        ok: false,
        status: 400,
        message: 'Password must be at least 8 characters long.'
      };
    }
    if (pwd !== confirmPwd) {
      return {
        ok: false,
        status: 400,
        message: 'Password and confirm password do not match.'
      };
    }

    const cleanState = String(state || '').trim();
    const cleanDistrict = String(district || city || '').trim();
    const cleanTaluk = String(taluk || '').trim();
    const cleanVillage = String(village || '').trim();
    if (!cleanState || !cleanDistrict || !cleanVillage) {
      return {
        ok: false,
        status: 400,
        message: 'State, city/district, and village are required.'
      };
    }

    const existing =
      parsedIdent.type === 'mobile'
        ? this.db
            .prepare(
              "SELECT id FROM farmers WHERE identifier = ? OR (identifier_type = 'mobile' AND mobile_number = ?)"
            )
            .get(parsedIdent.identifier, parsedIdent.mobileNumber)
        : this.db
            .prepare('SELECT id FROM farmers WHERE identifier = ?')
            .get(parsedIdent.identifier);
    if (existing) {
      return {
        ok: false,
        status: 409,
        message: 'An account with this mobile number or email already exists.'
      };
    }

    const { salt, hash } = hashPassword(pwd);
    const id = crypto.randomUUID();
    const ts = nowIso();
    const rawLang = preferredLang ?? preferredLanguage ?? 'en';
    const lang = ALLOWED_LANGS.has(rawLang) ? rawLang : 'en';

    this.db
      .prepare(
        `INSERT INTO farmers (
          id, name, identifier, identifier_type, mobile_number, email,
          password_salt, password_hash, state, district, taluk, village,
          preferred_lang, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        cleanName,
        parsedIdent.identifier,
        parsedIdent.type,
        parsedIdent.mobileNumber,
        parsedIdent.email,
        salt,
        hash,
        cleanState,
        cleanDistrict,
        cleanTaluk,
        cleanVillage,
        lang,
        ts,
        ts
      );

    const row = this.db.prepare('SELECT * FROM farmers WHERE id = ?').get(id);
    const farmer = sanitizeFarmerRow(row);
    return { ok: true, status: 201, farmer };
  }

  findFarmerByNormalizedIdentifier(parsedIdent) {
    if (!parsedIdent) return null;
    if (parsedIdent.type === 'mobile') {
      const direct = this.db
        .prepare(
          "SELECT * FROM farmers WHERE identifier = ? OR (identifier_type = 'mobile' AND mobile_number = ?)"
        )
        .get(parsedIdent.identifier, parsedIdent.mobileNumber);
      if (direct) return direct;

      // Read-only fallback for legacy rows stored with formatted mobile values (e.g. +91 / spaces).
      const candidates = this.db
        .prepare("SELECT * FROM farmers WHERE identifier_type = 'mobile' OR mobile_number <> ''")
        .all();
      for (const candidate of candidates) {
        const normIdent = normalizeIdentifier(candidate.identifier);
        const normMobile = normalizeIdentifier(candidate.mobile_number);
        if (
          (normIdent && normIdent.type === 'mobile' && normIdent.mobileNumber === parsedIdent.mobileNumber) ||
          (normMobile && normMobile.type === 'mobile' && normMobile.mobileNumber === parsedIdent.mobileNumber)
        ) {
          return candidate;
        }
      }
      return null;
    }
    return this.db
      .prepare('SELECT * FROM farmers WHERE identifier = ?')
      .get(parsedIdent.identifier);
  }

  loginFarmer({ identifier, mobileOrEmail, password }) {
    const parsedIdent = normalizeIdentifier(identifier ?? mobileOrEmail);
    const pwd = String(password || '');
    if (!parsedIdent || !pwd) {
      return {
        ok: false,
        status: 400,
        message: 'Enter your registered mobile number or email and password.'
      };
    }

    const row = this.findFarmerByNormalizedIdentifier(parsedIdent);
    if (!row || !verifyPassword(pwd, row.password_salt, row.password_hash)) {
      return {
        ok: false,
        status: 401,
        message: 'Invalid mobile number/email or password.'
      };
    }

    const farmer = sanitizeFarmerRow(row);
    const token = this.signSessionToken(farmer);
    return { ok: true, status: 200, farmer, token };
  }

  getFarmerById(id) {
    if (!id) return null;
    const row = this.db.prepare('SELECT * FROM farmers WHERE id = ?').get(id);
    return sanitizeFarmerRow(row);
  }

  updateFarmerProfile(id, patch = {}) {
    const current = this.db.prepare('SELECT * FROM farmers WHERE id = ?').get(id);
    if (!current) return { ok: false, status: 404, message: 'Farmer account not found.' };

    const nextName =
      patch.name !== undefined && String(patch.name).trim().length >= 2
        ? String(patch.name).trim().slice(0, 80)
        : current.name;
    const nextState =
      patch.state !== undefined && String(patch.state).trim()
        ? String(patch.state).trim().slice(0, 60)
        : current.state;
    const nextDistrict =
      patch.district !== undefined && String(patch.district).trim()
        ? String(patch.district).trim().slice(0, 80)
        : current.district;
    const nextTaluk =
      patch.taluk !== undefined ? String(patch.taluk || '').trim().slice(0, 80) : current.taluk;
    const nextVillage =
      patch.village !== undefined ? String(patch.village || '').trim().slice(0, 80) : current.village;

    let nextLand = Number(current.land_size_acres || 2);
    if (patch.landSizeAcres !== undefined) {
      const parsedLand = Number(patch.landSizeAcres);
      if (!Number.isFinite(parsedLand) || parsedLand <= 0 || parsedLand > 500) {
        return { ok: false, status: 400, message: 'Land size must be between 0.1 and 500 acres.' };
      }
      nextLand = parsedLand;
    }

    const nextSoil =
      patch.soilType !== undefined ? String(patch.soilType || 'red').trim().slice(0, 40) : current.soil_type;
    const nextSeason =
      patch.season !== undefined ? String(patch.season || 'kharif').trim().slice(0, 20) : current.season;
    let nextWater = Number(current.water_level || 2);
    if (patch.waterLevel !== undefined) {
      const w = Number(patch.waterLevel);
      if ([1, 2, 3].includes(w)) nextWater = w;
    }
    const nextIrrigation =
      patch.irrigationMethod !== undefined
        ? String(patch.irrigationMethod || '').trim().slice(0, 40)
        : current.irrigation_method;
    const rawNextLang = patch.preferredLang !== undefined ? patch.preferredLang : patch.preferredLanguage;
    const nextLang =
      rawNextLang !== undefined && ALLOWED_LANGS.has(rawNextLang)
        ? rawNextLang
        : current.preferred_lang;

    let nextLat = current.lat;
    let nextLon = current.lon;
    if (patch.lat === null || patch.lon === null) {
      nextLat = null;
      nextLon = null;
    } else if (patch.lat !== undefined && patch.lon !== undefined) {
      const la = Number(patch.lat);
      const lo = Number(patch.lon);
      if (Number.isFinite(la) && Number.isFinite(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180) {
        nextLat = la;
        nextLon = lo;
      }
    }
    const nextLocSource =
      patch.locationSource !== undefined
        ? String(patch.locationSource || 'district').trim().slice(0, 40)
        : current.location_source;

    const ts = nowIso();
    this.db
      .prepare(
        `UPDATE farmers SET
          name = ?, state = ?, district = ?, taluk = ?, village = ?,
          land_size_acres = ?, soil_type = ?, season = ?, water_level = ?,
          irrigation_method = ?, preferred_lang = ?, lat = ?, lon = ?,
          location_source = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        nextName,
        nextState,
        nextDistrict,
        nextTaluk,
        nextVillage,
        nextLand,
        nextSoil,
        nextSeason,
        nextWater,
        nextIrrigation,
        nextLang,
        nextLat,
        nextLon,
        nextLocSource,
        ts,
        id
      );

    return { ok: true, status: 200, farmer: this.getFarmerById(id) };
  }

  changeFarmerPassword(id, currentPassword, newPassword, confirmPassword) {
    const row = this.db.prepare('SELECT * FROM farmers WHERE id = ?').get(id);
    if (!row) return { ok: false, status: 404, message: 'Account not found.' };
    if (!verifyPassword(currentPassword, row.password_salt, row.password_hash)) {
      return { ok: false, status: 401, message: 'Current password is incorrect.' };
    }
    const pwd = String(newPassword || '');
    if (pwd.length < 8 || pwd.length > 128) {
      return { ok: false, status: 400, message: 'New password must be at least 8 characters.' };
    }
    if (pwd !== String(confirmPassword || '')) {
      return { ok: false, status: 400, message: 'New password and confirmation do not match.' };
    }
    const { salt, hash } = hashPassword(pwd);
    this.db
      .prepare('UPDATE farmers SET password_salt = ?, password_hash = ?, updated_at = ? WHERE id = ?')
      .run(salt, hash, nowIso(), id);
    return { ok: true, status: 200, message: 'Password updated successfully.' };
  }

  listConversations(farmerId) {
    return this.db
      .prepare(
        `SELECT c.id, c.title, c.language, c.crop_id AS cropId, c.created_at AS createdAt, c.updated_at AS updatedAt,
                (SELECT COUNT(*) FROM chat_messages m WHERE m.conversation_id = c.id) AS messageCount
         FROM chat_conversations c
         WHERE c.farmer_id = ?
         ORDER BY c.updated_at DESC
         LIMIT 50`
      )
      .all(farmerId);
  }

  createConversation(farmerId, { language = 'en', title = '', cropId = '' } = {}) {
    const lang = ALLOWED_LANGS.has(language) ? language : 'en';
    const cleanTitle =
      String(title || '').trim().slice(0, 90) ||
      (lang === 'kn' ? 'ಹೊಸ ಕೃಷಿ ಚರ್ಚೆ' : lang === 'hi' ? 'नई खेती बातचीत' : 'New Farming Chat');
    const id = crypto.randomUUID();
    const ts = nowIso();

    this.db
      .prepare(
        `INSERT INTO chat_conversations (id, farmer_id, title, language, crop_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, farmerId, cleanTitle, lang, String(cropId || '').slice(0, 40), ts, ts);

    return {
      id,
      title: cleanTitle,
      language: lang,
      cropId: String(cropId || '').slice(0, 40),
      createdAt: ts,
      updatedAt: ts,
      messageCount: 0
    };
  }

  getConversationWithMessages(farmerId, conversationId) {
    const conv = this.db
      .prepare(
        `SELECT id, title, language, crop_id AS cropId, created_at AS createdAt, updated_at AS updatedAt
         FROM chat_conversations
         WHERE id = ? AND farmer_id = ?`
      )
      .get(conversationId, farmerId);
    if (!conv) return null;

    const messages = this.db
      .prepare(
        `SELECT id, role, content, language, source, created_at AS createdAt
         FROM chat_messages
         WHERE conversation_id = ? AND farmer_id = ?
         ORDER BY created_at ASC, rowid ASC`
      )
      .all(conversationId, farmerId);

    return { ...conv, messages };
  }

  deleteConversation(farmerId, conversationId) {
    const res = this.db
      .prepare('DELETE FROM chat_conversations WHERE id = ? AND farmer_id = ?')
      .run(conversationId, farmerId);
    return res.changes > 0;
  }

  appendConversationTurn(farmerId, conversationId, { userContent, assistantContent, language = 'en', source = 'gemini', nextTitle = '' }) {
    const lang = ALLOWED_LANGS.has(language) ? language : 'en';
    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    const tUser = nowIso();
    const tAssist = new Date(Date.now() + 2).toISOString().replace(/\.\d{3}Z$/, 'Z');

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO chat_messages (id, conversation_id, farmer_id, role, content, language, source, created_at)
           VALUES (?, ?, ?, 'user', ?, ?, 'farmer', ?)`
        )
        .run(userId, conversationId, farmerId, userContent, lang, tUser);

      this.db
        .prepare(
          `INSERT INTO chat_messages (id, conversation_id, farmer_id, role, content, language, source, created_at)
           VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?)`
        )
        .run(assistantId, conversationId, farmerId, assistantContent, lang, source, tAssist);

      if (nextTitle) {
        this.db
          .prepare('UPDATE chat_conversations SET title = ?, language = ?, updated_at = ? WHERE id = ? AND farmer_id = ?')
          .run(String(nextTitle).slice(0, 90), lang, tAssist, conversationId, farmerId);
      } else {
        this.db
          .prepare('UPDATE chat_conversations SET language = ?, updated_at = ? WHERE id = ? AND farmer_id = ?')
          .run(lang, tAssist, conversationId, farmerId);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return {
      userMessage: {
        id: userId,
        role: 'user',
        content: userContent,
        language: lang,
        source: 'farmer',
        createdAt: tUser
      },
      assistantMessage: {
        id: assistantId,
        role: 'assistant',
        content: assistantContent,
        language: lang,
        source,
        createdAt: tAssist
      }
    };
  }

  close() {
    try {
      this.db.close();
    } catch {
      // ignore close errors
    }
  }
}
