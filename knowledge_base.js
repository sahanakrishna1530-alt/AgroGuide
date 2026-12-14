import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_KB_PATH = path.join(__dirname, 'data', 'farming_knowledge.json');

let cachedKnowledgeBase = null;

export function loadFarmingKnowledge(kbPath = DEFAULT_KB_PATH) {
  if (cachedKnowledgeBase && kbPath === DEFAULT_KB_PATH) {
    return cachedKnowledgeBase;
  }
  const raw = fs.readFileSync(kbPath, 'utf-8');
  const parsed = JSON.parse(raw);
  if (kbPath === DEFAULT_KB_PATH) {
    cachedKnowledgeBase = parsed;
  }
  return parsed;
}

const LIVE_WEATHER_PATTERNS = [
  /\b(today|tomorrow|this week|next week|7[- ]?day|current|live|tonight|now)\b.*\b(weather|rain|rainfall|temperature|forecast|humidity|wind|monsoon)\b/i,
  /\b(weather|rain|rainfall|temperature|forecast)\b.*\b(today|tomorrow|this week|next week|7[- ]?day|current|live|tonight|now)\b/i,
  /\b(will it rain|rain today|rain tomorrow|weather forecast|weather right now)\b/i,
  /(ಇಂದು|ನಾಳೆ|ಈ ವಾರ|ಮುಂದಿನ ವಾರ).*(ಮಳೆ|ಹವಾಮಾನ|ತಾಪಮಾನ)/,
  /(ಮಳೆ|ಹವಾಮಾನ|ತಾಪಮಾನ).*(ಇಂದು|ನಾಳೆ|ಈ ವಾರ|ಮುಂದಿನ ವಾರ)/,
  /(आज|कल|इस हफ्ते|अगले हफ्ते).*(बारिश|मौसम|तापमान)/,
  /(बारिश|मौसम|तापमान).*(आज|कल|इस हफ्ते|अगले हफ्ते)/
];

