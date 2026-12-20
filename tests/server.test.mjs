import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { createApp, classifyDailyFreshness, extractNominatimAddress } from '../server.js';
import { normalizeIdentifier } from '../db.js';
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
} from '../market_intel.js';
import { interpretSoilHealth, assessCropSoilCompatibility } from '../soil_interpreter.js';
import { matchVoiceIntent, buildVoiceAssistantAnswer } from '../voice_assistant.js';
import {
  computeGrowthCalendar,
  evaluateIrrigationAdvice,
  evaluateSymptomChecklist
} from '../cultivation_advisor.js';
import {
  evaluateHarvestReadiness,
  summarizeNearbyMarketOptions,
  calculateNetSaleComparison,
  filterRelevantSchemes
} from '../harvest_market_advisor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function makeTempStoreConfig(extra = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agroguide-test-'));
  return {
    tmpDir,
    config: {
      storedPricesPath: path.join(tmpDir, 'stored_mandi_prices.json'),
      adminAuthPath: path.join(tmpDir, '.admin_auth.json'),
      ...extra
    }
  };
}

async function withServer(app, fn, tmpDir = null) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

test('GET /api/health returns provider flags without leaking keys', async () => {
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'secret_dgov_123',
    cedaApiKey: 'Bearer secret_ceda_456'
  });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    const resp = await fetch(`${base}/api/health`);
    assert.equal(resp.status, 200);
    const body = await resp.text();
    assert.equal(body.includes('secret_dgov_123'), false);
    assert.equal(body.includes('secret_ceda_456'), false);
    const data = JSON.parse(body);
    assert.equal(data.status, 'ok');
    assert.equal(data.providers.agmarknet_data_gov_in.configured, true);
    assert.equal(data.providers.ceda_ashoka.configured, true);
  }, tmpDir);
});

test('GET /api/markets/prices returns honest 503 unavailable when keys are missing', async () => {
  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    const resp = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi`);
    assert.equal(resp.status, 503);
    const data = await resp.json();
    assert.equal(data.ok, false);
    assert.equal(data.data_status, 'unavailable');
    assert.deepEqual(data.records, []);
    assert.match(data.message, /DATA_GOV_IN_API_KEY/);
  }, tmpDir);
});

test('GET /api/markets/prices parses Agmarknet data, filters non-quintal units, prioritizes Mandya, and caches', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const [y, m, d] = todayIst.split('-');
  const todayDdMmYyyy = `${d}/${m}/${y}`;

  let upstreamCalls = 0;
  const mockFetch = async (url) => {
    upstreamCalls += 1;
    assert.match(String(url), /api\.data\.gov\.in/);
    return jsonResponse({
      records: [
        {
          commodity: 'Ragi (Finger Millet)',
          variety: 'Local',
          state: 'Karnataka',
          district: 'Mysuru',
          market: 'Nanjangud',
          min_price: '3100',
          max_price: '3500',
          modal_price: '3300',
          unit: 'Rs/Quintal',
          arrival_date: todayDdMmYyyy
        },
        {
          commodity: 'Ragi (Finger Millet)',
          variety: 'Hybrid',
          state: 'Karnataka',
          district: 'Mandya',
          market: 'Maddur',
          min_price: '3200',
          max_price: '3600',
          modal_price: '3450',
          unit: 'Rs/Quintal',
          arrival_date: todayDdMmYyyy
        },
        {
          commodity: 'Ragi (Finger Millet)',
          state: 'Karnataka',
          district: 'Mandya',
          market: 'Bad Unit Market',
          min_price: '35',
          max_price: '40',
          modal_price: '38',
          unit: 'Rs/Kg',
          arrival_date: todayDdMmYyyy
        }
      ]
    });
  };

  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: 'test_key', cedaApiKey: '' });
  const { app } = createApp({ config, fetchImpl: mockFetch });

  await withServer(app, async (base) => {
    const r1 = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.ok, true);
    assert.equal(d1.data_status, 'live');
    assert.equal(d1.is_delayed, false);
    assert.equal(d1.count, 2);
    assert.equal(d1.skipped_incompatible_units, 1);
    assert.equal(d1.records[0].district, 'Mandya');
    assert.equal(d1.records[0].market, 'Maddur');
    assert.equal(d1.records[0].variety, 'Hybrid');
    assert.equal(d1.records[0].modal_price, 3450);

    // Second call hits cache without another upstream fetch
    const r2 = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
    const d2 = await r2.json();
    assert.equal(d2.data_status, 'cached');
    assert.equal(upstreamCalls, 1);
  }, tmpDir);
});

test('classifyDailyFreshness marks older dates as delayed', () => {
  const fresh = classifyDailyFreshness('2020-01-15');
  assert.equal(fresh.status, 'delayed');
  assert.equal(fresh.isDelayed, true);
});

test('GET /api/markets/prices falls back to optional CEDA OpenAPI 3.0 recent prices when data.gov.in is unreachable', async () => {
  const cedaCalls = [];
  const mockFetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('api.data.gov.in')) {
      const err = new Error('connect ECONNREFUSED 164.100.61.198:443');
      err.code = 'ECONNREFUSED';
      throw err;
    }
    cedaCalls.push({ url: u, method: opts.method || 'GET', headers: opts.headers, body: opts.body });
    assert.equal(opts.headers.Authorization, 'Bearer ceda_jwt_token');

    if (u.endsWith('/agmarknet/commodities')) {
      return jsonResponse({ commodities: [{ id: 162, name: 'Ragi (Finger Millet)' }] });
    }
    if (u.endsWith('/agmarknet/geographies')) {
      return jsonResponse({
        geographies: [
          {
            state_id: 29,
            state_name: 'Karnataka',
            districts: [
              { district_id: 573, district_name: 'Mandya' },
              { district_id: 577, district_name: 'Mysuru' }
            ]
          }
        ]
      });
    }
    if (u.endsWith('/agmarknet/markets')) {
      const payload = JSON.parse(opts.body);
      assert.equal(payload.commodity_id, 162);
      assert.equal(payload.state_id, 29);
      assert.equal(payload.indicator, 'price');
      return jsonResponse({
        data: [{ market_id: 901, market_name: 'Mandya APMC' }]
      });
    }
    if (u.endsWith('/agmarknet/prices')) {
      const payload = JSON.parse(opts.body);
      assert.equal(payload.commodity_id, 162);
      assert.equal(payload.state_id, 29);
      assert.deepEqual(payload.district_id, [573]);
      assert.match(payload.from_date, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(payload.to_date, /^\d{4}-\d{2}-\d{2}$/);
      return jsonResponse({
        data: [
          {
            date: '2025-11-18',
            census_district_id: 573,
            market_id: 901,
            min_price: 3150,
            max_price: 3550,
            modal_price: 3400
          }
        ]
      });
    }
    throw new Error(`Unexpected URL ${u}`);
  };

  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'key_blocked',
    cedaApiKey: 'Bearer ceda_jwt_token'
  });
  const { app } = createApp({ config, fetchImpl: mockFetch });

  await withServer(app, async (base) => {
    const resp = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi&date_from=2025-11-18&date_to=2025-11-18`);
    assert.equal(resp.status, 200);
    const data = await resp.json();
    assert.equal(data.ok, true);
    assert.equal(data.data_status, 'delayed');
    assert.equal(data.is_delayed, true);
    assert.equal(data.reporting_date, '2025-11-18');
    assert.equal(data.records[0].market, 'Mandya APMC');
    assert.equal(data.records[0].state, 'Karnataka');
    assert.equal(data.records[0].district, 'Mandya');
    assert.equal(data.records[0].unit, 'INR/quintal');
    assert.equal(data.records[0].modal_price, 3400);
    assert.ok(cedaCalls.some((c) => c.url.endsWith('/agmarknet/prices')));

    const geoResp = await fetch(`${base}/api/markets/ceda/geographies?state=Karnataka`);
    assert.equal(geoResp.status, 200);
    const geoJson = await geoResp.json();
    assert.equal(geoJson.ok, true);
    assert.equal(geoJson.geographies[0].state_name, 'Karnataka');

    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('id="mandi-state-select"'));
    assert.ok(indexHtml.includes('id="mandi-date-input"'));
    assert.ok(indexHtml.includes('CEDA Ashoka Agri Market Data API'));
  }, tmpDir);
});

test('Input validation rejects bad query parameters and unknown strict commodities', async () => {
  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    const rBadLimit = await fetch(`${base}/api/markets/prices?limit=999`);
    assert.equal(rBadLimit.status, 400);

    const rBadDate = await fetch(`${base}/api/markets/prices?date_from=2025-02-31`);
    assert.equal(rBadDate.status, 400);

    const rBadChars = await fetch(`${base}/api/markets/prices?commodity=<script>`);
    assert.equal(rBadChars.status, 400);

    const rUnknownStrict = await fetch(`${base}/api/markets/prices?commodity=Dragonfruit&strict_commodity=true`);
    assert.equal(rUnknownStrict.status, 404);

    const rMissingHistComm = await fetch(`${base}/api/markets/prices/history`);
    assert.equal(rMissingHistComm.status, 400);
  }, tmpDir);
});

test('Locations, APMC reference, commodities, config endpoints and hidden file protection work', async () => {
  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    const loc = await (await fetch(`${base}/api/markets/locations?state=Karnataka`)).json();
    assert.equal(loc.states.Karnataka[0], 'Mandya');

    const apmc = await (await fetch(`${base}/api/markets/apmc?district=Mandya`)).json();
    assert.equal(apmc.ok, true);
    assert.equal(apmc.data_status, 'reference');
    assert.ok(apmc.markets.includes('Maddur'));

    const cfg = await (await fetch(`${base}/api/markets/config`)).json();
    assert.equal(cfg.ok, true);
    assert.equal(cfg.config.suitabilityThreshold.minSuitableScore, 55);

    const envRes = await fetch(`${base}/.env`);
    assert.equal(envRes.status, 404);

    const srvRes = await fetch(`${base}/server.js`);
    assert.equal(srvRes.status, 404);
  }, tmpDir);
});

test('market_intel.js enforces suitability-first filtering, risk CV thresholds, backtest, ranking reasons and honest profit rules', () => {
  const scored = [
    { crop: { id: 'watermelon' }, score: 40, rainfallDistance: 300, waterDiff: 1, profit: { complete: true, totalProfit: 90000 } },
    { crop: { id: 'ragi' }, score: 85, rainfallDistance: 0, waterDiff: 0, profit: { complete: false, totalProfit: null } },
    { crop: { id: 'maize' }, score: 70, rainfallDistance: 50, waterDiff: 0, profit: { complete: true, totalProfit: 32000 } }
  ];
  const { suitable, excluded } = filterSuitableCrops(scored, 55);
  assert.equal(suitable.length, 2);
  assert.equal(excluded[0].crop.id, 'watermelon');

  const ranked = rankSuitableCrops(suitable);
  assert.equal(ranked[0].crop.id, 'maize');

  const whyRank = compareRankReasons(
    { score: 92, rainfallDistance: 0, waterDiff: 0, profit: { complete: false } },
    { score: 77, rainfallDistance: 100, waterDiff: 1, profit: { complete: false } }
  );
  assert.equal(whyRank.reasonType, 'higher_suitability');
  assert.equal(whyRank.scoreDiff, 15);

  const conf = buildCropConfidenceAndRisks(
    {
      crop: { id: 'rice', waterNeed: 3 },
      score: 72,
      metrics: { soilExact: true, seasonExact: true, rainfallDistance: 120, waterDiff: 1 },
      dailyRecords: [],
      histSummary: { hasData: false },
      riskInfo: { level: 'insufficient' },
      assumption: { yieldPerAcre: '', costPerAcreINR: '' }
    },
    { irrigationMethod: 'rainfed' }
  );
  assert.ok(conf.risks.some((r) => r.code === 'rainfall_gap' && r.mm === 120));
  assert.ok(conf.risks.some((r) => r.code === 'rainfed_water_risk'));
  assert.ok(conf.missingInfo.includes('apmc_daily_price'));
  assert.ok(conf.missingInfo.includes('local_yield_cost'));

  const harvest = estimateHarvestMonth('2026-06-15', { min: 100, max: 120 });
  assert.equal(harvest.harvestMonth, 10);

  const history = [
    { reporting_date: '2021-10-10', modal_price: 2900, unit: 'INR/quintal' },
    { reporting_date: '2022-10-10', modal_price: 3000, unit: 'INR/quintal' },
    { reporting_date: '2023-10-10', modal_price: 3100, unit: 'INR/quintal' },
    { reporting_date: '2024-10-10', modal_price: 3200, unit: 'INR/quintal' },
    { reporting_date: '2025-10-10', modal_price: 3350, unit: 'INR/quintal' }
  ];
  const summary = summarizeHistoricalPrices(history);
  assert.equal(summary.hasData, true);
  assert.equal(summary.yearsCount, 5);

  const risk = calculateCvRisk(summary, 10, DEFAULT_MARKET_CONFIG.riskThresholds);
  assert.equal(risk.level, 'low');

  const estimate = calculateHarvestEstimate(summary, 10, DEFAULT_MARKET_CONFIG);
  assert.equal(estimate.available, true);
  assert.ok(estimate.expected > 2800);

  const backtest = runWalkForwardBacktest(summary, 10, 4);
  assert.equal(backtest.available, true);
  assert.equal(backtest.testedYears, 3);

  const incompleteProfit = calculateProfitEstimate({
    yieldPerAcre: '',
    costPerAcreINR: 20000,
    expectedPricePerQtl: 3400,
    landSizeAcres: 2
  });
  assert.equal(incompleteProfit.complete, false);

  const fullProfit = calculateProfitEstimate({
    yieldPerAcre: 12,
    costPerAcreINR: 18000,
    expectedPricePerQtl: 3400,
    landSizeAcres: 2
  });
  assert.equal(fullProfit.complete, true);
  assert.equal(fullProfit.revenuePerAcre, 40800);
  assert.equal(fullProfit.profitPerAcre, 22800);
  assert.equal(fullProfit.totalProfit, 45600);
});

test('soil_interpreter.js classifies SHC pH/OC/NPK accurately and checks crop pH compatibility', () => {
  const report = interpretSoilHealth({ ph: '5.1', oc: '0.35', n: '210', p: '18', k: '300' }, 'red');
  assert.equal(report.hasAnyInput, true);
  assert.equal(report.metrics.ph.level, 'strongly_acidic');
  assert.equal(report.metrics.oc.level, 'low');
  assert.equal(report.metrics.n.level, 'low');
  assert.equal(report.metrics.p.level, 'medium');
  assert.equal(report.metrics.k.level, 'high');
  assert.equal(report.expertNeeded, true);

  const ragiAcidic = assessCropSoilCompatibility('ragi', { ph: '5.1' }, 'red');
  assert.equal(ragiAcidic.phStatus, 'favorable');

  const chickpeaAcidic = assessCropSoilCompatibility('chickpea', { ph: '5.1' }, 'red');
  assert.equal(chickpeaAcidic.phStatus, 'mismatch');
  assert.equal(chickpeaAcidic.nitrogenFixer, true);
});

test('voice_assistant.js routes multilingual intents and never invents unavailable mandi prices', () => {
  assert.equal(matchVoiceIntent('ಮಂಡಿ ಬೆಲೆ ಎಷ್ಟು?').intent, 'price');
  assert.equal(matchVoiceIntent('मंडी भाव बताओ').intent, 'price');
  assert.equal(matchVoiceIntent('Should I sow now?').intent, 'sow');
  assert.equal(matchVoiceIntent('Will it rain?').intent, 'weather');

  const ans = buildVoiceAssistantAnswer('price', {
    t: {
      voice_ans_price_unavail_tpl: 'Daily mandi unavailable for {crop}. MSP: {msp}',
      msp_none_crop: 'No MSP',
      crops: { ragi: { name: 'Ragi' } }
    },
    lang: 'en',
    district: 'Mandya',
    recommendations: [{ crop: { id: 'ragi', mspINR: { value: 5205, year: 'KMS 2026-27' } }, score: 85 }],
    marketDataByCrop: {},
    marketMode: 'unavailable',
    formatINR: (n) => `₹${n}`,
    formatTemplate: (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
  });
  assert.equal(ans.targetSectionId, 'mandi-dashboard');
  assert.match(ans.text, /5205/);
});

test('Frontend assets never contain server API key names or raw upstream tokens', () => {
  const clientFiles = [
    'index.html',
    'script.js',
    'market_intel.js',
    'soil_interpreter.js',
    'cultivation_advisor.js',
    'harvest_market_advisor.js',
    'voice_assistant.js',
    'translations.js'
  ];
  for (const rel of clientFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
    assert.equal(content.includes('DATA_GOV_IN_API_KEY'), false, `${rel} mentions DATA_GOV_IN_API_KEY`);
    assert.equal(content.includes('CEDA_API_KEY'), false, `${rel} mentions CEDA_API_KEY`);
    assert.equal(content.includes('ADMIN_PASSCODE'), false, `${rel} mentions ADMIN_PASSCODE`);
    assert.equal(content.includes('GEMINI_API_KEY'), false, `${rel} mentions GEMINI_API_KEY`);
    assert.equal(content.includes('@google/genai'), false, `${rel} imports @google/genai`);
  }
});

test('translations.js maintains key parity across en, kn, and hi for UI data-i18n attributes', async () => {
  const vm = await import('node:vm');
  const code = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  const tr = sandbox.window.TRANSLATIONS;
  assert.ok(tr && tr.en && tr.kn && tr.hi);

  const flattenKeys = (obj, prefix = '') => {
    const out = [];
    for (const [k, v] of Object.entries(obj)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        out.push(...flattenKeys(v, p));
      } else {
        out.push(p);
      }
    }
    return out;
  };

  const enSet = new Set(flattenKeys(tr.en));
  const knSet = new Set(flattenKeys(tr.kn));
  const hiSet = new Set(flattenKeys(tr.hi));

  for (const k of enSet) {
    assert.ok(knSet.has(k), `Missing Kannada translation key: ${k}`);
    assert.ok(hiSet.has(k), `Missing Hindi translation key: ${k}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  const attrMatches = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  for (const key of attrMatches) {
    assert.ok(enSet.has(key), `HTML data-i18n="${key}" missing from en translations`);
  }
});

test('cultivation_advisor.js computes growth calendar dates, weather-aware irrigation, and safe symptom guidance', () => {
  const calendarJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/calendar.json'), 'utf-8'));
  const irrigationJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/irrigation.json'), 'utf-8'));
  const diseasesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/diseases.json'), 'utf-8'));

  // Growth calendar for rice at Day 30
  const cal = computeGrowthCalendar('rice', '2026-06-01', calendarJson, '2026-07-01');
  assert.equal(cal.daysSinceSowing, 30);
  assert.equal(cal.phaseStatus, 'in_season');
  assert.equal(cal.currentStage.stage, 'growth_monitoring');
  assert.equal(cal.isFallbackSchedule, false);
  assert.equal(cal.stages[0].status, 'done');
  assert.equal(cal.stages[2].status, 'current');
  assert.equal(cal.stages[2].startDateISO, '2026-06-21');

  // Pre-sowing and fallback crop schedule check
  const preCal = computeGrowthCalendar('chickpea', '2026-07-01', calendarJson, '2026-06-01');
  assert.equal(preCal.daysSinceSowing, -30);
  assert.equal(preCal.phaseStatus, 'pre_sowing');
  assert.equal(preCal.isFallbackSchedule, true);

  // Weather-aware irrigation: hold when 7-day rain >= rainReductionThresholdMm (20mm)
  const holdIrrig = evaluateIrrigationAdvice({
    crop: { id: 'rice', durationDays: { min: 110, max: 140 }, waterNeed: 3 },
    irrigationData: irrigationJson,
    irrigationMethod: 'drip_sprinkler',
    soilType: 'black',
    daysSinceSowing: 35,
    weatherForecast: { totalRain7d: 32, maxDailyRain: 18, maxTemp7d: 31 },
    weatherMode: 'live'
  });
  assert.equal(holdIrrig.weatherAction, 'hold_rain_expected');
  assert.equal(holdIrrig.irrigationStage, 'vegetative');
  assert.equal(holdIrrig.dripMethodMismatch, true);
  assert.equal(holdIrrig.soilRetentionType, 'high_retention');

  // Dry spell & unavailable weather states
  const dryIrrig = evaluateIrrigationAdvice({
    crop: { id: 'ragi', durationDays: { min: 100, max: 120 }, waterNeed: 1 },
    irrigationData: irrigationJson,
    irrigationMethod: 'rainfed',
    soilType: 'red',
    daysSinceSowing: 68,
    weatherForecast: { totalRain7d: 2, maxDailyRain: 2, maxTemp7d: 39 },
    weatherMode: 'live'
  });
  assert.equal(dryIrrig.weatherAction, 'irrigate_dry_spell');
  assert.equal(dryIrrig.irrigationStage, 'flowering');
  assert.equal(dryIrrig.highHeatStress, true);
  assert.equal(dryIrrig.soilRetentionType, 'fast_draining');

  const offlineIrrig = evaluateIrrigationAdvice({
    crop: { id: 'ragi', durationDays: { min: 100, max: 120 }, waterNeed: 1 },
    irrigationData: irrigationJson,
    weatherForecast: null,
    weatherMode: 'unavailable'
  });
  assert.equal(offlineIrrig.weatherAction, 'weather_unavailable');

  // Safe symptom checklist with Soil Health Card cross-note
  const sym = evaluateSymptomChecklist(['leaf_spot', 'yellowing_chlorosis'], diseasesJson, {
    metrics: { n: { level: 'low' } }
  });
  assert.equal(sym.selectedCount, 2);
  assert.equal(sym.isDiagnostic, false);
  assert.equal(sym.requiresOfficerConfirmation, true);
  assert.equal(sym.helpline, '1800-180-1551');
  assert.equal(sym.findings[0].fromDiseasesJson, true);
  assert.equal(sym.findings[1].soilCrossNote, 'low_n_or_oc');
});

test('harvest_market_advisor.js evaluates harvest readiness, nearby markets vs MSP, net proceeds, and schemes', () => {
  const schemesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/schemes.json'), 'utf-8'));

  // Harvest readiness in harvest window with rain delay risk
  const readiness = evaluateHarvestReadiness({
    crop: {
      id: 'ragi',
      durationDays: { min: 100, max: 120 },
      mspINR: { value: 5205, year: 'KMS 2026-27' }
    },
    sowingDateISO: '2026-06-01',
    weatherForecast: { totalRain7d: 32, maxDailyRain: 20, maxTemp7d: 29 },
    weatherMode: 'live',
    referenceDateISO: '2026-09-15'
  });
  assert.equal(readiness.daysSinceSowing, 106);
  assert.equal(readiness.readinessStatus, 'in_harvest_window');
  assert.equal(readiness.weatherStatus, 'rain_delay_risk');

  // Nearby market comparison & MSP gap
  const mktSummary = summarizeNearbyMarketOptions({
    crop: { id: 'ragi', mspINR: { value: 5205, year: 'KMS 2026-27' } },
    records: [
      { market: 'Maddur', district: 'Mandya', modal_price: 5000, reporting_date: '2026-12-07' },
      { market: 'Mysuru APMC', district: 'Mysuru', modal_price: 5400, reporting_date: '2026-12-07' }
    ]
  });
  assert.equal(mktSummary.hasMarketRecords, true);
  assert.equal(mktSummary.bestMarket.market, 'Mysuru APMC');
  assert.equal(mktSummary.lowestMarket.market, 'Maddur');
  assert.equal(mktSummary.spreadINR, 400);
  assert.equal(mktSummary.vsMspINR, 195);

  // Net sale proceeds after transport, mandi fees & storage
  const net = calculateNetSaleComparison({
    quantityQtl: 20,
    pricePerQtl: 5400,
    transportCostINR: 2500,
    mandiFeeINR: 1000,
    storageCostINR: 500,
    markets: mktSummary.sortedMarkets
  });
  assert.equal(net.hasValidInputs, true);
  assert.equal(net.grossRevenueINR, 108000);
  assert.equal(net.totalPostHarvestCostINR, 4000);
  assert.equal(net.netProceedsINR, 104000);
  assert.equal(net.netPerQtlINR, 5200);
  assert.equal(net.marketComparisons.length, 2);

  // Schemes filtering by state
  const kaSchemes = filterRelevantSchemes(schemesJson, { stateKey: 'karnataka', farmerCategory: 'small' });
  assert.equal(kaSchemes.schemes.length, 4);
  const mhSchemes = filterRelevantSchemes(schemesJson, { stateKey: 'maharashtra', farmerCategory: 'small' });
  assert.equal(mhSchemes.schemes.length, 3);
});

test('Farmer Account 2-option entry, direct 7-field registration without OTP, SQLite persistence, and no sessionStorage token leakage', async () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scriptJs = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
  assert.equal(scriptJs.includes('sessionStorage'), false, 'Client script.js must not store session tokens in sessionStorage');

  // Verify OTP flows are completely removed from frontend
  assert.equal(/reg-send-otp-btn|reg-verify-otp-btn|forgot-send-otp-btn|reg-otp-code/i.test(indexHtml), false);
  assert.equal(/\/api\/auth\/otp/i.test(scriptJs), false);

  const acctMatch = indexHtml.match(/<section id="page-account"[\s\S]*?<\/section>/);
  assert.ok(acctMatch, 'Expected #page-account section in index.html');
  const acctHtml = acctMatch[0];
  assert.ok(acctHtml.includes('id="auth-choice-view"'));
  assert.equal(/id="auth-choice-view"[^>]*\bhidden\b/.test(acctHtml), false, 'Initial #auth-choice-view must be visible');
  for (const hiddenId of ['auth-login-view', 'auth-register-view', 'auth-forgot-view', 'auth-reg-success-view', 'auth-logged-in-view']) {
    const tagRe = new RegExp(`id="${hiddenId}"[^>]*\\bhidden\\b`);
    assert.ok(tagRe.test(acctHtml), `Expected #${hiddenId} to start hidden on initial account view`);
  }
  const choiceMatch = acctHtml.match(/<div id="auth-choice-view"[\s\S]*?(?=<!-- View 2:)/);
  assert.ok(choiceMatch, 'Expected #auth-choice-view block');
  assert.ok(choiceMatch[0].includes('id="auth-choice-signin-btn"'));
  assert.ok(choiceMatch[0].includes('id="auth-choice-register-btn"'));
  assert.equal(choiceMatch[0].includes('<form'), false, 'Initial choice view must contain ONLY Sign In & New Registration buttons');

  const regBtnMatch = acctHtml.match(/<button[^>]*id="register-submit-btn"[^>]*>/);
  assert.ok(regBtnMatch, 'Expected #register-submit-btn in registration view');
  assert.equal(/\bdisabled\b/.test(regBtnMatch[0]), false, 'Registration submit button must not be disabled');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agroguide-auth-'));
  const dbPath = path.join(tmpDir, 'agroguide.db');
  const config = {
    storedPricesPath: path.join(tmpDir, 'stored_mandi_prices.json'),
    adminAuthPath: path.join(tmpDir, '.admin_auth.json'),
    dbPath,
    sessionSecret: 'test-session-secret-0123456789'
  };

  try {
    const { app: app1 } = createApp({ config });
    let token = '';

    await withServer(app1, async (base) => {
      const unauth = await fetch(`${base}/api/auth/me`);
      assert.equal(unauth.status, 401);

      // Removed OTP endpoints return 404
      const otpStatusRes = await fetch(`${base}/api/auth/otp/status`);
      assert.equal(otpStatusRes.status, 404);
      const otpSendRes = await fetch(`${base}/api/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9876543210', purpose: 'register' })
      });
      assert.equal(otpSendRes.status, 404);

      // Forgot password does not pretend email/SMS verification works or allow insecure unauth overwrite
      const forgotRes = await fetch(`${base}/api/auth/forgot-password`, { method: 'POST' });
      assert.equal(forgotRes.status, 400);
      const forgotJson = await forgotRes.json();
      assert.equal(forgotJson.errorCode, 'SELF_RESET_UNAVAILABLE');

      // Mismatched confirmPassword rejected cleanly
      const mismatch = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ravi Kumar',
          mobileOrEmail: '9876543210',
          password: 'password123',
          confirmPassword: 'different123',
          state: 'karnataka',
          city: 'Mandya',
          village: 'Maddur'
        })
      });
      assert.equal(mismatch.status, 400);

      // Missing village rejected cleanly
      const missingVillage = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ravi Kumar',
          mobileOrEmail: '9876543210',
          password: 'password123',
          confirmPassword: 'password123',
          state: 'karnataka',
          city: 'Mandya',
          village: ''
        })
      });
      assert.equal(missingVillage.status, 400);

      // Valid 7-field registration succeeds directly (201) without OTP and does NOT auto-sign in
      const reg = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ravi Kumar',
          mobileOrEmail: '9876543210',
          password: 'password123',
          confirmPassword: 'password123',
          state: 'karnataka',
          city: 'Mandya',
          village: 'Maddur'
        })
      });
      assert.equal(reg.status, 201);
      const regData = await reg.json();
      assert.equal(regData.ok, true);
      assert.equal(regData.registered, true);
      assert.equal(Boolean(regData.token), false, 'Registration must not auto-sign in');
      assert.equal(regData.farmer.name, 'Ravi Kumar');
      assert.equal(regData.farmer.district, 'Mandya');
      assert.equal(regData.farmer.village, 'Maddur');

      // Duplicate mobile/email registration returns 409
      const dupReg = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ravi Clone',
          mobileOrEmail: '9876543210',
          password: 'password123',
          confirmPassword: 'password123',
          state: 'karnataka',
          city: 'Mandya',
          village: 'Maddur'
        })
      });
      assert.equal(dupReg.status, 409);

      // Proceed to Sign In explicitly
      const loginRes = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9876543210', password: 'password123' })
      });
      assert.equal(loginRes.status, 200);
      const loginData = await loginRes.json();
      assert.ok(loginData.token);
      token = loginData.token;

      const updateRes = await fetch(`${base}/api/farmer/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          taluk: 'Maddur',
          village: 'Koppa',
          landSizeAcres: 3.5,
          preferredLang: 'kn'
        })
      });
      assert.equal(updateRes.status, 200);
      const upData = await updateRes.json();
      assert.equal(upData.farmer.village, 'Koppa');
      assert.equal(upData.farmer.landSizeAcres, 3.5);
      assert.equal(upData.farmer.preferredLang, 'kn');

      // Authenticated password change works
      const chPwRes = await fetch(`${base}/api/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          currentPassword: 'password123',
          newPassword: 'updatedpassword789',
          confirmPassword: 'updatedpassword789'
        })
      });
      assert.equal(chPwRes.status, 200);
    });

    // Restart app against same SQLite DB file and verify persisted profile & changed password
    const { app: app2 } = createApp({ config });
    await withServer(app2, async (base) => {
      const badLogin = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9876543210', password: 'password123' })
      });
      assert.equal(badLogin.status, 401);

      const goodLogin = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9876543210', password: 'updatedpassword789' })
      });
      assert.equal(goodLogin.status, 200);
      const loginJson = await goodLogin.json();
      assert.equal(loginJson.farmer.village, 'Koppa');
      assert.equal(loginJson.farmer.preferredLang, 'kn');
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Two-layer AI Farmer Assistant: Gemini online + offline farming knowledge fallback, SQLite persistence, and isolation', async () => {
  const { tmpDir, config } = makeTempStoreConfig({
    geminiApiKey: '',
    dbPath: path.join(os.tmpdir(), `agroguide-chat-${Date.now()}.db`)
  });

  async function registerAndLogin(base, { name, identifier, district, village, password = 'password123' }) {
    const regRes = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mobileOrEmail: identifier,
        password,
        confirmPassword: password,
        state: 'karnataka',
        district,
        village
      })
    });
    assert.equal(regRes.status, 201);
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });
    assert.equal(loginRes.status, 200);
    return loginRes.json();
  }

  try {
    const { app: noKeyApp } = createApp({ config });
    await withServer(noKeyApp, async (base) => {
      const st = await (await fetch(`${base}/api/chat/status`)).json();
      assert.equal(st.geminiConfigured, false);
      assert.equal(st.offlineKnowledgeAvailable, true);

      const authA = await registerAndLogin(base, {
        name: 'Savitha',
        identifier: 'savitha@example.com',
        district: 'Mysuru',
        village: 'Nanjangud'
      });

      const conv = await (
        await fetch(`${base}/api/chat/conversations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authA.token}`
          },
          body: JSON.stringify({ language: 'kn' })
        })
      ).json();
      assert.ok(conv.conversation.id);

      // Supported Kannada farming query falls back to Layer 2 and persists in SQLite
      const fallbackMsg = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authA.token}`
        },
        body: JSON.stringify({ message: 'ನನ್ನ ಮಣ್ಣಿಗೆ ಯಾವ ಬೆಳೆ ಸೂಕ್ತ?', language: 'kn' })
      });
      assert.equal(fallbackMsg.status, 201);
      const fallbackJson = await fallbackMsg.json();
      assert.equal(fallbackJson.ok, true);
      assert.equal(fallbackJson.fallbackUsed, true);
      assert.equal(fallbackJson.fallbackReason, 'MISSING_API_KEY');
      assert.equal(fallbackJson.sourceLabel, 'AgroGuide Farming Knowledge – Offline Answer');
      assert.equal(fallbackJson.assistantMessage.source, 'agroguide_knowledge_offline');

      // Off-topic question without Gemini key and outside offline KB still fails honestly with 503
      const unavailMsg = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authA.token}`
        },
        body: JSON.stringify({ message: 'What is the orbital velocity of Mars?', language: 'en' })
      });
      assert.equal(unavailMsg.status, 503);
      const unavailJson = await unavailMsg.json();
      assert.equal(unavailJson.configured, false);
      assert.equal(unavailJson.offlineMatched, false);
    });

    // Now test configured Gemini client + cross-farmer ownership isolation
    const promptsSeen = [];
    const mockAiFactory = () => ({
      models: {
        generateContent: async ({ model, contents, config: genCfg }) => {
          promptsSeen.push({ model, contents, sys: genCfg.systemInstruction });
          return { text: 'ರಾಗಿ ಬಿತ್ತನೆಗೆ ಮಣ್ಣಿನ ತೇವಾಂಶ ಮತ್ತು 7 ದಿನದ ಮಳೆ ನೋಡಿ ನಿರ್ಧರಿಸಿ.' };
        }
      }
    });

    const { app: chatApp } = createApp({ config, aiClientFactory: mockAiFactory });
    await withServer(chatApp, async (base) => {
      const loginA = await (
        await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'savitha@example.com', password: 'password123' })
        })
      ).json();

      const regB = await registerAndLogin(base, {
        name: 'Mahesh',
        identifier: '9123456789',
        district: 'Mandya',
        village: 'Holalu'
      });

      const listA = await (
        await fetch(`${base}/api/chat/conversations`, {
          headers: { Authorization: `Bearer ${loginA.token}` }
        })
      ).json();
      const convIdA = listA.conversations[0].id;

      const replyRes = await fetch(`${base}/api/chat/conversations/${convIdA}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginA.token}`
        },
        body: JSON.stringify({
          message: 'ರಾಗಿ ಬಿತ್ತನೆ ಸಲಹೆ ಕೊಡಿ',
          language: 'kn',
          context: { soil: 'Red', season: 'Kharif', selectedCrop: 'Ragi' }
        })
      });
      assert.equal(replyRes.status, 201);
      const replyJson = await replyRes.json();
      // Conversation already had 2 offline fallback turns + 2 new Gemini turns = 4 turns
      assert.equal(replyJson.conversation.messages.length, 4);
      assert.equal(replyJson.conversation.messages[1].source, 'agroguide_knowledge_offline');
      assert.equal(promptsSeen[0].model, 'gemini-4-hydrogen');
      assert.match(promptsSeen[0].sys, /Kannada/);

      // Next turn: verify multi-turn history is forwarded to Gemini & language matching works in Hindi too
      const turn2Res = await fetch(`${base}/api/chat/conversations/${convIdA}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginA.token}`
        },
        body: JSON.stringify({
          message: 'सिंचाई कब करें?',
          language: 'hi',
          context: { soil: 'Red', season: 'Kharif', selectedCrop: 'Ragi' }
        })
      });
      assert.equal(turn2Res.status, 201);
      const turn2Json = await turn2Res.json();
      assert.equal(turn2Json.conversation.messages.length, 6);
      assert.equal(promptsSeen[1].contents.length, 5);
      assert.equal(promptsSeen[1].contents[0].role, 'user');
      assert.equal(promptsSeen[1].contents[1].role, 'model');
      assert.match(promptsSeen[1].sys, /Hindi/);

      // Farmer B must NOT see Farmer A's chat
      const hijack = await fetch(`${base}/api/chat/conversations/${convIdA}`, {
        headers: { Authorization: `Bearer ${regB.token}` }
      });
      assert.equal(hijack.status, 404);
    });

    // Verify clear error classification for invalid key, quota exceeded, and network failures on unmatched queries (without leaking keys)
    let forcedMode = 'invalid_key';
    const errAiFactory = () => ({
      models: {
        generateContent: async () => {
          if (forcedMode === 'invalid_key') {
            const e = new Error('API_KEY_INVALID for dummy-secret-never-leak');
            e.status = 400;
            throw e;
          }
          if (forcedMode === 'quota') {
            const e = new Error('RESOURCE_EXHAUSTED');
            e.status = 429;
            throw e;
          }
          const e = new Error('fetch failed');
          e.code = 'ECONNREFUSED';
          throw e;
        }
      }
    });

    const prevAgro = process.env.AGROGUIDE;
    process.env.AGROGUIDE = 'dummy-secret-never-leak';
    const { buildConfig } = await import('../server.js');
    const cfgFromEnv = buildConfig({ storedPricesPath: config.storedPricesPath, dbPath: config.dbPath });
    assert.equal(cfgFromEnv.geminiApiKey, 'dummy-secret-never-leak');
    if (prevAgro === undefined) delete process.env.AGROGUIDE;
    else process.env.AGROGUIDE = prevAgro;

    const { app: errApp } = createApp({ config: { ...config, geminiApiKey: 'dummy-secret-never-leak' }, aiClientFactory: errAiFactory });
    await withServer(errApp, async (base) => {
      const loginA = await (
        await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'savitha@example.com', password: 'password123' })
        })
      ).json();
      const conv = await (
        await fetch(`${base}/api/chat/conversations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginA.token}` },
          body: JSON.stringify({ language: 'en' })
        })
      ).json();

      forcedMode = 'invalid_key';
      const rInvalid = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginA.token}` },
        body: JSON.stringify({ message: 'Orbital velocity of Mars xyz', language: 'en' })
      });
      assert.equal(rInvalid.status, 502);
      const jInvalid = await rInvalid.json();
      assert.equal(jInvalid.errorCode, 'INVALID_API_KEY');
      assert.equal(jInvalid.offlineMatched, false);
      assert.equal(jInvalid.message.includes('dummy-secret-never-leak'), false);

      forcedMode = 'quota';
      const rQuota = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginA.token}` },
        body: JSON.stringify({ message: 'Orbital velocity of Mars xyz', language: 'en' })
      });
      assert.equal(rQuota.status, 429);
      const jQuota = await rQuota.json();
      assert.equal(jQuota.errorCode, 'QUOTA_EXCEEDED');

      forcedMode = 'network';
      const rNet = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginA.token}` },
        body: JSON.stringify({ message: 'Orbital velocity of Mars xyz', language: 'en' })
      });
      assert.equal(rNet.status, 504);
      const jNet = await rNet.json();
      assert.equal(jNet.errorCode, 'NETWORK_ERROR');
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(config.dbPath, { force: true });
  }
});

