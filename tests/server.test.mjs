import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, classifyDailyFreshness } from '../server.js';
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
    const resp = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi`);
    assert.equal(resp.status, 200);
    const data = await resp.json();
    assert.equal(data.ok, true);
    assert.equal(data.data_status, 'delayed');
    assert.equal(data.is_delayed, true);
    assert.equal(data.reporting_date, '2025-11-18');
    assert.equal(data.records[0].market, 'Mandya APMC');
    assert.equal(data.records[0].district, 'Mandya');
    assert.equal(data.records[0].modal_price, 3400);
    assert.ok(cedaCalls.some((c) => c.url.endsWith('/agmarknet/prices')));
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

test('Farmer authentication, SQLite persistence, profile sync, and honest forgot-password 501', async () => {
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

      const mismatch = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ravi Kumar',
          identifier: '9876543210',
          password: 'password123',
          confirmPassword: 'different123',
          state: 'karnataka',
          district: 'Mandya',
          village: 'Maddur'
        })
      });
      assert.equal(mismatch.status, 400);

      const reg = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ravi Kumar',
          identifier: '9876543210',
          password: 'password123',
          confirmPassword: 'password123',
          state: 'karnataka',
          district: 'Mandya',
          village: 'Maddur'
        })
      });
      assert.equal(reg.status, 201);
      const regData = await reg.json();
      assert.equal(regData.ok, true);
      assert.ok(regData.token);
      assert.equal(regData.farmer.name, 'Ravi Kumar');
      assert.equal(regData.farmer.district, 'Mandya');
      assert.equal(regData.farmer.village, 'Maddur');
      token = regData.token;

      const dup = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Another',
          identifier: '9876543210',
          password: 'password123',
          confirmPassword: 'password123',
          state: 'karnataka',
          district: 'Mandya',
          village: 'Maddur'
        })
      });
      assert.equal(dup.status, 409);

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

      const forgot = await fetch(`${base}/api/auth/forgot-password`, { method: 'POST' });
      assert.equal(forgot.status, 501);
      const forgotJson = await forgot.json();
      assert.equal(forgotJson.configured, false);

      const chPw = await fetch(`${base}/api/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          currentPassword: 'password123',
          newPassword: 'newpassword456',
          confirmPassword: 'newpassword456'
        })
      });
      assert.equal(chPw.status, 200);
    });

    // Restart app against same SQLite DB file and verify persisted profile & updated password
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
        body: JSON.stringify({ identifier: '9876543210', password: 'newpassword456' })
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

