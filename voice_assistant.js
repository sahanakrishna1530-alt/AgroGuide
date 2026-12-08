/* ==========================================================================
   AgroGuide – Part 5: Voice-First Farmer Assistant Module
   Intent matching across Kannada, Hindi, and English -> maps strictly to
   real app features (crop suitability, sowing advisor, weather, market prices).
   ========================================================================== */

const INTENT_RULES = [
  {
    intent: 'sow',
    targetSectionId: 'weather-advisor',
    keywords: [
      'sow', 'sowing', 'plant', 'planting', 'seed', 'when to sow',
      'ಬಿತ್ತನೆ', 'ಬಿತ್ತ', 'ಬೀಜ', 'ಬಿತ್ತಬಹುದಾ', 'ಬಿತ್ತಲು',
      'बुवाई', 'बुआई', 'बोना', 'बोएं', 'बवाई'
    ]
  },
  {
    intent: 'price',
    targetSectionId: 'results',
    keywords: [
      'price', 'mandi', 'market', 'apmc', 'rate', 'msp', 'profit', 'income',
      'ಮಾರುಕಟ್ಟೆ', 'ಮಂಡಿ', 'ಬೆಲೆ', 'ದರ', 'ಲಾಭ', 'ಆದಾಯ',
      'मंडी', 'भाव', 'दाम', 'कीमत', 'रेट', 'मुनाफा', 'एमएसपी'
    ]
  },
  {
    intent: 'weather',
    targetSectionId: 'weather-advisor',
    keywords: [
      'rain', 'weather', 'forecast', 'temp', 'temperature', 'heat', 'monsoon', 'storm', 'dry',
      'ಮಳೆ', 'ಹವಾಮಾನ', 'ತಾಪಮಾನ', 'ಬಿಸಿಲು', 'ಮೋಡ',
      'बारिश', 'मौसम', 'वर्षा', 'तापमान', 'गर्मी', 'बरसात'
    ]
  },
  {
    intent: 'crop',
    targetSectionId: 'results',
    keywords: [
      'crop', 'crops', 'soil', 'suitable', 'recommend', 'grow', 'best crop', 'which crop',
      'ಬೆಳೆ', 'ಮಣ್ಣು', 'ಜಮೀನು', 'ಭೂಮಿ', 'ಸೂಕ್ತ', 'ಯಾವ ಬೆಳೆ',
      'फसल', 'मिट्टी', 'जमीन', 'ज़मीन', 'सही फसल', 'कौन सी फसल', 'अच्छी फसल'
    ]
  },
  {
    intent: 'harvest',
    targetSectionId: 'stage-before-harvest',
    keywords: [
      'harvest', 'reap', 'dry', 'maturity',
      'ಕಟಾವು', 'ಒಣಗಿಸು',
      'कटाई', 'कब काटें', 'सुखाना'
    ]
  },
  {
    intent: 'schemes',
    targetSectionId: 'stage-after-harvest',
    keywords: [
      'scheme', 'subsidy', 'insurance', 'pm kisan', 'pmfby', 'pm-kisan',
      'ಯೋಜನೆ', 'ಸಹಾಯಧನ', 'ವಿಮೆ',
      'योजना', 'सब्सिडी', 'बीमा', 'किसान सम्मान'
    ]
  }
];

/**
 * Matches spoken/typed farmer query text to one of the supported AgroGuide intents.
 */
export function matchVoiceIntent(rawText) {
  const clean = String(rawText || '').trim().toLowerCase();
  if (!clean) {
    return { intent: 'unknown', targetSectionId: null };
  }

  for (const rule of INTENT_RULES) {
    if (rule.keywords.some((kw) => clean.includes(kw))) {
      return { intent: rule.intent, targetSectionId: rule.targetSectionId };
    }
  }

  return { intent: 'unknown', targetSectionId: null };
}

/**
 * Retrieves an honest answer from real app state (never fabricates missing prices/weather).
 */