test('Location hierarchy, reverse geocode, SPA routes, static blocking, and script.js import safety', async () => {
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('nominatim.openstreetmap.org/reverse')) {
      return jsonResponse({
        display_name: 'Maddur, Mandya District, Karnataka, India',
        address: {
          village: 'Maddur',
          subdistrict: 'Maddur',
          state_district: 'Mandya District',
          state: 'Karnataka'
        }
      });
    }
    if (u.includes('geocoding-api.open-meteo.com')) {
      return jsonResponse({
        results: [{ name: 'Holalu', admin1: 'Karnataka', admin2: 'Mandya', latitude: 12.56, longitude: 76.84 }]
      });
    }
    throw new Error(`Unexpected URL ${u}`);
  };

  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '' });
  const { app } = createApp({ config, fetchImpl: mockFetch });

  await withServer(app, async (base) => {
    const hier = await (await fetch(`${base}/api/locations/hierarchy`)).json();
    assert.equal(hier.ok, true);
    assert.equal(hier.states[0].key, 'karnataka');
    assert.equal(hier.states[0].districts[0].name, 'Mandya');

    const rev = await (await fetch(`${base}/api/locations/reverse?lat=12.58&lon=77.04`)).json();
    assert.equal(rev.ok, true);
    assert.equal(rev.location.district, 'Mandya');
    assert.equal(rev.location.village, 'Maddur');

    const srch = await (await fetch(`${base}/api/locations/search?q=Holalu`)).json();
    assert.equal(srch.ok, true);
    assert.equal(srch.results[0].name, 'Holalu');

    for (const spaPath of ['/find-crop', '/crop-guide', '/location-weather', '/chatbot', '/calendar', '/account', '/market']) {
      const r = await fetch(`${base}${spaPath}`);
      assert.equal(r.status, 200, `${spaPath} did not return 200`);
      const text = await r.text();
      assert.match(text, /AgroGuide/);
    }

    for (const blocked of ['/db.js', '/metadata.json', '/data/.agroguide.db', '/data/agroguide.db']) {
      const r = await fetch(`${base}${blocked}`);
      assert.equal(r.status, 404, `${blocked} was not blocked with 404`);
    }
  }, tmpDir);

  const clientMod = await import('../script.js');
  assert.equal(typeof clientMod.scoreCrop, 'function');
  assert.equal(typeof clientMod.getTopRecommendations, 'function');
});

test('Guest /api/chat/ask multi-turn endpoint, hardened location reverse/search, and clean homepage HTML invariants', async () => {
  // 1. Verify homepage (#page-home) is a clean landing screen with 9 feature links and no dashboard or Farmer Account card
  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const homeMatch = indexHtml.match(/<section id="page-home"[\s\S]*?<\/section>/);
  assert.ok(homeMatch, 'Expected #page-home section in index.html');
  const homeHtml = homeMatch[0];
  for (const featureHref of [
    '/find-crop',
    '/before-cultivation',
    '/during-cultivation',
    '/before-harvest',
    '/after-harvest',
    '/calendar',
    '/location-weather',
    '/chatbot',
    '/market'
  ]) {
    assert.ok(homeHtml.includes(`href="#${featureHref}"`), `Expected homepage hash link #${featureHref}`);
    assert.ok(homeHtml.includes(`data-route="${featureHref}"`), `Expected homepage data-route ${featureHref}`);
  }
  assert.equal(homeHtml.includes('href="/account"'), false, 'Homepage must not include a Farmer Account card');
  assert.equal(homeHtml.includes('href="#/account"'), false, 'Homepage must not include a Farmer Account hash card');
  assert.equal(homeHtml.includes('dashboard-grid'), false, 'Homepage must not render dashboard-grid');
  assert.equal(homeHtml.includes('dash-weather-summary'), false, 'Homepage must not render weather dashboard cards');
  assert.equal(homeHtml.includes('home-farmer-greeting'), false, 'Homepage must not include home-farmer-greeting');
  assert.ok(indexHtml.includes('id="page-crop-guide"'), 'Dedicated Growing Guide page must exist');
  assert.ok(indexHtml.includes('id="auth-static-notice"'), 'Account page must include static-host unavailable notice');

  // 2. Verify /api/chat/ask without key falls back to Layer 2 offline knowledge for farming questions and fails honestly for off-topic queries
  {
    const { tmpDir, config } = makeTempStoreConfig({ geminiApiKey: '', geminiModel: 'gemini-4-hydrogen' });
    const { app } = createApp({ config });
    await withServer(app, async (base) => {
      const bad = await fetch(`${base}/api/chat/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: '   ', language: 'en' })
      });
      assert.equal(bad.status, 400);

      // Supported farming question falls back cleanly with source label
      const offlineFarm = await fetch(`${base}/api/chat/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'How to improve soil fertility?', language: 'en' })
      });
      assert.equal(offlineFarm.status, 200);
      const offlineJson = await offlineFarm.json();
      assert.equal(offlineJson.ok, true);
      assert.equal(offlineJson.fallbackUsed, true);
      assert.equal(offlineJson.fallbackReason, 'MISSING_API_KEY');
      assert.equal(offlineJson.assistantMessage.source, 'agroguide_knowledge_offline');
      assert.equal(offlineJson.assistantMessage.sourceLabel, 'AgroGuide Farming Knowledge – Offline Answer');

      // Off-topic question cannot fall back cleanly -> 503 MISSING_API_KEY
      const noKey = await fetch(`${base}/api/chat/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'What is the orbital velocity of Mars?', language: 'en' })
      });
      assert.equal(noKey.status, 503);
      const j = await noKey.json();
      assert.equal(j.errorCode, 'MISSING_API_KEY');
      assert.equal(j.offlineMatched, false);
    }, tmpDir);
  }

  // 3. Verify /api/chat/ask with mock AI client forwards history & language + verifies hardened reverse/search location endpoints
  const seenCalls = [];
  const mockAiFactory = () => ({
    models: {
      generateContent: async (params) => {
        seenCalls.push(params);
        return { text: `Mock reply for ${params.model} (${params.contents.length} turns)` };
      }
    }
  });
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('nominatim.openstreetmap.org/reverse')) {
      return jsonResponse({ display_name: '', address: {} });
    }
    if (u.includes('geocoding-api.open-meteo.com')) {
      return jsonResponse({
        results: [
          { name: 'Holalu', admin1: 'OtherState', admin2: 'OtherDist', latitude: 15.0, longitude: 75.0 },
          { name: 'Holalu', admin1: 'Karnataka', admin2: 'Mandya', latitude: 12.56, longitude: 76.84 }
        ]
      });
    }
    throw new Error(`Unexpected URL ${u}`);
  };

  const { tmpDir, config } = makeTempStoreConfig({
    geminiApiKey: 'dummy-guest-test-key',
    geminiModel: 'gemini-4-hydrogen'
  });
  const { app } = createApp({ config, fetchImpl: mockFetch, aiClientFactory: mockAiFactory });

  await withServer(app, async (base) => {
    const askRes = await fetch(`${base}/api/chat/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'ಮತ್ತು ನೀರಾವರಿ ವೇಳಾಪಟ್ಟಿ ಏನು?',
        language: 'kn',
        history: [
          { role: 'user', content: 'ಮಂಡ್ಯದಲ್ಲಿ ರಾಗಿ ಬಿತ್ತನೆ ಯಾವಾಗ?' },
          { role: 'assistant', content: 'ಜೂನ್-ಜುಲೈ ಮುಂಗಾರು ಸೂಕ್ತ.' }
        ],
        context: { activeCropName: 'Ragi', state: 'Karnataka', district: 'Mandya' }
      })
    });
    assert.equal(askRes.status, 200);
    const askJson = await askRes.json();
    assert.equal(askJson.ok, true);
    assert.equal(askJson.assistantMessage.source, 'gemini-4-hydrogen');
    assert.match(askJson.assistantMessage.content, /3 turns/);
    assert.equal(seenCalls.length, 1);
    assert.equal(seenCalls[0].contents.length, 3);
    assert.equal(seenCalls[0].contents[1].role, 'model');
    assert.match(seenCalls[0].config.systemInstruction, /Kannada/);

    // Hardened /api/locations/reverse must fail honestly with 502 when Nominatim returns empty address
    const emptyRev = await fetch(`${base}/api/locations/reverse?lat=12.5&lon=76.9`);
    assert.equal(emptyRev.status, 502);
    const emptyRevJson = await emptyRev.json();
    assert.equal(emptyRevJson.ok, false);

    // Hardened /api/locations/search splits "Holalu, Mandya" and ranks Mandya/Karnataka match first
    const srch = await fetch(`${base}/api/locations/search?q=Holalu,%20Mandya&district=Mandya&state=Karnataka`);
    assert.equal(srch.status, 200);
    const srchJson = await srch.json();
    assert.equal(srchJson.ok, true);
    assert.equal(srchJson.results[0].admin2, 'Mandya');
    assert.equal(srchJson.results[0].admin1, 'Karnataka');
  }, tmpDir);
});

test('Gemini 429 QuotaFailure/RetryInfo diagnostics, history trimming, and redesigned chatbot HTML', async () => {
  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const chatMatch = indexHtml.match(/<section id="page-chatbot"[\s\S]*?<\/section>/);
  assert.ok(chatMatch, 'Expected #page-chatbot section in index.html');
  const chatHtml = chatMatch[0];
  assert.ok(chatHtml.includes('AgroGuide AI Farmer Assistant'));
  assert.ok(chatHtml.includes('id="chat-welcome-screen"'));
  assert.equal((chatHtml.match(/class="chat-welcome-card"/g) || []).length, 4, 'Expected 4 suggested question cards');
  assert.ok(chatHtml.includes('id="chat-guest-sidebar"'));
  assert.ok(chatHtml.includes('id="chat-mobile-history-btn"'));
  assert.ok(chatHtml.includes('id="chat-retry-btn"'));
  assert.ok(chatHtml.includes('id="chat-mic-btn"'));
  assert.ok(chatHtml.includes('id="chat-send-btn"'));

  const capturedPayloads = [];
  let mode = 'quota_rpc';
  const mockAiFactory = () => ({
    models: {
      generateContent: async (params) => {
        capturedPayloads.push(params);
        if (mode === 'quota_rpc') {
          const err = new Error(
            JSON.stringify({
              error: {
                code: 429,
                status: 'RESOURCE_EXHAUSTED',
                message: 'Quota exceeded for quota metric GenerateRequestsPerDay. Please retry in 27.2s.',
                details: [
                  {
                    '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                    violations: [
                      {
                        quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
                        quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
                        quotaDimensions: { model: 'gemini-4-hydrogen' }
                      }
                    ]
                  },
                  {
                    '@type': 'type.googleapis.com/google.rpc.RetryInfo',
                    retryDelay: '27s'
                  }
                ]
              }
            })
          );
          err.status = 429;
          throw err;
        }
        return { text: 'Trimmed reply ok' };
      }
    }
  });

  const { tmpDir, config } = makeTempStoreConfig({
    geminiApiKey: 'dummy-quota-test-key',
    geminiModel: 'gemini-4-hydrogen'
  });
  const { app } = createApp({ config, aiClientFactory: mockAiFactory });

  await withServer(app, async (base) => {
    const r429 = await fetch(`${base}/api/chat/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Orbital velocity of Mars xyz?', language: 'en' })
    });
    assert.equal(r429.status, 429);
    assert.equal(r429.headers.get('retry-after'), '27');
    const j429 = await r429.json();
    assert.equal(j429.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(j429.retryAfterSeconds, 27);
    assert.equal(j429.quotaReason, 'requests_per_day');
    assert.ok(j429.quotaIds.includes('GenerateRequestsPerDayPerProjectPerModel-FreeTier'));
    assert.equal(capturedPayloads.length, 1, '429 must not auto-retry on server');

    // Supported farming query during Gemini 429 seamlessly falls back to Layer 2 offline KB
    const rFallback429 = await fetch(`${base}/api/chat/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'How can drip irrigation save water?', language: 'en' })
    });
    assert.equal(rFallback429.status, 200);
    const jFallback = await rFallback429.json();
    assert.equal(jFallback.fallbackUsed, true);
    assert.equal(jFallback.fallbackReason, 'QUOTA_EXCEEDED');
    assert.equal(jFallback.assistantMessage.source, 'agroguide_knowledge_offline');

    mode = 'ok';
    const longHistory = Array.from({ length: 16 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Turn ${idx} question or answer text`
    }));
    const rTrim = await fetch(`${base}/api/chat/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Final question?', language: 'en', history: longHistory })
    });
    assert.equal(rTrim.status, 200);
    const lastCall = capturedPayloads[capturedPayloads.length - 1];
    assert.ok(lastCall.contents.length <= 9, `Expected <= 8 history + 1 current turn, got ${lastCall.contents.length}`);
  }, tmpDir);
});

test('Layer 2 Offline Farming Knowledge Base covers all 5 topic areas (EN/KN/HI), enforces non-hallucination safety boundaries, and blocks direct HTTP exposure', async () => {
  const { searchFarmingKnowledge, loadFarmingKnowledge } = await import('../knowledge_base.js');
  const kb = loadFarmingKnowledge();
  assert.ok(Array.isArray(kb.topics) && kb.topics.length >= 18);

  const checks = [
    ['en', 'Which crops suit red soil with medium rainfall?', 'crop_selection_by_soil'],
    ['en', 'How should I prepare my land before sowing?', 'land_preparation'],
    ['en', 'How can drip irrigation save water?', 'irrigation_management'],
    ['en', 'How to spot caterpillars and pest attack?', 'pest_attack_signs'],
    ['en', 'How to store grain safely without weevils?', 'grain_produce_storage'],
    ['en', 'How to improve soil fertility?', 'organic_composting_farming'],
    ['kn', 'ನನ್ನ ಮಣ್ಣಿಗೆ ಯಾವ ಬೆಳೆ ಸೂಕ್ತ?', 'crop_selection_by_soil'],
    ['hi', 'अनाज का सुरक्षित भंडारण कैसे करें?', 'grain_produce_storage']
  ];
  for (const [lang, msg, expectedId] of checks) {
    const res = searchFarmingKnowledge({ message: msg, language: lang });
    assert.equal(res.matched, true, `Expected match for ${msg}`);
    assert.equal(res.topicId, expectedId);
    assert.equal(res.source, 'agroguide_knowledge_offline');
    assert.equal(res.sourceLabel, 'AgroGuide Farming Knowledge – Offline Answer');
  }

  // Safety non-hallucination refusals
  const weatherRefusal = searchFarmingKnowledge({ message: 'Will it rain today in Mandya?', language: 'en' });
  assert.equal(weatherRefusal.matched, true);
  assert.equal(weatherRefusal.isSafetyRefusal, true);
  assert.equal(weatherRefusal.topicId, 'safety_live_weather_forecast');

  const priceRefusal = searchFarmingKnowledge({ message: 'What is the mandi price of Ragi today?', language: 'en' });
  assert.equal(priceRefusal.matched, true);
  assert.equal(priceRefusal.isSafetyRefusal, true);
  assert.equal(priceRefusal.topicId, 'safety_live_mandi_price');

  const chemRefusal = searchFarmingKnowledge({ message: 'Which chemical pesticide dosage ml per liter for leaf blight?', language: 'kn' });
  assert.equal(chemRefusal.matched, true);
  assert.equal(chemRefusal.isSafetyRefusal, true);
  assert.equal(chemRefusal.topicId, 'safety_chemical_dosage');

  // Unmatched non-farming query does NOT fabricate an answer
  const unmatched = searchFarmingKnowledge({ message: 'Who won the world cup in 2011?', language: 'en' });
  assert.equal(unmatched.matched, false);

  // Backend blocks HTTP access to server-side knowledge_base.js and data/farming_knowledge.json
  const { tmpDir, config } = makeTempStoreConfig();
  const { app } = createApp({ config });
  await withServer(app, async (base) => {
    const rKbMod = await fetch(`${base}/knowledge_base.js`);
    assert.ok(rKbMod.status === 403 || rKbMod.status === 404, `Expected 403/404 for /knowledge_base.js, got ${rKbMod.status}`);
    const rKbData = await fetch(`${base}/data/farming_knowledge.json`);
    assert.ok(rKbData.status === 403 || rKbData.status === 404, `Expected 403/404 for /data/farming_knowledge.json, got ${rKbData.status}`);
  }, tmpDir);
});

