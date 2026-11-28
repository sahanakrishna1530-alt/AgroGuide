/* ==========================================================================
   AgroGuide – Multi-Language Translations (translations.js)
   Loaded before script.js.
   To add another language later, simply add one new language object
   (e.g. 'ta', 'te', 'mr') following the exact same key structure.
   ========================================================================== */

'use strict';

window.TRANSLATIONS = {
  /* ========================================================================
     ENGLISH (Default)
     ======================================================================== */
  en: {
    meta: {
      code: 'en',
      nativeName: 'English',
      speechLang: 'en-IN',
      pageTitle: 'AgroGuide – Smart Crop Recommendation System'
    },

    /* Loading & Fallback Messages */
    loading_subtext: 'Preparing your 3D farm landscape...',
    results_empty: 'No matching crops found. Please adjust your field details and try again.',
    voice_unavailable: 'Voice narration is unavailable on this browser.',

    /* Navigation Bar */
    brand_name: 'AgroGuide',
    nav_home: 'Home',
    nav_finder: 'Find My Crop',
    nav_how: 'How It Works',
    nav_crops: 'Crops',
    nav_cta: 'Get Started',
    nav_toggle_aria: 'Toggle navigation menu',
    lang_select_aria: 'Select language',

    /* Hero Section */
    hero_headline: 'Grow the Right Crop for Your Land',
    hero_subtitle:
      'Enter your soil, season, rainfall, and water supply to discover the best-matching crops in seconds.',
    hero_btn_find: 'Find My Crop',
    hero_btn_learn: 'Learn More',
    pill_trusted: 'Trusted by farmers',
    pill_scroll: 'Scroll now ↓',

    /* Find My Crop Form */
    finder_badge: 'Smart Crop Finder',
    finder_heading: 'Tell Us About Your Field',
    finder_desc:
      'Adjust the parameters below to see the top crop matches and preview them growing in the 3D field.',
    label_soil: 'Soil Type',
    hint_soil: 'Choose the dominant soil texture in your plot.',
    label_season: 'Cropping Season',
    label_rainfall: 'Annual Rainfall',
    unit_mm: 'mm',
    label_water: 'Water Availability',
    hint_water: 'Includes irrigation canals, borewells, and pond supply.',
    btn_recommend: 'Recommend Crops',

    /* Soil Type Options (keyed by stable internal soil IDs) */
    soils: {
      alluvial: 'Alluvial',
      black: 'Black',
      red: 'Red',
      laterite: 'Laterite',
      sandy: 'Sandy',
      clay_loam: 'Clay loam'
    },

    /* Season Names & Hints with Months (keyed by stable internal season IDs) */
    seasons: {
      kharif: 'Kharif (Jun–Oct)',
      rabi: 'Rabi (Nov–Mar)',
      zaid: 'Zaid (Mar–Jun)'
    },
    season_hints: {
      kharif: 'Kharif (Monsoon): Jun – Oct • Rain-fed & monsoon season',
      rabi: 'Rabi (Winter): Nov – Mar • Cool post-monsoon season',
      zaid: 'Zaid (Summer): Mar – Jun • Warm irrigated summer season'
    },

    /* Water Availability Levels (keyed by 1, 2, 3) */
    water_levels: {
      1: 'Low',
      2: 'Medium',
      3: 'High'
    },

    /* Results Section */
    results_badge: 'Top Recommendations',
    results_heading: 'Best Crops for Your Conditions',
    results_summary_default:
      'Click any recommended crop card below to grow it row by row in the 3D field.',
    results_summary_tpl:
      'Showing top 3 matches for {soil} soil, {season}, {rainfall} {unit} rainfall, and {water} water supply. Click a card to grow it in 3D.',
    rank_best: '★ #1 Best Match',
    rank_other: '#{rank} Match',
    status_growing: 'Growing in 3D ●',
    status_preview: 'Preview in 3D',
    label_suitability: 'Suitability Score',
    match_suffix: '{score}% match',
    label_duration: 'Growing Duration:',
    label_tip: 'Cultivation Tip:',
    hint_growing_now: 'Currently growing in the foreground field',
    hint_click_grow: 'Click to grow this crop in 3D →',
    btn_listen: 'Listen',
    btn_listening: 'Speaking...',
    speech_template: '{crop}. {score} percent match. Cultivation tip: {tip}',

    /* Reason Sentence Builder Parts */
    reason_soil_exact: 'thrives in {soil} soil',
    reason_soil_other: 'prefers {soils} soil',
    reason_season_exact: 'suits the {season} season',
    reason_season_other: 'typically grown in {seasons}',
    reason_rain_ideal: '{rainfall} {unit} rainfall is within its ideal range ({min}–{max} {unit})',
    reason_rain_low: 'ideal rainfall is {min}–{max} {unit} (higher than {rainfall} {unit})',
    reason_rain_high: 'ideal rainfall is {min}–{max} {unit} (lower than {rainfall} {unit})',
    reason_water_exact: 'matches {water} water supply',
    reason_or: ' or ',
    reason_slash: ' / ',
    reason_comma: ', ',
    reason_period: '.',

    /* How It Works Section */
    how_badge: 'How It Works',
    how_heading: 'Three Simple Steps to Better Yields',
    how_desc:
      'Transparent, weighted scoring evaluates every crop out of 100 points for your land.',
    step1_title: 'Enter Field Details',
    step1_text:
      'Select your soil type, target cropping season, expected annual rainfall, and available irrigation water.',
    step2_title: '100-Point Crop Scoring',
    step2_text:
      'AgroGuide scores each crop using Soil (30 pts), Season (30 pts), Rainfall fit (25 pts), and Water need (15 pts).',
    step3_title: 'Compare & Preview in 3D',
    step3_text:
      'Inspect the top 3 matches with growing durations and field tips, and preview each crop growing in 3D.',

    /* Crops We Cover Section */
    crops_badge: 'Crop Database',
    crops_heading: 'Crops We Cover',
    crops_desc: 'Select any crop chip to preview it growing in the 3D field.',

    /* Footer */
    footer_tagline: 'Smart Crop Recommendation System',
    footer_note:
      'Project 7: Basic Crop Recommendation System. Suggestions are a starting point; check with your local agriculture office before sowing.',

    /* Crop Names & Agronomic Metadata (keyed by stable crop ID) */
    crops: {
      rice: {
        name: 'Rice',
        duration: '110–140 days',
        tip: 'Maintain 2–5 cm standing water during active tillering and drain the field 10 days before harvest.'
      },
      wheat: {
        name: 'Wheat',
        duration: '115–135 days',
        tip: 'Give the first irrigation at the Crown Root Initiation (CRI) stage around 21 days after sowing.'
      },
      maize: {
        name: 'Maize',
        duration: '90–110 days',
        tip: 'Sow on raised ridges to prevent waterlogging and ensure moisture during tasseling and silking.'
      },
      cotton: {
        name: 'Cotton',
        duration: '150–180 days',
        tip: 'Use deep ploughing before monsoon onset and avoid excess nitrogen so plants focus on boll formation.'
      },
      sugarcane: {
        name: 'Sugarcane',
        duration: '300–360 days',
        tip: 'Plant healthy three-budded setts in deep furrows and earth up the rows at 4 months for stalk support.'
      },
      groundnut: {
        name: 'Groundnut',
        duration: '100–120 days',
        tip: 'Apply gypsum at the flowering stage to support strong peg penetration and well-filled pods.'
      },
      ragi: {
        name: 'Ragi',
        duration: '100–120 days',
        tip: 'Transplant 21-day-old seedlings at uniform spacing to boost tillering even in dryland red soils.'
      },
      chickpea: {
        name: 'Chickpea',
        duration: '95–115 days',
        tip: 'Nip the apical buds 35–40 days after sowing to encourage lateral branches and more pods.'
      },
      soybean: {
        name: 'Soybean',
        duration: '90–105 days',
        tip: 'Treat seeds with Rhizobium culture before sowing to naturally improve nitrogen fixation in the soil.'
      },
      watermelon: {
        name: 'Watermelon',
        duration: '75–90 days',
        tip: 'Use straw mulch under developing fruits to keep moisture steady and prevent soil rot.'
      }
    }
  },

  /* ========================================================================
     KANNADA (ಕನ್ನಡ)
     ======================================================================== */
  kn: {
    meta: {
      code: 'kn',
      nativeName: 'ಕನ್ನಡ',
      speechLang: 'kn-IN',
      pageTitle: 'AgroGuide – ಸ್ಮಾರ್ಟ್ ಬೆಳೆ ಶಿಫಾರಸು ವ್ಯವಸ್ಥೆ'
    },

    loading_subtext: 'ನಿಮ್ಮ 3D ಕೃಷಿ ಭೂದೃಶ್ಯವನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ...',
    results_empty: 'ಸೂಕ್ತ ಬೆಳೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಭೂಮಿಯ ವಿವರಗಳನ್ನು ಬದಲಾಯಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    voice_unavailable: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.',

    brand_name: 'AgroGuide',
    nav_home: 'ಮುಖಪುಟ',
    nav_finder: 'ಬೆಳೆ ಹುಡುಕಿ',
    nav_how: 'ಕಾರ್ಯವಿಧಾನ',
    nav_crops: 'ಬೆಳೆಗಳು',
    nav_cta: 'ಪ್ರಾರಂಭಿಸಿ',
    nav_toggle_aria: 'ನ್ಯಾವಿಗೇಷನ್ ಮೆನು ತೆರೆಯಿರಿ',
    lang_select_aria: 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',

    hero_headline: 'ನಿಮ್ಮ ಭೂಮಿಗೆ ಸೂಕ್ತವಾದ ಬೆಳೆಯನ್ನು ಬೆಳೆಯಿರಿ',
    hero_subtitle:
      'ನಿಮ್ಮ ಮಣ್ಣು, ಹಂಗಾಮು, ಮಳೆ ಮತ್ತು ನೀರಿನ ಲಭ್ಯತೆಯನ್ನು ನಮೂದಿಸಿ ಕೆಲವೇ ಕ್ಷಣಗಳಲ್ಲಿ ಉತ್ತಮ ಬೆಳೆಗಳನ್ನು ತಿಳಿಯಿರಿ.',
    hero_btn_find: 'ನನ್ನ ಬೆಳೆ ಹುಡುಕಿ',
    hero_btn_learn: 'ಹೆಚ್ಚು ತಿಳಿಯಿರಿ',
    pill_trusted: 'ರೈತರ ವಿಶ್ವಾಸಾರ್ಹ',
    pill_scroll: 'ಕೆಳಗೆ ಸ್ಕ್ರಾಲ್ ಮಾಡಿ ↓',

    finder_badge: 'ಸ್ಮಾರ್ಟ್ ಬೆಳೆ ಹುಡುಕುವ ಸಾಧನ',
    finder_heading: 'ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರಗಳನ್ನು ನೀಡಿ',
    finder_desc:
      'ಕೆಳಗಿನ ಮಾಹಿತಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ ಮತ್ತು ನಿಮ್ಮ ಭೂಮಿಗೆ ಹೊಂದಿಕೆಯಾಗುವ ಬೆಳೆಗಳನ್ನು 3D ಕ್ಷೇತ್ರದಲ್ಲಿ ನೋಡಿ.',
    label_soil: 'ಮಣ್ಣಿನ ಪ್ರಕಾರ',
    hint_soil: 'ನಿಮ್ಮ ಜಮೀನಿನಲ್ಲಿರುವ ಪ್ರಮುಖ ಮಣ್ಣಿನ ವಿಧವನ್ನು ಆರಿಸಿ.',
    label_season: 'ಬೆಳೆ ಹಂಗಾಮು',
    label_rainfall: 'ವಾರ್ಷಿಕ ಮಳೆ',
    unit_mm: 'ಮಿ.ಮೀ.',
    label_water: 'ನೀರಿನ ಲಭ್ಯತೆ',
    hint_water: 'ಕಾಲುವೆ, ಬೋರ್‌ವೆಲ್ ಮತ್ತು ಕೆರೆ ನೀರಾವರಿ ಸೌಲಭ್ಯವನ್ನು ಒಳಗೊಂಡಿದೆ.',
    btn_recommend: 'ಬೆಳೆಗಳನ್ನು ಶಿಫಾರಸು ಮಾಡಿ',

    soils: {
      alluvial: 'ಮೆಕ್ಕಲು ಮಣ್ಣು',
      black: 'ಕಪ್ಪು ಮಣ್ಣು',
      red: 'ಕೆಂಪು ಮಣ್ಣು',
      laterite: 'ಲ್ಯಾಟರೈಟ್ (ಜಂಬಿಟ್ಟಿಗೆ) ಮಣ್ಣು',
      sandy: 'ಮರಳು ಮಣ್ಣು',
      clay_loam: 'ಜೇಡಿ ಮಿಶ್ರಿತ ಗೋಡು ಮಣ್ಣು'
    },

    seasons: {
      kharif: 'ಮುಂಗಾರು (ಜೂನ್–ಅಕ್ಟೋ)',
      rabi: 'ಹಿಂಗಾರು (ನವೆಂ–ಮಾರ್ಚ್)',
      zaid: 'ಬೇಸಿಗೆ / ಜೈದ್ (ಮಾರ್ಚ್–ಜೂನ್)'
    },
    season_hints: {
      kharif: 'ಮುಂಗಾರು (ಖರೀಫ್): ಜೂನ್ – ಅಕ್ಟೋಬರ್ • ಮಳೆಗಾಲದ ಬೆಳೆ ಹಂಗಾಮು',
      rabi: 'ಹಿಂಗಾರು (ರಬಿ): ನವೆಂಬರ್ – ಮಾರ್ಚ್ • ಚಳಿಗಾಲದ ಬೆಳೆ ಹಂಗಾಮು',
      zaid: 'ಬೇಸಿಗೆ (ಜೈದ್): ಮಾರ್ಚ್ – ಜೂನ್ • ನೀರಾವರಿ ಬೇಸಿಗೆ ಬೆಳೆಗಳು'
    },

    water_levels: {
      1: 'ಕಡಿಮೆ',
      2: 'ಮಧ್ಯಮ',
      3: 'ಹೆಚ್ಚು'
    },

    results_badge: 'ಅತ್ಯುತ್ತಮ ಶಿಫಾರಸುಗಳು',
    results_heading: 'ನಿಮ್ಮ ಪರಿಸ್ಥಿತಿಗೆ ಸೂಕ್ತವಾದ ಅಗ್ರ 3 ಬೆಳೆಗಳು',
    results_summary_default:
      '3D ಕ್ಷೇತ್ರದಲ್ಲಿ ಸಾಲಾಗಿ ಬೆಳೆಯುವುದನ್ನು ನೋಡಲು ಕೆಳಗಿನ ಯಾವುದೇ ಬೆಳೆ ಕಾರ್ಡ್ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.',
    results_summary_tpl:
      '{soil}, {season}, {rainfall} {unit} ಮಳೆ ಮತ್ತು {water} ನೀರಿನ ಲಭ್ಯತೆಗೆ ಅಗ್ರ 3 ಬೆಳೆಗಳು. 3D ನಲ್ಲಿ ನೋಡಲು ಕಾರ್ಡ್ ಕ್ಲಿಕ್ ಮಾಡಿ.',
    rank_best: '★ #1 ಅತ್ಯುತ್ತಮ ಹೊಂದಾಣಿಕೆ',
    rank_other: '#{rank} ನೇ ಆಯ್ಕೆ',
    status_growing: '3D ನಲ್ಲಿ ಬೆಳೆಯುತ್ತಿದೆ ●',
    status_preview: '3D ನಲ್ಲಿ ನೋಡಿ',
    label_suitability: 'ಹೊಂದಾಣಿಕೆ ಅಂಕ',
    match_suffix: '{score}% ಹೊಂದಾಣಿಕೆ',
    label_duration: 'ಬೆಳೆ ಅವಧಿ:',
    label_tip: 'ಬೇಸಾಯ ಸಲಹೆ:',
    hint_growing_now: 'ಪ್ರಸ್ತುತ ಮುಂಭಾಗದ ಜಮೀನಿನಲ್ಲಿ ಬೆಳೆಯುತ್ತಿದೆ',
    hint_click_grow: 'ಈ ಬೆಳೆಯನ್ನು 3D ನಲ್ಲಿ ಬೆಳೆಸಲು ಕ್ಲಿಕ್ ಮಾಡಿ →',
    btn_listen: 'ಕೇಳಿ',
    btn_listening: 'ಓದುತ್ತಿದೆ...',
    speech_template: '{crop}. ಶೇಕಡಾ {score} ಹೊಂದಾಣಿಕೆ. ಬೇಸಾಯ ಸಲಹೆ: {tip}',

    reason_soil_exact: '{soil}ನಲ್ಲಿ ಉತ್ತಮವಾಗಿ ಬೆಳೆಯುತ್ತದೆ',
    reason_soil_other: '{soils} ಮಣ್ಣಿಗೆ ಹೆಚ್ಚು ಸೂಕ್ತವಾಗಿದೆ',
    reason_season_exact: '{season} ಹಂಗಾಮಿಗೆ ಸೂಕ್ತವಾಗಿದೆ',
    reason_season_other: 'ಸಾಮಾನ್ಯವಾಗಿ {seasons} ಹಂಗಾಮಿನಲ್ಲಿ ಬೆಳೆಯಲಾಗುತ್ತದೆ',
    reason_rain_ideal: '{rainfall} {unit} ಮಳೆಯು ಇದರ ಸೂಕ್ತ ಮಿತಿಯಲ್ಲಿದೆ ({min}–{max} {unit})',
    reason_rain_low: 'ಸೂಕ್ತ ಮಳೆ ಪ್ರಮಾಣ {min}–{max} {unit} ({rainfall} {unit} ಗಿಂತ ಹೆಚ್ಚು)',
    reason_rain_high: 'ಸೂಕ್ತ ಮಳೆ ಪ್ರಮಾಣ {min}–{max} {unit} ({rainfall} {unit} ಗಿಂತ ಕಡಿಮೆ)',
    reason_water_exact: '{water} ನೀರಿನ ಪೂರೈಕೆಗೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ',
    reason_or: ' ಅಥವಾ ',
    reason_slash: ' / ',
    reason_comma: ', ',
    reason_period: '.',

    how_badge: 'ಕಾರ್ಯವಿಧಾನ',
    how_heading: 'ಉತ್ತಮ ಇಳುವರಿಗೆ ಮೂರು ಸರಳ ಹಂತಗಳು',
    how_desc:
      'ನಿಮ್ಮ ಭೂಮಿಗೆ ಅನುಗುಣವಾಗಿ ಪ್ರತಿ ಬೆಳೆಯನ್ನು 100 ಅಂಕಗಳಲ್ಲಿ ಪಾರದರ್ಶಕವಾಗಿ ಮೌಲ್ಯಮಾಪನ ಮಾಡಲಾಗುತ್ತದೆ.',
    step1_title: 'ಜಮೀನಿನ ವಿವರ ನಮೂದಿಸಿ',
    step1_text:
      'ನಿಮ್ಮ ಮಣ್ಣಿನ ಪ್ರಕಾರ, ಬೆಳೆ ಹಂಗಾಮು, ವಾರ್ಷಿಕ ಮಳೆ ಮತ್ತು ನೀರಾವರಿ ಲಭ್ಯತೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    step2_title: '100-ಅಂಕಗಳ ಬೆಳೆ ಮೌಲ್ಯಮಾಪನ',
    step2_text:
      'AgroGuide ಮಣ್ಣು (30), ಹಂಗಾಮು (30), ಮಳೆ (25) ಮತ್ತು ನೀರಿನ ಅಗತ್ಯ (15) ಆಧರಿಸಿ ಅಂಕಗಳನ್ನು ನೀಡುತ್ತದೆ.',
    step3_title: 'ಹೋಲಿಸಿ ಮತ್ತು 3D ನಲ್ಲಿ ನೋಡಿ',
    step3_text:
      'ಬೆಳೆ ಅವಧಿ ಮತ್ತು ಕೃಷಿ ಸಲಹೆಗಳೊಂದಿಗೆ ಅಗ್ರ 3 ಬೆಳೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು 3D ನಲ್ಲಿ ನೋಡಿ.',

    crops_badge: 'ಬೆಳೆಗಳ ಪಟ್ಟಿ',
    crops_heading: 'ನಾವು ಒಳಗೊಂಡಿರುವ ಬೆಳೆಗಳು',
    crops_desc: '3D ಜಮೀನಿನಲ್ಲಿ ನೋಡಲು ಯಾವುದೇ ಬೆಳೆಯ ಹೆಸರಿನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.',

    footer_tagline: 'ಸ್ಮಾರ್ಟ್ ಬೆಳೆ ಶಿಫಾರಸು ವ್ಯವಸ್ಥೆ',
    footer_note:
      'Project 7: Basic Crop Recommendation System. ಈ ಸಲಹೆಗಳು ಪ್ರಾಥಮಿಕ ಮಾರ್ಗದರ್ಶನಕ್ಕಾಗಿ ಮಾತ್ರ; ಬಿತ್ತನೆ ಮಾಡುವ ಮೊದಲು ನಿಮ್ಮ ಸ್ಥಳೀಯ ಕೃಷಿ ಇಲಾಖೆ / ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರವನ್ನು ಸಂಪರ್ಕಿಸಿ.',

    crops: {
      rice: {
        name: 'ಭತ್ತ',
        duration: '110–140 ದಿನಗಳು',
        tip: 'ಸಸಿ ಮರಿ ಹಾಕುವ ಹಂತದಲ್ಲಿ 2–5 ಸೆಂ.ಮೀ. ನೀರು ನಿಲ್ಲಿಸಿ ಮತ್ತು ಕಟಾವಿಗೆ 10 ದಿನಗಳ ಮೊದಲು ನೀರನ್ನು ಬಸಿದು ಬಿಡಿ.'
      },
      wheat: {
        name: 'ಗೋಧಿ',
        duration: '115–135 ದಿನಗಳು',
        tip: 'ಬಿತ್ತನೆ ಮಾಡಿದ ಸುಮಾರು 21 ದಿನಗಳ ನಂತರ ಬೇರು ಕವಲೊಡೆಯುವ ಹಂತದಲ್ಲಿ (CRI) ಮೊದಲ ನೀರಾವರಿ ನೀಡಿ.'
      },
      maize: {
        name: 'ಮೆಕ್ಕೆಜೋಳ',
        duration: '90–110 ದಿನಗಳು',
        tip: 'ನೀರು ನಿಲ್ಲದಂತೆ ತಡೆಯಲು ಏರುಮಡಿಗಳಲ್ಲಿ ಬಿತ್ತನೆ ಮಾಡಿ ಮತ್ತು ಹೂ ಬಿಡುವ ಹಂತದಲ್ಲಿ ತೇವಾಂಶ ಕಾಪಾಡಿ.'
      },
      cotton: {
        name: 'ಹತ್ತಿ',
        duration: '150–180 ದಿನಗಳು',
        tip: 'ಮುಂಗಾರು ಪ್ರಾರಂಭಕ್ಕೂ ಮುನ್ನ ಆಳವಾಗಿ ಉಳುಮೆ ಮಾಡಿ ಮತ್ತು ಕಾಯಿ ಕಟ್ಟಲು ಹೆಚ್ಚುವರಿ ಸಾರಜನಕ ಗೊಬ್ಬರವನ್ನು ತಪ್ಪಿಸಿ.'
      },
      sugarcane: {
        name: 'ಕಬ್ಬು',
        duration: '300–360 ದಿನಗಳು',
        tip: 'ಆಳವಾದ ಸಾಲುಗಳಲ್ಲಿ ಆರೋಗ್ಯಕರ ಮೂರು ಕಣ್ಣಿನ ಕಬ್ಬಿನ ತುಂಡುಗಳನ್ನು ನೆಡಿ ಮತ್ತು 4 ತಿಂಗಳಿಗೆ ಮಣ್ಣು ಏರಿಸಿ.'
      },
      groundnut: {
        name: 'ಶೇಂಗಾ (ನೆಲಗಡಲೆ)',
        duration: '100–120 ದಿನಗಳು',
        tip: 'ಕಾಯಿಗಳು ಚೆನ್ನಾಗಿ ತುಂಬಲು ಹೂ ಬಿಡುವ ಹಂತದಲ್ಲಿ ಜಿಪ್ಸಂ ಗೊಬ್ಬರವನ್ನು ಮಣ್ಣಿಗೆ ಹಾಕಿ.'
      },
      ragi: {
        name: 'ರಾಗಿ',
        duration: '100–120 ದಿನಗಳು',
        tip: 'ಮಳೆಯಾಶ್ರಿತ ಕೆಂಪು ಮಣ್ಣಿನಲ್ಲೂ ಹೆಚ್ಚು ತೆನೆ ಬರಲು 21 ದಿನದ ಸಸಿಗಳನ್ನು ಸಮಾನ ಅಂತರದಲ್ಲಿ ನಾಟಿ ಮಾಡಿ.'
      },
      chickpea: {
        name: 'ಕಡಲೆ',
        duration: '95–115 ದಿನಗಳು',
        tip: 'ಹೆಚ್ಚು ಕೊಂಬೆಗಳು ಮತ್ತು ಕಾಯಿಗಳನ್ನು ಪಡೆಯಲು ಬಿತ್ತನೆಯ 35–40 ದಿನಗಳ ನಂತರ ತುದಿ ಕುಡಿಗಳನ್ನು ಚಿವುಟಿ.'
      },
      soybean: {
        name: 'ಸೋಯಾಬೀನ್',
        duration: '90–105 ದಿನಗಳು',
        tip: 'ಮಣ್ಣಿನಲ್ಲಿ ಸಾರಜನಕ ಸ್ಥಿರೀಕರಣವನ್ನು ಹೆಚ್ಚಿಸಲು ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಬೀಜಗಳಿಗೆ ರೈಜೋಬಿಯಂ ಜೀವಾಣು ಲೇಪನ ಮಾಡಿ.'
      },
      watermelon: {
        name: 'ಕಲ್ಲಂಗಡಿ',
        duration: '75–90 ದಿನಗಳು',
        tip: 'ತೇವಾಂಶ ಉಳಿಸಲು ಮತ್ತು ಕಾಯಿ ಕೊಳೆಯುವುದನ್ನು ತಡೆಯಲು ಬೆಳೆಯುತ್ತಿರುವ ಕಾಯಿಗಳ ಕೆಳಗೆ ಒಣ ಹುಲ್ಲಿನ ಹೊದಿಕೆ ಹಾಕಿ.'
      }
    }
  },

  /* ========================================================================
     HINDI (हिन्दी)
     ======================================================================== */
  hi: {
    meta: {
      code: 'hi',
      nativeName: 'हिन्दी',
      speechLang: 'hi-IN',
      pageTitle: 'AgroGuide – स्मार्ट फसल सुझाव प्रणाली'
    },

    loading_subtext: 'आपका 3D कृषि परिदृश्य तैयार किया जा रहा है...',
    results_empty: 'कोई उपयुक्त फसल नहीं मिली। कृपया अपने खेत का विवरण बदलकर फिर से प्रयास करें।',
    voice_unavailable: 'इस ब्राउज़र में हिन्दी आवाज़ उपलब्ध नहीं है।',

    brand_name: 'AgroGuide',
    nav_home: 'होम',
    nav_finder: 'फसल चुनें',
    nav_how: 'कैसे काम करता है',
    nav_crops: 'फसलें',
    nav_cta: 'शुरू करें',
    nav_toggle_aria: 'नेविगेशन मेनू खोलें',
    lang_select_aria: 'भाषा चुनें',

    hero_headline: 'अपनी ज़मीन के लिए सही फसल उगाएँ',
    hero_subtitle:
      'अपनी मिट्टी, मौसम, बारिश और पानी की उपलब्धता दर्ज करें और कुछ सेकंड में सबसे उपयुक्त फसलें जानें।',
    hero_btn_find: 'मेरी फसल चुनें',
    hero_btn_learn: 'और जानें',
    pill_trusted: 'किसानों का भरोसा',
    pill_scroll: 'नीचे स्क्रॉल करें ↓',

    finder_badge: 'स्मार्ट फसल खोजक',
    finder_heading: 'अपने खेत के बारे में बताएं',
    finder_desc:
      'नीचे दिए गए विकल्प चुनें और 3D खेत में अपनी ज़मीन के लिए सबसे अच्छी फसलें देखें।',
    label_soil: 'मिट्टी का प्रकार',
    hint_soil: 'अपने खेत की मुख्य मिट्टी चुनें।',
    label_season: 'बुवाई का मौसम',
    label_rainfall: 'वार्षिक वर्षा',
    unit_mm: 'मि.मी.',
    label_water: 'पानी की उपलब्धता',
    hint_water: 'इसमें नहर, बोरवेल और तालाब से सिंचाई शामिल है।',
    btn_recommend: 'फसलें सुझाएं',

    soils: {
      alluvial: 'जलोढ़ मिट्टी',
      black: 'काली मिट्टी',
      red: 'लाल मिट्टी',
      laterite: 'लैटेराइट मिट्टी',
      sandy: 'बलुई मिट्टी',
      clay_loam: 'चिकनी दोमट मिट्टी'
    },

    seasons: {
      kharif: 'खरीफ (जून–अक्टू)',
      rabi: 'रबी (नवं–मार्च)',
      zaid: 'जायद (मार्च–जून)'
    },
    season_hints: {
      kharif: 'खरीफ (मानसून): जून – अक्टूबर • बारिश पर आधारित मौसम',
      rabi: 'रबी (सर्दी): नवंबर – मार्च • ठंडा व साफ़ फसल मौसम',
      zaid: 'जायद (गर्मी): मार्च – जून • सिंचित गर्मियों की फसलें'
    },

    water_levels: {
      1: 'कम',
      2: 'मध्यम',
      3: 'अधिक'
    },

    results_badge: 'शीर्ष सुझाव',
    results_heading: 'आपकी स्थिति के लिए सबसे अच्छी 3 फसलें',
    results_summary_default:
      '3D खेत में पंक्तियों में उगते देखने के लिए नीचे किसी भी फसल कार्ड पर क्लिक करें।',
    results_summary_tpl:
      '{soil}, {season}, {rainfall} {unit} वर्षा और {water} पानी के लिए शीर्ष 3 फसलें। 3D में देखने के लिए कार्ड पर क्लिक करें।',
    rank_best: '★ #1 सर्वश्रेष्ठ विकल्प',
    rank_other: '#{rank} विकल्प',
    status_growing: '3D में उग रही है ●',
    status_preview: '3D में देखें',
    label_suitability: 'उपयुक्तता स्कोर',
    match_suffix: '{score}% मेल',
    label_duration: 'फसल अवधि:',
    label_tip: 'खेती की सलाह:',
    hint_growing_now: 'अभी सामने के खेत में उग रही है',
    hint_click_grow: 'इसे 3D में उगाने के लिए क्लिक करें →',
    btn_listen: 'सुनें',
    btn_listening: 'बोल रहा है...',
    speech_template: '{crop}। {score} प्रतिशत मेल। खेती की सलाह: {tip}',

    reason_soil_exact: '{soil} में अच्छी तरह उगती है',
    reason_soil_other: '{soils} के लिए अधिक उपयुक्त है',
    reason_season_exact: '{season} के मौसम के अनुकूल है',
    reason_season_other: 'आमतौर पर {seasons} में उगाई जाती है',
    reason_rain_ideal: '{rainfall} {unit} बारिश इसकी आदर्श सीमा ({min}–{max} {unit}) में है',
    reason_rain_low: 'आदर्श वर्षा {min}–{max} {unit} है ({rainfall} {unit} से अधिक)',
    reason_rain_high: 'आदर्श वर्षा {min}–{max} {unit} है ({rainfall} {unit} से कम)',
    reason_water_exact: '{water} पानी की उपलब्धता से मेल खाती है',
    reason_or: ' या ',
    reason_slash: ' / ',
    reason_comma: ', ',
    reason_period: '।',

    how_badge: 'कैसे काम करता है',
    how_heading: 'बेहतर पैदावार के तीन आसान कदम',
    how_desc:
      'आपकी ज़मीन के आधार पर हर फसल का 100 अंकों में पारदर्शी मूल्यांकन किया जाता है।',
    step1_title: 'खेत का विवरण भरें',
    step1_text:
      'अपनी मिट्टी का प्रकार, बुवाई का मौसम, वार्षिक वर्षा और सिंचाई के पानी की उपलब्धता चुनें।',
    step2_title: '100-अंक फसल मूल्यांकन',
    step2_text:
      'AgroGuide हर फसल को मिट्टी (30), मौसम (30), बारिश (25) और पानी की ज़रूरत (15) के आधार पर अंक देता है।',
    step3_title: 'तुलना करें और 3D में देखें',
    step3_text:
      'फसल अवधि और खेती के सुझावों के साथ शीर्ष 3 विकल्प देखें और 3D खेत में उनका बढ़ना देखें।',

    crops_badge: 'फसल सूची',
    crops_heading: 'शामिल की गई फसलें',
    crops_desc: '3D खेत में देखने के लिए किसी भी फसल पर क्लिक करें।',

    footer_tagline: 'स्मार्ट फसल सुझाव प्रणाली',
    footer_note:
      'Project 7: Basic Crop Recommendation System. ये सुझाव प्रारंभिक जानकारी के लिए हैं; बुवाई से पहले अपने नज़दीकी कृषि विज्ञान केंद्र या कृषि कार्यालय से सलाह अवश्य लें।',

    crops: {
      rice: {
        name: 'धान (चावल)',
        duration: '110–140 दिन',
        tip: 'कल्ले फूटने के समय खेत में 2–5 सेमी पानी बनाए रखें और कटाई से 10 दिन पहले पानी निकाल दें।'
      },
      wheat: {
        name: 'गेहूँ',
        duration: '115–135 दिन',
        tip: 'बुवाई के लगभग 21 दिन बाद शीर्ष जड़ निकलने (CRI) की अवस्था में पहली सिंचाई अवश्य करें।'
      },
      maize: {
        name: 'मक्का',
        duration: '90–110 दिन',
        tip: 'जलभराव से बचने के लिए मेड़ों पर बुवाई करें और भुट्टे व रेशे निकलते समय नमी बनाए रखें।'
      },
      cotton: {
        name: 'कपास',
        duration: '150–180 दिन',
        tip: 'मानसून से पहले गहरी जुताई करें और टिंडे बनने पर अधिक नाइट्रोजन खाद न डालें।'
      },
      sugarcane: {
        name: 'गन्ना',
        duration: '300–360 दिन',
        tip: 'गहरी नालियों में तीन आँखों वाले स्वस्थ गन्ने के टुकड़े लगाएँ और 4 महीने पर मिट्टी चढ़ाएँ।'
      },
      groundnut: {
        name: 'मूँगफली',
        duration: '100–120 दिन',
        tip: 'फूल आने के समय खेत में जिप्सम डालें ताकि सुइयाँ मिट्टी में उतरें और फलियाँ अच्छी भरें।'
      },
      ragi: {
        name: 'रागी (मडुआ)',
        duration: '100–120 दिन',
        tip: 'लाल व कम नमी वाली मिट्टी में भी अच्छे कल्लों के लिए 21 दिन की पौध की समान दूरी पर रोपाई करें।'
      },
      chickpea: {
        name: 'चना',
        duration: '95–115 दिन',
        tip: 'अधिक शाखाएँ और फलियाँ पाने के लिए बुवाई के 35–40 दिन बाद पौधे की ऊपरी कली तोड़ दें।'
      },
      soybean: {
        name: 'सोयाबीन',
        duration: '90–105 दिन',
        tip: 'मिट्टी में प्राकृतिक नाइट्रोजन बढ़ाने के लिए बुवाई से पहले बीजों को राइजोबियम कल्चर से उपचारित करें।'
      },
      watermelon: {
        name: 'तरबूज़',
        duration: '75–90 दिन',
        tip: 'नमी बनाए रखने और फल को सड़न से बचाने के लिए बढ़ते तरबूज़ों के नीचे सूखी पुआल बिछाएँ।'
      }
    }
  }
};
