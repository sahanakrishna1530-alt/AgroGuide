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

test('Admin CSV upload requires passcode auth, persists official records, and supports historical date filters', async () => {
  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    // 1. Initial status requires first-run setup
    const st0 = await (await fetch(`${base}/api/admin/status`)).json();
    assert.equal(st0.setup_required, true);
    assert.equal(st0.authenticated, false);

    // 2. Unauthenticated upload rejected with 401
    const unauthRes = await fetch(`${base}/api/admin/mandi/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: 'Commodity,Market,Arrival_Date,Modal_Price\nRagi,Mandya,01/12/2025,4100' })
    });
    assert.equal(unauthRes.status, 401);

    // 3. Complete setup & verify bearer token works
    const setupRes = await fetch(`${base}/api/admin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'farmer-admin-2026' })
    });
    assert.equal(setupRes.status, 201);
    const { token } = await setupRes.json();
    assert.ok(token);

    // 4. Upload 4 months of Ragi records in Karnataka (quintal only; non-quintal row skipped)
    const csvPayload = [
      'State,District,Market,Commodity,Variety,Arrival_Date,Min_Price,Max_Price,Modal_Price,Unit',
      'Karnataka,Mandya,Maddur,Ragi,Local,15/09/2025,3800,4200,4000,Rs/Quintal',
      'Karnataka,Mandya,Mandya,Ragi,Local,15/10/2025,3900,4300,4100,Rs/Quintal',
      'Karnataka,Mysuru,Mysuru (Bandipalya),Ragi,Hybrid,15/11/2025,4000,4450,4250,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4100,4550,4350,Rs/Quintal',
      'Karnataka,Mandya,Bad,Ragi,Local,01/12/2025,40,45,42,Rs/Kg'
    ].join('\n');

    const upRes = await fetch(`${base}/api/admin/mandi/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ csv: csvPayload, source_type: 'agmarknet_csv' })
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    assert.equal(upJson.ok, true);
    assert.equal(upJson.accepted_count, 4);
    assert.equal(upJson.skipped_incompatible_units, 1);
    assert.equal(upJson.latest_reporting_date, '2025-12-01');

    // 5. Daily & historical endpoints now return stored official records + support date range filtering
    const dailyRes = await fetch(`${base}/api/markets/prices?state=Karnataka&commodity=Ragi`);
    assert.equal(dailyRes.status, 200);
    const dailyJson = await dailyRes.json();
    assert.equal(dailyJson.ok, true);
    assert.equal(dailyJson.data_status, 'stored');
    assert.equal(dailyJson.count, 4);

    const histFiltered = await fetch(
      `${base}/api/markets/prices/history?state=Karnataka&commodity=Ragi&date_from=2025-10-01&date_to=2025-11-30`
    );
    assert.equal(histFiltered.status, 200);
    const histJson = await histFiltered.json();
    assert.equal(histJson.count, 2);
    assert.ok(histJson.records.every((r) => r.reporting_date >= '2025-10-01' && r.reporting_date <= '2025-11-30'));

    // 6. Clear removes stored records
    const clearRes = await fetch(`${base}/api/admin/mandi/clear`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({})
    });
    assert.equal(clearRes.status, 200);
    const afterClear = await (await fetch(`${base}/api/admin/status`)).json();
    assert.equal(afterClear.storage.count, 0);
  }, tmpDir);
});

test('Multi-state locations and APMC endpoint filter across Karnataka, Maharashtra, Andhra Pradesh, Telangana, and Tamil Nadu', async () => {
  const { tmpDir, config } = makeTempStoreConfig({ dataGovInApiKey: '', cedaApiKey: '' });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    const locRes = await fetch(`${base}/api/markets/locations`);
    assert.equal(locRes.status, 200);
    const loc = await locRes.json();
    for (const st of ['Karnataka', 'Maharashtra', 'Andhra Pradesh', 'Telangana', 'Tamil Nadu']) {
      assert.ok(Array.isArray(loc.states[st]) && loc.states[st].length >= 4, `Expected districts for ${st}`);
    }

    const mhApmc = await (await fetch(`${base}/api/markets/apmc?state=Maharashtra&district=Pune`)).json();
    assert.equal(mhApmc.ok, true);
    assert.ok(mhApmc.markets.some((m) => /Pune/i.test(m)));

    const kaApmc = await (await fetch(`${base}/api/markets/apmc?state=Karnataka&district=Mandya`)).json();
    assert.equal(kaApmc.ok, true);
    assert.ok(kaApmc.markets.includes('Maddur'));
  }, tmpDir);
});

test('Mandi portal hides historical trend chart by default, orders State->District->Crop->Mandi, and shows friendly unavailable copy', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  assert.match(html, /id="mandi-state-select"/);
  assert.match(html, /id="mandi-retry-btn"[^>]*hidden/);
  assert.match(html, /id="mandi-trend-section"[^>]*hidden/);
  assert.match(html, /data-i18n="mandi_msp_explain"/);

  const statePos = html.indexOf('id="mandi-state-select"');
  const distPos = html.indexOf('id="mandi-district-select"');
  const cropPos = html.indexOf('id="mandi-crop-input"');
  const marketPos = html.indexOf('id="mandi-market-select"');
  assert.ok(statePos > 0 && statePos < distPos && distPos < cropPos && cropPos < marketPos);

  const vm = await import('node:vm');
  const code = fs.readFileSync(path.join(ROOT, 'translations.js'), 'utf-8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  const tr = sandbox.window.TRANSLATIONS;

  assert.equal(tr.en.mandi_unavailable_banner, 'Verified mandi prices are temporarily unavailable. Please try again later.');

  for (const lang of ['en', 'kn', 'hi']) {
    const banner = tr[lang].mandi_unavailable_banner || '';
    const notice = tr[lang].market_unavailable_notice || '';
    assert.ok(tr[lang].mandi_msp_explain && tr[lang].mandi_msp_explain.length > 20);
    assert.equal(/csv|admin/i.test(banner), false, `${lang} mandi_unavailable_banner must not ask farmers for CSV`);
    assert.equal(/csv|admin/i.test(notice), false, `${lang} market_unavailable_notice must not ask farmers for CSV`);
  }
});

test('Admin CSV upload rejects negative prices, malformed numbers, impossible min/max/modal, wrong passcode, and dedupes rows', async () => {
  const { tmpDir, config } = makeTempStoreConfig({
    dataGovInApiKey: '',
    cedaApiKey: '',
    adminPasscode: 'SecretPass#2026'
  });
  const { app } = createApp({ config });

  await withServer(app, async (base) => {
    const badLogin = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'wrong-passcode' })
    });
    assert.equal(badLogin.status, 401);

    const unauthClear = await fetch(`${base}/api/admin/mandi/clear`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(unauthClear.status, 401);

    const loginRes = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'SecretPass#2026' })
    });
    assert.equal(loginRes.status, 200);
    const { token } = await loginRes.json();
    assert.ok(token);

    const csvInvalidAndValid = [
      'State,District,Market,Commodity,Variety,Arrival_Date,Min_Price,Max_Price,Modal_Price,Unit',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,-100,4500,4200,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4000,-4500,4200,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4000,4500,-4200,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4000abc,4500,4200,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4600,4500,4550,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4300,4600,4200,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4000,4400,4500,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4000,4500,4250,Rs/Quintal',
      'Karnataka,Mandya,Maddur,Ragi,Local,01/12/2025,4000,4500,4300,Rs/Quintal'
    ].join('\n');

    const upRes = await fetch(`${base}/api/admin/mandi/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ csv: csvInvalidAndValid, source_type: 'enam_csv' })
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    assert.equal(upJson.ok, true);
    assert.equal(upJson.accepted_count, 1);
    assert.equal(upJson.rejected_count, 7);
    assert.equal(upJson.duplicate_count, 1);
    assert.equal(upJson.source, 'e-NAM Official Portal CSV (Uploaded)');

    // Stored record keeps original reporting date & source and is never marked as 'live'
    const dailyRes = await fetch(`${base}/api/markets/prices?state=Karnataka&district=Mandya&commodity=Ragi`);
    assert.equal(dailyRes.status, 200);
    const dailyJson = await dailyRes.json();
    assert.equal(dailyJson.data_status, 'stored');
    assert.equal(dailyJson.is_delayed, true);
    assert.equal(dailyJson.reporting_date, '2025-12-01');
    assert.equal(dailyJson.records[0].modal_price, 4300);
    assert.equal(dailyJson.records[0].source, 'e-NAM Official Portal CSV (Uploaded)');
    assert.notEqual(dailyJson.records[0].data_status, 'live');
  }, tmpDir);
});