test('GitHub Pages (/AgroGuide/) compatibility: base-aware assets, SW lifecycle/cache cleanup, 404 redirect, hash routing, and static HTTP mount', async () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const scriptJs = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
  const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const notFoundHtml = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');

  // 1. No root-relative static asset, data, SW, or route hrefs across all frontend files
  assert.ok(indexHtml.includes('href="./style.css"'));
  assert.ok(indexHtml.includes('src="./translations.js"'));
  assert.ok(indexHtml.includes('src="./script.js"'));
  assert.equal(/href="\/(?!\/)/.test(indexHtml), false, 'index.html must not contain root-relative href="/..."');
  assert.equal(/src="\/(?!\/)/.test(indexHtml), false, 'index.html must not contain root-relative src="/..."');
  assert.ok(styleCss.includes("url('./assets/landscape.jpg')"));
  assert.equal(styleCss.includes("url('/assets/"), false, 'style.css must not use root-relative /assets/');
  assert.equal(/fetch\(\s*['"`]\/(data|api\/locations\/search)/.test(scriptJs), false, 'script.js must not use root-relative static or search fetches');
  assert.equal(scriptJs.includes("register('/sw.js')"), false, 'script.js must not register root-relative /sw.js');
  assert.ok(notFoundHtml.includes('window.location.replace'), '404.html fallback redirect must exist');

  for (const modName of [
    'market_intel.js',
    'soil_interpreter.js',
    'cultivation_advisor.js',
    'harvest_market_advisor.js',
    'voice_assistant.js',
    'translations.js'
  ]) {
    const src = fs.readFileSync(path.join(ROOT, modName), 'utf8');
    assert.equal(/fetch\(\s*['"`]\//.test(src), false, `${modName} must not contain root-relative fetch`);
    assert.equal(/from\s+['"]\//.test(src), false, `${modName} must not contain root-relative import`);
  }

  // 2. Service worker resolves every asset under /AgroGuide/, removes obsolete caches, and handles fetch/offline fallback
  const vm = await import('node:vm');
  const swListeners = {};
  const cacheStore = new Map([
    ['agroguide-v11', new Map([['/index.html', { ok: true }]])],
    ['agroguide-v12', new Map([['/AgroGuide/index.html', { ok: true }]])]
  ]);
  let skipWaitingCalled = false;
  let clientsClaimCalled = false;
  const swSandbox = {
    URL,
    Request: class MockRequest {
      constructor(url, init = {}) {
        this.url = url;
        this.cache = init.cache || 'default';
      }
    },
    Response: { error: () => ({ ok: false, status: 0, type: 'error' }) },
    fetch: async (req) => {
      const urlStr = typeof req === 'string' ? req : req.url;
      if (urlStr.includes('offline-fail')) throw new Error('Offline');
      return {
        ok: true,
        status: 200,
        body: `fetched:${urlStr}`,
        clone() {
          return { ...this };
        }
      };
    },
    self: {
      location: {
        href: 'https://sahanakrishna1530-alt.github.io/AgroGuide/sw.js',
        origin: 'https://sahanakrishna1530-alt.github.io'
      },
      addEventListener: (evt, fn) => {
        swListeners[evt] = fn;
      },
      skipWaiting: () => {
        skipWaitingCalled = true;
        return Promise.resolve();
      },
      clients: {
        claim: () => {
          clientsClaimCalled = true;
          return Promise.resolve();
        }
      }
    },
    caches: {
      keys: async () => Array.from(cacheStore.keys()),
      delete: async (key) => cacheStore.delete(key),
      open: async (name) => {
        if (!cacheStore.has(name)) cacheStore.set(name, new Map());
        const bucket = cacheStore.get(name);
        return {
          put: async (k, v) => bucket.set(typeof k === 'string' ? k : k.url, v),
          addAll: async (list) => {
            list.forEach((k) => bucket.set(k, { ok: true }));
          }
        };
      },
      match: async (k) => {
        const keyStr = typeof k === 'string' ? k : k.url;
        for (const bucket of cacheStore.values()) {
          if (bucket.has(keyStr)) return bucket.get(keyStr);
        }
        return undefined;
      }
    }
  };
  vm.runInNewContext(
    `${swJs}\nthis.__assets = STATIC_ASSETS;\nthis.__indexKey = INDEX_CACHE_KEY;\nthis.__cacheName = CACHE_NAME;`,
    swSandbox
  );
  assert.equal(swSandbox.__indexKey, '/AgroGuide/index.html');
  assert.ok(swSandbox.__assets.includes('/AgroGuide/style.css'));
  assert.ok(swSandbox.__assets.includes('/AgroGuide/data/crops.json'));
  assert.ok(swSandbox.__assets.includes('/AgroGuide/assets/landscape.jpg'));
  assert.ok(swSandbox.__assets.every((p) => p.startsWith('/AgroGuide/')), 'All SW assets must stay inside /AgroGuide/');

  // Run install + activate and verify obsolete caches are removed
  let installPromise = Promise.resolve();
  swListeners.install({
    waitUntil: (p) => {
      installPromise = p;
    }
  });
  await installPromise;
  assert.equal(skipWaitingCalled, true);
  assert.ok(cacheStore.get(swSandbox.__cacheName).has('/AgroGuide/index.html'));
  assert.ok(cacheStore.get(swSandbox.__cacheName).has('/AgroGuide/data/crops.json'));

  let activatePromise = Promise.resolve();
  swListeners.activate({
    waitUntil: (p) => {
      activatePromise = p;
    }
  });
  await activatePromise;
  assert.equal(clientsClaimCalled, true);
  assert.equal(cacheStore.has('agroguide-v11'), false, 'Old agroguide-v11 cache must be deleted');
  assert.equal(cacheStore.has('agroguide-v12'), false, 'Old agroguide-v12 cache must be deleted');
  assert.equal(cacheStore.has(swSandbox.__cacheName), true);

  // Verify SW ignores /AgroGuide/api/*, /AgroGuide/sw.js, and serves cached index.html offline on navigate
  let interceptedApi = false;
  swListeners.fetch({
    request: { method: 'GET', url: 'https://sahanakrishna1530-alt.github.io/AgroGuide/api/health', mode: 'cors' },
    respondWith: () => {
      interceptedApi = true;
    }
  });
  assert.equal(interceptedApi, false, 'SW must not intercept /AgroGuide/api/*');

  let interceptedSw = false;
  swListeners.fetch({
    request: { method: 'GET', url: 'https://sahanakrishna1530-alt.github.io/AgroGuide/sw.js', mode: 'same-origin' },
    respondWith: () => {
      interceptedSw = true;
    }
  });
  assert.equal(interceptedSw, false, 'SW must not intercept /AgroGuide/sw.js');

  let navResponsePromise = null;
  swListeners.fetch({
    request: {
      method: 'GET',
      url: 'https://sahanakrishna1530-alt.github.io/AgroGuide/?offline-fail=1',
      mode: 'navigate'
    },
    respondWith: (p) => {
      navResponsePromise = p;
    }
  });
  const navOfflineRes = await navResponsePromise;
  assert.ok(navOfflineRes && navOfflineRes.ok, 'Offline navigate under /AgroGuide/ must return cached index.html');

  // 3. 404.html fallback redirect scenarios under /AgroGuide/
  const scriptBlockMatch = notFoundHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptBlockMatch, 'Expected inline redirect script in 404.html');
  const run404Redirect = (pathname, search = '') => {
    let redirectedTo = '';
    const ctx = {
      window: {
        location: {
          hostname: 'sahanakrishna1530-alt.github.io',
          pathname,
          search,
          replace: (target) => {
            redirectedTo = target;
          }
        }
      }
    };
    vm.runInNewContext(scriptBlockMatch[1], ctx);
    return redirectedTo;
  };
  assert.equal(run404Redirect('/AgroGuide/find-crop'), '/AgroGuide/#/find-crop');
  assert.equal(run404Redirect('/AgroGuide/crop-guide/', '?crop=ragi'), '/AgroGuide/#/crop-guide?crop=ragi');
  assert.equal(run404Redirect('/AgroGuide/unknown/nested/path'), '/AgroGuide/#/');

  // 4. All ES modules import cleanly + Hash router + base prefix normalization + crop scoring
  const importedModules = await Promise.all([
    import('../script.js'),
    import('../market_intel.js'),
    import('../soil_interpreter.js'),
    import('../cultivation_advisor.js'),
    import('../harvest_market_advisor.js'),
    import('../voice_assistant.js')
  ]);
  const clientMod = importedModules[0];
  assert.equal(clientMod.normalizeRoutePath('/find-crop'), '/find-crop');
  assert.equal(clientMod.normalizeRoutePath('/index.html'), '/');

  // Simulate browser window mounted at https://sahanakrishna1530-alt.github.io/AgroGuide/#/crop-guide?crop=ragi
  globalThis.window = {
    location: {
      protocol: 'https:',
      hostname: 'sahanakrishna1530-alt.github.io',
      pathname: '/AgroGuide/',
      search: '',
      hash: '#/crop-guide?crop=ragi'
    }
  };
  try {
    const parsed = clientMod.parseLocationRoute();
    assert.equal(parsed.pathname, '/crop-guide');
    assert.equal(parsed.search, '?crop=ragi');
  } finally {
    delete globalThis.window;
  }

  // 5. Serve static project files strictly under /AgroGuide/ (simulating GitHub Pages with zero /api/* backend)
  const { default: express } = await import('express');
  const staticApp = express();
  staticApp.use('/AgroGuide', express.static(ROOT));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agroguide-ghpages-'));
  await withServer(staticApp, async (base) => {
    const requiredSubdirAssets = [
      '/AgroGuide/',
      '/AgroGuide/index.html',
      '/AgroGuide/404.html',
      '/AgroGuide/style.css',
      '/AgroGuide/translations.js',
      '/AgroGuide/script.js',
      '/AgroGuide/market_intel.js',
      '/AgroGuide/soil_interpreter.js',
      '/AgroGuide/cultivation_advisor.js',
      '/AgroGuide/harvest_market_advisor.js',
      '/AgroGuide/voice_assistant.js',
      '/AgroGuide/sw.js',
      '/AgroGuide/assets/landscape.jpg',
      '/AgroGuide/data/crops.json',
      '/AgroGuide/data/districts.json',
      '/AgroGuide/data/locations.json',
      '/AgroGuide/data/market_config.json',
      '/AgroGuide/data/calendar.json',
      '/AgroGuide/data/irrigation.json',
      '/AgroGuide/data/diseases.json',
      '/AgroGuide/data/schemes.json'
    ];
    for (const assetPath of requiredSubdirAssets) {
      const r = await fetch(`${base}${assetPath}`);
      assert.equal(r.status, 200, `GitHub Pages asset ${assetPath} failed with ${r.status}`);
      if (assetPath.endsWith('.json')) {
        const parsed = await r.json();
        assert.equal(typeof parsed, 'object', `${assetPath} did not return valid JSON`);
      }
    }
  }, tmpDir);
});

test('Cloud Run production startup: dynamic PORT, 0.0.0.0 bind override, static/API serving, and non-writable data fallback', async () => {
  const { buildConfig } = await import('../server.js');
  const net = await import('node:net');
  const { spawn } = await import('node:child_process');

  const prevPort = process.env.PORT;
  const prevHost = process.env.HOST;
  try {
    delete process.env.PORT;
    process.env.HOST = '127.0.0.1';
    const fallbackCfg = buildConfig();
    assert.equal(fallbackCfg.port, 3000);
    assert.equal(fallbackCfg.host, '0.0.0.0');

    process.env.PORT = '8080';
    process.env.HOST = 'localhost';
    const cloudCfg = buildConfig();
    assert.equal(cloudCfg.port, 8080);
    assert.equal(cloudCfg.host, '0.0.0.0');
  } finally {
    if (prevPort === undefined) delete process.env.PORT;
    else process.env.PORT = prevPort;
    if (prevHost === undefined) delete process.env.HOST;
    else process.env.HOST = prevHost;
  }

  // Pick a free ephemeral port and launch node server.js directly under NODE_ENV=production
  const freePort = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.listen(0, '0.0.0.0', () => {
      const p = probe.address().port;
      probe.close(() => resolve(p));
    });
    probe.on('error', reject);
  });

  const roDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agroguide-ro-'));
  const blockerFile = path.join(roDir, 'file-blocker');
  fs.writeFileSync(blockerFile, 'not-a-directory');
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(freePort),
      HOST: '127.0.0.1',
      AGROGUIDE_DATA_DIR: path.join(blockerFile, 'nested')
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => {
    stdout += d.toString();
  });
  child.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Server failed to listen in time. stdout=${stdout} stderr=${stderr}`));
      }, 5000);
      const checkReady = () => {
        if (stdout.includes(`http://0.0.0.0:${freePort}`)) {
          clearTimeout(timeout);
          resolve();
        }
      };
      child.stdout.on('data', checkReady);
      child.once('exit', (code) => {
        clearTimeout(timeout);
        reject(new Error(`Server exited early with code ${code}. stdout=${stdout} stderr=${stderr}`));
      });
      checkReady();
    });

    const base = `http://127.0.0.1:${freePort}`;
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const rootRes = await fetch(`${base}/`);
    assert.equal(rootRes.status, 200);
    const rootHtml = await rootRes.text();
    assert.match(rootHtml, /AgroGuide/);

    const cssRes = await fetch(`${base}/style.css`);
    assert.equal(cssRes.status, 200);

    const jsRes = await fetch(`${base}/script.js`);
    assert.equal(jsRes.status, 200);
  } finally {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    await Promise.race([
      exited,
      new Promise((resolve) => setTimeout(() => {
        try { child.kill('SIGKILL'); } catch {}
        resolve();
      }, 2000))
    ]);
    fs.rmSync(roDir, { recursive: true, force: true });
  }
});

test('CEDA raw schema normalization, ISO date slicing, 730-day fallback, and ?refresh=1 cache bypass', async () => {
  const { tmpDir, config } = makeTempStoreConfig({
    cedaApiKey: 'test-ceda-key',
    dataGovInApiKey: ''
  });
  const { app } = createApp({
    config,
    fetchImpl: async (url, init) => {
      const urlStr = String(url);
      if (urlStr.includes('/agmarknet/commodities')) {
        return jsonResponse({
          output: {
            data: [{ commodity_id: 28, commodity_name: 'Ragi (Finger Millet)' }]
          }
        });
      }
      if (urlStr.includes('/agmarknet/geographies')) {
        return jsonResponse({
          output: {
            data: [
              {
                census_state_id: 29,
                census_state_name: 'Karnataka',
                census_district_id: 573,
                census_district_name: 'Mandya'
              }
            ]
          }
        });
      }
      if (urlStr.includes('/agmarknet/markets')) {
        return jsonResponse({
          output: {
            data: [{ market_id: 141, market_name: 'Mandya APMC' }]
          }
        });
      }
      if (urlStr.includes('/agmarknet/prices')) {
        const body = JSON.parse(init?.body || '{}');
        const fromYear = Number(String(body.from_date || '').slice(0, 4));
        const curYear = new Date().getUTCFullYear();
        // Return empty for <= 365-day window, return real schema row when fallback widens to 730 days
        if (curYear - fromYear < 2) {
          return jsonResponse({ output: { data: [] } });
        }
        return jsonResponse({
          output: {
            data: [
              {
                commodity_id: 28,
                census_state_id: 29,
                census_district_id: 573,
                market_id: 141,
                date: '2025-10-27T00:00:00.000Z',
                min_price: 2900,
                max_price: 3400,
                modal_price: 3200
              }
            ]
          }
        });
      }
      throw new Error(`Unexpected URL: ${urlStr}`);
    }
  });

  await withServer(app, async (base) => {
    const first = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi&limit=5`);
    assert.equal(first.status, 200);
    const firstJson = await first.json();
    assert.equal(firstJson.ok, true);
    assert.equal(firstJson.records.length, 1);
    assert.equal(firstJson.records[0].reporting_date, '2025-10-27');
    assert.equal(firstJson.records[0].market, 'Mandya APMC');
    assert.equal(firstJson.records[0].modal_price, 3200);
    assert.equal(firstJson.data_status, 'delayed');

    // Second request without ?refresh=1 uses cache
    const cachedRes = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi&limit=5`);
    const cachedJson = await cachedRes.json();
    assert.equal(cachedJson.data_status, 'cached');

    // Explicit ?refresh=1 bypasses cache
    const freshRes = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi&limit=5&refresh=1`);
    const freshJson = await freshRes.json();
    assert.equal(freshJson.data_status, 'delayed');
    assert.equal(freshJson.records[0].reporting_date, '2025-10-27');
  }, tmpDir);
});

test('Kannada/Hindi TTS script detection and configurable GitHub Pages backend origin resolver', async () => {
  const { detectSpeechLangFromText, getConfiguredApiOrigin } = await import('../script.js');

  assert.equal(detectSpeechLangFromText('ರಾಗಿ ಬೆಳೆಗೆ ಉತ್ತಮ ಸಮಯ', 'en-IN'), 'kn-IN');
  assert.equal(detectSpeechLangFromText('Ragi: ಮಂಡ್ಯ APMC ದರ', 'en-IN'), 'kn-IN');
  assert.equal(detectSpeechLangFromText('मंडी में आज का भाव', 'en-IN'), 'hi-IN');
  assert.equal(detectSpeechLangFromText('Grow Ragi in Kharif season', 'en-IN'), 'en-IN');

  const prevWindow = globalThis.window;
  try {
    const store = new Map();
    globalThis.window = {
      location: {
        protocol: 'https:',
        hostname: 'sahanakrishna1530-alt.github.io',
        search: '?api=https://agroguide-api.example.com/',
        hash: '#/account'
      },
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k)
      }
    };
    assert.equal(getConfiguredApiOrigin(), 'https://agroguide-api.example.com');

    globalThis.window.location.search = '';
    assert.equal(getConfiguredApiOrigin(), 'https://agroguide-api.example.com');

    globalThis.window.location.search = '?api=clear';
    assert.equal(getConfiguredApiOrigin(), '');
  } finally {
    globalThis.window = prevWindow;
  }
});

test('cleanTextForSpeech strips Markdown in EN/KN/HI without leaving asterisks or hashes, and waitForSpeechVoices waits for target language', async () => {
  const { cleanTextForSpeech, getVoiceForSpeechLang, waitForSpeechVoices } = await import('../script.js');

  const mdEn = '### Soil Care\n* **Step 1:** Apply `compost` & check [Guide](https://example.com)\n- Keep *moisture* steady';
  const cleanEn = cleanTextForSpeech(mdEn);
  assert.equal(/[*#`\[\]]/.test(cleanEn), false, `Unexpected Markdown artifacts in: ${cleanEn}`);
  assert.match(cleanEn, /Soil Care/);
  assert.match(cleanEn, /Step 1: Apply compost & check Guide/);
  assert.match(cleanEn, /Keep moisture steady/);

  const mdKn = '## **ರಾಗಿ ಬೆಳೆ ಸಲಹೆ**\n* ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ `pH 6.0` ಉತ್ತಮ\n- ಮಳೆ ನೀರು ನಿರ್ವಹಣೆ';
  const cleanKn = cleanTextForSpeech(mdKn);
  assert.equal(/[*#`]/.test(cleanKn), false, `Unexpected Markdown artifacts in Kannada: ${cleanKn}`);
  assert.match(cleanKn, /ರಾಗಿ ಬೆಳೆ ಸಲಹೆ/);
  assert.match(cleanKn, /ಮಣ್ಣಿನ ಪರೀಕ್ಷೆ pH 6\.0 ಉತ್ತಮ/);

  const mdHi = '### **सिंचाई सलाह**\n* मिट्टी की नमी *नियमित* जांचें';
  const cleanHi = cleanTextForSpeech(mdHi);
  assert.equal(/[*#`]/.test(cleanHi), false, `Unexpected Markdown artifacts in Hindi: ${cleanHi}`);
  assert.match(cleanHi, /सिंचाई सलाह/);
  assert.match(cleanHi, /मिट्टी की नमी नियमित जांचें/);

  const prevWindow = globalThis.window;
  try {
    let voices = [{ lang: 'en-US', name: 'English US' }];
    const listeners = new Map();
    globalThis.window = {
      setTimeout,
      speechSynthesis: {
        getVoices: () => voices,
        addEventListener: (ev, cb) => {
          if (!listeners.has(ev)) listeners.set(ev, new Set());
          listeners.get(ev).add(cb);
        },
        removeEventListener: (ev, cb) => {
          listeners.get(ev)?.delete(cb);
        }
      }
    };

    // English voice must NEVER be returned for Kannada or Hindi
    assert.equal(getVoiceForSpeechLang('kn-IN'), null);
    assert.equal(getVoiceForSpeechLang('hi-IN'), null);

    // Trigger remote kn_IN voice arrival via voiceschanged after 40ms
    const waitPromise = waitForSpeechVoices(400, 'kn-IN');
    setTimeout(() => {
      voices = [
        { lang: 'en-US', name: 'English US' },
        { lang: 'kn_IN', name: 'Google ಕನ್ನಡ' }
      ];
      for (const cb of listeners.get('voiceschanged') || []) cb();
    }, 40);

    const loaded = await waitPromise;
    assert.equal(loaded.length, 2);
    const knVoice = getVoiceForSpeechLang('kn-IN');
    assert.ok(knVoice, 'Expected kn_IN voice to match kn-IN cleanly');
    assert.equal(knVoice.lang, 'kn_IN');
  } finally {
    globalThis.window = prevWindow;
  }
});

test('data.gov.in DISTRICT_ALIASES, capitalized field parsing, strict district isolation, and storedStore persistence on refresh failure', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const [y, m, d] = todayIst.split('-');
  const todayDdMmYyyy = `${d}/${m}/${y}`;

  const seenUrls = [];
  let failUpstream = false;

  const mockFetch = async (url) => {
    const u = String(url);
    seenUrls.push(u);
    if (failUpstream) {
      const err = new Error('connect ECONNREFUSED 164.100.61.198:443');
      err.code = 'ECONNREFUSED';
      throw err;
    }
    const parsed = new URL(u);
    const dist = parsed.searchParams.get('filters[district]');
    // Simulate Mysuru returning empty, alias Mysore returning capitalized AGMARKNET fields,
    // and Hassan returning empty (must NEVER fall back to Mandya / another district).
    if (dist === 'Mysore') {
      return jsonResponse({
        records: [
          {
            Commodity: 'Finger Millet(Ragi)',
            Variety: 'Local',
            State: 'Karnataka',
            District: 'Mysore',
            Market: 'Nanjangud',
            Min_Price: '3100',
            Max_Price: '3550',
            Modal_Price: '3350',
            Unit: 'Rs/Qtl',
            Arrival_Date: todayDdMmYyyy
          }
        ]
      });
    }
    if (!dist) {
      return jsonResponse({
        records: [
          {
            Commodity: 'Finger Millet(Ragi)',
            Variety: 'Local',
            State: 'Karnataka',
            District: 'Mandya',
            Market: 'Maddur',
            Min_Price: '3000',
            Max_Price: '3400',
            Modal_Price: '3200',
            Unit: 'Rs/Qtl',
            Arrival_Date: todayDdMmYyyy
          }
        ]
      });
    }
    return jsonResponse({ records: [] });
  };

  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'test_dgov_key',
    cedaApiKey: ''
  });
  const { app } = createApp({ config, fetchImpl: mockFetch });

  await withServer(app, async (base) => {
    // 1. Mysuru resolves via DISTRICT_ALIASES -> Mysore with capitalized field parsing
    const r1 = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mysuru&commodity=Ragi`);
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.ok, true);
    assert.equal(d1.data_status, 'live');
    assert.equal(d1.records.length, 1);
    assert.equal(d1.records[0].district, 'Mysore');
    assert.equal(d1.records[0].modal_price, 3350);
    assert.equal(d1.records[0].market, 'Nanjangud');
    assert.ok(seenUrls.some((u) => u.includes('filters%5Bdistrict%5D=Mysuru')), 'Should query Mysuru');
    assert.ok(seenUrls.some((u) => u.includes('filters%5Bdistrict%5D=Mysore')), 'Should query DISTRICT_ALIASES Mysore');

    // 2. Empty Hassan query MUST return empty and NEVER substitute Mandya / statewide rows
    const rHassan = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&commodity=Ragi`);
    assert.equal(rHassan.status, 200);
    const dHassan = await rHassan.json();
    assert.equal(dHassan.ok, true);
    assert.equal(dHassan.data_status, 'empty');
    assert.equal(dHassan.records.length, 0);
    assert.match(dHassan.message || '', /no verified live/i);

    // 3. Now simulate upstream outage + ?refresh=1: stored verified Mysuru records must still be returned
    failUpstream = true;
    const r2 = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mysuru&commodity=Ragi&refresh=1`);
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.ok, true);
    assert.equal(d2.data_status, 'stored');
    assert.equal(d2.is_stored_fallback, true);
    assert.equal(d2.records.length, 1);
    assert.equal(d2.records[0].district, 'Mysore');
    assert.equal(d2.records[0].modal_price, 3350);
    assert.equal(d2.records[0].reporting_date, todayIst);

    // 4. Outage + ?refresh=1 for Hassan must NOT leak stored Mysore records
    const rHassanDown = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&commodity=Ragi&refresh=1`);
    assert.equal(rHassanDown.status, 503);
    const dHassanDown = await rHassanDown.json();
    assert.equal(dHassanDown.ok, false);
    assert.equal(dHassanDown.data_status, 'unavailable');
    assert.equal(dHassanDown.records.length, 0);
  }, tmpDir);
});

test('Layer 2 offline KB detects Kannada/Hindi script even when UI language is English', async () => {
  const { searchFarmingKnowledge } = await import('../knowledge_base.js');

  const knAns = searchFarmingKnowledge({ message: 'ರಾಗಿ ಬೆಳೆಗೆ ಮಣ್ಣಿನ ಸಿದ್ಧತೆ ಹೇಗೆ?', language: 'en' });
  assert.equal(knAns.matched, true);
  assert.equal(knAns.topicId, 'land_preparation');
  assert.match(knAns.replyText, /[\u0C80-\u0CFF]/, 'Expected Kannada response text');

  const hiAns = searchFarmingKnowledge({ message: 'रागी की सिंचाई कब करें?', language: 'en' });
  assert.equal(hiAns.matched, true);
  assert.equal(hiAns.topicId, 'irrigation_management');
  assert.match(hiAns.replyText, /[\u0900-\u097F]/, 'Expected Hindi response text');
});

test('speakText uses server-side /api/tts Kannada audio fallback when kn-IN voice is unavailable, attaches browser kn-IN voice when available, and supports stopSpeech()', async () => {
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);

  const { speakText, stopSpeech } = await import('../script.js');

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;
  const prevFetch = globalThis.fetch;
  const prevAudio = globalThis.Audio;
  try {
    let availableVoices = [{ lang: 'en-US', name: 'English US' }];
    const spoken = [];
    const ttsFetchCalls = [];
    const audioInstances = [];

    class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.voice = null;
        this.rate = 1;
        this.onend = null;
        this.onerror = null;
      }
    }

    class MockAudio {
      constructor(src) {
        this.src = src;
        this.paused = true;
        this.ended = false;
        this.onended = null;
        this.onerror = null;
        this.playCalled = false;
        this.pauseCalled = false;
        audioInstances.push(this);
      }
      async play() {
        this.playCalled = true;
        this.paused = false;
      }
      pause() {
        this.pauseCalled = true;
        this.paused = true;
      }
    }

    globalThis.SpeechSynthesisUtterance = MockUtterance;
    globalThis.Audio = MockAudio;
    globalThis.document = { getElementById: () => null };
    globalThis.fetch = async (url, opts) => {
      ttsFetchCalls.push({ url: String(url), opts });
      return jsonResponse({
        ok: true,
        lang: 'kn-IN',
        voice: 'kn-IN-Standard-A',
        mimeType: 'audio/mpeg',
        audioContent: Buffer.from('FAKE_MP3_BYTES').toString('base64')
      });
    };
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '' },
      setTimeout,
      speechSynthesis: {
        speaking: false,
        cancel: () => {},
        getVoices: () => availableVoices,
        addEventListener: () => {},
        removeEventListener: () => {},
        speak: (utt) => {
          spoken.push(utt);
        }
      }
    };

    // 1. When getVoices() only lists en-US, Kannada speakText MUST call /api/tts with cleaned text and play audio
    await speakText('### **ರಾಗಿ ಬೆಳೆ ಸಲಹೆ**\n* ಮಳೆ ನೀರು ನಿರ್ವಹಣೆ', null);
    assert.equal(spoken.length, 0, 'Should NOT use English browser TTS for Kannada');
    assert.equal(ttsFetchCalls.length, 1);
    assert.match(ttsFetchCalls[0].url, /\/api\/tts$/);
    const ttsReqBody = JSON.parse(ttsFetchCalls[0].opts.body);
    assert.equal(ttsReqBody.lang, 'kn-IN');
    assert.equal(/[*#`]/.test(ttsReqBody.text), false, `Markdown stripped in /api/tts payload: ${ttsReqBody.text}`);
    assert.match(ttsReqBody.text, /ರಾಗಿ ಬೆಳೆ ಸಲಹೆ/);
    assert.equal(audioInstances.length, 1);
    assert.equal(audioInstances[0].playCalled, true);

    stopSpeech();
    assert.equal(audioInstances[0].pauseCalled, true);

    // 2. When a genuine Kannada browser voice IS available, use it cleanly
    availableVoices = [
      { lang: 'en-US', name: 'English US' },
      { lang: 'kn_IN', name: 'Google ಕನ್ನಡ' }
    ];
    await speakText('ಮಂಡ್ಯದಲ್ಲಿ ರಾಗಿ ಬಿತ್ತನೆ ಸಮಯ', null);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].lang, 'kn_IN');
    assert.ok(spoken[0].voice && spoken[0].voice.name === 'Google ಕನ್ನಡ');
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.SpeechSynthesisUtterance = prevUtterance;
    globalThis.fetch = prevFetch;
    globalThis.Audio = prevAudio;
  }
});

test('GET /api/markets/data-gov-in/status classifies missing key, 401/403, 404 resource, 429 rate limit, ECONNREFUSED, and ok without exposing key', async () => {
  const { tmpDir, config: baseCfg } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  const { app: missingApp } = createApp({ config: baseCfg });
  await withServer(missingApp, async (base) => {
    const r = await fetch(`${base}/api/markets/data-gov-in/status`);
    const j = await r.json();
    assert.equal(j.configured, false);
    assert.equal(j.classification, 'missing_api_key');
    assert.equal(j.resource_id, '9ef84268-d588-465a-a308-a864a43d0070');
  }, tmpDir);

  const scenarios = [
    {
      name: 'invalid_api_key_403',
      mock: async () => jsonResponse({ status: 'error', message: 'Invalid API key' }, 403),
      expected: { classification: 'invalid_api_key', http_status: 403, reachable: true }
    },
    {
      name: 'incorrect_resource_id_404',
      mock: async () => jsonResponse({ status: 'error', message: 'Resource not found' }, 404),
      expected: { classification: 'incorrect_resource_id', http_status: 404, reachable: true }
    },
    {
      name: 'rate_limited_429',
      mock: async () => jsonResponse({ status: 'error', message: 'Too many requests' }, 429),
      expected: { classification: 'rate_limited', http_status: 429, reachable: true }
    },
    {
      name: 'network_econnrefused',
      mock: async () => {
        const err = new Error('fetch failed');
        err.cause = { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED 164.100.61.198:443' };
        throw err;
      },
      expected: { classification: 'network_econnrefused', http_status: null, reachable: false }
    },
    {
      name: 'ok',
      mock: async () =>
        jsonResponse({
          status: 'ok',
          total: 1,
          records: [{ commodity: 'Ragi', state: 'Karnataka', modal_price: '3300' }]
        }),
      expected: { classification: 'ok', http_status: 200, reachable: true, record_count: 1 }
    }
  ];

  for (const sc of scenarios) {
    const { tmpDir: sDir, config } = makeTempStoreConfig({
      dataGovInApiKey: 'SUPER_SECRET_DGOV_KEY_999',
      cedaApiKey: ''
    });
    const { app } = createApp({ config, fetchImpl: sc.mock });
    await withServer(app, async (base) => {
      const resp = await fetch(`${base}/api/markets/data-gov-in/status`);
      assert.equal(resp.status, 200, sc.name);
      const raw = await resp.text();
      assert.equal(raw.includes('SUPER_SECRET_DGOV_KEY_999'), false, `Key leaked in ${sc.name}`);
      const j = JSON.parse(raw);
      assert.equal(j.configured, true, sc.name);
      assert.equal(j.classification, sc.expected.classification, sc.name);
      assert.equal(j.http_status, sc.expected.http_status, sc.name);
      assert.equal(j.reachable, sc.expected.reachable, sc.name);
      if (sc.expected.record_count !== undefined) {
        assert.equal(j.record_count, sc.expected.record_count, sc.name);
        assert.ok(j.response_fields.includes('records'));
      }
    }, sDir);
  }
});

test('POST /api/tts synthesizes genuine kn-IN audio without billing, chunks long Kannada text, strips Markdown & ID3 tags, and handles total outage cleanly', async () => {
  const prevKService = process.env.K_SERVICE;
  const prevGcpProject = process.env.GOOGLE_CLOUD_PROJECT;
  const prevMeta = process.env.GCE_METADATA_HOST;
  delete process.env.K_SERVICE;
  delete process.env.GOOGLE_CLOUD_PROJECT;
  delete process.env.GCE_METADATA_HOST;

  try {
    // 1. Zero-billing / no Cloud credentials: free Kannada TTS succeeds & chunks long sentences
    const fetchedUrls = [];
    const { tmpDir: freeDir, config: freeCfg } = makeTempStoreConfig({
      googleCloudTtsApiKey: '',
      googleApplicationCredentials: ''
    });
    const { app: freeApp } = createApp({
      config: freeCfg,
      fetchImpl: async (url) => {
        const u = String(url);
        fetchedUrls.push(u);
        assert.ok(u.startsWith('https://translate.google.com/translate_tts?'), u);
        assert.ok(u.includes('tl=kn'));
        const qParam = decodeURIComponent(new URL(u).searchParams.get('q') || '');
        assert.equal(/[*#`]/.test(qParam), false, 'Markdown must be stripped before TTS');
        assert.ok(qParam.length <= 180, `Chunk exceeded 180 chars: ${qParam.length}`);
        // Include an ID3v2 header in every chunk so we verify ID3 stripping on subsequent chunks
        const id3Header = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02, 0x41, 0x42]);
        const mp3Frame = Buffer.from([0xff, 0xf3, 0x84, 0xc4, 0x01, 0x02]);
        const packet = Buffer.concat([id3Header, mp3Frame]);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => packet.buffer.slice(packet.byteOffset, packet.byteOffset + packet.byteLength)
        };
      }
    });
    await withServer(freeApp, async (base) => {
      const st = await (await fetch(`${base}/api/tts/status`)).json();
      assert.equal(st.configured, true);
      assert.equal(st.billingRequired, false);
      assert.equal(st.freeFallbackAvailable, true);
      assert.equal(st.provider, 'free_kannada_tts');

      const longKn =
        '## **ರಾಗಿ ಬೆಳೆ ಸಲಹೆ**\n' +
        '* ಜೂನ್ ಮತ್ತು ಜುಲೈ ತಿಂಗಳು ಮುಂಗಾರು ರಾಗಿ ಬಿತ್ತನೆಗೆ ಅತ್ಯುತ್ತಮ ಸಮಯವಾಗಿದೆ. ' +
        'ಕೆಂಪು ಮಣ್ಣು ಮತ್ತು ಮಧ್ಯಮ ಮಳೆಯ ಪ್ರದೇಶದಲ್ಲಿ ರಾಗಿ ಉತ್ತಮ ಇಳುವರಿ ನೀಡುತ್ತದೆ. ' +
        'ಬಿತ್ತನೆಗೆ ಮುನ್ನ ಸಾವಯವ ಗೊಬ್ಬರವನ್ನು ಭೂಮಿಗೆ ಸೇರಿಸಿ ಮತ್ತು ಬೀಜೋಪಚಾರ ಮಾಡಿ.';
      const r = await fetch(`${base}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: longKn, lang: 'kn-IN' })
      });
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.ok, true);
      assert.equal(j.lang, 'kn-IN');
      assert.equal(j.provider, 'free_kannada_tts');
      assert.equal(j.mimeType, 'audio/mpeg');
      assert.ok(j.chunkCount >= 2, 'Expected multi-chunk synthesis');
      assert.ok(fetchedUrls.length >= 2);
      const audioBuf = Buffer.from(j.audioContent, 'base64');
      assert.ok(audioBuf.length > 10);
      // ID3 tag appears only once at offset 0 (stripped from chunk 2+)
      assert.equal(audioBuf.indexOf('ID3', 10), -1);
    }, freeDir);

    // 2. Cloud TTS SERVICE_DISABLED automatically fails over to free Kannada TTS (no billing error shown)
    const { tmpDir: failOverDir, config: failOverCfg } = makeTempStoreConfig({
      googleCloudTtsApiKey: 'SECRET_TTS_KEY_ABC'
    });
    const { app: failoverApp } = createApp({
      config: failOverCfg,
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.startsWith('https://texttospeech.googleapis.com/')) {
          return jsonResponse(
            {
              error: {
                code: 403,
                status: 'PERMISSION_DENIED',
                message: 'Cloud Text-to-Speech API has not been used in project 657202844114 before or it is disabled.',
                details: [{ reason: 'SERVICE_DISABLED', metadata: { consumer: 'projects/657202844114' } }]
              }
            },
            403
          );
        }
        const packet = Buffer.from([0xff, 0xf3, 0x84, 0xc4, 0x11, 0x22]);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => packet.buffer.slice(packet.byteOffset, packet.byteOffset + packet.byteLength)
        };
      }
    });
    await withServer(failoverApp, async (base) => {
      const r = await fetch(`${base}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'ರಾಗಿ ಬೆಳೆ ಸಲಹೆ', lang: 'kn-IN' })
      });
      assert.equal(r.status, 200);
      const raw = await r.text();
      assert.equal(raw.includes('SECRET_TTS_KEY_ABC'), false);
      const j = JSON.parse(raw);
      assert.equal(j.ok, true);
      assert.equal(j.provider, 'free_kannada_tts');
    }, failOverDir);

    // 3. When BOTH Cloud TTS (SERVICE_DISABLED) and free TTS are unreachable, classifies error without leaking key
    const { tmpDir: downDir, config: downCfg } = makeTempStoreConfig({
      googleCloudTtsApiKey: 'SECRET_TTS_KEY_DOWN'
    });
    const { app: downApp } = createApp({
      config: downCfg,
      fetchImpl: async (url) => {
        if (String(url).startsWith('https://texttospeech.googleapis.com/')) {
          return jsonResponse(
            {
              error: {
                code: 403,
                status: 'PERMISSION_DENIED',
                message: 'Cloud Text-to-Speech API disabled.',
                details: [{ reason: 'SERVICE_DISABLED', metadata: { consumer: 'projects/657202844114' } }]
              }
            },
            403
          );
        }
        return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) };
      }
    });
    await withServer(downApp, async (base) => {
      const r = await fetch(`${base}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'ರಾಗಿ ಬೆಳೆ ಸಲಹೆ', lang: 'kn-IN' })
      });
      assert.equal(r.status, 503);
      const raw = await r.text();
      assert.equal(raw.includes('SECRET_TTS_KEY_DOWN'), false);
      const j = JSON.parse(raw);
      assert.equal(j.errorCode, 'TTS_SERVICE_DISABLED');
      assert.equal(j.projectId, '657202844114');
    }, downDir);

    // 4. Valid Google Cloud TTS succeeds directly
    let capturedTtsPayload = null;
    let capturedHeaders = null;
    const { tmpDir: okDir, config: okCfg } = makeTempStoreConfig({
      googleCloudTtsApiKey: 'SECRET_TTS_KEY_XYZ',
      googleCloudTtsVoice: 'kn-IN-Standard-A'
    });
    const { app: okApp } = createApp({
      config: okCfg,
      fetchImpl: async (url, init) => {
        assert.equal(String(url), 'https://texttospeech.googleapis.com/v1/text:synthesize');
        capturedHeaders = init.headers;
        capturedTtsPayload = JSON.parse(init.body);
        return jsonResponse({
          audioContent: Buffer.from('ID3_TEST_AUDIO').toString('base64')
        });
      }
    });
    await withServer(okApp, async (base) => {
      const r = await fetch(`${base}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: '## **ರಾಗಿ ಬೆಳೆ**\n* ಮಂಡ್ಯ ಜಿಲ್ಲೆ', lang: 'kn-IN' })
      });
      assert.equal(r.status, 200);
      const raw = await r.text();
      assert.equal(raw.includes('SECRET_TTS_KEY_XYZ'), false);
      const j = JSON.parse(raw);
      assert.equal(j.ok, true);
      assert.equal(j.lang, 'kn-IN');
      assert.equal(j.voice, 'kn-IN-Standard-A');
      assert.equal(j.provider, 'google_cloud_tts');
      assert.equal(j.mimeType, 'audio/mpeg');
      assert.equal(capturedHeaders['X-Goog-Api-Key'], 'SECRET_TTS_KEY_XYZ');
      assert.equal(capturedTtsPayload.voice.languageCode, 'kn-IN');
      assert.equal(capturedTtsPayload.voice.name, 'kn-IN-Standard-A');
      assert.equal(/[*#`]/.test(capturedTtsPayload.input.text), false);
    }, okDir);
  } finally {
    if (prevKService !== undefined) process.env.K_SERVICE = prevKService;
    if (prevGcpProject !== undefined) process.env.GOOGLE_CLOUD_PROJECT = prevGcpProject;
    if (prevMeta !== undefined) process.env.GCE_METADATA_HOST = prevMeta;
  }
});