test('Multilingual chatbot returns honest 503 when Gemini key missing, persists conversations, and isolates farmers', async () => {
  const { tmpDir, config } = makeTempStoreConfig({
    geminiApiKey: '',
    dbPath: path.join(os.tmpdir(), `agroguide-chat-${Date.now()}.db`)
  });

  try {
    const { app: noKeyApp } = createApp({ config });
    await withServer(noKeyApp, async (base) => {
      const st = await (await fetch(`${base}/api/chat/status`)).json();
      assert.equal(st.geminiConfigured, false);

      const reg = await (
        await fetch(`${base}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Savitha',
            identifier: 'savitha@example.com',
            password: 'password123',
            confirmPassword: 'password123',
            state: 'karnataka',
            district: 'Mysuru',
            village: 'Nanjangud'
          })
        })
      ).json();

      const conv = await (
        await fetch(`${base}/api/chat/conversations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`
          },
          body: JSON.stringify({ language: 'kn' })
        })
      ).json();
      assert.ok(conv.conversation.id);

      const unavailMsg = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${reg.token}`
        },
        body: JSON.stringify({ message: 'ಮಳೆಯ ಸಮಯದಲ್ಲಿ ರಾಗಿ ಬಿತ್ತಬಹುದೇ?', language: 'kn' })
      });
      assert.equal(unavailMsg.status, 503);
      const unavailJson = await unavailMsg.json();
      assert.equal(unavailJson.configured, false);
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

      const regB = await (
        await fetch(`${base}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Mahesh',
            identifier: '9123456789',
            password: 'password123',
            confirmPassword: 'password123',
            state: 'karnataka',
            district: 'Mandya',
            village: 'Holalu'
          })
        })
      ).json();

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
      assert.equal(replyJson.conversation.messages.length, 2);
      assert.equal(promptsSeen[0].model, 'gemini-4-hydrogen');
      assert.match(promptsSeen[0].sys, /Kannada/);

      // Turn 2: verify multi-turn history is forwarded to Gemini & language matching works in Hindi too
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
      assert.equal(turn2Json.conversation.messages.length, 4);
      assert.equal(promptsSeen[1].contents.length, 3);
      assert.equal(promptsSeen[1].contents[0].role, 'user');
      assert.equal(promptsSeen[1].contents[1].role, 'model');
      assert.equal(promptsSeen[1].contents[2].role, 'user');
      assert.match(promptsSeen[1].sys, /Hindi/);

      // Farmer B must NOT see Farmer A's chat
      const hijack = await fetch(`${base}/api/chat/conversations/${convIdA}`, {
        headers: { Authorization: `Bearer ${regB.token}` }
      });
      assert.equal(hijack.status, 404);
    });

    // Verify clear error classification for invalid key, quota exceeded, and network failures (without leaking keys)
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
        body: JSON.stringify({ message: 'Test key error', language: 'en' })
      });
      assert.equal(rInvalid.status, 502);
      const jInvalid = await rInvalid.json();
      assert.equal(jInvalid.errorCode, 'INVALID_API_KEY');
      assert.equal(jInvalid.message.includes('dummy-secret-never-leak'), false);

      forcedMode = 'quota';
      const rQuota = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginA.token}` },
        body: JSON.stringify({ message: 'Test quota error', language: 'en' })
      });
      assert.equal(rQuota.status, 429);
      const jQuota = await rQuota.json();
      assert.equal(jQuota.errorCode, 'QUOTA_EXCEEDED');

      forcedMode = 'network';
      const rNet = await fetch(`${base}/api/chat/conversations/${conv.conversation.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginA.token}` },
        body: JSON.stringify({ message: 'Test network error', language: 'en' })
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
    assert.ok(homeHtml.includes(`href="${featureHref}"`), `Expected homepage feature link ${featureHref}`);
  }
  assert.equal(homeHtml.includes('href="/account"'), false, 'Homepage must not include a Farmer Account card');
  assert.equal(homeHtml.includes('dashboard-grid'), false, 'Homepage must not render dashboard-grid');
  assert.equal(homeHtml.includes('dash-weather-summary'), false, 'Homepage must not render weather dashboard cards');
  assert.equal(homeHtml.includes('home-farmer-greeting'), false, 'Homepage must not include home-farmer-greeting');
  assert.ok(indexHtml.includes('id="page-crop-guide"'), 'Dedicated Growing Guide page must exist');

  // 2. Verify /api/chat/ask without key returns honest 503 MISSING_API_KEY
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

      const noKey = await fetch(`${base}/api/chat/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Best ragi fertilizer?', language: 'en' })
      });
      assert.equal(noKey.status, 503);
      const j = await noKey.json();
      assert.equal(j.errorCode, 'MISSING_API_KEY');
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
      body: JSON.stringify({ message: 'Best ragi variety?', language: 'en' })
    });
    assert.equal(r429.status, 429);
    assert.equal(r429.headers.get('retry-after'), '27');
    const j429 = await r429.json();
    assert.equal(j429.errorCode, 'QUOTA_EXCEEDED');
    assert.equal(j429.retryAfterSeconds, 27);
    assert.equal(j429.quotaReason, 'requests_per_day');
    assert.ok(j429.quotaIds.includes('GenerateRequestsPerDayPerProjectPerModel-FreeTier'));
    assert.equal(capturedPayloads.length, 1, '429 must not auto-retry on server');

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