export function buildVoiceAssistantAnswer(intent, ctx) {
  const {
    t,
    recommendations,
    excludedRecommendations,
    weatherForecast,
    weatherMode,
    sowingAdvisory,
    marketDataByCrop,
    marketMode,
    district,
    formatINR,
    formatTemplate,
    lang
  } = ctx;

  if (!t) return { intent, text: '', targetSectionId: null };

  if (intent === 'crop') {
    if (!recommendations || recommendations.length === 0) {
      return {
        intent,
        targetSectionId: 'results',
        text: t.voice_ans_crop_none || t.results_empty
      };
    }
    const topNames = recommendations
      .slice(0, 3)
      .map((item) => {
        const ci = (t.crops && t.crops[item.crop.id]) || {};
        const nm = ci.name || (item.crop.names && item.crop.names[lang]) || item.crop.id;
        return `${nm} (${item.score}%)`;
      })
      .join(', ');
    const best = recommendations[0];
    const bestInfo = (t.crops && t.crops[best.crop.id]) || {};
    const bestName = bestInfo.name || best.crop.id;
    const text = formatTemplate(t.voice_ans_crop_tpl, {
      soil: (t.soils && t.soils[ctx.soil]) || ctx.soil,
      season: (t.seasons && t.seasons[ctx.season]) || ctx.season,
      crops: topNames,
      bestCrop: bestName,
      bestScore: best.score,
      tip: bestInfo.tip || '',
      excluded: (excludedRecommendations && excludedRecommendations.length) || 0
    });
    return { intent, targetSectionId: 'results', text };
  }

  if (intent === 'sow') {
    if (!weatherForecast || weatherMode === 'unavailable') {
      return {
        intent,
        targetSectionId: 'weather-advisor',
        text: t.voice_ans_weather_unavail
      };
    }
    const prefix = weatherMode === 'cached' ? `${t.source_chip_cached}. ` : '';
    const text =
      prefix +
      formatTemplate(t.voice_ans_sow_tpl, {
        loc: weatherForecast.locationLabel || district,
        advisory: sowingAdvisory.advisoryText,
        reason: sowingAdvisory.reasonText
      });
    return { intent, targetSectionId: 'weather-advisor', text };
  }

  if (intent === 'weather') {
    if (!weatherForecast || weatherMode === 'unavailable') {
      return {
        intent,
        targetSectionId: 'weather-advisor',
        text: t.voice_ans_weather_unavail
      };
    }
    const prefix = weatherMode === 'cached' ? `${t.source_chip_cached}. ` : '';
    const tempVal =
      weatherForecast.currentTemp !== null ? weatherForecast.currentTemp : weatherForecast.maxTemp7d;
    const text =
      prefix +
      formatTemplate(t.voice_ans_weather_tpl, {
        loc: weatherForecast.locationLabel || district,
        temp: tempVal,
        minT: weatherForecast.minTemp7d,
        maxT: weatherForecast.maxTemp7d,
        rain: weatherForecast.totalRain7d,
        prob: weatherForecast.maxRainProb !== null ? `${weatherForecast.maxRainProb}%` : '—'
      });
    return { intent, targetSectionId: 'weather-advisor', text };
  }

  if (intent === 'price') {
    const items = recommendations || [];
    for (const item of items) {
      const m = marketDataByCrop && marketDataByCrop[item.crop.id];
      const latest = m && m.dailyRecords && m.dailyRecords[0];
      if (latest && latest.modal_price && marketMode !== 'unavailable') {
        const ci = (t.crops && t.crops[item.crop.id]) || {};
        const cname = ci.name || item.crop.id;
        const msp =
          item.crop.mspINR && item.crop.mspINR.value
            ? `${formatINR(item.crop.mspINR.value)}/qtl`
            : t.msp_none_crop;
        return {
          intent,
          targetSectionId: 'mandi-dashboard',
          text: formatTemplate(t.voice_ans_price_live_tpl, {
            crop: cname,
            modal: formatINR(latest.modal_price),
            market: latest.market || latest.district || district,
            date: latest.reporting_date || '',
            msp
          })
        };
      }
    }

    // Honest unavailable market fallback + verified Govt MSP if present
    const firstItem = items[0];
    if (firstItem) {
      const ci = (t.crops && t.crops[firstItem.crop.id]) || {};
      const cname = ci.name || firstItem.crop.id;
      const msp =
        firstItem.crop.mspINR && firstItem.crop.mspINR.value
          ? `${formatINR(firstItem.crop.mspINR.value)}/qtl (${firstItem.crop.mspINR.year})`
          : t.msp_none_crop;
      return {
        intent,
        targetSectionId: 'mandi-dashboard',
        text: formatTemplate(t.voice_ans_price_unavail_tpl, {
          crop: cname,
          msp
        })
      };
    }

    return {
      intent,
      targetSectionId: 'mandi-dashboard',
      text: t.market_unavailable_notice
    };
  }

  if (intent === 'harvest') {
    return {
      intent,
      targetSectionId: 'stage-before-harvest',
      text: t.voice_ans_harvest_guide || ''
    };
  }

  if (intent === 'schemes') {
    return {
      intent,
      targetSectionId: 'stage-after-harvest',
      text: t.voice_ans_schemes_guide || ''
    };
  }

  return {
    intent: 'unknown',
    targetSectionId: null,
    text: t.voice_unknown_msg
  };
}