test('Localhost repairs: hidden attribute CSS, collapsed Change Password panel, password visibility toggles, split source datasets, and zero technical leaks', async () => {
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scriptJs = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');

  // 1. Global [hidden] rule prevents display:grid / display:flex from overriding hidden attribute
  assert.match(styleCss, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);

  // 2. Account logged-in view & Change Password panel start hidden, with toggle button & password eye toggles present
  assert.match(indexHtml, /id="auth-logged-in-view"[^>]*\bhidden\b/);
  assert.match(indexHtml, /id="change-pw-panel"[^>]*\bhidden\b/);
  assert.ok(indexHtml.includes('id="toggle-change-pw-btn"'));

  const passwordIds = ['login-password', 'reg-password', 'reg-confirm-password', 'curr-pw', 'new-pw', 'confirm-new-pw'];
  for (const pwId of passwordIds) {
    assert.match(indexHtml, new RegExp(`<input[^>]*type="password"[^>]*id="${pwId}"`), `${pwId} must default to type="password"`);
    assert.match(
      indexHtml,
      new RegExp(`<button[^>]*type="button"[^>]*class="password-toggle-btn"[^>]*data-password-target="${pwId}"[^>]*aria-pressed="false"`),
      `${pwId} must have an accessible password-toggle-btn`
    );
  }
  assert.match(styleCss, /\.password-input-wrap\s*\{/);
  assert.match(styleCss, /\.password-toggle-btn\.is-revealed\s+\.icon-eye-off\s*\{\s*display:\s*block;/);

  // 3. Split source chips & clean labels (no merged cultivation chip, no To Verify / Not available yet)
  assert.ok(indexHtml.includes('data-source-id="calendar"'));
  assert.ok(indexHtml.includes('data-source-id="irrigation"'));
  assert.ok(indexHtml.includes('data-source-id="diseases"'));
  assert.ok(indexHtml.includes('data-source-id="schemes"'));
  assert.equal(indexHtml.includes('data-source-id="cultivation"'), false);
  assert.equal(/To Verify|Not available yet/i.test(scriptJs), false);

  // 4. Mandi UI formats zero min/max prices cleanly instead of currency zero, and sanitizes notices
  assert.match(scriptJs, /minNum\s*>\s*0\s*\?\s*formatINR\(minNum\)\s*:\s*'—'/);
  assert.match(scriptJs, /function sanitizeMarketNoticeText/);

  // 5. Kannada TTS server failure renders sanitized farmer-friendly text (never GCP project ID or URLs) and password eye toggles update labels in EN/KN/HI
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const { en, kn, hi } = trSandbox.window.TRANSLATIONS;
  assert.ok(en.auth_show_password && en.auth_hide_password);
  assert.ok(kn.auth_show_password && kn.auth_hide_password);
  assert.ok(hi.auth_show_password && hi.auth_hide_password);
  const { speakText, applyLanguage } = await import('../script.js');

  const elements = {
    'global-voice-alert': { textContent: '', hidden: true },
    'global-voice-alert-text': { textContent: '' },
    'voice-alert-retry-btn': { hidden: true },
    'results-voice-note': { textContent: '', hidden: true },
    'mandi-trend-wrap': { hidden: false },
    'mandi-trend-note': { textContent: '' },
    'mandi-trend-badge': { hidden: false },
    'mandi-trend-canvas': {},
    'mandi-status-banner': { textContent: '', hidden: false }
  };
  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevAudio = globalThis.Audio;
  try {
    globalThis.Audio = class {};
    globalThis.document = {
      documentElement: { lang: 'en' },
      title: '',
      getElementById: (id) => elements[id] || null,
      querySelectorAll: () => []
    };
    globalThis.fetch = async () =>
      jsonResponse(
        {
          ok: false,
          errorCode: 'TTS_SERVICE_DISABLED',
          message:
            'Cloud TTS disabled on project 657202844114 (https://console.developers.google.com/apis/api/texttospeech.googleapis.com)'
        },
        503
      );
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '' },
      setTimeout,
      speechSynthesis: {
        speaking: false,
        cancel: () => {},
        getVoices: () => [{ lang: 'en-US', name: 'English US' }],
        addEventListener: () => {},
        removeEventListener: () => {}
      }
    };

    applyLanguage('en');
    assert.ok(elements['mandi-trend-note'].textContent.length > 0, 'Expected renderMandiTrendChart to execute cleanly');

    await speakText('ರಾಗಿ ಬೆಳೆ ಸಲಹೆ', null);
    const displayedAlert = elements['global-voice-alert-text'].textContent || elements['results-voice-note'].textContent;
    assert.ok(displayedAlert.length > 10, 'Expected farmer-friendly fallback voice notice');
    assert.equal(displayedAlert.includes('657202844114'), false, 'Must never expose GCP project ID');
    assert.equal(/https?:\/\/|SERVICE_DISABLED|API_KEY/i.test(displayedAlert), false, 'Must never expose URLs or error codes');
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    globalThis.Audio = prevAudio;
  }
});

test('Offline knowledge base answers "How to grow ragi?" in EN/KN/HI and Gemini Interactions API falls back cleanly', async () => {
  const { searchFarmingKnowledge } = await import('../knowledge_base.js');

  const enGrow = searchFarmingKnowledge({ message: 'How to grow ragi?', language: 'en' });
  assert.equal(enGrow.matched, true);
  assert.equal(enGrow.topicId, 'crop_guide_ragi');
  assert.match(enGrow.replyText, /Ragi|Finger Millet/i);
  assert.match(enGrow.replyText, /Sowing|Spacing|Soil/i);

  const knGrow = searchFarmingKnowledge({ message: 'ರಾಗಿ ಬೆಳೆಯುವುದು ಹೇಗೆ?', language: 'kn' });
  assert.equal(knGrow.matched, true);
  assert.equal(knGrow.topicId, 'crop_guide_ragi');
  assert.match(knGrow.replyText, /[\u0C80-\u0CFF]/);

  const hiGrow = searchFarmingKnowledge({ message: 'रागी की खेती कैसे करें?', language: 'hi' });
  assert.equal(hiGrow.matched, true);
  assert.equal(hiGrow.topicId, 'crop_guide_ragi');
  assert.match(hiGrow.replyText, /[\u0900-\u097F]/);

  // Gemini Interactions API primary + gemini-2.5-flash fallback on 503
  const seenModels = [];
  const { tmpDir, config } = makeTempStoreConfig({ geminiApiKey: 'TEST_GEMINI_KEY_123' });
  const { app } = createApp({
    config,
    aiClientFactory: () => ({
      interactions: {
        create: async ({ model }) => {
          seenModels.push(`interactions:${model}`);
          if (model === 'gemini-4-hydrogen') {
            const err = new Error('503 Service Unavailable');
            err.status = 503;
            throw err;
          }
          return {
            outputs: [{ type: 'text', text: 'Prepare fine tilth soil and sow ragi at 22 cm spacing.' }]
          };
        }
      },
      models: {
        generateContent: async ({ model }) => {
          seenModels.push(`models:${model}`);
          return { text: 'Fallback content reply' };
        }
      }
    })
  });

  await withServer(app, async (base) => {
    const resp = await fetch(`${base}/api/chat/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Tell me about ragi crop spacing and monsoon care',
        language: 'en'
      })
    });
    assert.equal(resp.status, 200);
    const data = await resp.json();
    assert.equal(data.ok, true);
    assert.equal(data.fallbackUsed, false);
    assert.match(data.assistantMessage.content, /ragi/i);
    assert.ok(seenModels.includes('interactions:gemini-4-hydrogen'));
    assert.ok(seenModels.includes('interactions:gemini-2.5-flash'));
  }, tmpDir);
});

test('CEDA takes priority over older stored records when data.gov.in returns 403, sanitizes zero prices, supports All Districts + pagination, and /api/markets/ceda/status checks live auth', async () => {
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'blocked_dgov_key',
    cedaApiKey: '  "Bearer ceda_fresh_key_999"  '
  });

  // Seed an older stored record with 0 min/max price to confirm CEDA runs BEFORE stored fallback
  fs.writeFileSync(
    config.storedPricesPath,
    JSON.stringify({
      updated_at: '2025-09-09T10:00:00Z',
      uploads: [],
      records: [
        {
          commodity: 'Ragi (Finger Millet)',
          variety: null,
          state: 'Karnataka',
          district: 'Mandya',
          market: 'Old Stored APMC',
          min_price: 0,
          max_price: 0,
          modal_price: 2900,
          unit: 'INR/quintal',
          reporting_date: '2025-09-09',
          source: 'CEDA Ashoka Agri Market Data API (Agmarknet) (Stored)',
          retrieved_at: '2025-09-09T10:00:00Z',
          is_uploaded: false
        }
      ]
    }),
    'utf-8'
  );

  // Seed stale disk meta cache so /api/markets/ceda/status still probes live auth
  fs.writeFileSync(
    path.join(tmpDir, '.ceda_meta_cache.json'),
    JSON.stringify({
      commodities: {
        savedAtMs: Date.now(),
        payload: { ok: true, commodities: [{ id: 30, name: 'Ragi (Finger Millet)' }] }
      },
      geographies: {
        savedAtMs: Date.now(),
        payload: {
          ok: true,
          geographies: [
            {
              state_id: 29,
              state_name: 'Karnataka',
              districts: [
                { district_id: 573, district_name: 'Mandya' },
                { district_id: 558, district_name: 'Dharwad' }
              ]
            }
          ]
        }
      }
    }),
    'utf-8'
  );

  const todayIst = new Date().toISOString().slice(0, 10);
  const yesterdayIst = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
  let authReject = false;
  const seenCedaPayloads = [];
  const mockFetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('api.data.gov.in')) {
      return jsonResponse({ status: 'error', message: 'Key not authorised' }, 403);
    }
    assert.equal(init.headers.Authorization, 'Bearer ceda_fresh_key_999');
    if (authReject) {
      return jsonResponse({ status: 'failure', message: 'Api key expired', isAuthenticated: false }, 401);
    }
    if (u.endsWith('/agmarknet/commodities')) {
      return jsonResponse({ commodities: [{ id: 30, name: 'Ragi (Finger Millet)' }] });
    }
    if (u.endsWith('/agmarknet/geographies')) {
      return jsonResponse({
        geographies: [
          {
            state_id: 29,
            state_name: 'Karnataka',
            districts: [
              { district_id: 573, district_name: 'Mandya' },
              { district_id: 558, district_name: 'Dharwad' }
            ]
          }
        ]
      });
    }
    if (u.endsWith('/agmarknet/prices')) {
      const body = JSON.parse(init.body || '{}');
      seenCedaPayloads.push(body);
      if (!body.page || body.page === 1) {
        return jsonResponse({
          output: {
            total_pages: 2,
            data: [
              {
                commodity_id: 30,
                census_state_id: 29,
                census_district_id: 558,
                market_id: 0,
                market_name: 'Hubballi APMC',
                variety: 'Local',
                date: yesterdayIst,
                min_price: 0,
                max_price: 3650,
                modal_price: 3420
              },
              {
                commodity_id: 30,
                census_state_id: 29,
                census_district_id: 573,
                market_name: 'Invalid Zero Row',
                date: yesterdayIst,
                min_price: 0,
                max_price: 0,
                modal_price: 0
              }
            ]
          }
        });
      }
      return jsonResponse({
        output: {
          total_pages: 2,
          data: [
            {
              commodity_id: 30,
              census_state_id: 29,
              census_district_id: 573,
              market_name: 'Maddur APMC',
              variety: 'GPU-28',
              date: todayIst,
              min_price: 3250,
              max_price: 3700,
              modal_price: 3500
            }
          ]
        }
      });
    }
    throw new Error(`Unexpected URL ${u}`);
  };

  const { app } = createApp({ config, fetchImpl: mockFetch });

  await withServer(app, async (base) => {
    // 1. All Districts query should NOT restrict district_id, should run BEFORE stored fallback, paginate, and strip 0s
    const resp = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
    assert.equal(resp.status, 200);
    const bodyText = await resp.text();
    assert.equal(bodyText.includes('ceda_fresh_key_999'), false, 'CEDA_API_KEY must never appear in responses');
    const data = JSON.parse(bodyText);
    assert.equal(data.ok, true);
    assert.equal(data.data_status, 'live');
    assert.equal(data.source, 'CEDA Ashoka Agri Market Data API (Agmarknet)');
    assert.equal(data.is_stored_fallback, undefined);
    assert.equal(seenCedaPayloads[0].district_id, undefined, 'All Districts must query statewide without hardcoded subset');
    assert.equal(seenCedaPayloads.length, 2, 'Should fetch page 1 and page 2 when total_pages=2');
    assert.equal(data.count, 2, 'Invalid modal_price=0 row must be excluded');
    assert.equal(data.records[0].market, 'Maddur APMC');
    assert.equal(data.records[0].variety, 'GPU-28');
    assert.equal(data.records[1].market, 'Hubballi APMC');
    assert.equal(data.records[1].min_price, null, 'min_price=0 must normalize to null, never 0');
    assert.equal(data.records[1].max_price, 3650);

    // 2. /api/markets/ceda/status verifies live auth on first probe and catches 401 when refreshed
    const stOk = await fetch(`${base}/api/markets/ceda/status`);
    assert.equal(stOk.status, 200);
    const stOkJson = await stOk.json();
    assert.equal(stOkJson.ok, true);
    assert.equal(stOkJson.authenticated, true);

    authReject = true;
    const stFail = await fetch(`${base}/api/markets/ceda/status?refresh=1`);
    assert.equal(stFail.status, 502);
    const stFailJson = await stFail.json();
    assert.equal(stFailJson.ok, false);
    assert.equal(stFailJson.authenticated, false);
    assert.match(stFailJson.message, /401|expired|rejected/i);

    // 3. When CEDA returns 401 on refresh=1, storedStore fallback still serves sanitized records without zero prices
    const fallbackRes = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi&refresh=1`);
    assert.equal(fallbackRes.status, 200);
    const fallbackJson = await fallbackRes.json();
    assert.equal(fallbackJson.ok, true);
    assert.equal(fallbackJson.data_status, 'stored');
    assert.equal(fallbackJson.is_stored_fallback, true);
    assert.equal(fallbackJson.provider_diagnostics.ceda_optional, 'auth_failed_401');
    const oldStoredRow = fallbackJson.records.find((r) => r.market === 'Old Stored APMC');
    assert.ok(oldStoredRow, 'Expected stored fallback row when CEDA auth failed');
    assert.equal(oldStoredRow.min_price, null, 'Stored row min_price=0 must sanitize to null');
    assert.equal(oldStoredRow.max_price, null, 'Stored row max_price=0 must sanitize to null');
  }, tmpDir);
});

test('Mandi Board loadMandiDashboard renders CEDA prices, reporting date, dash for null prices, and accurate source attribution', async () => {
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const { loadMandiDashboard, appState, sourceRegistry } = await import('../script.js');

  const makeEl = (tag = 'div') => ({
    tagName: tag.toUpperCase(),
    textContent: '',
    value: '',
    hidden: false,
    className: '',
    innerHTML: '',
    children: [],
    classList: {
      add: () => {},
      remove: () => {}
    },
    addEventListener: () => {},
    appendChild(child) {
      this.children.push(child);
    }
  });

  const tbody = makeEl('tbody');
  const mobileCards = makeEl('div');
  const banner = makeEl('div');
  const cedaAttrib = makeEl('p');
  const elements = {
    'mandi-crop-input': { value: 'Ragi' },
    'mandi-state-select': { value: 'Karnataka' },
    'mandi-district-select': { value: '' },
    'mandi-market-select': makeEl('select'),
    'mandi-date-input': { value: '' },
    'mandi-status-banner': banner,
    'mandi-last-updated': makeEl('span'),
    'mandi-compare-summary': makeEl('div'),
    'mandi-prices-wrap': makeEl('div'),
    'mandi-table-body': tbody,
    'mandi-mobile-cards': mobileCards,
    'mandi-ceda-attribution': cedaAttrib,
    'mandi-trend-wrap': makeEl('div'),
    'mandi-trend-note': makeEl('p'),
    'mandi-trend-badge': makeEl('span'),
    'mandi-trend-canvas': makeEl('canvas'),
    'mandi-quick-crops': makeEl('div'),
    'mandi-msp-strip': makeEl('div'),
    'mandi-msp-text': makeEl('span')
  };

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    const store = new Map();
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true },
      configurable: true
    });
    globalThis.document = {
      documentElement: { lang: 'en' },
      title: '',
      getElementById: (id) => elements[id] || null,
      querySelectorAll: () => [],
      createElement: (tag) => makeEl(tag)
    };
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '', pathname: '/' },
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k)
      },
      setTimeout,
      clearTimeout
    };
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/markets/prices/history')) {
        return jsonResponse({ ok: false, records: [], message: 'No history' }, 503);
      }
      if (u.includes('/api/markets/prices')) {
        return jsonResponse({
          ok: true,
          data_status: 'delayed',
          is_delayed: true,
          source: 'CEDA Ashoka Agri Market Data API (Agmarknet)',
          source_url: 'https://api.ceda.ashoka.edu.in/',
          reporting_date: '2026-12-15',
          records: [
            {
              commodity: 'Ragi (Finger Millet)',
              variety: 'Local',
              state: 'Karnataka',
              district: 'Dharwad',
              market: 'Hubballi APMC',
              min_price: null,
              max_price: 3650,
              modal_price: 3420,
              unit: 'INR/quintal',
              reporting_date: '2026-12-15',
              source: 'CEDA Ashoka Agri Market Data API (Agmarknet)',
              data_status: 'delayed',
              is_delayed: true
            }
          ],
          warning: 'Showing latest verified Ragi (Finger Millet) APMC prices from CEDA (latest available reporting date: 2026-12-15).'
        });
      }
      return jsonResponse({ ok: true, geographies: [], markets: [] });
    };

    appState.lang = 'en';
    appState.isStaticHost = false;
    await loadMandiDashboard({ compareNearby: false, forceRefresh: true });

    assert.equal(appState.mandiBoard.records.length, 1);
    assert.equal(appState.mandiBoard.reportingDate, '2026-12-15');
    assert.equal(sourceRegistry.market.sourceName, 'CEDA Ashoka Agri Market Data API (Agmarknet)');
    assert.equal(sourceRegistry.market.sourceUrl, 'https://api.ceda.ashoka.edu.in/');
    assert.equal(sourceRegistry.market.reportingDate, '2026-12-15');
    assert.equal(cedaAttrib.hidden, false);
    assert.equal(tbody.children.length, 1);
    assert.match(tbody.children[0].innerHTML, /Hubballi APMC/);
    assert.match(tbody.children[0].innerHTML, /2026-12-15/);
    assert.match(tbody.children[0].innerHTML, /<td>—<\/td>/, 'Null min_price must render as dash');
    assert.match(banner.textContent, /2026-12-15/);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    if (prevNavDesc) {
      Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    }
  }
});

function createMiniDomNode(tagName, opts = {}) {
  const attrs = new Map();
  if (opts.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) {
      if (v !== undefined && v !== null) attrs.set(k, String(v));
    }
  }
  const classSet = new Set(
    String(opts.className || '')
      .split(/\s+/)
      .filter(Boolean)
  );
  const node = {
    nodeType: 1,
    tagName: String(tagName || 'div').toUpperCase(),
    id: opts.id || '',
    hidden: Boolean(opts.hidden),
    open: opts.open !== undefined ? Boolean(opts.open) : true,
    value: opts.value !== undefined ? String(opts.value) : '',
    type: opts.type || '',
    selectedIndex: opts.selectedIndex !== undefined ? opts.selectedIndex : -1,
    style: opts.style || {},
    dataset: { ...(opts.dataset || {}) },
    childNodes: [],
    parentElement: null,
    classList: {
      contains: (c) => classSet.has(c),
      add: (...cs) => cs.forEach((c) => classSet.add(c)),
      remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
      toggle: (c, force) => {
        if (force === true) {
          classSet.add(c);
          return true;
        }
        if (force === false) {
          classSet.delete(c);
          return false;
        }
        if (classSet.has(c)) {
          classSet.delete(c);
          return false;
        }
        classSet.add(c);
        return true;
      }
    },
    hasAttribute: (name) => (name === 'hidden' ? Boolean(node.hidden) : attrs.has(name)),
    getAttribute: (name) => {
      if (name === 'id') return node.id || null;
      if (name === 'class') return Array.from(classSet).join(' ');
      return attrs.has(name) ? attrs.get(name) : null;
    },
    setAttribute: (name, val) => {
      if (name === 'id') node.id = String(val);
      attrs.set(name, String(val));
    },
    append(...items) {
      for (const item of items) {
        if (typeof item === 'string') {
          node.childNodes.push({ nodeType: 3, nodeValue: item, parentElement: node });
        } else if (item && typeof item === 'object') {
          item.parentElement = node;
          node.childNodes.push(item);
        }
      }
      return node;
    },
    get textContent() {
      return node.childNodes
        .map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent))
        .join('');
    },
    set textContent(v) {
      node.childNodes = v ? [{ nodeType: 3, nodeValue: String(v), parentElement: node }] : [];
    },
    get options() {
      return node.childNodes.filter((c) => c.nodeType === 1 && c.tagName === 'OPTION');
    },
    closest(selector) {
      let cur = node;
      while (cur) {
        if (matchesSimpleSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      return node.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const parts = selector
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const hits = [];
      const walk = (el) => {
        for (const ch of el.childNodes || []) {
          if (ch.nodeType !== 1) continue;
          if (parts.some((p) => matchesDescendantSelector(ch, p, el))) {
            hits.push(ch);
          }
          walk(ch);
        }
      };
      walk(node);
      return hits;
    }
  };
  if (opts.text) {
    node.childNodes.push({ nodeType: 3, nodeValue: String(opts.text), parentElement: node });
  }
  if (Array.isArray(opts.children)) {
    node.append(...opts.children);
  }
  return node;
}

function matchesSimpleSelector(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  let rest = sel.trim();
  if (!rest) return false;
  const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length > 0) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/);
      if (!m) return false;
      const val = el.getAttribute(m[1]);
      if (val === null) return false;
      if (m[2] !== undefined && val !== m[2]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith(':checked')) {
      return false;
    } else {
      return false;
    }
  }
  return true;
}