const LIVE_PRICE_PATTERNS = [
  /\b(today|today's|current|live|latest|yesterday|this week|now)\b.*\b(mandi|apmc|market price|modal price|price|rate)\b/i,
  /\b(mandi|apmc|market price|modal price|commodity price)\b.*\b(today|current|live|latest|yesterday|this week|now|price|rate)\b/i,
  /\b(what is the price|mandi rate|mandi price|mandi bhav|apmc price|today'?s rate)\b/i,
  /(ಇಂದಿನ|ಇಂದು|ಪ್ರಸ್ತುತ|ಈಗ).*(ಮಂಡಿ|ಮಾರುಕಟ್ಟೆ|ದರ|ಬೆಲೆ)/,
  /(ಮಂಡಿ|ಮಾರುಕಟ್ಟೆ).*(ದರ|ಬೆಲೆ).*(ಇಂದಿನ|ಇಂದು|ಈಗ)?/,
  /(आज का|आज के|ताज़ा|वर्तमान).*(मंडी|भाव|रेट|कीमत|दाम)/,
  /(मंडी).*(भाव|रेट|कीमत|दाम)/
];

const CHEMICAL_DOSAGE_PATTERNS = [
  /\b(how much|exact|dose|dosage|ml per liter|ml\/l|grams per liter|g\/l|spray mix|tank mix|ratio)\b.*\b(pesticide|insecticide|fungicide|herbicide|weedicide|spray|chemical|imidacloprid|chlorpyrifos|monocrotophos|carbendazim|mancozeb|glyphosate|roundup)\b/i,
  /\b(pesticide|insecticide|fungicide|herbicide|weedicide|chemical)\b.*\b(dose|dosage|ml per liter|ml\/l|grams per liter|g\/l|how much to spray|quantity)\b/i,
  /\b(which chemical|recommend chemical|brand name.*spray|pesticide to spray|dosage for)\b/i,
  /(ಎಷ್ಟು ಮಿ\.?ಲಿ|ಪ್ರಮಾಣ|ರಾಸಾಯನಿಕ|ಕೀಟನಾಶಕ|ಶಿಲೀಂಧ್ರನಾಶಕ).*(ಸಿಂಪಡಿಸ|ಔಷಧಿ|ಡೋಸ್)/,
  /(कितना मिली|कितनी मात्रा|रासायनिक|कीटनाशक|फफूँदनाशी|खरपतवारनाशी).*(छिड़काव|दवा|डोज़|मात्रा)/
];

export function detectSafetyBoundary(message) {
  const text = String(message || '').trim();
  if (!text) return null;

  if (CHEMICAL_DOSAGE_PATTERNS.some((re) => re.test(text))) {
    return 'chemical_dosage';
  }
  if (LIVE_PRICE_PATTERNS.some((re) => re.test(text))) {
    return 'live_mandi_price';
  }
  if (LIVE_WEATHER_PATTERNS.some((re) => re.test(text))) {
    return 'live_weather_forecast';
  }
  return null;
}

export function formatSafetyRefusal(boundaryType, lang = 'en') {
  const safeLang = ['en', 'kn', 'hi'].includes(lang) ? lang : 'en';
  if (boundaryType === 'chemical_dosage') {
    if (safeLang === 'kn') {
      return [
        '**ಸುರಕ್ಷತಾ ಸೂಚನೆ — ರಾಸಾಯನಿಕ ಪ್ರಮಾಣವನ್ನು ಅಂದಾಜಿನಿಂದ ನೀಡಲಾಗುವುದಿಲ್ಲ**',
        'AgroGuide ಆಫ್‌ಲೈನ್ ಜ್ಞಾನ ಕೋಶವು ಬೆಳೆ ಹಾನಿ ತಪ್ಪಿಸಲು ಯಾವುದೇ ಕೀಟನಾಶಕ ಅಥವಾ ರಾಸಾಯನಿಕ ಔಷಧಿಯ ನಿಖರ ಪ್ರಮಾಣವನ್ನು (ಡೋಸ್) ತಾನಾಗಿ ಶಿಫಾರಸು ಮಾಡುವುದಿಲ್ಲ.',
        '- ರೋಗ ಅಥವಾ ಕೀಟ ಪೀಡಿತ ಎಲೆ/ಗಿಡದ ಮಾದರಿ ಅಥವಾ ಸ್ಪಷ್ಟ ಫೋಟೋವನ್ನು ನಿಮ್ಮ ಸಮೀಪದ **ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK)** ಅಥವಾ **ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK)** ಕ್ಕೆ ಕೊಂಡೊಯ್ಯಿರಿ.',
        '- ಉಚಿತ ಸಲಹೆಗಾಗಿ **ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್: 1800-180-1551** ಗೆ ಕರೆ ಮಾಡಿ.'
      ].join('\n');
    }
    if (safeLang === 'hi') {
      return [
        '**सुरक्षा सूचना — रासायनिक दवा की मात्रा अनुमान से नहीं दी जाती**',
        'AgroGuide ऑफ़लाइन ज्ञान प्रणाली किसी भी रासायनिक कीटनाशक, फफूँदनाशी या खरपतवारनाशी की सटीक मात्रा (डोज़) अपने मन से नहीं बताती।',
        '- सही पहचान और सुरक्षित मात्रा के लिए प्रभावित पत्ती या पौधे का नमूना नजदीकी **कृषि केंद्र (RSK/KVK)** या कृषि अधिकारी को दिखाएं।',
        '- टोल-फ्री विशेषज्ञ मदद के लिए **किसान कॉल सेंटर: 1800-180-1551** पर कॉल करें।'
      ].join('\n');
    }
    return [
      '**Safety Notice — Chemical Pesticide Dosages Are Not Guessed**',
      'AgroGuide’s offline farming knowledge base does not prescribe specific chemical pesticide, fungicide, or herbicide dosages.',
      '- Please carry a fresh leaf/shoot sample or clear daylight photos to your nearest **Raitha Samparka Kendra (RSK)**, **KVK**, or **Agriculture Officer** for verified label recommendations.',
      '- You can also call the toll-free **Kisan Call Centre: 1800-180-1551** for local guidance.'
    ].join('\n');
  }

  if (boundaryType === 'live_mandi_price') {
    if (safeLang === 'kn') {
      return [
        '**ನೇರ ಮಂಡಿ ದರ ಲಭ್ಯತೆ ಸೂಚನೆ**',
        'ಆಫ್‌ಲೈನ್ ಜ್ಞಾನ ಕೋಶವು ಇಂದಿನ ನೇರ APMC ಮಂಡಿ ದರಗಳನ್ನು ಕಲ್ಪಿಸಿ ಹೇಳುವುದಿಲ್ಲ.',
        '- ಪರಿಶೀಲಿಸಿದ ದೈನಂದಿನ ಮಂಡಿ ದರಗಳು ಮತ್ತು ಸರ್ಕಾರಿ MSP ನೋಡಲು AgroGuide ನ **ಮಂಡಿ ದರ (Mandi Board)** ಪುಟವನ್ನು ತೆರೆಯಿರಿ.'
      ].join('\n');
    }
    if (safeLang === 'hi') {
      return [
        '**लाइव मंडी भाव सूचना**',
        'ऑफ़लाइन ज्ञान प्रणाली आज के लाइव मंडी भाव का अनुमान या कल्पना नहीं करती है।',
        '- सत्यापित दैनिक APMC मंडी दरें और सरकारी MSP देखने के लिए AgroGuide का **मंडी बोर्ड (Mandi Board)** पेज खोलें।'
      ].join('\n');
    }
    return [
      '**Live Mandi Price Notice**',
      'AgroGuide’s offline farming knowledge base does not invent or guess daily APMC market prices.',
      '- Please open the **Mandi Board** page in AgroGuide to check verified CEDA/AGMARKNET market records and official Government MSP.'
    ].join('\n');
  }

  // live_weather_forecast
  if (safeLang === 'kn') {
    return [
      '**ನೇರ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಸೂಚನೆ**',
      'ಆಫ್‌ಲೈನ್ ಜ್ಞಾನ ಕೋಶವು ಇಂದಿನ ಅಥವಾ ನಾಳೆಯ ನೇರ ಮಳೆ ಮತ್ತು ಹವಾಮಾನವನ್ನು ಅಂದಾಜಿನಿಂದ ಹೇಳುವುದಿಲ್ಲ.',
      '- ನಿಮ್ಮ ಗ್ರಾಮ ಮತ್ತು ಜಿಲ್ಲೆಯ ನೇರ 7-ದಿನದ ಮುನ್ಸೂಚನೆ ನೋಡಲು AgroGuide ನ **ಸ್ಥಳ ಮತ್ತು ಹವಾಮಾನ** ಪುಟವನ್ನು ತೆರೆಯಿರಿ.'
    ].join('\n');
  }
  if (safeLang === 'hi') {
    return [
      '**लाइव मौसम पूर्वानुमान सूचना**',
      'ऑफ़लाइन ज्ञान प्रणाली आज या कल की बारिश और मौसम का अनुमान बनाकर नहीं बताती है।',
      '- अपने गाँव और जिले का सटीक 7-दिन का पूर्वानुमान देखने के लिए AgroGuide का **स्थान व मौसम (Location & Weather)** पेज खोलें।'
    ].join('\n');
  }
  return [
    '**Live Weather Forecast Notice**',
    'AgroGuide’s offline farming knowledge base does not fabricate today’s or tomorrow’s weather forecast.',
    '- Please open the **Location & Weather** page in AgroGuide for live 7-day temperature, rainfall, and humidity observations for your area.'
  ].join('\n');
}

function normalizeQueryText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatKnowledgeEntry(topic, lang, context = {}) {
  const safeLang = ['en', 'kn', 'hi'].includes(lang) ? lang : 'en';
  const entry = topic[safeLang] || topic.en;
  const lines = [`**${entry.title}**`];

  const ctxBits = [];
  if (context.selectedCrop) ctxBits.push(String(context.selectedCrop));
  if (context.soil) ctxBits.push(String(context.soil));
  if (context.season) ctxBits.push(String(context.season));
  if (context.locationLabel) ctxBits.push(String(context.locationLabel));

  if (ctxBits.length > 0) {
    const ctxPrefix =
      safeLang === 'kn'
        ? `ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರ (${ctxBits.join(' · ')}) ಆಧಾರಿತ ಮಾರ್ಗದರ್ಶಿ:`
        : safeLang === 'hi'
        ? `आपके खेत के विवरण (${ctxBits.join(' · ')}) के आधार पर सलाह:`
        : `Guidance using your current farm context (${ctxBits.join(' · ')}):`;
    lines.push(ctxPrefix);
  }

  for (const bullet of entry.bullets || []) {
    lines.push(`- ${bullet}`);
  }

  if (entry.precaution) {
    const label =
      safeLang === 'kn' ? 'ಮುನ್ನೆಚ್ಚರಿಕೆ:' : safeLang === 'hi' ? 'सावधानी:' : 'Precaution:';
    lines.push('', `${label} ${entry.precaution}`);
  }

  const missingSoil = !String(context.soil || '').trim();
  const missingSeason = !String(context.season || '').trim();
  const missingCrop = !String(context.selectedCrop || context.activeCropName || '').trim();
  if (topic.asksForContext && (missingSoil || missingSeason || missingCrop)) {
    const promptLine =
      safeLang === 'kn'
        ? 'ನಿಖರ ಸಲಹೆಗಾಗಿ ನಿಮ್ಮ ಮಣ್ಣಿನ ಪ್ರಕಾರ, ಹಂಗಾಮು ಅಥವಾ ಬೆಳೆಯ ಹೆಸರನ್ನು ತಿಳಿಸಿ.'
        : safeLang === 'hi'
        ? 'अधिक सटीक सलाह के लिए कृपया अपनी मिट्टी का प्रकार, मौसम या फसल का नाम बताएं।'
        : 'For more tailored advice, share your soil type, season, district, or crop name.';
    lines.push('', promptLine);
  }

  return lines.join('\n');
}

export function detectQueryScriptLanguage(text, fallbackLang = 'en') {
  const sample = String(text || '');
  if (/[\u0C80-\u0CFF]/.test(sample)) return 'kn';
  if (/[\u0900-\u097F]/.test(sample)) return 'hi';
  return ['en', 'kn', 'hi'].includes(fallbackLang) ? fallbackLang : 'en';
}

export function searchFarmingKnowledge({ message, language = 'en', context = {}, kbPath } = {}) {
  const cleanMsg = String(message || '').trim();
  const safeLang = detectQueryScriptLanguage(cleanMsg, language);

  if (!cleanMsg) {
    return { matched: false, reason: 'empty_query' };
  }

  const boundary = detectSafetyBoundary(cleanMsg);
  if (boundary) {
    return {
      matched: true,
      isSafetyRefusal: true,
      topicId: `safety_${boundary}`,
      source: 'agroguide_knowledge_offline',
      sourceLabel: 'AgroGuide Farming Knowledge – Offline Answer',
      replyText: formatSafetyRefusal(boundary, safeLang)
    };
  }

  const kb = loadFarmingKnowledge(kbPath);
  const normalized = normalizeQueryText(cleanMsg);
  const queryTokens = new Set(normalized.split(' ').filter((w) => w.length >= 2));

  let bestTopic = null;
  let bestScore = 0;

  for (const topic of kb.topics || []) {
    let score = 0;
    const matchedKeywords = new Set();

    for (const rawKw of topic.keywords || []) {
      const kw = normalizeQueryText(rawKw);
      if (!kw) continue;
      const isSingleAsciiWord = /^[a-z0-9]+$/i.test(kw);
      const exactHit = isSingleAsciiWord ? queryTokens.has(kw) : normalized.includes(kw);
      if (exactHit) {
        const wordCount = kw.split(' ').length;
        score += wordCount >= 2 ? 5 : 3;
        matchedKeywords.add(kw);
      } else {
        const kwParts = kw.split(' ').filter((w) => w.length >= 3);
        let partialHits = 0;
        for (const part of kwParts) {
          if (queryTokens.has(part)) partialHits += 1;
        }
        if (kwParts.length >= 2 && partialHits >= 2) {
          score += partialHits === kwParts.length ? 4 : partialHits * 1.5;
        }
      }
    }

    const localized = topic[safeLang] || topic.en;
    const titleNorm = normalizeQueryText(localized?.title || '');
    for (const token of queryTokens) {
      if (token.length >= 4 && titleNorm.includes(token)) {
        score += 1;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestTopic = topic;
    }
  }

  if (!bestTopic || bestScore < 3) {
    return {
      matched: false,
      reason: 'no_topic_match'
    };
  }

  return {
    matched: true,
    isSafetyRefusal: false,
    topicId: bestTopic.id,
    category: bestTopic.category,
    score: bestScore,
    source: 'agroguide_knowledge_offline',
    sourceLabel: kb.sourceLabel || 'AgroGuide Farming Knowledge – Offline Answer',
    replyText: formatKnowledgeEntry(bestTopic, safeLang, context)
  };
}

export function formatOfflineUnavailableReply(language = 'en', message = '') {
  const safeLang = detectQueryScriptLanguage(message, language);
  if (safeLang === 'kn') {
    return 'ಪ್ರಸ್ತುತ ಆನ್‌ಲೈನ್ AI ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ, ಮತ್ತು ಈ ಪ್ರಶ್ನೆಗೆ AgroGuide ಆಫ್‌ಲೈನ್ ಕೃಷಿ ಜ್ಞಾನ ಕೋಶದಲ್ಲಿ ದೃಢೀಕೃತ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಮಣ್ಣು, ಭೂಮಿ ಸಿದ್ಧತೆ, ಬೀಜೋಪಚಾರ, ನೀರಾವರಿ, ಕೀಟ-ರೋಗ ಮುನ್ನೆಚ್ಚರಿಕೆ, ಕೊಯ್ಲು ಅಥವಾ ಸಂಗ್ರಹಣೆ ಕುರಿತು ಕೇಳಿ, ಅಥವಾ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ (1800-180-1551) ಸಂಪರ್ಕಿಸಿ.';
  }
  if (safeLang === 'hi') {
    return 'ऑनलाइन AI सेवा अभी उपलब्ध नहीं है, और इस प्रश्न के लिए AgroGuide ऑफ़लाइन कृषि ज्ञान कोष में सत्यापित जानकारी उपलब्ध नहीं है। कृपया मिट्टी, खेत तैयारी, बीज उपचार, सिंचाई, कीट-रोग रोकथाम, कटाई या भंडारण से जुड़े सवाल पूछें, या किसान कॉल सेंटर (1800-180-1551) पर संपर्क करें।';
  }
  return 'Online AI is unavailable right now, and AgroGuide’s offline farming knowledge base does not have a verified answer for this specific question. Ask about crop selection by soil, land prep, seed treatment, sowing, irrigation, crop rotation, pest/disease precautions, harvesting, storage, or soil testing — or call Kisan Call Centre (1800-180-1551).';
}