function matchesDescendantSelector(el, sel) {
  const tokens = sel.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  if (!matchesSimpleSelector(el, tokens[tokens.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = tokens.length - 2; i >= 0; i -= 1) {
    while (cur && !matchesSimpleSelector(cur, tokens[i])) {
      cur = cur.parentElement;
    }
    if (!cur) return false;
    cur = cur.parentElement;
  }
  return true;
}

test('Voice assistance: section HTML wiring, distinct per-section extraction, dynamic crop & chat updates, multilingual EN/KN/HI playback, Stop controls, and async race safety', async () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const expectedSpeechKeys = [
    'section:results',
    'section:guide',
    'section:weather',
    'section:chat-latest',
    'section:before-cultivation',
    'section:calendar',
    'section:stage2',
    'section:stage3',
    'section:stage4',
    'section:mandi',
    'section:profile',
    'section:crop-detail'
  ];
  for (const key of expectedSpeechKeys) {
    assert.ok(
      indexHtml.includes(`data-speech-key="${key}"`),
      `index.html missing Listen button for ${key}`
    );
    const stopFor = key === 'section:chat-latest' ? 'chat' : key;
    assert.match(
      indexHtml,
      new RegExp(`class="[^"]*voice-stop-btn[^"]*"[^>]*data-stop-for="${stopFor}"[^>]*\\bhidden\\b`),
      `index.html missing default-hidden Stop Audio button for ${stopFor}`
    );
  }

  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const {
    extractVisibleSectionText,
    buildSectionSpeechText,
    speakSection,
    stopSpeech,
    appState
  } = await import('../script.js');

  const rootDoc = createMiniDomNode('body');
  const makeListenBtn = (id, key) =>
    createMiniDomNode('button', {
      id,
      className: 'listen-btn',
      attrs: { 'data-speech-key': key, 'aria-pressed': 'false' },
      children: [createMiniDomNode('span', { className: 'listen-btn-label', text: 'Listen' })]
    });
  const makeStopBtn = (id, stopFor) =>
    createMiniDomNode('button', {
      id,
      className: 'voice-stop-btn',
      hidden: true,
      attrs: { 'data-stop-for': stopFor },
      text: 'Stop Audio'
    });

  // 1. Weather section (with a hidden notice that must NOT be read)
  const weatherHeading = createMiniDomNode('h2', { id: 'weather-heading', text: 'Location & Weather Advisor' });
  const weatherAdvisor = createMiniDomNode('div', {
    id: 'weather-advisor',
    children: [
      createMiniDomNode('div', {
        id: 'weather-notice',
        hidden: true,
        text: 'Hidden alert that should never be spoken'
      }),
      createMiniDomNode('div', {
        className: 'weather-stat',
        children: [
          createMiniDomNode('span', { text: 'Temperature' }),
          createMiniDomNode('strong', { text: '29°C' })
        ]
      }),
      createMiniDomNode('div', {
        className: 'weather-stat',
        children: [
          createMiniDomNode('span', { text: 'Humidity' }),
          createMiniDomNode('strong', { text: '68%' })
        ]
      }),
      createMiniDomNode('div', {
        className: 'weather-day-card',
        children: [
          createMiniDomNode('span', { text: 'Fri' }),
          createMiniDomNode('span', { text: '31°C / 21°C' }),
          createMiniDomNode('span', { text: 'Light showers' })
        ]
      })
    ]
  });
  const weatherListen = makeListenBtn('weather-listen-btn', 'section:weather');
  const weatherStop = makeStopBtn('weather-stop-btn', 'section:weather');

  // 2. Crop Calendar section (with select box having selected option + unselected options)
  const calHeading = createMiniDomNode('h2', { id: 'cal-page-heading', text: 'Crop Calendar & Growth Stages' });
  const calSelect = createMiniDomNode('select', {
    id: 'cal-crop-select',
    selectedIndex: 1,
    children: [
      createMiniDomNode('option', { value: 'rice', text: 'Paddy' }),
      createMiniDomNode('option', { value: 'ragi', text: 'Ragi (Finger Millet)' }),
      createMiniDomNode('option', { value: 'maize', text: 'Maize' })
    ]
  });
  const calControls = createMiniDomNode('div', {
    className: 'stage2-controls-card',
    children: [
      createMiniDomNode('div', {
        className: 'form-group',
        children: [createMiniDomNode('label', { text: 'Selected Crop' }), calSelect]
      })
    ]
  });
  const calFull = createMiniDomNode('div', {
    className: 'stage2-calendar-full',
    children: [
      createMiniDomNode('div', {
        className: 'stage2-stage-row',
        children: [
          createMiniDomNode('div', {
            className: 'stage2-stage-main',
            children: [
              createMiniDomNode('strong', { text: 'Vegetative & Tillering' }),
              createMiniDomNode('span', { text: 'Days 21–45' })
            ]
          }),
          createMiniDomNode('div', { className: 'stage2-stage-meta', text: 'Current stage' })
        ]
      })
    ]
  });
  const pageCalendar = createMiniDomNode('section', {
    id: 'page-calendar',
    children: [calHeading, calControls, calFull, makeListenBtn('cal-listen-btn', 'section:calendar'), makeStopBtn('cal-stop-btn', 'section:calendar')]
  });

  // 3. During Cultivation (Stage 2) section (with unchecked symptom checklist excluded + closed <details> excluded)
  const stage2Heading = createMiniDomNode('h2', { id: 'stage2-heading', text: 'During Cultivation Advisor' });
  const stage2Controls = createMiniDomNode('div', {
    className: 'stage2-controls-card',
    children: [
      createMiniDomNode('div', {
        className: 'stage2-day-summary',
        children: [
          createMiniDomNode('span', { text: 'Crop Age' }),
          createMiniDomNode('strong', { text: '32 days' })
        ]
      })
    ]
  });
  const stage2Grid = createMiniDomNode('div', {
    className: 'stage2-grid',
    children: [
      createMiniDomNode('p', { text: 'Irrigate lightly in the morning if topsoil dries past 3 cm.' }),
      createMiniDomNode('form', {
        id: 'stage2-symptom-form',
        children: [createMiniDomNode('label', { text: 'Unselected Yellow Leaves Option' })]
      }),
      createMiniDomNode('details', {
        open: false,
        children: [createMiniDomNode('p', { text: 'Collapsed accordion details should not be read' })]
      })
    ]
  });
  const pageStage2 = createMiniDomNode('section', {
    id: 'page-during-cultivation',
    children: [stage2Heading, stage2Controls, stage2Grid, makeListenBtn('stage2-listen-btn', 'section:stage2'), makeStopBtn('stage2-stop-btn', 'section:stage2')]
  });

  // 4. Mandi Board section (desktop table + duplicate mobile cards, emojis stripped)
  const mandiHeading = createMiniDomNode('h2', { id: 'mandi-heading', text: 'Mandi Price Board' });
  const mandiPricesWrap = createMiniDomNode('div', {
    id: 'mandi-prices-wrap',
    children: [
      createMiniDomNode('table', {
        className: 'mandi-table',
        children: [
          createMiniDomNode('thead', {
            children: [
              createMiniDomNode('tr', {
                children: [
                  createMiniDomNode('th', { text: 'Market' }),
                  createMiniDomNode('th', { text: 'Modal Price' })
                ]
              })
            ]
          }),
          createMiniDomNode('tbody', {
            children: [
              createMiniDomNode('tr', {
                children: [
                  createMiniDomNode('td', { text: 'Maddur APMC' }),
                  createMiniDomNode('td', { text: '₹3,420' })
                ]
              })
            ]
          })
        ]
      }),
      createMiniDomNode('div', {
        id: 'mandi-mobile-cards',
        className: 'mandi-mobile-cards',
        children: [createMiniDomNode('p', { text: 'Maddur APMC duplicate mobile card text' })]
      })
    ]
  });
  const mandiListen = makeListenBtn('mandi-listen-btn', 'section:mandi');
  const mandiStop = makeStopBtn('mandi-stop-btn', 'section:mandi');

  // 5. Dynamic Results section + Crop card
  const resultsHeading = createMiniDomNode('h2', { id: 'results-heading', text: 'Top Recommended Crops for Your Farm' });
  const resultsSummary = createMiniDomNode('p', { id: 'results-summary', text: 'Mandya · Red Loam · 2 acres' });
  const ragiCard = createMiniDomNode('article', {
    className: 'result-card',
    attrs: { 'data-crop-id': 'ragi' },
    children: [
      createMiniDomNode('h3', { text: 'Ragi (Finger Millet)' }),
      createMiniDomNode('div', {
        className: 'best-spec-item',
        children: [createMiniDomNode('span', { text: 'Estimated Net Profit' }), createMiniDomNode('strong', { text: '₹42,500' })]
      }),
      makeListenBtn('ragi-listen-btn', 'crop:ragi'),
      makeStopBtn('ragi-stop-btn', 'crop:ragi'),
      createMiniDomNode('button', { className: 'source-chip', text: 'Agmarknet' })
    ]
  });
  const resultsGrid = createMiniDomNode('div', { id: 'results-grid', children: [ragiCard] });

  // 6. AI Farmer Assistant chat container
  const chatStatusLine = createMiniDomNode('p', { id: 'chat-status-line', hidden: true, text: '' });
  const chatMessagesList = createMiniDomNode('div', {
    id: 'chat-messages-list',
    children: [
      createMiniDomNode('div', { id: 'chat-welcome-card', text: 'Welcome! Ask me anything about farming.' })
    ]
  });
  const chatListen = makeListenBtn('chat-listen-btn', 'section:chat-latest');
  const chatStop = makeStopBtn('chat-stop-audio-btn', 'chat');

  const allNodes = [
    weatherHeading,
    weatherAdvisor,
    weatherListen,
    weatherStop,
    pageCalendar,
    pageStage2,
    mandiHeading,
    mandiPricesWrap,
    mandiListen,
    mandiStop,
    resultsHeading,
    resultsSummary,
    resultsGrid,
    chatStatusLine,
    chatMessagesList,
    chatListen,
    chatStop
  ];
  rootDoc.append(...allNodes);

  const byId = new Map();
  const indexIds = (node) => {
    if (node.nodeType === 1) {
      if (node.id) byId.set(node.id, node);
      for (const ch of node.childNodes || []) indexIds(ch);
    }
  };
  indexIds(rootDoc);

  // Spin up a real local Express backend to also verify live zero-billing /api/tts Kannada route end-to-end
  const { tmpDir, config } = makeTempStoreConfig({ googleCloudTtsApiKey: '', googleApplicationCredentials: '' });
  const { app } = createApp({
    config,
    fetchImpl: async (url) => {
      assert.match(String(url), /translate_tts/);
      const pkt = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xff, 0xf3]);
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => pkt.buffer.slice(pkt.byteOffset, pkt.byteOffset + pkt.byteLength)
      };
    }
  });

  const prevKService = process.env.K_SERVICE;
  const prevGcpProject = process.env.GOOGLE_CLOUD_PROJECT;
  const prevMeta = process.env.GCE_METADATA_HOST;
  delete process.env.K_SERVICE;
  delete process.env.GOOGLE_CLOUD_PROJECT;
  delete process.env.GCE_METADATA_HOST;

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;
  const prevAudio = globalThis.Audio;
  const prevFetch = globalThis.fetch;
  const realFetch = globalThis.fetch;

  await withServer(app, async (baseUrl) => {
    try {
      let availableVoices = [
        { lang: 'en-IN', name: 'English India' }
      ];
      const spokenUtterances = [];
      let cancelCount = 0;
      const audioInstances = [];
      let synthSpeaking = false;

      class MockUtterance {
        constructor(text) {
          this.text = text;
          this.lang = '';
          this.voice = null;
          this.rate = 1;
          this.onend = null;
          this.onerror = null;
        }
      }
      class MockAudio {
        constructor(src) {
          this.src = src;
          this.paused = true;
          this.ended = false;
          this.onended = null;
          this.onerror = null;
          this.playCalled = false;
          this.pauseCalled = false;
          audioInstances.push(this);
        }
        async play() {
          this.playCalled = true;
          this.paused = false;
        }
        pause() {
          this.pauseCalled = true;
          this.paused = true;
        }
      }

      globalThis.SpeechSynthesisUtterance = MockUtterance;
      globalThis.Audio = MockAudio;
      globalThis.fetch = async (url, opts) => {
        const u = String(url);
        const apiIdx = u.indexOf('/api/');
        if (apiIdx !== -1 && !u.startsWith('http')) {
          return realFetch(`${baseUrl}${u.slice(apiIdx)}`, opts);
        }
        return realFetch(u, opts);
      };
      globalThis.document = {
        documentElement: { lang: 'en' },
        title: '',
        getElementById: (id) => byId.get(id) || null,
        querySelector: (sel) => rootDoc.querySelector(sel),
        querySelectorAll: (sel) => rootDoc.querySelectorAll(sel)
      };
      globalThis.window = {
        TRANSLATIONS: trSandbox.window.TRANSLATIONS,
        AGROGUIDE_API_BASE: baseUrl,
        location: { protocol: 'http:', hostname: '127.0.0.1', origin: baseUrl, search: '', hash: '' },
        setTimeout,
        clearTimeout,
        speechSynthesis: {
          get speaking() {
            return synthSpeaking;
          },
          cancel: () => {
            cancelCount += 1;
            synthSpeaking = false;
          },
          getVoices: () => availableVoices,
          addEventListener: () => {},
          removeEventListener: () => {},
          speak: (utt) => {
            synthSpeaking = true;
            spokenUtterances.push(utt);
          }
        }
      };

      appState.lang = 'en';
      appState.isStaticHost = false;
      appState.backendAvailable = true;
      appState.chat.messages = [];

      // Test 1: Different sections extract ONLY their own distinct displayed text & exclude noise
      const weatherTxt = buildSectionSpeechText('section:weather');
      const calTxt = buildSectionSpeechText('section:calendar');
      const stage2Txt = buildSectionSpeechText('section:stage2');
      const mandiTxt = buildSectionSpeechText('section:mandi');

      assert.match(weatherTxt, /Temperature: 29°C/);
      assert.match(weatherTxt, /Fri: 31°C \/ 21°C, Light showers/);
      assert.equal(/Hidden alert|Listen|Agmarknet/.test(weatherTxt), false);

      assert.match(calTxt, /Selected Crop: Ragi \(Finger Millet\)/);
      assert.match(calTxt, /Vegetative & Tillering/);
      assert.equal(/Paddy|Maize/.test(calTxt), false, 'Unselected <option> values must not be read');

      assert.match(stage2Txt, /Crop Age: 32 days/);
      assert.match(stage2Txt, /Irrigate lightly/);
      assert.equal(/Unselected Yellow Leaves|Collapsed accordion/.test(stage2Txt), false);

      assert.match(mandiTxt, /Maddur APMC/);
      assert.match(mandiTxt, /Modal Price: ₹3,420/);
      assert.equal(/duplicate mobile card/.test(mandiTxt), false, 'Must not read desktop table twice via mobile cards');

      assert.notEqual(weatherTxt, calTxt);
      assert.notEqual(calTxt, stage2Txt);
      assert.notEqual(stage2Txt, mandiTxt);

      // Test 2: Crop Recommendation card updates dynamically when displayed DOM changes
      const beforeCropTxt = buildSectionSpeechText('crop:ragi', byId.get('ragi-listen-btn'));
      assert.match(beforeCropTxt, /Ragi \(Finger Millet\)/);
      assert.match(beforeCropTxt, /₹42,500/);
      ragiCard.querySelector('h3').textContent = 'Ragi Updated Hybrid';
      ragiCard.querySelector('.best-spec-item strong').textContent = '₹48,900';
      const afterCropTxt = buildSectionSpeechText('crop:ragi', byId.get('ragi-listen-btn'));
      assert.match(afterCropTxt, /Ragi Updated Hybrid/);
      assert.match(afterCropTxt, /₹48,900/);

      // Test 3: Chatbot handles empty chat politely and reads latest assistant message with Markdown stripped
      const emptyPlayed = await speakSection('section:chat-latest', chatListen);
      assert.equal(emptyPlayed, false);
      assert.equal(chatStatusLine.hidden, false);
      assert.equal(chatStatusLine.textContent, trSandbox.window.TRANSLATIONS.en.chat_listen_empty);
      assert.equal(spokenUtterances.length, 0);

      const typingRow = createMiniDomNode('div', {
        id: 'chat-typing-row',
        className: 'chat-msg is-assistant',
        children: [createMiniDomNode('div', { className: 'chat-bubble', text: 'AgroGuide is thinking' })]
      });
      const firstReply = createMiniDomNode('div', {
        className: 'chat-msg is-assistant',
        attrs: { 'data-msg-idx': '1' },
        children: [createMiniDomNode('div', { className: 'chat-bubble', text: 'First older answer' })]
      });
      const latestReply = createMiniDomNode('div', {
        className: 'chat-msg is-assistant',
        attrs: { 'data-msg-idx': '3' },
        children: [
          createMiniDomNode('div', {
            className: 'chat-bubble',
            text: '### **Drip Schedule**\n* Water **20 minutes** every morning → check soil moisture'
          })
        ]
      });
      chatMessagesList.append(firstReply, latestReply, typingRow);

      const chatTxt = buildSectionSpeechText('section:chat-latest');
      assert.match(chatTxt, /Drip Schedule/);
      assert.match(chatTxt, /Water 20 minutes every morning/);
      assert.equal(/[*#→]|First older answer|thinking|Welcome!/.test(chatTxt), false);

      // Test 4 & 5: Independent active state, Stop control, and async cancel race guard
      await speakSection('section:weather', weatherListen);
      assert.equal(spokenUtterances.length, 1);
      assert.equal(spokenUtterances[0].lang, 'en-IN');
      assert.equal(appState.activeSpeechKey, 'section:weather');
      assert.equal(weatherListen.classList.contains('is-speaking'), true);
      assert.equal(weatherListen.getAttribute('aria-pressed'), 'true');
      assert.equal(weatherStop.hidden, false);
      assert.equal(mandiStop.hidden, true);
      assert.equal(chatStop.hidden, true);

      const staleWeatherUtt = spokenUtterances[0];
      // Switch immediately to Mandi: Weather must cancel first, and stale Weather onerror must NOT reset Mandi
      await speakSection('section:mandi', mandiListen);
      assert.ok(cancelCount >= 1);
      assert.equal(spokenUtterances.length, 2);
      assert.equal(appState.activeSpeechKey, 'section:mandi');
      assert.equal(weatherListen.classList.contains('is-speaking'), false);
      assert.equal(weatherStop.hidden, true);
      assert.equal(mandiListen.classList.contains('is-speaking'), true);
      assert.equal(mandiStop.hidden, false);

      // Simulate browser firing stale onerror on cancelled Weather utterance AFTER Mandi started
      if (typeof staleWeatherUtt.onerror === 'function') staleWeatherUtt.onerror();
      assert.equal(appState.activeSpeechKey, 'section:mandi', 'Stale cancelled utterance must not clear active Mandi state');
      assert.equal(mandiStop.hidden, false);

      // Stop Audio halts speech immediately and hides Stop button
      stopSpeech();
      assert.equal(appState.activeSpeechKey, null);
      assert.equal(mandiListen.classList.contains('is-speaking'), false);
      assert.equal(mandiStop.hidden, true);

      // Test 6: Multilingual EN / HI / KN (genuine kn-IN browser OR real zero-billing /api/tts fallback)
      appState.lang = 'hi';
      weatherHeading.textContent = 'स्थान और मौसम सलाहकार';
      await speakSection('section:weather', weatherListen);
      assert.equal(spokenUtterances.length, 2, 'Hindi without hi-IN voice must NOT fall back to English voice');
      stopSpeech();

      availableVoices.push({ lang: 'hi-IN', name: 'Google हिन्दी' });
      await speakSection('section:weather', weatherListen);
      assert.equal(spokenUtterances.length, 3);
      assert.equal(spokenUtterances[2].lang, 'hi-IN');
      stopSpeech();

      // Kannada without browser kn-IN voice hits live Express /api/tts zero-billing route and plays Audio
      appState.lang = 'kn';
      weatherHeading.textContent = 'ಸ್ಥಳ ಮತ್ತು ಹವಾಮಾನ ಸಲಹೆಗಾರ';
      await speakSection('section:weather', weatherListen);
      assert.equal(audioInstances.length, 1);
      assert.equal(audioInstances[0].playCalled, true);
      assert.equal(weatherStop.hidden, false);
      stopSpeech();
      assert.equal(audioInstances[0].pauseCalled, true);
      assert.equal(weatherStop.hidden, true);
    } finally {
      globalThis.window = prevWindow;
      globalThis.document = prevDoc;
      globalThis.SpeechSynthesisUtterance = prevUtterance;
      globalThis.Audio = prevAudio;
      globalThis.fetch = prevFetch;
      if (prevKService !== undefined) process.env.K_SERVICE = prevKService;
      if (prevGcpProject !== undefined) process.env.GOOGLE_CLOUD_PROJECT = prevGcpProject;
      if (prevMeta !== undefined) process.env.GCE_METADATA_HOST = prevMeta;
    }
  }, tmpDir);
});

test('data.gov.in 4-key sequential failover (DATA_GOV_API_KEY -> _2 -> _3 -> _4), Retry-After 429 cooldown, 401/403/5xx/404/400 handling, CEDA fallback, and zero key exposure', async () => {
  const todayIst = new Date().toISOString().slice(0, 10);
  const [yy, mm, dd] = todayIst.split('-');
  const todayDdMmYyyy = `${dd}/${mm}/${yy}`;

  const sampleOkRecord = (market = 'Mandya APMC', price = '3550') => ({
    state: 'Karnataka',
    district: 'Mandya',
    market,
    commodity: 'Ragi (Finger Millet)',
    variety: 'Local',
    arrival_date: todayDdMmYyyy,
    min_price: '3300',
    max_price: '3700',
    modal_price: price,
    unit: 'Rs/Quintal'
  });

  // 0. Verify buildConfig reads DATA_GOV_API_KEY, DATA_GOV_API_KEY_2, DATA_GOV_API_KEY_3, DATA_GOV_API_KEY_4 from process.env and frontend never references them
  const prevEnv = {
    DATA_GOV_API_KEY: process.env.DATA_GOV_API_KEY,
    DATA_GOV_API_KEY_2: process.env.DATA_GOV_API_KEY_2,
    DATA_GOV_API_KEY_3: process.env.DATA_GOV_API_KEY_3,
    DATA_GOV_API_KEY_4: process.env.DATA_GOV_API_KEY_4,
    DATA_GOV_IN_API_KEY: process.env.DATA_GOV_IN_API_KEY
  };
  try {
    process.env.DATA_GOV_API_KEY = 'ENV_PRIMARY_SECRET_001';
    process.env.DATA_GOV_API_KEY_2 = 'ENV_BACKUP1_SECRET_002';
    process.env.DATA_GOV_API_KEY_3 = 'ENV_BACKUP2_SECRET_003';
    process.env.DATA_GOV_API_KEY_4 = 'ENV_BACKUP3_SECRET_004';
    process.env.DATA_GOV_IN_API_KEY = 'ENV_LEGACY_OLD_000';
    const seenEnvKeys = [];
    const { tmpDir: envDir, config: envCfg } = makeTempStoreConfig({ cedaApiKey: '' });
    const { app: envApp } = createApp({
      config: envCfg,
      fetchImpl: async (url) => {
        const u = new URL(String(url));
        assert.match(u.pathname, /\/resource\/9ef84268-d588-465a-a308-a864a43d0070$/);
        seenEnvKeys.push(u.searchParams.get('api-key'));
        return jsonResponse({ status: 'ok', records: [sampleOkRecord()] });
      }
    });
    await withServer(envApp, async (base) => {
      const r = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
      assert.equal(r.status, 200);
      const raw = await r.text();
      for (const secret of [
        'ENV_PRIMARY_SECRET_001',
        'ENV_BACKUP1_SECRET_002',
        'ENV_BACKUP2_SECRET_003',
        'ENV_BACKUP3_SECRET_004'
      ]) {
        assert.equal(raw.includes(secret), false, 'API key secret leaked in response');
      }
      assert.deepEqual(seenEnvKeys, ['ENV_PRIMARY_SECRET_001'], 'Primary key should succeed immediately without calling backups');
      const body = JSON.parse(raw);
      assert.equal(body.data_status, 'live');
      assert.equal(body.is_live, true);
      assert.equal(body.provider_diagnostics.agmarknet_active_slot, 'primary');
      assert.deepEqual(
        body.provider_diagnostics.agmarknet_attempts.map((a) => ({ slot: a.slot, http_status: a.http_status, succeeded: a.succeeded })),
        [{ slot: 'primary', http_status: 200, succeeded: true }]
      );

      // Verify /api/markets/data-gov-in/status tests all 4 configured slots cleanly without key leakage
      const stResp = await fetch(`${base}/api/markets/data-gov-in/status`);
      const stRaw = await stResp.text();
      for (const secret of [
        'ENV_PRIMARY_SECRET_001',
        'ENV_BACKUP1_SECRET_002',
        'ENV_BACKUP2_SECRET_003',
        'ENV_BACKUP3_SECRET_004'
      ]) {
        assert.equal(stRaw.includes(secret), false, 'Secret leaked in status response');
      }
      const stJson = JSON.parse(stRaw);
      assert.equal(stJson.ok, true);
      assert.equal(stJson.active_slot, 'primary');
      assert.equal(stJson.key_slots.length, 4);
      assert.deepEqual(
        stJson.key_slots.map((s) => s.slot),
        ['primary', 'backup 1', 'backup 2', 'backup 3']
      );
      assert.equal(stJson.key_slots.every((s) => s.configured && s.succeeded && s.http_status === 200), true);
      assert.deepEqual(stJson.env_vars_present, {
        DATA_GOV_API_KEY: true,
        DATA_GOV_API_KEY_2: true,
        DATA_GOV_API_KEY_3: true,
        DATA_GOV_API_KEY_4: true,
        DATA_GOV_IN_API_KEY: true
      });
    }, envDir);
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  for (const rel of ['index.html', 'script.js', 'market_intel.js']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
    assert.equal(content.includes('DATA_GOV_API_KEY'), false, `${rel} must never reference DATA_GOV_API_KEY`);
  }

  // 1. Primary returns 429 (with Retry-After) -> backup 1 succeeds immediately; backup 2 & 3 not called; subsequent refresh skips primary during cooldown
  {
    const calls = [];
    const { tmpDir, config } = makeTempStoreConfig({
      dataGovInApiKey: 'KEY_P_429',
      dataGovInApiKey2: 'KEY_B1_OK',
      dataGovInApiKey3: 'KEY_B2_UNUSED',
      dataGovInApiKey4: 'KEY_B3_UNUSED',
      cedaApiKey: ''
    });
    const { app } = createApp({
      config,
      fetchImpl: async (url) => {
        const key = new URL(String(url)).searchParams.get('api-key');
        calls.push(key);
        if (key === 'KEY_P_429') {
          return new Response(JSON.stringify({ message: 'Rate limit exceeded' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '45' }
          });
        }
        if (key === 'KEY_B1_OK') {
          return jsonResponse({ records: [sampleOkRecord('Maddur APMC', '3610')] });
        }
        throw new Error(`Unexpected key call: ${key}`);
      }
    });
    await withServer(app, async (base) => {
      const r1 = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
      assert.equal(r1.status, 200);
      const raw1 = await r1.text();
      assert.equal(
        raw1.includes('KEY_P_429') || raw1.includes('KEY_B1_OK') || raw1.includes('KEY_B2_UNUSED') || raw1.includes('KEY_B3_UNUSED'),
        false
      );
      const j1 = JSON.parse(raw1);
      assert.equal(j1.data_status, 'live');
      assert.equal(j1.records[0].market, 'Maddur APMC');
      assert.equal(j1.provider_diagnostics.agmarknet_active_slot, 'backup 1');
      assert.deepEqual(calls, ['KEY_P_429', 'KEY_B1_OK']);
      assert.equal(j1.provider_diagnostics.agmarknet_attempts[0].http_status, 429);
      assert.equal(j1.provider_diagnostics.agmarknet_attempts[0].retry_after_seconds, 45);
      assert.equal(j1.provider_diagnostics.agmarknet_attempts[0].succeeded, false);
      assert.equal(j1.provider_diagnostics.agmarknet_attempts[1].slot, 'backup 1');
      assert.equal(j1.provider_diagnostics.agmarknet_attempts[1].http_status, 200);
      assert.equal(j1.provider_diagnostics.agmarknet_attempts[1].succeeded, true);

      // Next live refresh respects primary's 45s Retry-After cooldown and jumps straight to backup 1
      calls.length = 0;
      const r2 = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi&refresh=1`);
      assert.equal(r2.status, 200);
      const j2 = await r2.json();
      assert.deepEqual(calls, ['KEY_B1_OK'], 'Primary should remain in Retry-After cooldown');
      assert.equal(j2.provider_diagnostics.agmarknet_active_slot, 'backup 1');
      assert.equal(j2.provider_diagnostics.agmarknet_attempts[0].slot, 'primary');
      assert.equal(j2.provider_diagnostics.agmarknet_attempts[0].skipped, true);
    }, tmpDir);
  }

  // 2. Primary (401), backup 1 (502), backup 2 (429) fail -> backup 3 (4th key) succeeds
  {
    const calls = [];
    const { tmpDir, config } = makeTempStoreConfig({
      dataGovInApiKey: 'KEY_P_401',
      dataGovInApiKey2: 'KEY_B1_502',
      dataGovInApiKey3: 'KEY_B2_429',
      dataGovInApiKey4: 'KEY_B3_OK',
      cedaApiKey: ''
    });
    const { app } = createApp({
      config,
      fetchImpl: async (url) => {
        const key = new URL(String(url)).searchParams.get('api-key');
        calls.push(key);
        if (key === 'KEY_P_401') return jsonResponse({ message: 'Unauthorized key' }, 401);
        if (key === 'KEY_B1_502') return jsonResponse({ message: 'Bad Gateway' }, 502);
        if (key === 'KEY_B2_429') return jsonResponse({ message: 'Rate limit exceeded' }, 429);
        return jsonResponse({ records: [sampleOkRecord('Tumakuru APMC', '3480')] });
      }
    });
    await withServer(app, async (base) => {
      const r = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
      assert.equal(r.status, 200);
      const raw = await r.text();
      assert.equal(/KEY_P_401|KEY_B1_502|KEY_B2_429|KEY_B3_OK/.test(raw), false);
      const j = JSON.parse(raw);
      assert.deepEqual(calls, ['KEY_P_401', 'KEY_B1_502', 'KEY_B2_429', 'KEY_B3_OK']);
      assert.equal(j.provider_diagnostics.agmarknet_active_slot, 'backup 3');
      assert.deepEqual(
        j.provider_diagnostics.agmarknet_attempts.map((a) => [a.slot, a.http_status, a.succeeded]),
        [
          ['primary', 401, false],
          ['backup 1', 502, false],
          ['backup 2', 429, false],
          ['backup 3', 200, true]
        ]
      );
      assert.equal(j.records[0].market, 'Tumakuru APMC');
    }, tmpDir);
  }

  // 3. All 4 keys fail (403 across all slots) -> flags resource restriction suspicion and falls back to CEDA
  {
    const calls = [];
    const { tmpDir, config } = makeTempStoreConfig({
      dataGovInApiKey: 'KEY_P_403',
      dataGovInApiKey2: 'KEY_B1_403',
      dataGovInApiKey3: 'KEY_B2_403',
      dataGovInApiKey4: 'KEY_B3_403',
      cedaApiKey: 'CEDA_FALLBACK_KEY_123'
    });
    const { app } = createApp({
      config,
      fetchImpl: async (url) => {
        const u = String(url);
        if (u.includes('api.data.gov.in')) {
          const key = new URL(u).searchParams.get('api-key');
          calls.push(key);
          return jsonResponse({ message: 'Key not authorised' }, 403);
        }
        if (u.endsWith('/agmarknet/commodities')) {
          return jsonResponse({ output: { data: [{ id: 24, name: 'Ragi (Finger Millet)' }] } });
        }
        if (u.endsWith('/agmarknet/geographies')) {
          return jsonResponse({
            output: { data: [{ state_id: 29, state_name: 'Karnataka', districts: [{ district_id: 560, district_name: 'Mandya' }] }] }
          });
        }
        if (u.endsWith('/agmarknet/markets')) {
          return jsonResponse({ output: { data: [{ market_id: 901, market_name: 'Mandya APMC' }] } });
        }
        if (u.endsWith('/agmarknet/prices')) {
          return jsonResponse({
            output: {
              data: [
                {
                  date: todayIst,
                  state_id: 29,
                  district_id: 560,
                  market_id: 901,
                  min_price: 3300,
                  max_price: 3650,
                  modal_price: 3500
                }
              ]
            },
            total_pages: 1
          });
        }
        throw new Error(`Unexpected URL ${u}`);
      }
    });
    await withServer(app, async (base) => {
      const r = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi`);
      assert.equal(r.status, 200);
      const raw = await r.text();
      assert.equal(/KEY_P_403|KEY_B1_403|KEY_B2_403|KEY_B3_403|CEDA_FALLBACK_KEY_123/.test(raw), false);
      const j = JSON.parse(raw);
      assert.deepEqual(calls, ['KEY_P_403', 'KEY_B1_403', 'KEY_B2_403', 'KEY_B3_403']);
      assert.equal(j.source, 'CEDA Ashoka Agri Market Data API (Agmarknet)');
      assert.equal(j.provider_diagnostics.ceda_optional, 'ok');
      assert.equal(j.provider_diagnostics.resource_restriction_suspected, true);
      assert.equal(j.provider_diagnostics.agmarknet_attempts.length, 4);
      assert.equal(
        j.provider_diagnostics.agmarknet_attempts.every((a) => a.http_status === 403 && a.succeeded === false),
        true
      );
    }, tmpDir);
  }

  // 4. All 4 keys fail with network error / 5xx and no CEDA -> returns honest 503 unavailable with all 4 slot diagnostics
  {
    const calls = [];
    const { tmpDir, config } = makeTempStoreConfig({
      dataGovInApiKey: 'KEY_P_500',
      dataGovInApiKey2: 'KEY_B1_503',
      dataGovInApiKey3: 'KEY_B2_504',
      dataGovInApiKey4: 'KEY_B3_NET',
      cedaApiKey: ''
    });
    const { app } = createApp({
      config,
      fetchImpl: async (url) => {
        const key = new URL(String(url)).searchParams.get('api-key');
        calls.push(key);
        if (key === 'KEY_P_500') return jsonResponse({ message: 'Internal server error' }, 500);
        if (key === 'KEY_B1_503') return jsonResponse({ message: 'Service unavailable' }, 503);
        if (key === 'KEY_B2_504') return jsonResponse({ message: 'Gateway timeout' }, 504);
        const err = new Error('connect ETIMEDOUT');
        err.cause = { code: 'ETIMEDOUT', message: 'connect ETIMEDOUT' };
        throw err;
      }
    });
    await withServer(app, async (base) => {
      const r = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
      assert.equal(r.status, 503);
      const raw = await r.text();
      assert.equal(/KEY_P_500|KEY_B1_503|KEY_B2_504|KEY_B3_NET/.test(raw), false);
      const j = JSON.parse(raw);
      assert.equal(j.ok, false);
      assert.equal(j.data_status, 'unavailable');
      assert.deepEqual(calls, ['KEY_P_500', 'KEY_B1_503', 'KEY_B2_504', 'KEY_B3_NET']);
      assert.deepEqual(
        j.provider_diagnostics.agmarknet_attempts.map((a) => [a.slot, a.http_status, a.classification, a.succeeded]),
        [
          ['primary', 500, 'upstream_http_error', false],
          ['backup 1', 503, 'upstream_http_error', false],
          ['backup 2', 504, 'upstream_http_error', false],
          ['backup 3', null, 'network_timeout', false]
        ]
      );
    }, tmpDir);
  }

  // 5. Invalid resource ID (404) or malformed request (400) stops immediately without rotating keys
  for (const sc of [
    { status: 404, classification: 'incorrect_resource_id', msg: 'Resource not found' },
    { status: 400, classification: 'malformed_request', msg: 'Invalid filter query parameter' }
  ]) {
    const calls = [];
    const { tmpDir, config } = makeTempStoreConfig({
      dataGovInApiKey: 'KEY_P_STOP',
      dataGovInApiKey2: 'KEY_B1_UNUSED',
      dataGovInApiKey3: 'KEY_B2_UNUSED',
      dataGovInApiKey4: 'KEY_B3_UNUSED',
      cedaApiKey: ''
    });
    const { app } = createApp({
      config,
      fetchImpl: async (url) => {
        calls.push(new URL(String(url)).searchParams.get('api-key'));
        return jsonResponse({ message: sc.msg }, sc.status);
      }
    });
    await withServer(app, async (base) => {
      const r = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
      assert.equal(r.status, 503);
      const j = await r.json();
      assert.deepEqual(calls, ['KEY_P_STOP'], `${sc.status} must not wastefully rotate to backup keys`);
      assert.equal(j.provider_diagnostics.agmarknet_data_gov_in, sc.classification);
      assert.equal(j.provider_diagnostics.agmarknet_attempts.length, 1);
      assert.equal(j.provider_diagnostics.agmarknet_attempts[0].http_status, sc.status);
    }, tmpDir);
  }
});

test('Mandi Board loadMandiDashboard never displays cached or reference prices as live', async () => {
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const { loadMandiDashboard, appState } = await import('../script.js');

  const makeEl = (tag = 'div') => ({
    tagName: tag.toUpperCase(),
    textContent: '',
    value: '',
    hidden: false,
    className: '',
    _inner: '',
    get innerHTML() {
      return this._inner;
    },
    set innerHTML(v) {
      this._inner = v;
      if (!v) this.children = [];
    },
    children: [],
    classList: { add: () => {}, remove: () => {} },
    addEventListener: () => {},
    appendChild(child) {
      this.children.push(child);
    }
  });

  const tbody = makeEl('tbody');
  const mobileCards = makeEl('div');
  const banner = makeEl('div');
  const elements = {
    'mandi-crop-input': { value: 'Ragi' },
    'mandi-state-select': { value: 'Karnataka' },
    'mandi-district-select': { value: '' },
    'mandi-market-select': makeEl('select'),
    'mandi-date-input': { value: '' },
    'mandi-status-banner': banner,
    'mandi-last-updated': makeEl('span'),
    'mandi-compare-summary': makeEl('div'),
    'mandi-prices-wrap': makeEl('div'),
    'mandi-table-body': tbody,
    'mandi-mobile-cards': mobileCards,
    'mandi-ceda-attribution': makeEl('p'),
    'mandi-trend-wrap': makeEl('div'),
    'mandi-trend-note': makeEl('p'),
    'mandi-trend-badge': makeEl('span'),
    'mandi-trend-canvas': makeEl('canvas'),
    'mandi-quick-crops': makeEl('div'),
    'mandi-msp-strip': makeEl('div'),
    'mandi-msp-text': makeEl('span')
  };

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  try {
    const store = new Map();
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.document = {
      documentElement: { lang: 'en' },
      title: '',
      getElementById: (id) => elements[id] || null,
      querySelectorAll: () => [],
      createElement: (tag) => makeEl(tag)
    };
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '', pathname: '/' },
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k)
      },
      setTimeout,
      clearTimeout
    };

    // 1. Live response caches rows in localStorage, then API outage falls back to cached localStorage rows -> MUST render Cached, NOT Live
    let apiFail = false;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/markets/prices/history')) return jsonResponse({ ok: false, records: [] }, 503);
      if (u.includes('/api/markets/prices')) {
        if (apiFail) return jsonResponse({ ok: false, data_status: 'unavailable', records: [], message: 'Temporarily unavailable' }, 503);
        return jsonResponse({
          ok: true,
          data_status: 'live',
          reporting_date: '2026-12-17',
          source: 'Agmarknet via data.gov.in',
          records: [
            {
              commodity: 'Ragi',
              state: 'Karnataka',
              district: 'Mandya',
              market: 'Mandya APMC',
              min_price: 3400,
              max_price: 3650,
              modal_price: 3520,
              unit: 'INR/quintal',
              reporting_date: '2026-12-17',
              source: 'Agmarknet via data.gov.in',
              data_status: 'live'
            }
          ]
        });
      }
      return jsonResponse({ ok: true, geographies: [], markets: [] });
    };

    appState.lang = 'en';
    appState.isStaticHost = false;
    appState.mandiBoard.records = [];
    await loadMandiDashboard({ forceRefresh: true });
    assert.equal(appState.mandiBoard.dailyStatus, 'live');
    assert.match(tbody.children[0].innerHTML, /status-tag is-live/);

    // Now simulate backend failure so loadMandiDashboard falls back to previously saved localStorage cache
    apiFail = true;
    await loadMandiDashboard({ forceRefresh: true });
    assert.equal(appState.mandiBoard.dailyStatus, 'cached');
    assert.equal(appState.mandiBoard.records[0].data_status, 'cached');
    assert.equal(tbody.children[0].innerHTML.includes('is-live'), false, 'Cached row must never display Live status badge');
    assert.match(tbody.children[0].innerHTML, /status-tag is-cached/);
    assert.match(banner.textContent, /previously retrieved/i);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
  }
});

test('Live GPS location, Nominatim mapping & caching, missing field preservation, exact-GPS weather, errors, and manual fallback', async () => {
  // 1. Server-side Nominatim address variation mapping (county, state_district, suburb, village, town, municipality) without inventing missing fields
  {
    const rural = extractNominatimAddress({
      village: 'Besagarahalli',
      county: 'Maddur',
      state_district: 'Mandya District',
      state: 'Karnataka'
    });
    assert.deepEqual(rural, {
      state: 'Karnataka',
      district: 'Mandya',
      taluk: 'Maddur',
      village: 'Besagarahalli',
      displayName: ''
    });

    const suburbUrban = extractNominatimAddress({
      suburb: 'Yelahanka',
      county: 'Bengaluru North',
      state_district: 'Bengaluru Urban',
      state: 'Karnataka'
    });
    assert.deepEqual(suburbUrban, {
      state: 'Karnataka',
      district: 'Bengaluru Urban',
      taluk: 'Bengaluru North',
      village: 'Yelahanka',
      displayName: ''
    });

    const townMunicipality = extractNominatimAddress({
      town: 'Channarayapatna',
      municipality: 'Channarayapatna Taluk',
      state_district: 'Hassan District',
      state: 'Karnataka'
    });
    assert.deepEqual(townMunicipality, {
      state: 'Karnataka',
      district: 'Hassan',
      taluk: 'Channarayapatna Taluk',
      village: 'Channarayapatna',
      displayName: ''
    });

    // Missing village & taluk must remain '' (never invented from district/county)
    const missingVillageAndTaluk = extractNominatimAddress({
      state_district: 'Udupi District',
      state: 'Karnataka'
    });
    assert.deepEqual(missingVillageAndTaluk, {
      state: 'Karnataka',
      district: 'Udupi',
      taluk: '',
      village: '',
      displayName: ''
    });
  }

  // 2. Backend /api/locations/reverse caches nearby coordinates so repeated requests do not hit Nominatim repeatedly
  {
    let nominatimHits = 0;
    const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '' });
    const { app } = createApp({
      config,
      fetchImpl: async (url) => {
        if (String(url).includes('nominatim.openstreetmap.org/reverse')) {
          nominatimHits += 1;
          return jsonResponse({
            display_name: 'Kodigenahalli, Madhugiri, Tumakuru, Karnataka, India',
            address: {
              village: 'Kodigenahalli',
              county: 'Madhugiri',
              state_district: 'Tumakuru District',
              state: 'Karnataka'
            }
          });
        }
        throw new Error(`Unexpected URL ${url}`);
      }
    });

    await withServer(app, async (base) => {
      const r1 = await (await fetch(`${base}/api/locations/reverse?lat=13.71923&lon=77.31144`)).json();
      assert.equal(r1.ok, true);
      assert.equal(r1.cached, false);
      assert.equal(r1.location.taluk, 'Madhugiri');
      assert.equal(r1.location.district, 'Tumakuru');
      assert.equal(r1.location.village, 'Kodigenahalli');

      const r2 = await (await fetch(`${base}/api/locations/reverse?lat=13.71921&lon=77.31141`)).json();
      assert.equal(r2.ok, true);
      assert.equal(r2.cached, true);
      assert.equal(nominatimHits, 1, 'Expected second lookup at same rounded coords to use cache');
    }, tmpDir);
  }

  // 3. Frontend live GPS detection -> automatic UI + exact-GPS Open-Meteo weather + error states + manual fallback
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const {
    detectAndApplyLiveLocation,
    fetchWeatherForecast,
    loadLocationHierarchy,
    resolveActiveLocation,
    renderLiveGpsSummaryBanner,
    appState
  } = await import('../script.js');

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  const makeSelect = (id, initialValues = []) => {
    const el = {
      id,
      tagName: 'SELECT',
      value: '',
      _options: [],
      get options() {
        return this._options;
      },
      set innerHTML(v) {
        if (!v) this._options = [];
      },
      appendChild(child) {
        this._options.push(child);
      },
      querySelector(sel) {
        const m = sel.match(/option\[value="([^"]+)"\]/);
        if (m) return this._options.find((o) => o.value === m[1]) || null;
        return null;
      }
    };
    initialValues.forEach((v) => el._options.push({ value: v, textContent: v }));
    return el;
  };

  const makeBox = (id) => {
    const classes = new Set();
    return {
      id,
      textContent: '',
      value: '',
      innerHTML: '',
      hidden: true,
      disabled: false,
      attrs: {},
      children: [],
      className: '',
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        contains: (c) => classes.has(c)
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      appendChild(ch) {
        this.children.push(ch);
      }
    };
  };

  const elements = {
    'gps-detect-btn': makeBox('gps-detect-btn'),
    'gps-refresh-btn': makeBox('gps-refresh-btn'),
    'gps-status-msg': makeBox('gps-status-msg'),
    'gps-confirm-box': makeBox('gps-confirm-box'),
    'gps-detected-label': makeBox('gps-detected-label'),
    'gps-detected-details': makeBox('gps-detected-details'),
    'weather-loc-display': makeBox('weather-loc-display'),
    'weather-notice': makeBox('weather-notice'),
    'weather-metrics': makeBox('weather-metrics'),
    'sow-advisory-box': makeBox('sow-advisory-box'),
    'weather-daily-wrap': makeBox('weather-daily-wrap'),
    'weather-daily-grid': makeBox('weather-daily-grid'),
    'weather-loc-feedback': makeBox('weather-loc-feedback'),
    'w-current-temp': makeBox('w-current-temp'),
    'w-current-rain': makeBox('w-current-rain'),
    'w-humidity': makeBox('w-humidity'),
    'w-wind': makeBox('w-wind'),
    'w-total-rain': makeBox('w-total-rain'),
    'w-temp-range': makeBox('w-temp-range'),
    'w-rain-prob': makeBox('w-rain-prob'),
    'w-forecast-period': makeBox('w-forecast-period'),
    'w-last-updated': makeBox('w-last-updated'),
    'sow-badge': makeBox('sow-badge'),
    'sow-reason': makeBox('sow-reason'),
    'sow-warning': makeBox('sow-warning'),
    'sow-limitation': makeBox('sow-limitation'),
    'dash-farm-location': makeBox('dash-farm-location'),
    'loc-state-select': makeSelect('loc-state-select', ['karnataka', 'maharashtra', 'other']),
    'loc-district-select': makeSelect('loc-district-select'),
    'loc-taluk-select': makeSelect('loc-taluk-select'),
    'loc-village-select': makeSelect('loc-village-select'),
    'profile-state': makeSelect('profile-state', ['karnataka', 'maharashtra', 'other']),
    'profile-district': makeSelect('profile-district')
  };

  const localStore = new Map();
  globalThis.window = {
    TRANSLATIONS: trSandbox.window.TRANSLATIONS,
    isSecureContext: true,
    location: { protocol: 'https:', hostname: 'agroguide.app', pathname: '/', search: '', hash: '' },
    localStorage: {
      getItem: (k) => (localStore.has(k) ? localStore.get(k) : null),
      setItem: (k, v) => localStore.set(k, String(v)),
      removeItem: (k) => localStore.delete(k)
    },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout
  };
  globalThis.document = {
    createElement: () => makeBox('dyn'),
    getElementById: (id) => elements[id] || null,
    querySelectorAll: () => []
  };
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });

  const sampleOpenMeteoPayload = (temp = 27.4, rain = 1.6) => ({
    current: {
      time: '2026-12-17T12:00',
      temperature_2m: temp,
      relative_humidity_2m: 64,
      wind_speed_10m: 11.2,
      precipitation: rain,
      weather_code: 2
    },
    daily: {
      time: ['2026-12-17', '2026-12-18', '2026-12-19'],
      temperature_2m_max: [29, 30, 28],
      temperature_2m_min: [19, 18, 19],
      precipitation_sum: [1.6, 4.2, 0.0],
      precipitation_probability_max: [40, 65, 10]
    }
  });

  try {
    appState.lang = 'en';
    appState.backendAvailable = true;
    appState.authFarmer = null;

    // 3a. Permission denied: never overwrites state/district or claims GPS worked
    appState.state = 'karnataka';
    appState.district = 'Mandya';
    appState.taluk = 'Mandya';
    appState.village = 'Mandya';
    appState.customLocation = null;

    const deniedGeo = {
      getCurrentPosition: (_ok, errCb) => errCb({ code: 1, message: 'User denied Geolocation' })
    };
    const deniedRes = await detectAndApplyLiveLocation({ geolocation: deniedGeo });
    assert.equal(deniedRes.ok, false);
    assert.equal(deniedRes.errorCode, 'PERMISSION_DENIED');
    assert.equal(elements['gps-status-msg'].hidden, false);
    assert.equal(elements['gps-status-msg'].classList.contains('is-error'), true);
    assert.match(elements['gps-status-msg'].textContent, /permission was denied/i);
    assert.equal(appState.customLocation, null);
    assert.equal(appState.district, 'Mandya');
    assert.equal(elements['gps-confirm-box'].hidden, true);

    // 3b. Insecure origin check on non-localhost HTTP
    const insecureRes = await detectAndApplyLiveLocation({
      geolocation: deniedGeo,
      isSecure: false,
      hostname: 'agroguide.example.com'
    });
    assert.equal(insecureRes.ok, false);
    assert.equal(insecureRes.errorCode, 'INSECURE_ORIGIN');
    assert.match(elements['gps-status-msg'].textContent, /HTTPS/i);

    // 3c. Location timeout (both high-accuracy and low-accuracy fallback time out)
    let timeoutCalls = 0;
    const timeoutGeo = {
      getCurrentPosition: (_ok, errCb) => {
        timeoutCalls += 1;
        errCb({ code: 3, message: 'Timeout' });
      }
    };
    const timeoutRes = await detectAndApplyLiveLocation({ geolocation: timeoutGeo });
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.errorCode, 'TIMEOUT');
    assert.equal(timeoutCalls, 2, 'Should retry once with standard accuracy on timeout');
    assert.match(elements['gps-status-msg'].textContent, /timed out/i);

    // 3d. Mobile fallback resilience + successful reverse geocode + exact GPS Open-Meteo weather + auto UI update + privacy
    const seenWeatherCoords = [];
    let geoCallIdx = 0;
    const mobileGeo = {
      getCurrentPosition: (okCb, errCb, opts) => {
        geoCallIdx += 1;
        if (geoCallIdx === 1 && opts.enableHighAccuracy === true) {
          return errCb({ code: 2, message: 'GPS hardware unavailable indoors' });
        }
        return okCb({ coords: { latitude: 13.34187, longitude: 74.74219, accuracy: 28 } });
      }
    };
    const successFetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/locations/reverse')) {
        return jsonResponse({
          ok: true,
          location: {
            lat: 13.3419,
            lon: 74.7422,
            state: 'Karnataka',
            district: 'Udupi',
            taluk: 'Udupi',
            village: 'Manipal'
          }
        });
      }
      if (u.includes('api.open-meteo.com/v1/forecast')) {
        const parsed = new URL(u);
        seenWeatherCoords.push({
          lat: Number(parsed.searchParams.get('latitude')),
          lon: Number(parsed.searchParams.get('longitude'))
        });
        return jsonResponse(sampleOpenMeteoPayload(28.2, 2.4));
      }
      throw new Error(`Unexpected URL ${u}`);
    };

    const okRes = await detectAndApplyLiveLocation({
      geolocation: mobileGeo,
      fetchImpl: successFetch
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.weatherOk, true);
    assert.equal(appState.state, 'karnataka');
    assert.equal(appState.district, 'Udupi');
    assert.equal(appState.taluk, 'Udupi');
    assert.equal(appState.village, 'Manipal');
    assert.equal(elements['loc-district-select'].value, 'Udupi', 'Unlisted district must not fall back to Mandya');
    assert.equal(elements['loc-taluk-select'].value, 'Udupi');
    assert.equal(elements['loc-village-select'].value, 'Manipal');
    assert.deepEqual(seenWeatherCoords[0], { lat: 13.34187, lon: 74.74219 });
    assert.equal(appState.weatherMode, 'live');
    assert.equal(elements['w-current-temp'].textContent, '28°C');
    assert.equal(elements['w-current-rain'].textContent, '2.4 mm');
    assert.equal(elements['w-humidity'].textContent, '64%');
    assert.equal(elements['w-wind'].textContent, '11 km/h');
    assert.match(elements['weather-loc-display'].textContent, /Manipal.*13\.3419°N, 74\.7422°E/);
    assert.equal(elements['gps-confirm-box'].hidden, false);
    assert.match(elements['gps-detected-details'].textContent, /Manipal.*Udupi.*Karnataka/);
    assert.equal(elements['gps-detect-btn'].textContent, 'Refresh Live Location');

    // Privacy: localStorage profile must NOT store precise GPS coordinates
    const storedProfile = JSON.parse(localStore.get('agroguide_profile_v1'));
    assert.equal(storedProfile.customLocation, null, 'Precise GPS coordinates must not be saved in localStorage');

    // 3e. Missing village & taluk from geocoder: neither invented, dropdown stays empty, only returned fields shown
    const partialGeo = {
      getCurrentPosition: (okCb) => okCb({ coords: { latitude: 15.8501, longitude: 74.5002, accuracy: 35 } })
    };
    const partialFetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/locations/reverse')) {
        return jsonResponse({
          ok: true,
          location: {
            lat: 15.8501,
            lon: 74.5002,
            state: 'Karnataka',
            district: 'Belagavi',
            taluk: '',
            village: ''
          }
        });
      }
      if (u.includes('api.open-meteo.com/v1/forecast')) {
        return jsonResponse(sampleOpenMeteoPayload(25.0, 0.0));
      }
      throw new Error(`Unexpected URL ${u}`);
    };
    const partialRes = await detectAndApplyLiveLocation({
      geolocation: partialGeo,
      fetchImpl: partialFetch
    });
    assert.equal(partialRes.ok, true);
    assert.equal(appState.district, 'Belagavi');
    assert.equal(appState.taluk, '', 'Missing taluk must not be invented');
    assert.equal(appState.village, '', 'Missing village must not be invented');
    assert.equal(elements['loc-taluk-select'].value, '');
    assert.equal(elements['loc-village-select'].value, '');
    assert.equal(elements['gps-detected-details'].textContent.includes('Village'), false);
    assert.equal(elements['gps-detected-details'].textContent.includes('Taluk'), false);
    assert.match(elements['gps-detected-details'].textContent, /District: Belagavi/);

    // 3f. Weather API failure at fresh GPS coords (no matching cache) -> honest unavailable state
    localStore.clear();
    const failWeatherGeo = {
      getCurrentPosition: (okCb) => okCb({ coords: { latitude: 14.4644, longitude: 75.9218, accuracy: 20 } })
    };
    const failWeatherFetch = async (url) => {
      if (String(url).includes('/api/locations/reverse')) {
        return jsonResponse({
          ok: true,
          location: { state: 'Karnataka', district: 'Davanagere', taluk: '', village: 'Harihar' }
        });
      }
      return jsonResponse({ error: true }, 502);
    };
    const weatherFailRes = await detectAndApplyLiveLocation({
      geolocation: failWeatherGeo,
      fetchImpl: failWeatherFetch
    });
    assert.equal(weatherFailRes.ok, true);
    assert.equal(weatherFailRes.weatherOk, false);
    assert.equal(appState.weatherMode, 'unavailable');
    assert.equal(elements['weather-metrics'].hidden, true);
    assert.equal(elements['weather-notice'].hidden, false);
    assert.match(elements['weather-notice'].textContent, /Open-Meteo/);

    // 3g. Refresh live location updates coordinates + weather directly
    const refreshedGeo = {
      getCurrentPosition: (okCb) => okCb({ coords: { latitude: 14.4699, longitude: 75.9288, accuracy: 15 } })
    };
    const refreshedFetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/locations/reverse')) {
        return jsonResponse({
          ok: true,
          location: { state: 'Karnataka', district: 'Davanagere', taluk: 'Harihar', village: 'Harihar' }
        });
      }
      if (u.includes('api.open-meteo.com/v1/forecast')) {
        return jsonResponse(sampleOpenMeteoPayload(31.0, 0.2));
      }
      throw new Error(`Unexpected URL ${u}`);
    };
    const refreshRes = await detectAndApplyLiveLocation({
      geolocation: refreshedGeo,
      fetchImpl: refreshedFetch
    });
    assert.equal(refreshRes.ok, true);
    assert.equal(refreshRes.weatherOk, true);
    assert.equal(elements['w-current-temp'].textContent, '31°C');

    // 3h. Manual location fallback clears custom GPS location and resets live GPS banner
    const locationsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'locations.json'), 'utf-8'));
    globalThis.fetch = async () => jsonResponse(locationsJson);
    await loadLocationHierarchy();
    appState.customLocation = null;
    appState.detectedStateName = '';
    appState.state = 'karnataka';
    appState.district = 'Mandya';
    appState.taluk = 'Mandya';
    appState.village = 'Mandya';
    renderLiveGpsSummaryBanner();
    assert.equal(elements['gps-confirm-box'].hidden, true);
    assert.equal(elements['gps-detect-btn'].textContent, 'Use Live Location');
    const manualLoc = resolveActiveLocation();
    assert.equal(manualLoc.isCustom, false);
    assert.equal(typeof manualLoc.lat, 'number');
    assert.equal(typeof manualLoc.lon, 'number');
    const manualWeatherOk = await fetchWeatherForecast({
      fetchImpl: async () => jsonResponse(sampleOpenMeteoPayload(26.5, 0.0))
    });
    assert.equal(manualWeatherOk, true);
    assert.equal(elements['w-current-temp'].textContent, '27°C');
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
  }
});

test('Mandi Board strict district & APMC filtering: Hassan selection, Hassan APMC match, Bengaluru/Belagavi exclusion, dynamic dropdowns, empty/cache isolation, and summary card math', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const [y, m, d] = todayIst.split('-');
  const todayDdMmYyyy = `${d}/${m}/${y}`;

  // --- PART A: Backend strict filtering, caching isolation, APMC market discovery, and empty fallback ---
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'test_dgov_hassan',
    cedaApiKey: ''
  });

  // Seed stored records for Bengaluru, Belagavi, and Hassan to prove zero cross-district leakage
  fs.writeFileSync(
    config.storedPricesPath,
    JSON.stringify({
      updated_at: `${todayIst}T06:00:00Z`,
      uploads: [],
      records: [
        {
          commodity: 'Groundnut',
          variety: 'Local',
          state: 'Karnataka',
          district: 'Bengaluru Urban',
          market: 'Bengaluru APMC',
          min_price: 5100,
          max_price: 5900,
          modal_price: 5500,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'AGMARKNET (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        },
        {
          commodity: 'Groundnut',
          variety: 'Local',
          state: 'Karnataka',
          district: 'Belagavi',
          market: 'Belagavi APMC',
          min_price: 5200,
          max_price: 6000,
          modal_price: 5600,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'AGMARKNET (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        }
      ]
    }),
    'utf-8'
  );

  let mode = 'mixed_hassan';
  const upstreamCalls = [];
  const mockFetch = async (url) => {
    const parsed = new URL(String(url));
    const qDist = parsed.searchParams.get('filters[district]') || '';
    const qMarket = parsed.searchParams.get('filters[market]') || '';
    upstreamCalls.push({ qDist, qMarket });

    if (mode === 'outage') {
      return jsonResponse({ status: 'error', message: 'Service unavailable' }, 503);
    }
    if (mode === 'only_bengaluru_belagavi') {
      return jsonResponse({
        records: [
          {
            commodity: 'Groundnut',
            variety: 'Local',
            state: 'Karnataka',
            district: 'Bengaluru',
            market: 'Bengaluru APMC',
            min_price: '5100',
            max_price: '5900',
            modal_price: '5500',
            arrival_date: todayDdMmYyyy
          },
          {
            commodity: 'Groundnut',
            variety: 'Bold',
            state: 'Karnataka',
            district: 'Belagavi',
            market: 'Belagavi APMC',
            min_price: '5200',
            max_price: '6000',
            modal_price: '5600',
            arrival_date: todayDdMmYyyy
          }
        ]
      });
    }
    if (qDist && qDist.toLowerCase() === 'bengaluru') {
      return jsonResponse({
        records: [
          {
            commodity: 'Groundnut',
            variety: 'Local',
            state: 'Karnataka',
            district: 'Bengaluru',
            market: 'Bengaluru APMC',
            min_price: '5100',
            max_price: '5900',
            modal_price: '5500',
            arrival_date: todayDdMmYyyy
          }
        ]
      });
    }
    if (qDist && qDist.toLowerCase().includes('hassan')) {
      // Simulate upstream returning Hassan + Arsikere + rogue Bengaluru/Belagavi rows;
      // and failing exact filters[market]=Hassan APMC when upstream names it "Hassan".
      if (qMarket && qMarket.toLowerCase().includes('apmc')) {
        return jsonResponse({ records: [] });
      }
      return jsonResponse({
        records: [
          {
            commodity: 'Groundnut',
            variety: 'TMV-2',
            state: 'Karnataka',
            district: 'Hassan',
            market: 'Hassan',
            min_price: '5400',
            max_price: '6200',
            modal_price: '5800',
            arrival_date: todayDdMmYyyy
          },
          {
            commodity: 'Groundnut',
            variety: 'Local',
            state: 'Karnataka',
            district: 'Hassan',
            market: 'Arsikere APMC',
            min_price: '5300',
            max_price: '6100',
            modal_price: '5700',
            arrival_date: todayDdMmYyyy
          },
          {
            commodity: 'Groundnut',
            variety: 'Local',
            state: 'Karnataka',
            district: 'Bengaluru',
            market: 'Bengaluru APMC',
            min_price: '5000',
            max_price: '5500',
            modal_price: '5250',
            arrival_date: todayDdMmYyyy
          },
          {
            commodity: 'Groundnut',
            variety: 'Local',
            state: 'Karnataka',
            district: 'Belagavi',
            market: 'Belagavi APMC',
            min_price: '5200',
            max_price: '6000',
            modal_price: '5600',
            arrival_date: todayDdMmYyyy
          }
        ]
      });
    }
    return jsonResponse({ records: [] });
  };

  const { app } = createApp({ config, fetchImpl: mockFetch });

  await withServer(app, async (base) => {
    // 1. Prime Bengaluru cache first to verify cache separation later
    const rBlr = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=Bengaluru&commodity=Groundnut`)
    ).json();
    assert.equal(rBlr.ok, true);
    assert.equal(rBlr.records.length, 1);
    assert.equal(rBlr.records[0].market, 'Bengaluru APMC');

    // 2. Hassan district selection (with messy whitespace & "District" suffix): excludes Bengaluru & Belagavi
    const rHassan = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=%20%20hassan%20District%20&commodity=Groundnut`)
    ).json();
    assert.equal(rHassan.ok, true);
    assert.equal(rHassan.data_status, 'live');
    assert.equal(rHassan.records.length, 2);
    assert.ok(rHassan.records.every((r) => /hassan/i.test(r.district)));
    assert.equal(rHassan.records.some((r) => /bengaluru|belagavi/i.test(r.market)), false);

    // 3. Hassan APMC market filtering: retries without market suffix within Hassan & matches "Hassan" <-> "Hassan APMC"
    const rHassanApmc = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&market=Hassan%20APMC&commodity=Groundnut`)
    ).json();
    assert.equal(rHassanApmc.ok, true);
    assert.equal(rHassanApmc.records.length, 1);
    assert.equal(rHassanApmc.records[0].district, 'Hassan');
    assert.equal(rHassanApmc.records[0].market, 'Hassan');
    assert.equal(rHassanApmc.records[0].modal_price, 5800);

    // 4. Dynamic APMC market list with actual_only=1 returns ONLY real Hassan markets (no Bengaluru/Belagavi/hardcoded)
    const rMarketsHassan = await (
      await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Hassan&commodity=Groundnut&actual_only=1`)
    ).json();
    assert.equal(rMarketsHassan.ok, true);
    assert.deepEqual(
      [...rMarketsHassan.markets].sort(),
      ['Arsikere APMC', 'Hassan']
    );

    // 5a. Upstream returning only Bengaluru/Belagavi for Hassan (which has verified stored Hassan rows)
    //     never substitutes Bengaluru/Belagavi; returns strictly Hassan stored rows.
    mode = 'only_bengaluru_belagavi';
    const rWrongDist = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&commodity=Groundnut&refresh=1`)
    ).json();
    assert.equal(rWrongDist.ok, true);
    assert.equal(rWrongDist.data_status, 'stored');
    assert.equal(rWrongDist.is_stored_fallback, true);
    assert.ok(rWrongDist.records.length > 0 && rWrongDist.records.every((r) => /hassan/i.test(r.district)));
    assert.equal(rWrongDist.records.some((r) => /bengaluru|belagavi/i.test(r.market)), false);

    // 5b. Upstream returning only Bengaluru/Belagavi for uncached district yields clean empty response
    const rWrongDistEmpty = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=Chikkamagaluru&commodity=Groundnut&refresh=1`)
    ).json();
    assert.equal(rWrongDistEmpty.ok, true);
    assert.equal(rWrongDistEmpty.data_status, 'empty');
    assert.deepEqual(rWrongDistEmpty.records, []);

    // 6. Empty district with actual_only=1 returns confirmed empty & empty array (never invents markets)
    const rMarketsEmpty = await (
      await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Kodagu&commodity=Groundnut&actual_only=1`)
    ).json();
    assert.equal(rMarketsEmpty.ok, true);
    assert.equal(rMarketsEmpty.data_status, 'empty');
    assert.equal(rMarketsEmpty.discovery_failed, false);
    assert.deepEqual(rMarketsEmpty.markets, []);

    // 7. Outage on Kodagu must NOT leak cached Bengaluru or Hassan records
    mode = 'outage';
    const rKodaguOutage = await fetch(
      `${base}/api/markets/prices?state=Karnataka&district=Kodagu&commodity=Groundnut&refresh=1`
    );
    assert.equal(rKodaguOutage.status, 503);
    const jKodaguOutage = await rKodaguOutage.json();
    assert.equal(jKodaguOutage.ok, false);
    assert.deepEqual(jKodaguOutage.records, []);
  }, tmpDir);

  // --- PART B: Frontend filtering, dynamic dropdowns, localStorage cache separation, empty/reference states & summary math ---
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const {
    loadMandiDashboard,
    renderMandiDashboard,
    populateMandiDistrictSelect,
    refreshMandiMarketOptions,
    filterMandiRecordsByQuery,
    computeMandiSummaryStats,
    buildMandiCacheKey,
    appState
  } = await import('../script.js');

  const makeEl = (tag = 'div', id = '') => ({
    tagName: tag.toUpperCase(),
    id,
    textContent: '',
    value: '',
    hidden: false,
    className: '',
    _innerHTML: '',
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(val) {
      this._innerHTML = String(val || '');
      if (!this._innerHTML) this.children = [];
    },
    children: [],
    get options() {
      return this.children;
    },
    classList: {
      add: () => {},
      remove: () => {},
      contains: () => false
    },
    appendChild(child) {
      this.children.push(child);
    },
    setAttribute: () => {}
  });

  const districtSel = makeEl('select', 'mandi-district-select');
  const marketSel = makeEl('select', 'mandi-market-select');
  const marketNote = makeEl('p', 'mandi-market-note');
  const summaryBox = makeEl('div', 'mandi-compare-summary');
  const tbody = makeEl('tbody', 'mandi-table-body');
  const mobileCards = makeEl('div', 'mandi-mobile-cards');
  const banner = makeEl('div', 'mandi-status-banner');

  const stateSel = makeEl('select', 'mandi-state-select');
  stateSel.value = 'Karnataka';
  const elements = {
    'mandi-crop-input': { value: 'Groundnut' },
    'mandi-state-select': stateSel,
    'mandi-district-select': districtSel,
    'mandi-market-select': marketSel,
    'mandi-market-note': marketNote,
    'mandi-date-input': { value: '' },
    'mandi-status-banner': banner,
    'mandi-last-updated': makeEl('span'),
    'mandi-compare-summary': summaryBox,
    'mandi-prices-wrap': makeEl('div'),
    'mandi-table-body': tbody,
    'mandi-mobile-cards': mobileCards,
    'mandi-ceda-attribution': makeEl('p'),
    'mandi-trend-wrap': makeEl('div'),
    'mandi-trend-note': makeEl('p'),
    'mandi-trend-badge': makeEl('span'),
    'mandi-trend-canvas': makeEl('canvas'),
    'mandi-quick-crops': makeEl('div'),
    'mandi-msp-strip': makeEl('div'),
    'mandi-msp-text': makeEl('span')
  };

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const localStore = new Map();

  try {
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.document = {
      documentElement: { lang: 'en' },
      title: '',
      getElementById: (id) => elements[id] || null,
      querySelectorAll: () => [],
      createElement: (tag) => makeEl(tag)
    };
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '', pathname: '/' },
      localStorage: {
        getItem: (k) => (localStore.has(k) ? localStore.get(k) : null),
        setItem: (k, v) => localStore.set(k, String(v)),
        removeItem: (k) => localStore.delete(k)
      },
      setTimeout,
      clearTimeout
    };

    // Direct helper checks: filter & summary stats
    const mixed = [
      { state: 'Karnataka', district: 'Hassan', market: 'Hassan', commodity: 'Groundnut', min_price: 5400, max_price: 6200, modal_price: 5800, reporting_date: todayIst },
      { state: 'Karnataka', district: 'Hassan', market: 'Arsikere APMC', commodity: 'Groundnut', min_price: 5300, max_price: 6100, modal_price: 5700, reporting_date: todayIst },
      { state: 'Karnataka', district: 'Bengaluru Urban', market: 'Bengaluru APMC', commodity: 'Groundnut', min_price: 5100, max_price: 5900, modal_price: 5500, reporting_date: todayIst },
      { state: 'Karnataka', district: 'Belagavi', market: 'Belagavi APMC', commodity: 'Groundnut', min_price: 5200, max_price: 6000, modal_price: 5600, reporting_date: todayIst }
    ];
    const hassanOnly = filterMandiRecordsByQuery(mixed, { state: 'Karnataka', district: '  hassan District  ', commodity: 'Groundnut' });
    assert.equal(hassanOnly.length, 2);
    assert.equal(hassanOnly.some((r) => /bengaluru|belagavi/i.test(r.market)), false);

    const hassanApmcOnly = filterMandiRecordsByQuery(mixed, { state: 'Karnataka', district: 'Hassan', market: 'Hassan APMC', commodity: 'Groundnut' });
    assert.equal(hassanApmcOnly.length, 1);
    const singleStats = computeMandiSummaryStats(hassanApmcOnly);
    assert.equal(singleStats.minPrice, 5400);
    assert.equal(singleStats.maxPrice, 6200);
    assert.equal(singleStats.modalAvg, 5800);
    assert.equal(singleStats.marketCount, 1);

    // Distinct cache keys per district and market
    const kBlr = buildMandiCacheKey({ commodity: 'Groundnut', state: 'Karnataka', district: 'Bengaluru', market: '', date: '' });
    const kHassan = buildMandiCacheKey({ commodity: 'Groundnut', state: 'Karnataka', district: 'Hassan', market: 'Hassan APMC', date: '' });
    assert.notEqual(kBlr, kHassan);

    // Populate district dropdown
    appState.lang = 'en';
    appState.isStaticHost = false;
    appState.locationsData = {
      states: {
        karnataka: {
          name: 'Karnataka',
          districts: [{ name: 'Bengaluru Urban' }, { name: 'Hassan' }, { name: 'Kodagu' }]
        }
      }
    };
    appState.mandiBoard.state = 'Karnataka';
    appState.mandiBoard.district = 'Hassan';
    populateMandiDistrictSelect();
    assert.equal(districtSel.options.some((o) => o.value === 'Hassan'), true);
    assert.equal(districtSel.value, 'Hassan');

    // Scenario 1: Cache Bengaluru first, then load Hassan APMC -> summary cards & table show ONLY Hassan APMC
    let feMode = 'blr';
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/markets/prices/history')) return jsonResponse({ ok: false, records: [] }, 503);
      if (u.includes('/api/markets/apmc')) {
        if (u.includes('Kodagu')) return jsonResponse({ ok: true, data_status: 'unavailable', markets: [], message: 'No markets found' });
        if (u.includes('Hassan')) {
          return jsonResponse({
            ok: true,
            data_status: 'live',
            markets: ['Hassan', 'Arsikere APMC']
          });
        }
        return jsonResponse({ ok: true, data_status: 'live', markets: ['Bengaluru APMC'] });
      }
      if (feMode === 'blr') {
        return jsonResponse({ ok: true, data_status: 'live', source: 'AGMARKNET', reporting_date: todayIst, records: [mixed[2]] });
      }
      if (feMode === 'hassan') {
        return jsonResponse({ ok: true, data_status: 'live', source: 'AGMARKNET', reporting_date: todayIst, records: mixed });
      }
      if (feMode === 'empty') {
        return jsonResponse({ ok: true, data_status: 'empty', source: 'AGMARKNET', records: [], message: 'No verified live Groundnut prices available for Hassan.' });
      }
      return jsonResponse({ ok: false, data_status: 'unavailable', records: [], message: 'Upstream unavailable' }, 503);
    };

    appState.mandiBoard.district = 'Bengaluru';
    appState.mandiBoard.market = '';
    appState.mandiBoard.commodity = 'Groundnut';
    elements['mandi-district-select'].value = 'Bengaluru';
    elements['mandi-market-select'].value = '';
    await loadMandiDashboard({ compareNearby: false, forceRefresh: true });
    assert.equal(tbody.children.length, 1);
    assert.match(tbody.children[0].innerHTML, /Bengaluru APMC/);

    // Switch district to Hassan -> refreshes APMC dropdown & resets invalid market selection
    feMode = 'hassan';
    appState.mandiBoard.district = 'Hassan';
    appState.mandiBoard.market = 'Bengaluru APMC'; // stale market from previous district must reset!
    elements['mandi-district-select'].value = 'Hassan';
    await refreshMandiMarketOptions(mixed);
    assert.equal(appState.mandiBoard.market, '', 'Stale Bengaluru APMC must be cleared when switching to Hassan');
    assert.deepEqual(
      marketSel.options.filter((o) => o.value).map((o) => o.value).sort(),
      ['Arsikere APMC', 'Hassan']
    );

    // Select Hassan APMC -> table AND summary cards strictly show 1 row (min ₹5,400, max ₹6,200, modal ₹5,800)
    appState.mandiBoard.market = 'Hassan APMC';
    elements['mandi-market-select'].value = 'Hassan APMC';
    await loadMandiDashboard({ compareNearby: false, forceRefresh: true });
    assert.equal(tbody.children.length, 1);
    assert.match(tbody.children[0].innerHTML, /Hassan/);
    assert.equal(/Bengaluru|Belagavi/.test(tbody.children[0].innerHTML), false);
    assert.equal(summaryBox.hidden, false);
    assert.match(summaryBox.innerHTML, /5,400/);
    assert.match(summaryBox.innerHTML, /6,200/);
    assert.match(summaryBox.innerHTML, /5,800/);

    // Render safety check: even if stale mixed array were present in state, renderMandiDashboard filters it out
    appState.mandiBoard.records = mixed;
    renderMandiDashboard();
    assert.equal(tbody.children.length, 1);
    assert.equal(/Bengaluru|Belagavi/.test(tbody.children[0].innerHTML), false);

    // Empty API response for Hassan stays empty and never falls back to cached Bengaluru
    feMode = 'empty';
    await loadMandiDashboard({ compareNearby: false, forceRefresh: true });
    assert.equal(appState.mandiBoard.dailyStatus, 'empty');
    assert.equal(tbody.children.length, 0);
    assert.equal(summaryBox.hidden, true);
    assert.match(banner.textContent, /no mandi trade records|no verified live|no apmc/i);

    // Empty district with no APMC markets displays #mandi-market-note unavailable message
    appState.mandiBoard.district = 'Kodagu';
    elements['mandi-district-select'].value = 'Kodagu';
    await refreshMandiMarketOptions([]);
    assert.equal(marketSel.options.filter((o) => o.value).length, 0);
    assert.equal(marketNote.hidden, false);

    // Total outage on Kodagu (never cached) yields honest unavailable or clearly marked Reference Estimate Only (never Bengaluru live rows)
    feMode = 'outage';
    appState.mandiBoard.market = '';
    await loadMandiDashboard({ compareNearby: false, forceRefresh: true });
    assert.equal(/Bengaluru APMC|Belagavi APMC/.test(tbody.children.map((c) => c.innerHTML).join(' ')), false);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
  }
});

test('data.gov.in offset pagination, state-level exact-district recovery, variant raw field names, and dev diagnostic logging for Hassan Groundnut', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'test_dgov_paginate_secret',
    cedaApiKey: ''
  });

  const seenRequests = [];
  const prevDiag = process.env.AGROGUIDE_MANDI_DIAG;
  process.env.AGROGUIDE_MANDI_DIAG = '1';
  const infoLogs = [];
  const origInfo = console.info;
  console.info = (...args) => {
    infoLogs.push(args.map(String).join(' '));
  };

  try {
    const mockFetch = async (url) => {
      const parsed = new URL(String(url));
      const qDist = parsed.searchParams.get('filters[district]') || '';
      const qState = parsed.searchParams.get('filters[state]') || '';
      const qOffset = Number(parsed.searchParams.get('offset') || '0');
      const qLimit = Number(parsed.searchParams.get('limit') || '100');
      seenRequests.push({ qState, qDist, qOffset, qLimit });

      // Simulate server-side filters[district]=Hassan returning 0 rows due to dirty upstream district text "  HASSAN District  "
      if (qDist) {
        return jsonResponse({ total: 0, records: [] });
      }

      // Page 1 (offset 0): 100 Bengaluru/Belagavi rows (no Hassan on page 1!)
      // Page 2 (offset 100): 2 Hassan Groundnut rows using variant field names!
      if (qOffset === 0) {
        const page1 = Array.from({ length: qLimit }, (_, idx) => ({
          state: 'Karnataka',
          district: idx % 2 === 0 ? 'Bengaluru' : 'Belagavi',
          market: idx % 2 === 0 ? `Bengaluru APMC ${idx}` : `Belagavi APMC ${idx}`,
          commodity: 'Groundnut',
          arrival_date: todayIst,
          min_price: '5100',
          max_price: '5600',
          modal_price: '5350'
        }));
        return jsonResponse({ total: qLimit + 2, records: page1 });
      }

      return jsonResponse({
        total: qLimit + 2,
        records: [
          {
            state_name: 'Karnataka',
            district_name: '  HASSAN District  ',
            market_name: 'Hassan APMC',
            commodity_name: 'Groundnut',
            date: todayIst,
            min_price_rs: '5450',
            max_price_rs: '6250',
            modal_price_rs: '5850'
          },
          {
            state_name: 'Karnataka',
            district_name: 'HASSAN',
            market_name: 'Arsikere APMC',
            commodity_name: 'Groundnut',
            date: todayIst,
            min_price_rs: '5300',
            max_price_rs: '6050',
            modal_price_rs: '5700'
          }
        ]
      });
    };

    const { app } = createApp({ config, fetchImpl: mockFetch });
    await withServer(app, async (base) => {
      // 1. Dynamic APMC discovery for Karnataka -> Hassan -> Groundnut MUST find both Hassan markets from page 2
      const apmcRes = await (
        await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Hassan&commodity=Groundnut&actual_only=1`)
      ).json();
      assert.equal(apmcRes.ok, true);
      assert.deepEqual([...apmcRes.markets].sort(), ['Arsikere APMC', 'Hassan APMC']);
      assert.ok(seenRequests.some((r) => r.qDist === 'Hassan'), 'Should attempt district filter first');
      assert.ok(seenRequests.some((r) => !r.qDist && r.qOffset === 0), 'Should fall back to state recovery page 1');
      assert.ok(seenRequests.some((r) => !r.qDist && r.qOffset > 0), 'Should paginate to offset > 0 page 2');

      // 2. Price query for Karnataka -> Hassan -> Hassan APMC -> Groundnut MUST return ONLY Hassan APMC (never Bengaluru/Belagavi)
      const priceRes = await (
        await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&market=Hassan%20APMC&commodity=Groundnut&refresh=1`)
      ).json();
      assert.equal(priceRes.ok, true);
      assert.equal(priceRes.data_status, 'live');
      assert.equal(priceRes.records.length, 1);
      assert.equal(priceRes.records[0].market, 'Hassan APMC');
      assert.equal(priceRes.records[0].modal_price, 5850);
      assert.equal(priceRes.provider_diagnostics.agmarknet_pagination.pages_fetched >= 2, true);
      assert.equal(priceRes.provider_diagnostics.agmarknet_pagination.used_state_recovery, true);
      assert.equal(priceRes.records.some((r) => /bengaluru|belagavi/i.test(r.market)), false);

      // 3. Diagnostic logs emitted without leaking secret API key
      const diagLines = infoLogs.filter((l) => l.includes('[MandiDiag]'));
      assert.ok(diagLines.length >= 1, 'Expected [MandiDiag] diagnostic log');
      assert.equal(diagLines.some((l) => l.includes('test_dgov_paginate_secret')), false, 'Must never log API key');
      const parsedDiag = JSON.parse(diagLines[0].replace(/^\[MandiDiag\]\s*/, ''));
      assert.equal(parsedDiag.pagination.pages_fetched, 2);
      assert.equal(parsedDiag.pagination.used_state_recovery, true);
      assert.equal(parsedDiag.target_district_before_filter, 2);
      assert.equal(parsedDiag.after_filters.after_district, 2);
    }, tmpDir);
  } finally {
    console.info = origInfo;
    if (prevDiag === undefined) delete process.env.AGROGUIDE_MANDI_DIAG;
    else process.env.AGROGUIDE_MANDI_DIAG = prevDiag;
  }
});

test('Deployed backup-key failover (primary 403, backup 1/2/3 200): fetchDailyPrices retrieves Hassan Groundnut via alias, emits fetch_summary, and discovers Hassan APMCs across commodities without leaking Bengaluru/Belagavi', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'primary_403_secret',
    dataGovInApiKey2: 'backup1_200_secret',
    dataGovInApiKey3: 'backup2_200_secret',
    dataGovInApiKey4: 'backup3_200_secret',
    cedaApiKey: ''
  });

  const calls = [];
  let hassanHasGroundnut = true;
  const mockFetch = async (url) => {
    const parsed = new URL(String(url));
    const key = parsed.searchParams.get('api-key');
    const qDist = parsed.searchParams.get('filters[district]') || '';
    const qComm = parsed.searchParams.get('filters[commodity]') || '';
    calls.push({ key, qDist, qComm });

    if (key === 'primary_403_secret') {
      return jsonResponse({ error: 'Key not authorised' }, 403);
    }
    if (qComm === 'Groundnut (With Shell)' && hassanHasGroundnut && qDist === 'Hassan') {
      return jsonResponse({
        total: 15554,
        records: [
          {
            state: 'Karnataka',
            district: 'Hassan',
            market: 'Hassan',
            commodity: 'Groundnut (With Shell)',
            variety: 'Local',
            arrival_date: todayIst,
            min_price: '5400',
            max_price: '6200',
            modal_price: '5800'
          },
          {
            state: 'Karnataka',
            district: 'Hassan',
            market: 'Arsikere',
            commodity: 'Groundnut (With Shell)',
            variety: 'Bold',
            arrival_date: todayIst,
            min_price: '5300',
            max_price: '6000',
            modal_price: '5650'
          },
          {
            state: 'Karnataka',
            district: 'Bengaluru',
            market: 'Bengaluru APMC',
            commodity: 'Groundnut (With Shell)',
            arrival_date: todayIst,
            min_price: '5000',
            max_price: '5500',
            modal_price: '5250'
          }
        ]
      });
    }
    if (!qComm && qDist === 'Hassan') {
      return jsonResponse({
        total: 15554,
        records: [
          {
            state: 'Karnataka',
            district: 'Hassan',
            market: 'Belur APMC',
            commodity: 'Ragi (Finger Millet)',
            arrival_date: todayIst,
            min_price: '3200',
            max_price: '3600',
            modal_price: '3400'
          },
          {
            state: 'Karnataka',
            district: 'Belagavi',
            market: 'Belagavi APMC',
            commodity: 'Maize',
            arrival_date: todayIst,
            min_price: '2100',
            max_price: '2400',
            modal_price: '2250'
          }
        ]
      });
    }
    return jsonResponse({ total: 15554, records: [] });
  };

  const { app } = createApp({ config, fetchImpl: mockFetch });
  await withServer(app, async (base) => {
    // 1. Price endpoint uses backup 1 (only tries primary once!), fetches real Hassan Groundnut records via alias,
    //    excludes Bengaluru, exposes secret-free fetch_summary
    const resp = await fetch(
      `${base}/api/markets/prices?state=Karnataka&district=Hassan&commodity=Groundnut&refresh=1`
    );
    const raw = await resp.text();
    assert.equal(raw.includes('primary_403_secret'), false);
    assert.equal(raw.includes('backup1_200_secret'), false);
    assert.equal(resp.status, 200);
    const data = JSON.parse(raw);
    assert.equal(data.ok, true);
    assert.equal(data.data_status, 'live');
    assert.equal(data.provider_diagnostics.agmarknet_active_slot, 'backup 1');
    assert.equal(data.count, 2);
    assert.deepEqual(data.records.map((r) => r.market).sort(), ['Arsikere', 'Hassan']);
    assert.equal(data.provider_diagnostics.fetch_summary.raw_records_received, 3);
    assert.equal(data.provider_diagnostics.fetch_summary.target_district_before_filter, 2);
    assert.equal(data.provider_diagnostics.fetch_summary.after_filters.final_returned, 2);
    assert.deepEqual(
      [...data.provider_diagnostics.fetch_summary.available_target_markets].sort(),
      ['Arsikere', 'Hassan']
    );
    const primaryHits = calls.filter((c) => c.key === 'primary_403_secret').length;
    assert.equal(primaryHits, 1, 'Should skip primary slot after initial 403 and keep using backup 1');

    // 2. On a fresh store when Groundnut has 0 trades in Hassan today, APMC dropdown (actual_only=1)
    //    still discovers real Hassan APMCs across other commodities strictly inside Hassan (never Belagavi/Bengaluru)
    hassanHasGroundnut = false;
    const { tmpDir: tmpDir2, config: config2 } = makeTempStoreConfig({
      dataGovInApiKey: 'primary_403_secret',
      dataGovInApiKey2: 'backup1_200_secret',
      dataGovInApiKey3: 'backup2_200_secret',
      dataGovInApiKey4: 'backup3_200_secret',
      cedaApiKey: ''
    });
    const { app: app2 } = createApp({ config: config2, fetchImpl: mockFetch });
    await withServer(app2, async (base2) => {
      const apmc = await (
        await fetch(`${base2}/api/markets/apmc?state=Karnataka&district=Hassan&commodity=Groundnut&actual_only=1`)
      ).json();
      assert.equal(apmc.ok, true);
      assert.deepEqual(apmc.markets, ['Belur APMC']);
      assert.equal(apmc.markets.some((m) => /belagavi|bengaluru/i.test(m)), false);
    }, tmpDir2);
  }, tmpDir);
});

test('District-wise APMC dropdown: repeated Mandya <-> Hassan switching, out-of-order race guard, no stale Mandya fallback, accurate unavailable label, and same-district stored market discovery', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

  // Part A: Backend GET /api/markets/apmc finds stored Hassan markets across commodities without Mandya/Bengaluru/Belagavi
  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  fs.writeFileSync(
    config.storedPricesPath,
    JSON.stringify({
      updated_at: `${todayIst}T06:00:00Z`,
      uploads: [],
      records: [
        {
          commodity: 'Maize',
          state: 'Karnataka',
          district: 'Hassan',
          market: 'Arsikere APMC',
          min_price: 2000,
          max_price: 2300,
          modal_price: 2150,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'Agmarknet via data.gov.in (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        },
        {
          commodity: 'Ragi (Finger Millet)',
          state: 'Karnataka',
          district: 'Hassan',
          market: 'Hassan APMC',
          min_price: 3100,
          max_price: 3500,
          modal_price: 3300,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'Agmarknet via data.gov.in (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        },
        {
          commodity: 'Groundnut',
          state: 'Karnataka',
          district: 'Mandya',
          market: 'Maddur APMC',
          min_price: 5100,
          max_price: 5800,
          modal_price: 5450,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'Agmarknet via data.gov.in (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        },
        {
          commodity: 'Groundnut',
          state: 'Karnataka',
          district: 'Bengaluru Urban',
          market: 'Bengaluru APMC',
          min_price: 5000,
          max_price: 5600,
          modal_price: 5300,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'Agmarknet via data.gov.in (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        },
        {
          commodity: 'Groundnut',
          state: 'Karnataka',
          district: 'Belagavi',
          market: 'Belagavi APMC',
          min_price: 5200,
          max_price: 5900,
          modal_price: 5550,
          unit: 'INR/quintal',
          reporting_date: todayIst,
          source: 'Agmarknet via data.gov.in (Stored)',
          retrieved_at: `${todayIst}T06:00:00Z`,
          is_uploaded: false
        }
      ]
    }),
    'utf-8'
  );
  const { app } = createApp({ config });
  await withServer(app, async (base) => {
    const res = await (
      await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Hassan&commodity=Groundnut&actual_only=1`)
    ).json();
    assert.equal(res.ok, true);
    assert.deepEqual([...res.markets].sort(), ['Arsikere APMC', 'Hassan APMC']);
    assert.equal(res.markets.some((m) => /mandya|maddur|bengaluru|belagavi/i.test(m)), false);

    const emptyResp = await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Kodagu&commodity=Groundnut&actual_only=1`);
    assert.equal(emptyResp.status, 503);
    const emptyRes = await emptyResp.json();
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.data_status, 'unavailable');
    assert.equal(emptyRes.discovery_failed, true);
    assert.deepEqual(emptyRes.markets, []);
    assert.match(emptyRes.message, /Kodagu, Karnataka/);
    assert.equal(/Mandya/i.test(emptyRes.message), false);
  }, tmpDir);

  // Part B: Frontend switching Mandya <-> Hassan repeatedly + stale in-flight Mandya response race guard
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const { populateMandiDistrictSelect, refreshMandiMarketOptions, appState } = await import('../script.js');

  const makeEl = (tag = 'div', id = '') => ({
    tagName: tag.toUpperCase(),
    id,
    textContent: '',
    value: '',
    hidden: false,
    _innerHTML: '',
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(v) {
      this._innerHTML = String(v || '');
      if (!this._innerHTML) this.children = [];
    },
    children: [],
    get options() {
      return this.children;
    },
    appendChild(c) {
      this.children.push(c);
    }
  });

  const stateSel = makeEl('select', 'mandi-state-select');
  stateSel.value = 'Karnataka';
  const distSel = makeEl('select', 'mandi-district-select');
  const marketSel = makeEl('select', 'mandi-market-select');
  const marketNote = makeEl('p', 'mandi-market-note');
  const elements = {
    'mandi-state-select': stateSel,
    'mandi-district-select': distSel,
    'mandi-market-select': marketSel,
    'mandi-market-note': marketNote
  };

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.document = {
      getElementById: (id) => elements[id] || null,
      createElement: (tag) => makeEl(tag)
    };
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '', pathname: '/' }
    };

    appState.lang = 'en';
    appState.isStaticHost = false;
    appState.mandiBoard.loading = false;
    appState.mandiBoard.state = 'Karnataka';
    appState.mandiBoard.commodity = 'Groundnut';
    appState.locationsData = {
      states: {
        karnataka: {
          name: 'Karnataka',
          districts: [{ name: 'Mandya' }, { name: 'Hassan' }, { name: 'Kodagu' }]
        }
      }
    };

    // Unmatched district must NOT silently snap back to Mandya
    appState.mandiBoard.district = 'UnknownDistrict';
    populateMandiDistrictSelect();
    assert.equal(appState.mandiBoard.district, '');
    assert.equal(distSel.value, '');

    // Out-of-order race: slow Mandya response resolves AFTER fast Hassan response
    let resolveMandya;
    globalThis.fetch = (url) => {
      const u = String(url);
      if (u.includes('district=Mandya')) {
        return new Promise((resolve) => {
          resolveMandya = () =>
            resolve(
              jsonResponse({
                ok: true,
                district: 'Mandya',
                markets: ['Maddur APMC', 'Mandya APMC']
              })
            );
        });
      }
      if (u.includes('district=Hassan')) {
        return Promise.resolve(
          jsonResponse({
            ok: true,
            district: 'Hassan',
            markets: ['Arsikere APMC', 'Hassan APMC']
          })
        );
      }
      return Promise.resolve(jsonResponse({ ok: true, district: 'Kodagu', markets: [] }));
    };

    distSel.value = 'Mandya';
    appState.mandiBoard.district = 'Mandya';
    const mandyaPromise = refreshMandiMarketOptions([]);

    // Immediately switch to Hassan before Mandya finishes
    distSel.value = 'Hassan';
    appState.mandiBoard.district = 'Hassan';
    await refreshMandiMarketOptions([]);
    assert.deepEqual(
      marketSel.options.filter((o) => o.value).map((o) => o.value).sort(),
      ['Arsikere APMC', 'Hassan APMC']
    );

    // Late Mandya response arrives -> MUST be ignored!
    resolveMandya();
    await mandyaPromise;
    assert.deepEqual(
      marketSel.options.filter((o) => o.value).map((o) => o.value).sort(),
      ['Arsikere APMC', 'Hassan APMC']
    );
    assert.equal(marketSel.options.some((o) => /maddur|mandya/i.test(o.value)), false);

    // Switch to Kodagu (empty) -> stale Hassan options cleared, unavailable note names Kodagu, NOT Mandya/Hassan
    distSel.value = 'Kodagu';
    appState.mandiBoard.district = 'Kodagu';
    await refreshMandiMarketOptions([]);
    assert.equal(marketSel.options.filter((o) => o.value).length, 0);
    assert.equal(marketNote.hidden, false);
    assert.match(marketNote.textContent, /Kodagu, Karnataka/);
    assert.equal(/Mandya|Hassan/i.test(marketNote.textContent), false);

    // Repeated switch back to Hassan -> Hassan markets repopulate cleanly
    distSel.value = 'Hassan';
    appState.mandiBoard.district = 'Hassan';
    await refreshMandiMarketOptions([]);
    assert.deepEqual(
      marketSel.options.filter((o) => o.value).map((o) => o.value).sort(),
      ['Arsikere APMC', 'Hassan APMC']
    );
    assert.equal(marketNote.hidden, true);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
  }
});

test('Commodity-independent APMC discovery: Hassan + Cotton retains all Hassan markets, Mandya + Cotton stays isolated, discovery error != no APMC data, and banner explains kept markets', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'test_dgov_allcomm_secret',
    cedaApiKey: ''
  });

  let upstreamMode = 'live';
  const mockFetch = async (url) => {
    const parsed = new URL(String(url));
    const qDist = parsed.searchParams.get('filters[district]') || '';
    const qComm = parsed.searchParams.get('filters[commodity]') || '';
    const qMarket = parsed.searchParams.get('filters[market]') || '';

    if (upstreamMode === 'error') {
      return jsonResponse({ error: 'Upstream failure' }, 500);
    }
    if (qDist === 'Kodagu') {
      return jsonResponse({ total: 0, records: [] });
    }
    if (qDist === 'Hassan') {
      if (qComm === 'Cotton') {
        return jsonResponse({ total: 0, records: [] });
      }
      const rows = [
        {
          state: 'Karnataka',
          district: 'Hassan',
          market: 'Hassan APMC',
          commodity: 'Groundnut',
          variety: 'Local',
          arrival_date: todayIst,
          min_price: '5400',
          max_price: '6200',
          modal_price: '5800'
        },
        {
          state: 'Karnataka',
          district: 'Hassan',
          market: 'Arsikere APMC',
          commodity: 'Ragi (Finger Millet)',
          variety: 'Local',
          arrival_date: todayIst,
          min_price: '3100',
          max_price: '3500',
          modal_price: '3300'
        },
        {
          state: 'Karnataka',
          district: 'Mandya',
          market: 'Maddur APMC',
          commodity: 'Cotton',
          variety: 'DCH-32',
          arrival_date: todayIst,
          min_price: '6100',
          max_price: '6700',
          modal_price: '6400'
        }
      ];
      return jsonResponse({
        total: rows.length,
        records: qMarket ? rows.filter((r) => r.market === qMarket) : rows
      });
    }
    if (qDist === 'Mandya') {
      return jsonResponse({
        total: 1,
        records: [
          {
            state: 'Karnataka',
            district: 'Mandya',
            market: 'Mandya APMC',
            commodity: 'Cotton',
            variety: 'DCH-32',
            arrival_date: todayIst,
            min_price: '6000',
            max_price: '6800',
            modal_price: '6450'
          }
        ]
      });
    }
    return jsonResponse({ total: 0, records: [] });
  };

  const { app } = createApp({ config, fetchImpl: mockFetch });
  await withServer(app, async (base) => {
    // 1. Even with Cotton (0 Cotton rows in Hassan), /api/markets/apmc returns ALL Hassan markets (never Mandya)
    const hassanCottonMkts = await (
      await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Hassan&commodity=Cotton&actual_only=1`)
    ).json();
    assert.equal(hassanCottonMkts.ok, true);
    assert.equal(hassanCottonMkts.discovery_failed, false);
    assert.deepEqual([...hassanCottonMkts.markets].sort(), ['Arsikere APMC', 'Hassan APMC']);
    assert.equal(hassanCottonMkts.markets.some((m) => /mandya|maddur/i.test(m)), false);

    // 2. Stored multi-commodity check: even if Cotton were stored for only 1 market, Groundnut and Cotton return identical Hassan market list
    const hassanGroundnutMkts = await (
      await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Hassan&commodity=Groundnut&actual_only=1`)
    ).json();
    assert.deepEqual(hassanGroundnutMkts.markets, hassanCottonMkts.markets);

    // 3. Mandya + Cotton returns ONLY Mandya markets (including Maddur APMC legitimately stored from upstream Mandya row, never Hassan)
    const mandyaCottonMkts = await (
      await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Mandya&commodity=Cotton&actual_only=1`)
    ).json();
    assert.deepEqual([...mandyaCottonMkts.markets].sort(), ['Maddur APMC', 'Mandya APMC']);
    assert.equal(mandyaCottonMkts.markets.some((m) => /hassan|arsikere/i.test(m)), false);

    // 4. All Markets price query for Hassan does NOT include Mandya rows
    const hassanAllPrices = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&commodity=Groundnut&refresh=1`)
    ).json();
    assert.equal(hassanAllPrices.ok, true);
    assert.equal(hassanAllPrices.records.every((r) => /hassan/i.test(r.district)), true);

    // 5. Specific market price query for Hassan APMC does NOT return Arsikere APMC or Mandya
    const hassanOneMarket = await (
      await fetch(`${base}/api/markets/prices?state=Karnataka&district=Hassan&market=Hassan%20APMC&commodity=Groundnut&refresh=1`)
    ).json();
    assert.equal(hassanOneMarket.records.length, 1);
    assert.equal(hassanOneMarket.records[0].market, 'Hassan APMC');

    // 6. Confirmed empty district (Kodagu) returns ok: true, data_status: 'empty', discovery_failed: false
    const kodaguRes = await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Kodagu&actual_only=1`);
    assert.equal(kodaguRes.status, 200);
    const kodaguBody = await kodaguRes.json();
    assert.equal(kodaguBody.ok, true);
    assert.equal(kodaguBody.data_status, 'empty');
    assert.equal(kodaguBody.discovery_failed, false);
    assert.deepEqual(kodaguBody.markets, []);

    // 7. Upstream API error on Kolar (in built-in directory) returns strictly Kolar's directory markets with live_api_unavailable: true
    upstreamMode = 'error';
    const kolarErrRes = await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Kolar&actual_only=1`);
    assert.equal(kolarErrRes.status, 200);
    const kolarErrBody = await kolarErrRes.json();
    assert.equal(kolarErrBody.ok, true);
    assert.equal(kolarErrBody.data_status, 'reference');
    assert.equal(kolarErrBody.discovery_failed, false);
    assert.equal(kolarErrBody.live_api_unavailable, true);
    assert.deepEqual([...kolarErrBody.markets].sort(), ['Bangarapet', 'Kolar', 'Malur', 'Mulbagal', 'Srinivaspur']);
    assert.match(kolarErrBody.message, /Kolar, Karnataka/);

    // 8. Upstream API error on an uncached district with no built-in directory entry (Kodagu) returns HTTP 503, ok: false, discovery_failed: true
    const errRes = await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Kodagu&actual_only=1`);
    assert.equal(errRes.status, 503);
    const errBody = await errRes.json();
    assert.equal(errBody.ok, false);
    assert.equal(errBody.data_status, 'unavailable');
    assert.equal(errBody.discovery_failed, true);
    assert.deepEqual(errBody.markets, []);
  }, tmpDir);

  // Part B: Frontend checks — no commodity param sent, Cotton empty keeps dropdown populated + banner text, error != "(No APMC data)"
  const vm = await import('node:vm');
  const trCode = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const trSandbox = { window: {} };
  vm.runInNewContext(trCode, trSandbox);
  const { loadMandiDashboard, refreshMandiMarketOptions, appState } = await import('../script.js');

  const makeEl = (tag = 'div', id = '') => ({
    tagName: tag.toUpperCase(),
    id,
    textContent: '',
    value: '',
    hidden: false,
    _innerHTML: '',
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(v) {
      this._innerHTML = String(v || '');
      if (!this._innerHTML) this.children = [];
    },
    children: [],
    get options() {
      return this.children;
    },
    classList: { add: () => {}, remove: () => {}, contains: () => false },
    appendChild(c) {
      this.children.push(c);
    },
    setAttribute: () => {}
  });

  const stateSel = makeEl('select', 'mandi-state-select');
  stateSel.value = 'Karnataka';
  const distSel = makeEl('select', 'mandi-district-select');
  const marketSel = makeEl('select', 'mandi-market-select');
  const marketNote = makeEl('p', 'mandi-market-note');
  const banner = makeEl('div', 'mandi-status-banner');
  const cropInput = { value: 'Cotton' };
  const elements = {
    'mandi-crop-input': cropInput,
    'mandi-state-select': stateSel,
    'mandi-district-select': distSel,
    'mandi-market-select': marketSel,
    'mandi-market-note': marketNote,
    'mandi-date-input': { value: '' },
    'mandi-status-banner': banner,
    'mandi-last-updated': makeEl('span'),
    'mandi-compare-summary': makeEl('div'),
    'mandi-prices-wrap': makeEl('div'),
    'mandi-table-body': makeEl('tbody'),
    'mandi-mobile-cards': makeEl('div'),
    'mandi-ceda-attribution': makeEl('p'),
    'mandi-trend-wrap': makeEl('div'),
    'mandi-trend-note': makeEl('p'),
    'mandi-trend-badge': makeEl('span'),
    'mandi-trend-canvas': makeEl('canvas'),
    'mandi-quick-crops': makeEl('div'),
    'mandi-msp-strip': makeEl('div'),
    'mandi-msp-text': makeEl('span')
  };

  const prevWindow = globalThis.window;
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const seenApmcUrls = [];

  try {
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.document = {
      documentElement: { lang: 'en' },
      title: '',
      getElementById: (id) => elements[id] || null,
      querySelectorAll: () => [],
      createElement: (tag) => makeEl(tag)
    };
    globalThis.window = {
      TRANSLATIONS: trSandbox.window.TRANSLATIONS,
      location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000', search: '', hash: '', pathname: '/' },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      setTimeout,
      clearTimeout
    };

    appState.lang = 'en';
    appState.isStaticHost = false;
    appState.mandiBoard.state = 'Karnataka';
    appState.mandiBoard.district = 'Hassan';
    appState.mandiBoard.market = '';
    appState.mandiBoard.commodity = 'Cotton';
    distSel.value = 'Hassan';

    let apmcFeMode = 'hassan_ok';
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/api/markets/prices/history')) return jsonResponse({ ok: false, records: [] }, 503);
      if (u.includes('/api/markets/apmc')) {
        seenApmcUrls.push(u);
        if (apmcFeMode === 'network_error') throw new Error('Network down');
        if (apmcFeMode === 'server_error') {
          return jsonResponse(
            { ok: false, data_status: 'unavailable', discovery_failed: true, markets: [], message: 'Unable to load APMC markets for Hassan, Karnataka right now due to a market service error.' },
            503
          );
        }
        if (apmcFeMode === 'confirmed_empty') {
          return jsonResponse({ ok: true, data_status: 'empty', discovery_failed: false, district: 'Kodagu', markets: [] });
        }
        return jsonResponse({ ok: true, data_status: 'live', discovery_failed: false, district: 'Hassan', markets: ['Arsikere APMC', 'Hassan APMC'] });
      }
      return jsonResponse({ ok: true, data_status: 'empty', source: 'AGMARKNET', records: [], message: 'No records' });
    };

    // Hassan + Cotton with 0 price records: dropdown stays populated & banner tells farmer markets are still shown above
    await loadMandiDashboard({ compareNearby: false, forceRefresh: true });
    assert.ok(seenApmcUrls.length >= 1);
    assert.equal(seenApmcUrls[0].includes('commodity='), false, 'APMC market discovery must NOT send commodity param');
    assert.deepEqual(
      marketSel.options.filter((o) => o.value).map((o) => o.value).sort(),
      ['Arsikere APMC', 'Hassan APMC']
    );
    assert.equal(marketSel.options[0].textContent, 'All Markets');
    assert.equal(
      banner.textContent,
      'No mandi trade records were found for Cotton in Hassan, Karnataka. The available APMC markets are still shown above. Try another crop or district.'
    );

    // Server error during discovery: first option stays "All Markets" (NOT "No APMC data") + error message shown
    apmcFeMode = 'server_error';
    await refreshMandiMarketOptions([]);
    assert.equal(marketSel.options[0].textContent, 'All Markets');
    assert.equal(marketNote.hidden, false);
    assert.match(marketNote.textContent, /Unable to load APMC markets for Hassan, Karnataka/i);

    // Network error during discovery: first option stays "All Markets" (NOT "No APMC data") + error message shown
    apmcFeMode = 'network_error';
    await refreshMandiMarketOptions([]);
    assert.equal(marketSel.options[0].textContent, 'All Markets');
    assert.equal(marketNote.hidden, false);
    assert.match(marketNote.textContent, /Unable to load APMC markets for Hassan, Karnataka/i);

    // Confirmed empty district (Kodagu): first option displays "All Markets (No APMC data)" + unavailable message names Kodagu
    apmcFeMode = 'confirmed_empty';
    distSel.value = 'Kodagu';
    appState.mandiBoard.district = 'Kodagu';
    await refreshMandiMarketOptions([]);
    assert.equal(marketSel.options[0].textContent, 'All Markets (No APMC data)');
    assert.equal(marketNote.hidden, false);
    assert.match(marketNote.textContent, /Kodagu, Karnataka/);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
  }
});

test('Production Ragi/Hassan backup-1 discrepancy: state-recovery 21 records accurately populate fetch_summary without leaking Mandya/Bengaluru/Tumakuru, and extract genuine Hassan rows when present', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'render_primary_403',
    dataGovInApiKey2: 'render_backup1_200',
    cedaApiKey: ''
  });

  let includeHassan = false;
  let primaryAttempts = 0;

  const mockFetch = async (url) => {
    const parsed = new URL(String(url));
    const apiKey = parsed.searchParams.get('api-key');
    const qDist = parsed.searchParams.get('filters[district]') || '';
    const qComm = parsed.searchParams.get('filters[commodity]') || '';

    if (apiKey === 'render_primary_403') {
      primaryAttempts += 1;
      return jsonResponse({ error: 'Key not authorised' }, 403);
    }

    // District-filtered request returns 0 rows (triggers state-level recovery)
    if (qDist) {
      return jsonResponse({ total: 0, records: [] });
    }

    // Last alias "Ragi(Finger Millet)" returns 21 genuine Karnataka records
    if (qComm === 'Ragi(Finger Millet)') {
      const districts = ['Mandya', 'Bengaluru', 'Tumakuru'];
      const records = Array.from({ length: 21 }, (_, idx) => {
        const isHassanRow = includeHassan && idx < 2;
        const dist = isHassanRow ? 'Hassan' : districts[idx % districts.length];
        return {
          state: 'Karnataka',
          district: dist,
          market: isHassanRow ? (idx === 0 ? 'Hassan' : 'Arsikere') : `${dist} APMC`,
          commodity: 'Ragi(Finger Millet)',
          variety: 'Local',
          grade: 'FAQ',
          arrival_date: todayIst,
          min_price: '3100',
          max_price: '3600',
          modal_price: isHassanRow ? '3400' : '3250'
        };
      });
      return jsonResponse({ total: 21, count: 21, records });
    }

    return jsonResponse({ total: 0, records: [] });
  };

  const { app } = createApp({ config, fetchImpl: mockFetch });
  await withServer(app, async (base) => {
    // Case A: 21 Karnataka Ragi records exist, 0 belong to Hassan
    const emptyText = await (
      await fetch(`${base}/api/markets/prices?commodity=Ragi&state=Karnataka&district=Hassan&refresh=1`)
    ).text();
    assert.equal(emptyText.includes('render_primary_403'), false);
    assert.equal(emptyText.includes('render_backup1_200'), false);
    const emptyRes = JSON.parse(emptyText);
    assert.equal(emptyRes.ok, true);
    assert.equal(emptyRes.data_status, 'empty');
    assert.equal(emptyRes.is_live, false);
    assert.equal(emptyRes.count, 0);
    assert.deepEqual(emptyRes.records, []);
    assert.equal(emptyRes.provider_diagnostics.agmarknet_active_slot, 'backup 1');
    assert.equal(emptyRes.provider_diagnostics.agmarknet_detail.record_count, 21);
    assert.equal(emptyRes.provider_diagnostics.agmarknet_detail.total, 21);
    assert.equal(emptyRes.provider_diagnostics.agmarknet_pagination.pages_fetched, 1);
    assert.equal(emptyRes.provider_diagnostics.fetch_summary.raw_records_received, 21);
    assert.equal(emptyRes.provider_diagnostics.fetch_summary.used_state_recovery_for_summary, true);
    assert.equal(emptyRes.provider_diagnostics.fetch_summary.karnataka_records, 21);
    assert.equal(emptyRes.provider_diagnostics.fetch_summary.target_district_before_filter, 0);
    assert.equal(emptyRes.provider_diagnostics.fetch_summary.after_filters.final_returned, 0);
    assert.deepEqual(
      [...emptyRes.provider_diagnostics.fetch_summary.distinct_districts].sort(),
      ['Bengaluru', 'Mandya', 'Tumakuru']
    );
    assert.ok(emptyRes.provider_diagnostics.fetch_summary.raw_field_names.includes('district'));
    assert.equal(primaryAttempts, 1, 'Primary 403 slot should only be attempted once per request');

    // Case B: When Hassan rows ARE present among the 21 records, extract ONLY Hassan Ragi records as live
    includeHassan = true;
    const liveRes = await (
      await fetch(`${base}/api/markets/prices?commodity=Ragi&state=Karnataka&district=Hassan&refresh=1`)
    ).json();
    assert.equal(liveRes.ok, true);
    assert.equal(liveRes.data_status, 'live');
    assert.equal(liveRes.is_live, true);
    assert.equal(liveRes.count, 2);
    assert.deepEqual(liveRes.records.map((r) => r.market).sort(), ['Arsikere', 'Hassan']);
    assert.equal(liveRes.records.every((r) => r.district === 'Hassan'), true);
    assert.equal(liveRes.provider_diagnostics.fetch_summary.used_state_recovery_for_summary, false);
    assert.equal(liveRes.provider_diagnostics.fetch_summary.after_filters.final_returned, 2);
  }, tmpDir);
});

test('Farmer auth: mobile normalization, legacy lookup, duplicate prevention, cookie auth, CSRF check, and stale cookie clearing', async () => {
  assert.equal(normalizeIdentifier('9876543210')?.mobileNumber, '9876543210');
  assert.equal(normalizeIdentifier('+91 98765-43210')?.mobileNumber, '9876543210');
  assert.equal(normalizeIdentifier('09876543210')?.mobileNumber, '9876543210');
  assert.equal(normalizeIdentifier('0091 98765.43210')?.mobileNumber, '9876543210');
  assert.equal(normalizeIdentifier('\u200B98765\u00A043210\uFEFF')?.mobileNumber, '9876543210');
  // Kannada digits: ೯೮೭೬೫೪೩೨೧೦
  assert.equal(normalizeIdentifier('೯೮೭೬೫೪೩೨೧೦')?.mobileNumber, '9876543210');
  // Devanagari digits: ९८७६५४३२१०
  assert.equal(normalizeIdentifier('९८७६५४३२१०')?.mobileNumber, '9876543210');
  // Invalid numbers stay rejected
  assert.equal(normalizeIdentifier('987654321'), null);
  assert.equal(normalizeIdentifier('98765432101'), null);
  assert.equal(normalizeIdentifier('5876543210'), null);
  assert.equal(normalizeIdentifier('12345abcde'), null);

  const sessionSecret = 'test-stable-secret-for-auth-regression';
  const { tmpDir, config } = makeTempStoreConfig({
    sessionSecret,
    dbPath: path.join(os.tmpdir(), `agroguide-auth-reg-${Date.now()}-${Math.random().toString(16).slice(2)}.db`)
  });
  const secondDbPath = path.join(tmpDir, 'wiped-after-redeploy.db');

  try {
    const { app: app1 } = createApp({ config });
    let staleValidCookie = '';

    await withServer(app1, async (base) => {
      // Register with formatted mobile number
      const regRes = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Mahesh Gowda',
          mobileOrEmail: '+91 98765-43210',
          password: 'strongpassword1',
          confirmPassword: 'strongpassword1',
          state: 'karnataka',
          district: 'Hassan',
          village: 'Alur'
        })
      });
      assert.equal(regRes.status, 201);
      const regData = await regRes.json();
      assert.equal(regData.farmer.identifier, '9876543210');
      assert.equal(regData.farmer.mobileNumber, '9876543210');

      // Duplicate registration using a different formatting variant returns 409
      const dupRes = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Mahesh Clone',
          mobileOrEmail: '0091 9876543210',
          password: 'strongpassword1',
          confirmPassword: 'strongpassword1',
          state: 'karnataka',
          district: 'Hassan',
          village: 'Alur'
        })
      });
      assert.equal(dupRes.status, 409);

      // Invalid mobile rejected cleanly with 400
      for (const badIdent of ['987654321', '5876543210', '98765432101', 'not-a-phone']) {
        const badRes = await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: badIdent, password: 'strongpassword1' })
        });
        assert.equal(badRes.status, 400);
      }

      // Login with plain 10-digit, 0-prefix, 0091-prefix, Kannada digits, and mobileOrEmail alias
      for (const payload of [
        { identifier: '9876543210', password: 'strongpassword1' },
        { identifier: '09876543210', password: 'strongpassword1' },
        { identifier: '0091 98765.43210', password: 'strongpassword1' },
        { identifier: '೯೮೭೬೫೪೩೨೧೦', password: 'strongpassword1' },
        { mobileOrEmail: '+91 98765 43210', password: 'strongpassword1' }
      ]) {
        const loginRes = await fetch(`${base}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        assert.equal(loginRes.status, 200);
        const loginJson = await loginRes.json();
        assert.equal(loginJson.ok, true);
        assert.ok(loginJson.token);
        const setCookie = loginRes.headers.get('set-cookie') || '';
        assert.ok(setCookie.includes('agroguide_session='));
        assert.ok(setCookie.includes('HttpOnly'));
        staleValidCookie = setCookie.split(';')[0];

        // Both Bearer token and HttpOnly cookie work on protected routes
        const meBearer = await fetch(`${base}/api/auth/me`, {
          headers: { Authorization: `Bearer ${loginJson.token}` }
        });
        assert.equal(meBearer.status, 200);

        const meCookie = await fetch(`${base}/api/auth/me`, {
          headers: { Cookie: staleValidCookie }
        });
        assert.equal(meCookie.status, 200);

        const convCookie = await fetch(`${base}/api/chat/conversations`, {
          headers: { Cookie: staleValidCookie }
        });
        assert.equal(convCookie.status, 200);
      }

      // Cross-origin cookie-authenticated mutation is blocked (403)
      const csrfRes = await fetch(`${base}/api/farmer/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: staleValidCookie,
          Origin: 'https://untrusted-example.invalid'
        },
        body: JSON.stringify({ village: 'Tampered' })
      });
      assert.equal(csrfRes.status, 403);

      // Tampered cookie returns 401 AND clears stale cookie
      const tamperedRes = await fetch(`${base}/api/auth/me`, {
        headers: { Cookie: 'agroguide_session=tampered.token' }
      });
      assert.equal(tamperedRes.status, 401);
      const tamperedClear = tamperedRes.headers.get('set-cookie') || '';
      assert.ok(tamperedClear.includes('agroguide_session=;'));
      assert.ok(tamperedClear.includes('Max-Age=0'));

      // Legacy DB row with formatted identifier ('+91 91234 56789') still logs in cleanly with plain 10 digits
      const directDb = new DatabaseSync(config.dbPath);
      const existingRow = directDb
        .prepare('SELECT password_salt, password_hash, created_at, updated_at FROM farmers LIMIT 1')
        .get();
      directDb
        .prepare(
          `INSERT INTO farmers (
            id, name, identifier, identifier_type, mobile_number, email,
            password_salt, password_hash, state, district, taluk, village,
            preferred_lang, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'legacy-formatted-id',
          'Legacy Farmer',
          '+91 91234 56789',
          'mobile',
          '+91 91234 56789',
          '',
          existingRow.password_salt,
          existingRow.password_hash,
          'karnataka',
          'Hassan',
          '',
          'Belur',
          'en',
          existingRow.created_at,
          existingRow.updated_at
        );
      directDb.close();

      const legacyLogin = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9123456789', password: 'strongpassword1' })
      });
      assert.equal(legacyLogin.status, 200);
      const legacyJson = await legacyLogin.json();
      assert.equal(legacyJson.farmer.id, 'legacy-formatted-id');
    });

    // Simulate Render redeploy where SESSION_SECRET stayed the same but ephemeral DB was replaced
    const { app: appWiped } = createApp({ config: { ...config, dbPath: secondDbPath } });
    await withServer(appWiped, async (base) => {
      const staleRes = await fetch(`${base}/api/auth/me`, {
        headers: { Cookie: staleValidCookie }
      });
      assert.equal(staleRes.status, 401);
      const staleJson = await staleRes.json();
      assert.equal(staleJson.message, 'Farmer session expired or account not found.');
      const clearHeader = staleRes.headers.get('set-cookie') || '';
      assert.ok(clearHeader.includes('agroguide_session=;'), 'Expected stale cookie to be cleared');
      assert.ok(clearHeader.includes('Max-Age=0'), 'Expected Max-Age=0 on stale cookie clear');
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(config.dbPath, { force: true });
  }
});

test('Mandi live-price & CEDA 429 resilience: Koppal-only isolation, consistent fetch_summary, data.gov.in independence, stale meta fallback, and Retry-After forwarding', async () => {
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const oldDate = '2026-12-10';
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: 'test_dgov_primary',
    dataGovInApiKey2: 'test_dgov_backup1',
    dataGovInApiKey3: 'test_dgov_backup2',
    dataGovInApiKey4: 'test_dgov_backup3',
    cedaApiKey: 'test_ceda_key'
  });

  // Seed stale (>24h old) CEDA metadata cache to simulate real data/.ceda_meta_cache.json
  const cedaMetaCachePath = path.join(tmpDir, '.ceda_meta_cache.json');
  config.cedaMetaCachePath = cedaMetaCachePath;
  const fourDaysAgo = Date.now() - 4 * 86400 * 1000;
  fs.writeFileSync(
    cedaMetaCachePath,
    JSON.stringify({
      commodities: {
        savedAtMs: fourDaysAgo,
        payload: {
          ok: true,
          commodities: [{ id: 101, name: 'Ragi', commodity_id: 101, commodity_name: 'Ragi' }]
        }
      },
      geographies: {
        savedAtMs: fourDaysAgo,
        payload: {
          ok: true,
          geographies: [
            {
              state_id: 29,
              state_name: 'Karnataka',
              districts: [
                { district_id: 1, district_name: 'Hassan' },
                { district_id: 2, district_name: 'Mandya' },
                { district_id: 3, district_name: 'Koppal' }
              ]
            }
          ]
        }
      }
    })
  );

  let backupKeyCalls = 0;
  let cedaCalls = 0;
  let scenario = 'koppal_only';

  const mockFetch = async (urlStr) => {
    const u = new URL(urlStr);
    if (u.hostname.includes('ceda.ashoka.edu.in')) {
      cedaCalls += 1;
      return new Response(JSON.stringify({ message: 'Too many requests' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '45' }
      });
    }

    if (u.searchParams.get('api-key') !== 'test_dgov_primary') {
      backupKeyCalls += 1;
    }

    const district = u.searchParams.get('filters[district]') || '';
    const commodity = u.searchParams.get('filters[commodity]') || '';

    if (scenario === 'koppal_only') {
      if (district) {
        return jsonResponse({ status: 'ok', total: 0, records: [] });
      }
      if (commodity === 'Ragi') {
        return jsonResponse({
          status: 'ok',
          total: 1,
          records: [
            {
              state: 'Karnataka',
              district: 'Koppal',
              market: 'Gangavathi',
              commodity: 'Ragi',
              arrival_date: todayIst,
              min_price: '3100',
              max_price: '3300',
              modal_price: '3200'
            }
          ]
        });
      }
      return jsonResponse({ status: 'ok', total: 0, records: [] });
    }

    if (scenario === 'multi_crop_live_and_delayed') {
      if (district === 'Hassan' && commodity === 'Groundnut') {
        return jsonResponse({
          status: 'ok',
          total: 1,
          records: [
            {
              state: 'Karnataka',
              district: 'Hassan',
              market: 'Arsikere',
              commodity: 'Groundnut',
              arrival_date: todayIst,
              min_price: '6000',
              max_price: '6500',
              modal_price: '6250'
            }
          ]
        });
      }
      if (district === 'Mandya' && commodity === 'Ragi') {
        return jsonResponse({
          status: 'ok',
          total: 1,
          records: [
            {
              state: 'Karnataka',
              district: 'Mandya',
              market: 'Mandya',
              commodity: 'Ragi',
              arrival_date: oldDate,
              min_price: '3000',
              max_price: '3400',
              modal_price: '3200'
            }
          ]
        });
      }
      if (district === 'Koppal' && commodity === 'Maize') {
        return jsonResponse({
          status: 'ok',
          total: 1,
          records: [
            {
              state: 'Karnataka',
              district: 'Koppal',
              market: 'Koppal',
              commodity: 'Maize',
              arrival_date: todayIst,
              min_price: '2050',
              max_price: '2200',
              modal_price: '2125'
            }
          ]
        });
      }
      return jsonResponse({ status: 'ok', total: 0, records: [] });
    }

    return jsonResponse({ status: 'ok', total: 0, records: [] });
  };

  const { app } = createApp({ config, fetchImpl: mockFetch });
  await withServer(app, async (base) => {
    // 1. Koppal-only Ragi snapshot does NOT leak Koppal into Hassan, does NOT trigger backup keys on HTTP 200,
    //    and keeps agmarknet_detail consistent with fetch_summary.
    const rHassan = await (
      await fetch(`${base}/api/markets/prices?commodity=Ragi&state=Karnataka&district=Hassan&refresh=1`)
    ).json();
    assert.equal(rHassan.ok, true);
    assert.equal(rHassan.data_status, 'empty');
    assert.equal(rHassan.is_live, false);
    assert.equal(rHassan.count, 0);
    assert.equal(rHassan.provider_diagnostics.agmarknet_active_slot, 'primary');
    assert.equal(rHassan.provider_diagnostics.agmarknet_detail.record_count, 1);
    assert.equal(rHassan.provider_diagnostics.fetch_summary.raw_records_received, 1);
    assert.deepEqual(rHassan.provider_diagnostics.fetch_summary.distinct_districts, ['Koppal']);
    assert.equal(rHassan.provider_diagnostics.ceda_optional, 'rate_limited_429');
    assert.equal(backupKeyCalls, 0);

    // 2. While CEDA is in 429 cooldown:
    //    - stale metadata keeps /api/markets/ceda/geographies working (200 cached) instead of 503
    const callsBeforeGeo = cedaCalls;
    const geoRes = await fetch(`${base}/api/markets/ceda/geographies`);
    assert.equal(geoRes.status, 200);
    const geoJson = await geoRes.json();
    assert.equal(geoJson.ok, true);
    assert.equal(geoJson.data_status, 'cached');
    assert.equal(cedaCalls, callsBeforeGeo, 'Cooldown + stale cache should prevent repeated CEDA calls');

    //    - /api/markets/prices/history forwards Retry-After and error_code: rate_limited_429
    const histRes = await fetch(`${base}/api/markets/prices/history?commodity=Ragi&state=Karnataka&district=Hassan`);
    assert.equal(histRes.status, 503);
    assert.ok(Number(histRes.headers.get('retry-after')) > 0);
    const histJson = await histRes.json();
    assert.equal(histJson.error_code, 'rate_limited_429');
    assert.equal(cedaCalls, callsBeforeGeo, 'Cooldown should skip repeated CEDA price calls');

    //    - /api/markets/apmc stays confirmed 'empty' (not 503) when data.gov.in succeeded empty and CEDA is 429
    const apmcRes = await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Chitradurga&commodity=Ragi&actual_only=1`);
    assert.equal(apmcRes.status, 200);
    const apmcJson = await apmcRes.json();
    assert.equal(apmcJson.ok, true);
    assert.notEqual(apmcJson.discovery_failed, true);

    // 3. Even while CEDA is rate-limited, independent data.gov.in queries return accurate live/delayed statuses
    scenario = 'multi_crop_live_and_delayed';
    const gRes = await (
      await fetch(`${base}/api/markets/prices?commodity=Groundnut&state=Karnataka&district=Hassan&refresh=1`)
    ).json();
    assert.equal(gRes.data_status, 'live');
    assert.equal(gRes.is_live, true);
    assert.equal(gRes.count, 1);
    assert.equal(gRes.records[0].market, 'Arsikere');

    const mRes = await (
      await fetch(`${base}/api/markets/prices?commodity=Ragi&state=Karnataka&district=Mandya&refresh=1`)
    ).json();
    assert.equal(mRes.data_status, 'delayed');
    assert.equal(mRes.is_live, false);
    assert.equal(mRes.is_delayed, true);
    assert.equal(mRes.records[0].district, 'Mandya');

    const kRes = await (
      await fetch(`${base}/api/markets/prices?commodity=Maize&state=Karnataka&district=Koppal&refresh=1`)
    ).json();
    assert.equal(kRes.data_status, 'live');
    assert.equal(kRes.is_live, true);
    assert.equal(kRes.records[0].market, 'Koppal');

    // Verify zero extra CEDA calls occurred during independent data.gov.in live queries
    assert.equal(cedaCalls, callsBeforeGeo);
  }, tmpDir);
});









