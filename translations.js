/* ==========================================================================
   AgroGuide – From Seed to Sale | Translations (translations.js)
   Languages: English (en), Kannada (kn), Hindi (hi)
   Everyday farmer wording; reviewed strings listed in docs/translations-to-review.md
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
      pageTitle: 'AgroGuide – From Seed to Sale'
    },

    /* Offline & Status */
    offline_banner: 'You are offline. Your saved farm details, language, and cached crop guide still work.',
    voice_unavailable: 'Voice read-aloud is unavailable for this language on your browser.',
    results_empty: 'No matching crops found. Please adjust your field details and try again.',

    /* Source Chip & Compact Info Panel */
    source_chip_sample: 'Sample data',
    source_chip_live: 'Open-Meteo · Live',
    source_chip_cached: 'Cached',
    source_chip_unavailable: 'Unavailable',
    source_chip_aria: 'View data source and update details',
    source_panel_title: 'Data Source Details',
    source_name_label: 'Source',
    source_url_label: 'Source URL',
    source_report_date_label: 'Data reporting date',
    source_retrieved_label: 'Last retrieved',
    source_licence_label: 'Licence / terms',
    source_status_label: 'Data status',
    source_close_btn: 'Close',
    source_not_available: 'Not available yet',
    source_terms_unverified: 'To verify with official provider',
    status_live: 'Live',
    status_delayed: 'Delayed',
    status_cached: 'Cached',
    status_historical: 'Historical',
    status_sample: 'Sample',
    status_unavailable: 'Unavailable',

    /* Navigation Bar */
    brand_name: 'AgroGuide',
    brand_tagline_short: 'From Seed to Sale',
    nav_home: 'Home',
    nav_my_farm: 'My Farm',
    nav_stage_before: '1. Before Cultivation',
    nav_stage_during: '2. During Cultivation',
    nav_stage_before_harvest: '3. Before Harvest',
    nav_stage_after_harvest: '4. After Harvest',
    nav_cta: 'Find Crop',
    nav_toggle_aria: 'Toggle navigation menu',
    lang_select_aria: 'Select language',

    /* Compact Hero */
    hero_eyebrow: 'AgroGuide – From Seed to Sale',
    hero_headline: 'Your Hard Work Deserves a Better Harvest.',
    hero_subtitle: 'Smart crop recommendations and practical farming guidance to help farmers make better decisions.',
    hero_btn_find: 'Find Crop',
    hero_btn_dashboard: 'My Farm',

    /* Home Dashboard */
    dash_heading: 'Farm Dashboard',
    dash_subtitle: 'Saved farm summary, weather, and farming stages.',
    dash_listen_btn: 'Listen',
    dash_speech_tpl: 'Farm summary for {district}, {state}, {acres} acres. {weather}. {market}.',
    dash_farm_label: 'My Farm',
    dash_farm_edit: 'Edit details',
    dash_weather_label: 'Weather Summary',
    dash_weather_unavailable: 'Weather forecast could not be loaded right now.',
    dash_weather_live_tpl: '{temp}°C now · {rain} mm rain expected in next 7 days ({loc}).',
    dash_market_label: 'Latest Mandi Prices',
    dash_market_unavailable: 'Daily APMC market prices are currently unavailable.',
    dash_market_open: 'Open Mandi Board →',
    dash_alerts_label: 'Farming Alerts',
    dash_alerts_none: 'No extreme weather alerts for the next 7 days. Check soil moisture before sowing.',

    /* Part 3: Weather & Sowing Advisor */
    weather_heading: 'Weather & Sowing Advisor',
    weather_desc: '7-day forecast and sowing guidance for your district or village.',
    weather_location_label: 'Forecast location:',
    weather_location_note: 'District centre may differ from your exact field. Enter your village or town if needed.',
    weather_village_placeholder: 'Enter village or town (e.g. Maddur)',
    weather_btn_update_loc: 'Update Location',
    weather_btn_reset_loc: 'Use District',
    weather_btn_refresh: 'Refresh Weather',
    weather_loading: 'Loading 7-day weather forecast...',
    weather_cached_banner: 'Showing last saved forecast from {date}. It may no longer reflect current weather.',
    weather_fetch_error: 'Unable to reach Open-Meteo and no saved forecast exists yet. Check internet and try again.',
    location_not_found: 'Could not find that village/town. Keeping current district coordinates.',
    weather_current_temp: 'Current Temp',
    weather_7day_rain: 'Next 7 Days Rain',
    weather_temp_range: '7-Day Min / Max',
    weather_rain_prob: 'Max Rain Chance',
    weather_period_label: 'Forecast period:',
    weather_daily_heading: '7-Day Daily Forecast',
    weather_day_col: 'Day',
    weather_minmax_col: 'Min / Max',
    weather_rain_col: 'Rain',
    weather_prob_col: 'Chance',
    sow_advisory_label: 'Sowing Advisory',
    sow_advisory_now: 'Sow now (if field soil is ready)',
    sow_advisory_wait: 'Wait before sowing',
    sow_reason_good: 'Next 7 days show moderate temperatures ({minT}–{maxT}°C) and {rain} mm rain with no heavy rain or heatwave warning.',
    sow_reason_hazard: 'Wait because: {reasons}',
    sow_limitation_note: 'Limitation: Based on 7-day forecast for {loc}; confirm field soil moisture and crop variety timing locally.',
    warn_heavy_rain: 'Heavy rain expected ({maxRain} mm in a day; threshold ≥ 64.5 mm/day)',
    warn_extreme_heat: 'Extreme heat expected (up to {maxTemp}°C; threshold ≥ 40°C)',
    warn_dry_spell: 'Dry spell expected (only {totalRain} mm over 7 days during monsoon/low-water sowing)',
    warn_none: 'No extreme weather warning in the 7-day forecast.',
    weather_speech_tpl: 'Weather for {loc}. Current temperature {temp} degrees. {rain} millimeters rain expected over 7 days. Sowing advisory: {advisory}. {reason}',

    /* 4 Journey Stages */
    journey_heading: '4 Farming Stages',
    stage_active_badge: 'Available now',
    stage_upcoming_badge: 'Coming soon',
    stage1_title: '1. Before Cultivation',
    stage1_desc: 'Match crops to your soil, season, rainfall, and water supply.',
    stage2_title: '2. During Cultivation',
    stage2_desc: 'Crop calendar, irrigation guidance, and leaf symptom checks.',
    stage3_title: '3. Before Harvest',
    stage3_desc: 'Harvest timing and nearby APMC market comparisons.',
    stage4_title: '4. After Harvest',
    stage4_desc: 'Net earnings after transport and government support schemes.',

    /* Farmer Profile */
    profile_heading: 'My Farm Details',
    profile_desc: 'Saved automatically on your phone. No login required.',
    label_state: 'State',
    label_district: 'District',
    label_land_size: 'Land Size (Acres)',
    acres_unit: 'acres',
    profile_saved: 'Saved on device',
    profile_listen_btn: 'Listen',
    profile_speech_tpl: 'Saved farm details: {district}, {state}, {acres} acres.',

    states: {
      karnataka: 'Karnataka',
      maharashtra: 'Maharashtra',
      andhra_pradesh: 'Andhra Pradesh',
      telangana: 'Telangana',
      tamil_nadu: 'Tamil Nadu',
      other: 'Other State'
    },

    /* Stage 1: Find My Crop */
    finder_badge: '1. Before Cultivation',
    finder_heading: 'Find My Crop',
    finder_desc: 'Enter your soil, season, rainfall, and water supply to see the top 3 suitable crops.',
    label_soil: 'Soil Type',
    hint_soil: 'Choose the main soil type in your plot.',
    label_season: 'Cropping Season',
    label_rainfall: 'Annual Rainfall',
    unit_mm: 'mm',
    label_water: 'Water Availability',
    hint_water: 'Includes canal, borewell, and farm pond water.',
    btn_recommend: 'Recommend Crops',
    soil_guide_toggle: 'How to find your soil type & get a free Soil Health Card',
    soil_guide_intro: 'Pick the closest match by soil colour and feel:',
    soil_guide_red: 'Red: reddish brown, drains fast (common in drylands of Mandya/Tumakuru/Kolar).',
    soil_guide_black: 'Black: dark clay that holds water and cracks when dry.',
    soil_guide_alluvial: 'Alluvial: fertile river-basin silt or loam along canals and rivers.',
    soil_guide_clay_loam: 'Clay loam: soft, dark-brown balanced soil easy to crumble.',
    soil_guide_laterite: 'Laterite: reddish-orange gravelly coastal or hill soil.',
    soil_guide_sandy: 'Sandy: gritty loose soil that dries very quickly.',
    soil_guide_shc_tip: 'For lab pH, N, P, K & Organic Carbon, bring a soil sample to your local Raitha Samparka Kendra (RSK) or KVK (soilhealth.dac.gov.in).',
    label_irrigation_source: 'Irrigation Availability (Optional)',
    hint_irrigation_source: 'Helps flag water-shortage risks without blocking recommendations if unknown.',
    irrigation_opts: {
      any: 'Not specified / Any',
      rainfed: 'Rain-fed only (Monsoon)',
      canal: 'Canal irrigation',
      borewell: 'Borewell / Open well',
      farm_pond: 'Farm pond / Tank',
      drip_sprinkler: 'Drip / Sprinkler'
    },
    label_sowing_date: 'Planned Sowing Date',
    hint_sowing_date: 'Used to estimate each suitable crop\'s harvest month.',
    label_shc: 'Soil Health Card (Optional)',
    btn_shc_toggle: 'Add N / P / K / pH / OC',
    shc_n_label: 'N (kg/ha)',
    shc_p_label: 'P (kg/ha)',
    shc_k_label: 'K (kg/ha)',
    shc_ph_label: 'Soil pH',
    shc_oc_label: 'Org. Carbon (%)',
    hint_shc: 'Optional Soil Health Card values add nutrient interpretation without forcing lab data or altering suitability rules.',
    soil_interp_heading: 'Soil Health Card Reading (ICAR Guidelines)',
    soil_interp_param: {
      ph: 'Soil pH',
      oc: 'Organic Carbon',
      n: 'Nitrogen (N)',
      p: 'Phosphorus (P)',
      k: 'Potassium (K)'
    },
    soil_interp_levels: {
      strongly_acidic: 'Strongly Acidic',
      slightly_acidic: 'Slightly Acidic',
      neutral: 'Neutral (Ideal)',
      mildly_alkaline: 'Mildly Alkaline',
      strongly_alkaline: 'Strongly Alkaline',
      low: 'Low',
      medium: 'Medium',
      high: 'High'
    },
    soil_interp_advice: {
      ph_strongly_acidic: 'Below 5.5: Check lime requirement with RSK before sowing.',
      ph_slightly_acidic: '5.5–6.4: Suits Ragi, Groundnut & Rice; monitor pulses.',
      ph_neutral: '6.5–7.5: Ideal pH range for most crops.',
      ph_mildly_alkaline: '7.6–8.5: Add compost/green manure to aid micronutrients.',
      ph_strongly_alkaline: 'Above 8.5: Check gypsum & organic matter advice at RSK/KVK.',
      oc_low: 'Below 0.50%: Add FYM, compost, or green manure.',
      oc_medium: '0.50–0.75%: Maintain with regular organic manure.',
      oc_high: 'Above 0.75%: Good humus supporting moisture & roots.',
      n_low: 'Below 280 kg/ha: Add compost & check basal N with RSK.',
      n_medium: '280–560 kg/ha: Balanced nitrogen status.',
      n_high: 'Above 560 kg/ha: Avoid excess urea to limit pests/lodging.',
      p_low: 'Below 10 kg/ha: Early roots need support; check P at RSK.',
      p_medium: '10–25 kg/ha: Adequate phosphorus status.',
      p_high: 'Above 25 kg/ha: Skip extra phosphate fertilizers.',
      k_low: 'Below 108 kg/ha: Check potash need with RSK before sowing.',
      k_medium: '108–280 kg/ha: Balanced potassium status.',
      k_high: 'Above 280 kg/ha: Sufficient potassium reserve.'
    },
    soil_interp_expert_warn: 'Action suggested: One or more readings are outside the ideal range. Confirm exact fertilizer or lime/gypsum quantities with your local Raitha Samparka Kendra (RSK) or KVK.',
    soil_interp_safe_note: 'Based on standard Indian Soil Health Card thresholds. Always confirm crop-specific doses at your RSK/KVK.',
    btn_refresh_market: 'Refresh Prices',
    source_chip_historical: 'Historical',
    source_chip_delayed: 'Agmarknet · Delayed',
    source_chip_market_live: 'Agmarknet · Reported',
    dash_market_live_tpl: '{crop}: modal {price}/qtl at {market} ({date}).',
    results_rules_note: 'Suitability-first rule: Crops below 55% suitability are excluded regardless of price. Price risk requires at least 3 years of harvest-month history (CV < 10% Low, 10–20% Medium, > 20% High).',
    scoring_how_title: 'How is this recommendation calculated?',
    scoring_how_desc: 'Each crop is scored out of 100 points: Soil fit (30 pts), Season fit (30 pts), Annual rainfall match (25 pts), and Water availability (15 pts). Crops scoring below 55% suitability are excluded so market prices never promote an unsuitable crop.',
    market_unavailable_notice: 'Verified live APMC prices are temporarily unavailable. Govt MSP rates remain shown.',
    market_cached_notice: 'Showing last saved mandi prices from {date}. Market rates may have changed since then.',
    mandi_section_title: 'Mandi Price & Verified MSP',
    label_modal_price: 'Modal Price:',
    label_price_range: 'Min – Max:',
    label_mandi_market: 'Market:',
    label_variety: 'Variety:',
    variety_unspecified: 'Not specified',
    label_report_date: 'Reporting Date:',
    label_verified_msp: 'Govt MSP / FRP:',
    msp_none_crop: 'No statutory MSP (perishable crop)',
    mandi_board_eyebrow: 'APMC Market Board',
    mandi_board_heading: 'Daily APMC Mandi Prices & Market Comparison',
    mandi_board_desc: 'Select state, district, crop, and APMC mandi to view reported prices in ₹/quintal.',
    mandi_label_crop: 'Search Crop / Commodity',
    mandi_crop_placeholder: 'e.g. Ragi, Rice, Maize, Tomato',
    mandi_label_state: 'State',
    mandi_all_states: 'All States',
    mandi_label_district: 'District',
    mandi_label_market: 'APMC Market',
    mandi_all_districts: 'All Districts',
    mandi_all_markets: 'All Markets',
    mandi_btn_search: 'Check Prices',
    mandi_btn_compare: 'Compare Nearby Markets',
    mandi_btn_retry: 'Retry',
    mandi_msp_badge: 'Official Govt MSP / FRP (Not APMC rate)',
    mandi_msp_explain: 'MSP is the government-announced Minimum Support Price for eligible crops; APMC modal price is the reported mandi selling price and must not be substituted for each other.',
    mandi_col_commodity: 'Commodity',
    mandi_col_market: 'APMC Market',
    mandi_col_district: 'District',
    mandi_col_variety: 'Variety',
    mandi_col_date: 'Reporting Date',
    mandi_col_min: 'Min (₹/qtl)',
    mandi_col_max: 'Max (₹/qtl)',
    mandi_col_modal: 'Modal (₹/qtl)',
    mandi_col_source: 'Data Source',
    mandi_loading_banner: 'Checking official Agmarknet & stored APMC market records for {crop}...',
    mandi_delayed_banner: "Today's mandi rates are not yet reported. Showing latest available data from {date} (delayed data).",
    mandi_no_records_banner: 'No mandi trade records were returned for {crop} in {loc}. Try "Compare Nearby Markets" or check another district.',
    mandi_unavailable_banner: 'Verified mandi prices are temporarily unavailable. Please try again later.',
    mandi_compare_highest: 'Highest Modal Rate',
    mandi_compare_lowest: 'Lowest Modal Rate',
    mandi_compare_spread: 'Nearby Price Spread',
    mandi_apmc_count_tpl: '{count} APMCs',
    mandi_avg_label: 'avg',
    unit_per_qtl: '/qtl',
    mandi_trend_heading: 'Historical Price Trend',
    mandi_hist_from_label: 'From Date',
    mandi_hist_to_label: 'To Date',
    mandi_hist_apply_btn: 'Update Trend',
    mandi_hist_reset_btn: 'Reset Dates',
    mandi_trend_note_ok: 'Monthly modal price trend ({start} → {end}, {count} months).',
    mandi_trend_note_insufficient: 'Price trend chart needs at least 3 months of historical mandi data. {reason}',
    admin_upload_open_btn: 'Admin CSV Upload',
    admin_dialog_title: 'Official APMC CSV Upload',
    admin_dialog_desc: 'Upload verified AGMARKNET, data.gov.in, or e-NAM daily/historical CSV files so farmers can view prices even when external portals are unreachable.',
    admin_setup_intro: 'Set an admin passcode for this server instance (at least 6 characters) to enable official CSV uploads.',
    admin_passcode_label: 'Admin Passcode',
    admin_setup_btn: 'Save Passcode & Unlock',
    admin_login_btn: 'Sign In',
    admin_source_label: 'Official Data Source',
    admin_file_label: 'Select CSV File (₹/Quintal records)',
    admin_upload_submit: 'Upload & Publish Records',
    admin_clear_btn: 'Clear Stored Data',
    admin_clear_confirm_btn: 'Confirm Clear All',
    admin_logout_btn: 'Lock Admin',
    admin_records_count_tpl: '{count} official records stored (latest report: {date}).',
    admin_no_records: 'No uploaded official CSV records stored yet.',
    admin_upload_success_tpl: 'Published {accepted} records (latest report: {date}). Market board updated.',
    admin_upload_error: 'Could not upload CSV. Check your file format and passcode.',
    admin_cleared_msg: 'All uploaded official mandi records have been cleared.',
    admin_auth_required: 'Sign in with your admin passcode to upload or clear official CSV data.',
    label_harvest_month: 'Estimated Harvest:',
    harvest_history_title: 'Historical Trend & Harvest Estimate',
    label_hist_avg: 'Historical Avg:',
    label_yoy_change: 'YoY Movement:',
    label_recent_trend: 'Recent Trend:',
    label_coverage: 'Coverage:',
    label_harvest_estimate: 'Harvest Price Estimate (not guaranteed):',
    estimate_range_tpl: 'Low {low} · Expected {expected} · High {high} /qtl',
    estimate_method_yoy: 'Method: harvest-month average adjusted by YoY trend ({period})',
    estimate_method_recent: 'Method: harvest-month average adjusted by recent trend ({period})',
    estimate_method_mean: 'Method: multi-year harvest-month average ({period})',
    estimate_insufficient: 'Not enough monthly price history to estimate harvest prices reliably.',
    risk_label: 'Price Risk:',
    risk_low: 'Low risk (CV {cv}%)',
    risk_medium: 'Medium risk (CV {cv}%)',
    risk_high: 'High risk (CV {cv}%)',
    risk_insufficient: 'Not enough data (needs 3+ years)',
    risk_explain_tpl: 'Based on variation across {years} years for this harvest month.',
    backtest_result_tpl: 'Backtest check: In past years this estimate was off by about {err}% ({years} yrs tested).',
    backtest_insufficient: 'Backtest: Not enough multi-year history yet (requires 4+ years).',
    profit_section_title: 'Estimated Profit Calculator',
    badge_unverified_assumption: 'Unverified assumption, edit it',
    badge_farmer_edited: 'Farmer estimate (edited)',
    label_yield_input: 'Yield (qtl/acre)',
    label_cost_input: 'Cost (₹/acre)',
    label_custom_price_input: 'Your Selling Price (₹/qtl, optional if no market forecast)',
    label_revenue_acre: 'Est. Revenue / acre',
    label_profit_acre: 'Est. Profit / acre',
    label_total_profit: 'Est. Total Profit ({acres} acres)',
    profit_incomplete: 'Enter yield, cost & price (or use live market forecast) to calculate profit.',
    profit_disclaimer: 'Actual profit may differ due to weather, crop quality, labour, transport, and market conditions.',
    shc_summary_tpl: 'Soil Health Card noted: pH {ph}, OC {oc}%, N {n}, P {p}, K {k}. Confirm fertilizer dose with your local KVK.',
    shc_ph_low: 'Acidic soil (pH < 5.5) — check lime requirement.',
    shc_ph_high: 'Alkaline soil (pH > 8.2) — check gypsum / organic matter.',
    excluded_note_tpl: 'Suitability filter excluded {count} low-suitability crops (< 55% score) so high market prices never promote unsuitable crops: {crops}.',
    speech_market_tpl: '{crop}. Suitability {score} percent. Harvest around {harvest}. Market modal price: {modal}. Price risk: {risk}. {profit}',

    /* Part 5: Voice-First Assistant */
    voice_assistant_heading: 'Ask AgroGuide by Voice',
    voice_assistant_desc: 'Tap the microphone or type a question in Kannada, Hindi, or English for crops, sowing, weather, or mandi rates.',
    voice_mic_btn: 'Speak Question',
    voice_mic_listening: 'Listening... Tap to stop',
    voice_retry_btn: 'Repeat Voice',
    voice_unsupported_msg: 'Voice input (microphone speech recognition) is not supported in this browser. Type your question or tap a question below.',
    voice_perm_denied_msg: 'Microphone permission was blocked. Please allow microphone access in browser settings or type your question below.',
    voice_no_speech_msg: 'No speech was heard. Please tap Repeat Voice and speak clearly, or type your question.',
    voice_recog_error_msg: 'Could not recognize speech cleanly. You can edit the text box below or try again.',
    voice_listening_status: 'Listening in English... Ask your farming question.',
    voice_heard_status: 'Heard: "{text}". Check or edit below if needed.',
    voice_input_placeholder: 'Type or edit your question (e.g. Which crop is suitable for my soil?)',
    voice_ask_btn: 'Get Answer',
    voice_examples_label: 'Tap a common question:',
    voice_q_crop: 'Which crop is suitable for my soil?',
    voice_q_sow: 'Should I sow now?',
    voice_q_price: 'What is the latest mandi price?',
    voice_q_weather: 'Will it rain this week?',
    voice_answer_heading: 'Answer from AgroGuide',
    voice_jump_section: 'View details ↓',
    voice_unknown_msg: 'Could not match that question cleanly. Please tap one of the topic buttons above or ask about crops, sowing, weather, or mandi prices.',
    voice_ans_crop_tpl: 'For {soil} and {season}, top suitable crops are: {crops}. Top match is {bestCrop} ({bestScore}%). Tip: {tip}',
    voice_ans_crop_none: 'No crops met the minimum suitability score for your current inputs. Try adjusting your soil, season, or water selection.',
    voice_ans_sow_tpl: 'For {loc}: {advisory}. {reason}',
    voice_ans_weather_tpl: 'Weather in {loc}: currently {temp}°C, 7-day range {minT}° to {maxT}°C, expected rain {rain} mm (max rain chance {prob}).',
    voice_ans_weather_unavail: 'Live weather data is currently unavailable. Check your internet connection or Weather section.',
    voice_ans_price_live_tpl: 'Latest reported modal price for {crop} at {market} ({date}): {modal}/qtl. Verified Govt MSP: {msp}.',
    voice_ans_price_unavail_tpl: 'Daily mandi rates are currently unavailable for {crop}. Verified Govt MSP / FRP: {msp}.',
    voice_ans_harvest_guide: 'Opened Before Harvest. Check your estimated harvest window, 7-day drying weather, maturity signs, and nearby APMC rates.',
    voice_ans_schemes_guide: 'Opened After Harvest. Calculate net sale take-home after transport and fees, and review official farmer welfare schemes.',

    soils: {
      alluvial: 'Alluvial',
      black: 'Black',
      red: 'Red',
      laterite: 'Laterite',
      sandy: 'Sandy',
      clay_loam: 'Clay loam'
    },
    seasons: {
      kharif: 'Kharif (Jun–Oct)',
      rabi: 'Rabi (Nov–Mar)',
      zaid: 'Zaid (Mar–Jun)'
    },
    season_hints: {
      kharif: 'Kharif (Monsoon): Jun – Oct • Rain-fed season',
      rabi: 'Rabi (Winter): Nov – Mar • Cool post-monsoon season',
      zaid: 'Zaid (Summer): Mar – Jun • Warm irrigated season'
    },
    water_levels: {
      1: 'Low',
      2: 'Medium',
      3: 'High'
    },

    /* Results */
    results_heading: 'Top 3 Suitable Crops',
    results_summary_default: 'Ranked by soil, season, rainfall, and water fit. Tap Listen to hear any card aloud.',
    results_summary_tpl: 'Top 3 matches for {soil} soil, {season}, {rainfall} {unit} rainfall, and {water} water ({acres} acres, {district}).',
    rank_best: '★ #1 Best Recommended Crop',
    rank_other: '#{rank} Suitable Crop',
    label_suitability: 'Suitability',
    match_suffix: '{score}% suitable',
    label_duration: 'Growing Duration:',
    result_water_label: 'Water Need:',
    result_reasons_heading: 'Why it fits your farm',
    result_considerations_label: 'Important considerations:',
    result_quick_intel_toggle: 'Market price, harvest trend & profit estimate',
    result_reason_soil_fit: 'Matches your {soil} soil directly.',
    result_reason_soil_alt: 'Prefers {soils} soil (check field drainage and organic matter).',
    result_reason_season_fit: 'Well suited for the {season} season.',
    result_reason_season_alt: 'Usually grown in {seasons}.',
    result_reason_rain_fit: 'Your {rainfall} {unit} rainfall fits its ideal range ({min}–{max} {unit}).',
    result_reason_rain_low: 'Needs {min}–{max} {unit} rain (supplement irrigation when rainfall is {rainfall} {unit}).',
    result_reason_rain_high: 'Prefers {min}–{max} {unit} rain (ensure drainage above {max} {unit}).',
    result_reason_water_fit: 'Matches your {water} water availability.',
    result_reason_water_alt: 'Needs {cropWater} water supply (yours: {water}).',
    label_tip: 'Key Farming Tip:',
    result_next_step_label: 'Next step:',
    btn_listen: 'Listen',
    btn_listening: 'Speaking...',
    btn_view_crop_guide: 'View Growing Guide',
    breakdown_tpl: 'Breakdown: Soil {soil}/30 · Season {season}/30 · Rainfall {rain}/25 · Water {water}/15',
    suitability_vs_yield_note: 'Suitability score measures soil/climate fit — not guaranteed yield or market profit.',
    rank_why_higher_profit: 'Why #1 over {other}: +{diff} higher estimated total profit (after passing ≥ 55% suitability).',
    rank_why_profit_complete: 'Why #1 over {other}: complete profit and price estimate available.',
    rank_why_higher_suitability: 'Why #1 over {other}: +{diff}% higher soil, season & water suitability.',
    rank_why_closer_rain: 'Why #1 over {other}: {diff} mm closer to ideal annual rainfall.',
    rank_why_closer_water: 'Why #1 over {other}: closer match to your water availability.',
    rank_below_higher_profit: 'Ranked below {other}: {other} had +{diff} higher estimated profit.',
    rank_below_profit_complete: 'Ranked below {other}: {other} had a complete profit calculation.',
    rank_below_higher_suitability: 'Ranked below {other}: {other} scored +{diff}% higher suitability.',
    rank_below_closer_rain: 'Ranked below {other}: {other} was {diff} mm closer to ideal rainfall.',
    rank_below_closer_water: 'Ranked below {other}: {other} matched your water supply more closely.',
    risk_heading: 'Potential Risks & Checks',
    risk_none_major: 'No major soil, rainfall, or 7-day weather hazards flagged for current inputs.',
    risk_codes: {
      soil_mismatch: 'Your soil type is not its top match — local preparation or yields may vary.',
      rainfall_gap: 'Your annual rainfall is {mm} mm away from its ideal range.',
      high_water_demand: 'High water crop does not fully match your selected water supply.',
      rainfed_water_risk: 'Rain-fed supply carries drought risk during dry spells for this crop.',
      soil_ph_caution: 'Entered soil pH falls outside its preferred range ({range}) — confirm amendment at RSK.',
      heavy_rain_waterlogging: 'Heavy rain forecast (≥ 64.5 mm/day) raises waterlogging risk — ensure drainage.',
      heat_stress: 'Extreme heat forecast (≥ 40°C) may stress seedlings or flowering.',
      dry_spell_rainfed: 'Dry spell (< 5 mm rain in next 7 days) poses risk for rain-fed sowing.',
      market_price_volatility: 'Historical harvest price variation is {level} (CV {cv}%).'
    },
    confidence_label: 'Data Confidence',
    confidence_levels: {
      basic: 'Basic (core suitability rules only)',
      moderate: 'Moderate (partial weather/soil/market data)',
      high: 'High (soil + weather + mandi data)'
    },
    missing_info_label: 'Missing / Unverified:',
    missing_items: {
      weather_forecast: '7-day forecast',
      soil_health_card: 'Soil Health Card',
      apmc_daily_price: 'Daily APMC rate',
      historical_price_trend: '3+ yr price history',
      local_yield_cost: 'Local yield & cost'
    },
    detail_subtitle_tpl: '{duration} · Water need: {water} · Ideal rain: {rain}',
    detail_overview_heading: 'Crop Overview & Requirements',
    detail_soils_label: 'Suitable Soils:',
    detail_seasons_label: 'Best Seasons:',
    detail_rainfall_label: 'Ideal Annual Rainfall:',
    detail_water_label: 'Water Need:',
    detail_suitability_heading: 'Your Field Suitability',
    detail_calendar_heading: 'Growth Stage Calendar (Starter Guide)',
    detail_calendar_disclaimer: 'Illustrative starter schedule — exact days depend on local variety and rainfall. Verify with your local KVK.',
    detail_stage_day_tpl: 'Day {start} to {end}',
    detail_irrigation_heading: 'Irrigation & Watering Guide',
    detail_irrigation_drip_yes: 'Drip / Sprinkler compatible',
    detail_irrigation_drip_no: 'Generally basin / surface irrigated (not typical for drip)',
    detail_irrigation_generic: 'Plan irrigation based on {water} water demand and soil moisture; confirm stage schedule with RSK/KVK.',
    detail_irrigation_practices_label: 'Water-saving practices:',
    detail_irrigation_stages: {
      germination: 'Germination',
      vegetative: 'Vegetative growth',
      flowering: 'Flowering / grain fill',
      maturity: 'Maturity / pre-harvest'
    },
    detail_soil_compat_heading: 'Soil Health & pH Fit',
    detail_ph_preferred: 'Preferred soil pH:',
    detail_ph_your_val: 'Your soil pH:',
    detail_ph_status: {
      unknown: 'Enter Soil pH in Soil Health Card above to check pH compatibility.',
      favorable: 'Your soil pH fits this crop well.',
      caution: 'Borderline pH — add organic manure and monitor plants closely.',
      mismatch: 'Outside preferred pH — check lime or gypsum advice at RSK/KVK before sowing.'
    },
    detail_n_fixer_note: 'Legume benefit: Fixes atmospheric nitrogen and enriches soil for the next crop.',
    detail_market_heading: 'Verified MSP & Latest Mandi Price',
    detail_risks_missing_heading: 'Risks & Missing Local Data',
    detail_speech_tpl: '{crop}. Duration: {duration}. Water need: {water}. Tip: {tip}. Preferred pH: {phRange}. Verified Govt MSP: {msp}.',
    speech_template: '{crop}. {score} percent match. {reason} Growing duration: {duration}. Farmer tip: {tip}',

    reason_soil_exact: 'thrives in {soil} soil',
    reason_soil_other: 'prefers {soils} soil',
    reason_season_exact: 'suits the {season} season',
    reason_season_other: 'usually grown in {seasons}',
    reason_rain_ideal: '{rainfall} {unit} rainfall fits its ideal range ({min}–{max} {unit})',
    reason_rain_low: 'needs {min}–{max} {unit} rainfall (more than {rainfall} {unit})',
    reason_rain_high: 'needs {min}–{max} {unit} rainfall (less than {rainfall} {unit})',
    reason_water_exact: 'matches {water} water supply',
    reason_or: ' or ',
    reason_slash: ' / ',
    reason_comma: ', ',
    reason_period: '.',

    /* Crops We Cover */
    crops_heading: 'Crops Included',
    crops_desc: 'Tap any crop below to open its full suitability, stage guide, watering, and MSP details.',

    /* Stage 2: During Cultivation */
    stage2_eyebrow: '2. During Cultivation',
    stage2_heading: 'Crop Growth, Irrigation & Symptom Care',
    stage2_intro: 'Track crop growth days, watering schedule, and leaf symptoms.',
    stage2_label_crop: 'Active Crop',
    stage2_hint_crop: 'Defaults to your top recommended crop, or pick any crop you planted.',
    stage2_label_sowing_date: 'Sowing Date',
    stage2_hint_sowing_date: 'Synced with your Stage 1 sowing date above.',
    stage2_day_status_label: 'Crop Timeline',
    stage2_top_match_suffix: '#1 match',
    stage2_day_before_tpl: 'Starts in {days} days',
    stage2_day_elapsed_tpl: 'Day {days} after sowing',
    stage2_phase_current_tpl: 'Current stage: {stage}',
    stage2_phase_pre_sowing: 'Pre-sowing preparation window',
    stage2_phase_harvest_ready: 'Crop duration reached — check grain/pod maturity before harvest',
    stage2_phase_between_tpl: 'Next stage: {stage} (from Day {day})',
    stage2_cal_heading: 'Crop Growth Calendar',
    stage2_cal_disclaimer: 'Sample starter schedule — exact stage days depend on local variety and rainfall. Verify with your local KVK.',
    stage2_cal_tag_crop: 'Starter guide · {crop}',
    stage2_cal_tag_generic: 'Starter guide · General timeline',
    stage2_cal_progress_tpl: 'Season timeline: {pct}% elapsed',
    stage2_sowing_period_label: 'Sowing:',
    stage2_harvest_period_label: 'Harvest window:',
    stage2_cal_activities_label: 'Key work:',
    stage2_cal_precautions_label: 'Watch out:',
    calendar_stage_guides: {
      default: {
        land_preparation: { title: 'Land preparation & bunding', work: 'Deep plough, add compost/FYM, level field and clear bunds.', caution: 'Avoid working wet heavy clay soil.' },
        sowing: { title: 'Seed selection & sowing', work: 'Use certified seed, treat seed if advised, sow at proper spacing.', caution: 'Do not sow deeper than 3–5 cm in crust-prone soil.' },
        growth_monitoring: { title: 'Weeding & vegetative check', work: 'Hand-weed or inter-cultivate around 20–30 days; check plant stand.', caution: 'Avoid excess nitrogen fertiliser during cloudy wet spells.' },
        flowering: { title: 'Flowering & moisture care', work: 'Keep root zone moist without waterlogging during flowering and grain fill.', caution: 'Avoid afternoon spraying and inspect leaf undersides weekly.' },
        harvest: { title: 'Maturity check & harvest', work: 'Check seed firmness across field; harvest dry and sun-dry before bagging.', caution: 'Never store warm or damp produce in airtight bags.' }
      },
      rice: {
        land_preparation: { title: 'Nursery bed & puddling', work: 'Prepare raised nursery beds and puddle main field evenly.', caution: 'Check bunds so shallow water does not leak.' },
        sowing: { title: 'Sowing / transplanting', work: 'Transplant 21–25 day seedlings at shallow depth (2–3 cm).', caution: 'Avoid deep transplanting which delays tillering.' },
        growth_monitoring: { title: 'Tillering & weed control', work: 'Maintain 2–5 cm water and weed at 20 and 40 days.', caution: 'Watch for leaf folder or stem borer in dense patches.' },
        flowering: { title: 'Panicle initiation & grain fill', work: 'Ensure steady shallow moisture from panicle emergence to milk stage.', caution: 'Avoid field drying at flowering or grains stay chaffy.' },
        harvest: { title: 'Drain field & harvest', work: 'Drain standing water 7–10 days before cutting; harvest when 80–85% grains turn golden.', caution: 'Dry threshed paddy below 14% moisture before storage.' }
      },
      ragi: {
        land_preparation: { title: 'Fine tilth ploughing', work: 'Plough twice and incorporate 4–5 tonnes FYM/acre for moisture holding.', caution: 'Break large clods for uniform germination.' },
        sowing: { title: 'Direct sowing or transplanting', work: 'Sow in lines 22–30 cm apart or transplant 3-week seedlings.', caution: 'Do not crowd seedlings; thin early.' },
        growth_monitoring: { title: 'Inter-cultivation & thinning', work: 'Run blade hoe / inter-cultivate between rows at 20–25 days.', caution: 'Open small conservation furrows to trap rain.' },
        flowering: { title: 'Earhead emergence & grain fill', work: 'Give one protective watering if dry spell exceeds 15 days at flowering.', caution: 'Check for neck blast after humid drizzles.' },
        harvest: { title: 'Cut mature earheads & dry', work: 'Harvest brown mature earheads cleanly in dry weather and sun-dry.', caution: 'Keep threshed grain dry on tarpaulin.' }
      },
      wheat: {
        land_preparation: { title: 'Field levelling & pre-sowing', work: 'Level plots and sow on good residual moisture or light pre-irrigation.', caution: 'Avoid sowing into overly dry cloddy beds.' },
        sowing: { title: 'Line sowing', work: 'Sow in lines 20–22 cm apart at 4–5 cm depth.', caution: 'Sow on time in November to avoid terminal heat.' },
        growth_monitoring: { title: 'CRI stage check & weeding', work: 'Give critical irrigation around 21 days (Crown Root Initiation) and weed.', caution: 'Never skip the 21-day CRI watering.' },
        flowering: { title: 'Heading & grain filling', work: 'Keep soil evenly moist at booting and milk stages.', caution: 'Skip watering during strong winds to stop lodging.' },
        harvest: { title: 'Harvest golden crop', work: 'Harvest when stalks turn golden and grains feel hard under thumbnail.', caution: 'Keep grain away from unseasonal rain.' }
      },
      maize: {
        land_preparation: { title: 'Ridge & furrow preparation', work: 'Form 60 cm ridges and drainage furrows before sowing.', caution: 'Poor drainage stunts young maize fast.' },
        sowing: { title: 'Ridge sowing', work: 'Plant seeds on the side of ridges at 20–25 cm spacing.', caution: 'Avoid water standing around emerging seeds.' },
        growth_monitoring: { title: 'Earthing up & weeding', work: 'Weed around 20 days and earth up soil around stems around 30 days.', caution: 'Inspect whorl leaves early morning for fall armyworm.' },
        flowering: { title: 'Tasseling & cob filling', work: 'Keep root zone moist from tasseling through cob filling.', caution: 'Dry stress at silking causes poorly filled cobs.' },
        harvest: { title: 'Cob drying & harvest', work: 'Harvest when outer husks turn pale brown and black layer forms at kernel base.', caution: 'Sun-dry cobs/shelled grain thoroughly.' }
      }
    },
    irrigation_crops: {
      rice: {
        stages: {
          germination: 'Keep nursery and field moist without deep flooding.',
          vegetative: 'Maintain shallow water (2–5 cm) during active tillering.',
          flowering: 'Critical moisture stage; avoid soil cracking during panicle and grain fill.',
          maturity: 'Drain water and stop irrigation 10–12 days before harvest.'
        },
        practices: ['Alternate Wetting and Drying (AWD)', 'Well-levelled plots and firm field bunds']
      },
      wheat: {
        stages: {
          germination: 'Pre-sowing moisture or light irrigation for uniform emergence.',
          vegetative: 'First critical watering at Crown Root Initiation (about 20–25 days after sowing).',
          flowering: 'Maintain steady moisture at booting, flowering, and milk stage.',
          maturity: 'Stop watering at hard-dough stage about 2 weeks before harvest.'
        },
        practices: ['Check-basin or sprinkler irrigation', 'Avoid irrigation during strong winds at grain fill']
      },
      maize: {
        stages: {
          germination: 'Keep ridges moist without standing water so seeds do not rot.',
          vegetative: 'Water during knee-high stage if dry spells exceed 10 days.',
          flowering: 'Tasseling and silking are highly moisture-sensitive; avoid dry stress.',
          maturity: 'Stop watering once husks begin yellowing.'
        },
        practices: ['Ridge-and-furrow planting with alternate furrow watering', 'Drain excess monsoon rainwater promptly']
      },
      cotton: {
        stages: {
          germination: 'Light pre-sowing or post-sowing moisture for even stand.',
          vegetative: 'Avoid excess irrigation early so roots grow deep.',
          flowering: 'Critical watering at square formation and boll development during dry spells.',
          maturity: 'Stop watering once bolls start bursting to aid clean picking.'
        },
        practices: ['Drip irrigation along ridges', 'Inter-row mulching to cut soil evaporation']
      },
      sugarcane: {
        stages: {
          germination: 'Frequent light irrigation for uniform bud sprouting.',
          vegetative: 'Steady moisture during tillering and grand growth phase.',
          flowering: 'Maintain root-zone moisture without waterlogging.',
          maturity: 'Reduce watering 3–4 weeks before harvest to improve sugar recovery.'
        },
        practices: ['Sub-surface or surface drip irrigation', 'Trash mulching in alternate furrows']
      },
      groundnut: {
        stages: {
          germination: 'Light moisture at sowing; avoid crusting before emergence.',
          vegetative: 'Moderate irrigation only if topsoil dries deeply.',
          flowering: 'Keep topsoil friable during flowering and peg penetration into soil.',
          maturity: 'Light pre-harvest moisture helps pods lift cleanly without snapping.'
        },
        practices: ['Sprinkler or drip irrigation on light soils', 'Broad-bed and furrow moisture conservation']
      },
      ragi: {
        stages: {
          germination: 'Light irrigation after sowing or transplanting if soil is dry.',
          vegetative: 'Mostly rainfed; irrigate only during prolonged dry spells.',
          flowering: 'One protective irrigation during earhead emergence helps grain fill.',
          maturity: 'Stop watering once grains harden.'
        },
        practices: ['Conservation furrows', 'Organic mulching between rows']
      },
      chickpea: {
        stages: {
          germination: 'Sow on conserved residual moisture or light pre-sowing irrigation.',
          vegetative: 'Give one light watering at branching if winter rain fails.',
          flowering: 'Critical light irrigation at pre-flowering or pod development if dry.',
          maturity: 'Never over-irrigate; excess water causes vegetative overgrowth and wilt.'
        },
        practices: ['Sprinkler irrigation instead of flooding', 'Ridge sowing on heavy black soils']
      },
      soybean: {
        stages: {
          germination: 'Adequate moisture at sowing; ensure good surface drainage.',
          vegetative: 'Usually rainfed in monsoon; supplement only in long dry breaks.',
          flowering: 'Critical moisture at flowering and pod filling for bold seeds.',
          maturity: 'Stop watering when pods turn yellow-brown.'
        },
        practices: ['Broad-bed and furrow drainage-cum-conservation', 'Straw mulch between rows']
      },
      watermelon: {
        stages: {
          germination: 'Light moisture around seed pits.',
          vegetative: 'Moderate drip irrigation as vines spread.',
          flowering: 'Steady moisture during flowering and fruit enlargement.',
          maturity: 'Reduce watering gradually near harvest for better fruit sweetness.'
        },
        practices: ['Drip irrigation with plastic or straw mulch', 'Early morning watering']
      }
    },
    stage2_stage_statuses: {
      done: 'Done',
      current: 'Now',
      upcoming: 'Upcoming'
    },
    stage2_irrig_heading: 'Weather-Aware Irrigation Advisor',
    stage2_irrig_decision_label: 'Next 7 Days Watering Plan',
    stage2_irrig_badge_hold: 'Reduce / Skip Irrigation',
    stage2_irrig_badge_dry: 'Check Moisture & Irrigate',
    stage2_irrig_badge_monitor: 'Light Check Only',
    stage2_irrig_msg_hold: '{rain} mm rain expected over the next 7 days (above {threshold} mm threshold). Hold irrigation and keep field drainage channels clear.',
    stage2_irrig_msg_dry: 'Only {rain} mm rain expected in the next 7 days. Check root-zone moisture and give protective irrigation if soil is dry.',
    stage2_irrig_msg_normal: 'Light rain ({rain} mm) expected over 7 days. Check topsoil moisture by hand before watering.',
    stage2_irrig_msg_unavailable: 'Live weather forecast is currently unavailable. Check soil moisture 5–8 cm deep by hand before watering.',
    stage2_irrig_heat_note: 'Warm temperatures up to {temp}°C expected — prefer early morning or late evening watering to cut evaporation.',
    stage2_irrig_active_stage_tpl: 'Active irrigation phase: {stage}',
    stage2_irrig_soil_heavy: '{soil} soil holds moisture longer — avoid standing water and space irrigations further apart.',
    stage2_irrig_soil_light: '{soil} soil drains quickly — give lighter, more frequent watering during dry spells.',
    stage2_irrig_soil_balanced: '{soil} soil holds balanced moisture — irrigate when topsoil begins drying.',
    stage2_irrig_drip_mismatch: 'Note: Drip/sprinkler selected, but {crop} is typically basin/surface irrigated unless using specialized drip.',
    stage2_sym_heading: 'Safe Leaf & Plant Symptom Check',
    stage2_sym_desc: 'Select visible field signs below for safe cultural first steps and Soil Health Card cross-checks.',
    stage2_sym_nondiag_tag: 'Reference guide · Not a diagnosis',
    stage2_sym_checked_for_tpl: 'Checked for: {crop}',
    stage2_sym_uncertainty_note: 'Visual leaf signs can overlap across nutrient deficiency, moisture stress, and early pests or disease. Confirm locally before spraying.',
    stage2_sym_opt_leaf_spot_title: 'Brown or grey spots on leaves',
    stage2_sym_opt_leaf_spot_desc: 'Spindle spots, yellow margins, or damp leaf patches.',
    stage2_sym_opt_yellowing_title: 'Uniform pale green or yellowing leaves',
    stage2_sym_opt_yellowing_desc: 'Leaves paling overall without distinct dark spots.',
    stage2_sym_opt_wilting_title: 'Daytime wilting or waterlogged roots',
    stage2_sym_opt_wilting_desc: 'Drooping leaves despite moist or dry soil.',
    stage2_sym_opt_chewing_title: 'Chewed leaves, holes, or leaf curling',
    stage2_sym_opt_chewing_desc: 'Notched leaf edges, curling tips, or insect signs.',
    stage2_sym_none_selected: 'Tick one or more visible plant signs above to view safe non-chemical first steps.',
    stage2_sym_causes_label: 'Possible factors:',
    stage2_sym_steps_label: 'Safe first steps:',
    stage2_sym_shc_low_n: 'Soil Health Card cross-check: Your entered Nitrogen or Organic Carbon is low, which frequently contributes to uniform yellowing.',
    stage2_sym_shc_ph: 'Soil Health Card cross-check: Entered soil pH is outside neutral range, which can reduce nutrient uptake.',
    stage2_sym_guides: {
      leaf_spot: {
        title: 'Fungal / Leaf Spot Symptoms (Illustrative)',
        causes: ['High humidity or prolonged leaf wetness', 'Dense plant spacing reducing airflow'],
        steps: [
          'Inspect nearby plants to check if spots are spreading.',
          'Avoid overhead irrigation late in the evening so leaves dry faster.',
          'Remove and dispose of severely dried lower leaves away from the field.',
          'Consult your local Raitha Samparka Kendra / agriculture officer before any treatment.'
        ]
      },
      yellowing_chlorosis: {
        title: 'Possible Nutrient Deficiency / Chlorosis (Illustrative)',
        causes: ['Low soil nitrogen or organic carbon', 'Waterlogging affecting root uptake'],
        steps: [
          'Check soil drainage and avoid standing water where not required.',
          'Compare leaf symptoms against your Soil Health Card nutrient levels.',
          'Ask a local agriculture officer before applying any foliar feed or fertiliser.'
        ]
      },
      wilting_stress: {
        title: 'Moisture or Root Stress Check (Illustrative)',
        causes: ['Standing water suffocating roots', 'Prolonged dry soil or sudden midday heat'],
        steps: [
          'Check soil moisture 5–8 cm below the surface before deciding to irrigate.',
          'If soil is muddy, open drainage furrows immediately instead of watering.',
          'Show an affected whole plant sample to your local RSK or KVK specialist.'
        ]
      },
      chewing_curling: {
        title: 'Insect Feeding or Leaf Curl Check (Illustrative)',
        causes: ['Sap-sucking insects or leaf-eating caterpillars', 'Weeds harbouring pests along field bunds'],
        steps: [
          'Inspect the underside of affected leaves early in the morning.',
          'Keep field bunds weed-free and safely remove isolated curled or egg-bearing leaves.',
          'Never apply insecticides without dosage and safety advice from an agriculture officer or Kisan Call Centre (1800-180-1551).'
        ]
      }
    },
    stage2_safety_title: 'Chemical & Pesticide Safety Notice',
    stage2_safety_body: 'AgroGuide never prescribes pesticide chemicals or dosages. Always confirm symptoms with your local Raitha Samparka Kendra (RSK), agriculture officer, or Kisan Call Centre (1800-180-1551) before spraying.',
    stage2_speech_tpl: 'During cultivation guide for {crop}. {day}. {stage}. Irrigation advice: {irrigation}',

    /* Stage 3: Before Harvest */
    stage3_eyebrow: '3. Before Harvest',
    stage3_heading: 'Harvest Timing & Nearby APMC Check',
    stage3_intro: 'Check your harvest window, drying weather, and nearby APMC rates.',
    stage3_label_crop: 'Crop nearing harvest',
    stage3_window_label: 'Estimated harvest window (based on your sowing date)',
    stage3_badge_ready_window: 'In harvest window',
    stage3_badge_overdue: 'Harvest window reached — check field',
    stage3_badge_days_left_tpl: 'About {days} days to harvest window',
    stage3_window_dates_tpl: 'Window: {start} to {end} (expected around {expected})',
    stage3_weather_window_label: '7-day harvest & drying weather',
    stage3_weather_dry_badge: 'Dry drying window',
    stage3_weather_dry_msg: 'Forecast shows low rain ({rain} mm over 7 days), suitable for harvesting and sun-drying if the crop is mature.',
    stage3_weather_rain_badge: 'Rain delay risk',
    stage3_weather_rain_msg: 'Forecast expects {rain} mm over 7 days (up to {maxRain} mm/day). Protect cut produce from dampness or wait for a clearer spell if pods/grains are still intact.',
    stage3_weather_mod_badge: 'Light showers possible',
    stage3_weather_mod_msg: 'Moderate rain ({rain} mm over 7 days) is forecast. Keep tarpaulins ready for grain drying.',
    stage3_weather_unavail: 'Live 7-day weather forecast is unavailable right now. Check local sky conditions before cutting.',
    stage3_ready_heading: 'Field maturity & safe drying checklist',
    stage3_maturity_heading_tpl: 'Signs {crop} is nearing harvest',
    stage3_storage_note: 'Dry grain thoroughly on a clean tarpaulin or raised floor before bagging so moisture does not spoil quality at the mandi.',
    stage3_maturity_signs: {
      rice: [
        '80–85% of grains in the panicle have turned golden straw-coloured.',
        'Lower leaves start yellowing and grains feel firm when pressed between fingers.',
        'Drain standing water 7–10 days before cutting for cleaner, drier grain.'
      ],
      wheat: [
        'Stalks and ears turn golden yellow and leaves dry naturally.',
        'Grains feel hard and do not indent easily with a thumbnail.'
      ],
      maize: [
        'Outer husk of the cob turns pale brown and dry while silks dry completely.',
        'A small black layer forms at the tip where kernels attach to the cob.'
      ],
      cotton: [
        'Bolls crack open fully showing fluffy dry white lint.',
        'Pick in dry morning/afternoon hours after dew evaporates; keep clean and stained cotton separate.'
      ],
      sugarcane: [
        'Lower leaves dry up and cane sounds metallic when tapped.',
        'Confirm sugar-factory cutting order and brix reading before harvesting.'
      ],
      groundnut: [
        'Leaves turn yellow and drop; inner shell shows dark brown veins when pods are opened.',
        'Soil should have light friability so pods lift cleanly without snapping.'
      ],
      ragi: [
        'Earheads turn brown and hard grains shed easily when rubbed between palms.',
        'Cut earheads in dry weather and dry well before threshing.'
      ],
      chickpea: [
        'Leaves dry and drop and pods turn light straw-yellow with rattling dry seeds inside.'
      ],
      soybean: [
        'Over 90% of pods turn brown and leaves drop; harvest promptly to prevent pod shattering.'
      ],
      watermelon: [
        'Tendril closest to the fruit stem dries up and the bottom ground spot turns creamy yellow.',
        'Harvest gently with a short stem attached and avoid bruising during loading.'
      ],
      default: [
        'Check seed or pod firmness across several spots in the field, not just one border.',
        'Harvest during dry hours and avoid packing warm, damp produce.'
      ]
    },
    stage3_market_heading: 'Nearby APMC vs Govt MSP comparison',
    stage3_btn_check_apmc: 'Check live APMC rates',
    stage3_link_mandi_board: 'Open full mandi board ↓',
    stage3_msp_val_tpl: '{msp}/quintal ({year} official notification)',
    stage3_market_unavailable: 'No live or cached APMC rates loaded for {crop} yet. Tap "Check live APMC rates" or open the Mandi Board below.',
    stage3_above_msp_tpl: 'Top reported APMC rate is {diff}/qtl above MSP.',
    stage3_below_msp_tpl: 'Top reported APMC rate is {diff}/qtl below MSP — check procurement centres or nearby mandis.',
    stage3_best_market_tpl: 'Highest listed rate: {market} ({price}/qtl)',
    stage3_spread_tpl: 'Market spread: {spread}/qtl',
    stage3_speech_tpl: 'Before harvest summary for {crop}. {window}. {weather} {market}',

    /* Stage 4: After Harvest */
    stage4_eyebrow: '4. After Harvest',
    stage4_heading: 'Net Sale Proceeds & Farmer Support Schemes',
    stage4_intro: 'Estimate net earnings after mandi costs and check farmer support schemes.',
    stage4_calc_heading: 'Net Earnings After Transport & Mandi Costs',
    stage4_calc_tag: 'Your field inputs',
    stage4_calc_desc: 'Enter your harvested weight and actual transport or mandi charges.',
    stage4_label_qty: 'Quantity (quintals)',
    stage4_label_rate: 'Sale price per unit (₹ / quintal)',
    stage4_use_msp_btn_tpl: 'Use Govt MSP ({msp})',
    stage4_use_apmc_btn_tpl: 'Use APMC rate ({rate})',
    stage4_label_transport: 'Transportation cost (₹)',
    stage4_label_fees: 'Labour / mandi cost (₹)',
    stage4_label_storage: 'Other expenses (₹, optional)',
    stage4_enter_rate_prompt: 'Enter your quantity and sale price per quintal (or tap Use Govt MSP / APMC rate) to calculate net take-home.',
    stage4_rate_source_entered: 'Calculated using your entered sale price per unit.',
    stage4_rate_source_apmc_btn: 'Using reported APMC modal rate from {market} (you can edit above).',
    stage4_rate_source_apmc_tpl: 'Using top reported APMC modal rate from {market} (you can override above).',
    stage4_gross_label: 'Gross sale value',
    stage4_costs_label: 'Your post-harvest costs',
    stage4_net_label: 'Estimated net take-home',
    stage4_net_per_qtl_tpl: 'Effective net: {rate}/quintal',
    stage4_market_net_heading_tpl: 'Net take-home across reported APMC markets for {qty} qtl (using your same costs)',
    stage4_net_short: 'net',
    stage4_schemes_heading: 'Government Schemes & Insurance',
    stage4_schemes_verify_tag: 'Official Portals',
    stage4_label_category: 'Farmer Category',
    stage4_cat_small: 'Small Farmer (1–2 ha)',
    stage4_cat_marginal: 'Marginal Farmer (< 1 ha)',
    stage4_cat_other: 'All Farmers',
    stage4_schemes_disclaimer: 'Confirm scheme eligibility and subsidy amounts with your RSK or official portal.',
    stage4_scheme_benefit_label: 'Benefit:',
    stage4_scheme_elig_label: 'Eligibility:',
    stage4_scheme_docs_label: 'Typical documents:',
    stage4_scheme_visit_portal: 'Official portal',
    stage4_scheme_items: {
      pm_kisan: {
        name: 'PM-KISAN (Pradhan Mantri Kisan Samman Nidhi)',
        benefit: 'Income support of ₹6,000 per year in three ₹2,000 instalments to eligible farmer families.',
        eligibility: 'Cultivable landholding farmer families as per state land records and e-KYC verification.',
        documents: ['Aadhaar Card (e-KYC)', 'Land Record / RTC', 'Aadhaar-seeded Bank Passbook'],
        howToApply: 'Register or check instalment status via pmkisan.gov.in, CSC, or local revenue/agriculture office.'
      },
      pmfby: {
        name: 'PMFBY (Pradhan Mantri Fasal Bima Yojana)',
        benefit: 'Crop loss insurance coverage against prevented sowing, standing crop loss, and post-harvest calamities.',
        eligibility: 'Farmers growing notified crops in notified hoblis/blocks who enrol before seasonal cut-off dates.',
        documents: ['Aadhaar Card', 'Sowing Certificate / RTC', 'Bank Account Details'],
        howToApply: 'Enrol via pmfby.gov.in, crop-loan bank branch, or CSC before the Kharif/Rabi cut-off date.'
      },
      soil_health_card: {
        name: 'Soil Health Card Scheme',
        benefit: 'Free laboratory soil testing (pH, OC, N, P, K & micronutrients) with crop-wise nutrient advice.',
        eligibility: 'All farmers submitting soil samples through state agriculture offices or KVK centres.',
        documents: ['Farmer ID / Aadhaar', 'Survey / Plot Details'],
        howToApply: 'Submit soil samples at your nearest Raitha Samparka Kendra (RSK), KVK, or soil testing lab.'
      },
      karnataka_raitamitra: {
        name: 'Karnataka Raita Mitra / Krishi Bhagya & FRUITS Schemes',
        benefit: 'State subsidies for certified seeds, drip/sprinkler irrigation, farm ponds, and machinery.',
        eligibility: 'Karnataka farmers registered on the FRUITS portal with a valid Farmer ID (FID).',
        documents: ['FRUITS Farmer ID (FID)', 'RTC / Pahani', 'Aadhaar & Bank Passbook'],
        howToApply: 'Apply at your local Raitha Samparka Kendra (RSK) or via raitamitra.karnataka.gov.in.'
      }
    },
    stage4_speech_net_tpl: 'For {qty} quintals, gross sale is {gross}, costs are {costs}, and net take-home is {net}.',
    stage4_speech_tpl: 'After harvest summary for {crop}. {calc}',

    /* Footer */
    footer_tagline: 'From Seed to Sale',
    footer_note: 'AgroGuide shows estimates and starter crop guidance, not guarantees. Confirm with your local agriculture office or Raitha Samparka Kendra before sowing.',

    /* Everyday Farmer Crop Names, Durations & Simple Tips */
    crops: {
      rice: {
        name: 'Rice',
        duration: '110–140 days',
        tip: 'Keep 2–5 cm shallow water while plants branch out, and drain the field 10 days before harvest.'
      },
      wheat: {
        name: 'Wheat',
        duration: '115–135 days',
        tip: 'Give the first light watering about 21 days after sowing when the main roots begin growing.'
      },
      maize: {
        name: 'Maize',
        duration: '90–110 days',
        tip: 'Sow on raised ridges so rainwater drains away, and keep soil moist when tassels and cobs form.'
      },
      cotton: {
        name: 'Cotton',
        duration: '150–180 days',
        tip: 'Plough deeply before the monsoon and avoid extra urea so plants put energy into cotton bolls.'
      },
      sugarcane: {
        name: 'Sugarcane',
        duration: '300–360 days',
        tip: 'Plant healthy three-bud cane pieces in deep furrows and mound soil around stalks after 4 months.'
      },
      groundnut: {
        name: 'Groundnut',
        duration: '100–120 days',
        tip: 'Add gypsum when flowers appear so pods enter the soil easily and fill well.'
      },
      ragi: {
        name: 'Ragi',
        duration: '100–120 days',
        tip: 'Transplant 3-week-old seedlings evenly so plants branch well even in dry red soils.'
      },
      chickpea: {
        name: 'Chickpea',
        duration: '95–115 days',
        tip: 'Pinch off the soft growing tips 35–40 days after sowing to grow more side branches and pods.'
      },
      soybean: {
        name: 'Soybean',
        duration: '90–105 days',
        tip: 'Ask your local agriculture office about seed-coating powder before sowing to boost root growth.'
      },
      watermelon: {
        name: 'Watermelon',
        duration: '75–90 days',
        tip: 'Place dry straw under growing fruits to hold soil moisture and stop rot.'
      }
    }
  },

  /* ========================================================================
     KANNADA (ಕನ್ನಡ) — Everyday Farmer Language
     ======================================================================== */
  kn: {
    meta: {
      code: 'kn',
      nativeName: 'ಕನ್ನಡ',
      speechLang: 'kn-IN',
      pageTitle: 'AgroGuide – ಬೀಜದಿಂದ ಮಾರಾಟದವರೆಗೆ'
    },

    offline_banner: 'ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ. ನಿಮ್ಮ ಜಮೀನಿನ ವಿವರ, ಕನ್ನಡ ಭಾಷೆ ಮತ್ತು ಉಳಿಸಿದ ಬೆಳೆ ಮಾಹಿತಿ ಈಗಲೂ ಕೆಲಸ ಮಾಡುತ್ತವೆ.',
    voice_unavailable: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಕನ್ನಡ ಧ್ವನಿ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.',
    results_empty: 'ಸೂಕ್ತ ಬೆಳೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಭೂಮಿಯ ವಿವರಗಳನ್ನು ಬದಲಾಯಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',

    source_chip_sample: 'ಮಾದರಿ ಮಾಹಿತಿ',
    source_chip_live: 'Open-Meteo · ನೇರ',
    source_chip_cached: 'ಉಳಿಸಿದ ಮಾಹಿತಿ',
    source_chip_unavailable: 'ಲಭ್ಯವಿಲ್ಲ',
    source_chip_aria: 'ಮಾಹಿತಿ ಮೂಲ ಮತ್ತು ದಿನಾಂಕ ನೋಡಿ',
    source_panel_title: 'ಮಾಹಿತಿ ಮೂಲದ ವಿವರ',
    source_name_label: 'ಮೂಲ',
    source_url_label: 'ಮೂಲ ವೆಬ್‌ಸೈಟ್',
    source_report_date_label: 'ಮಾಹಿತಿ ದಿನಾಂಕ',
    source_retrieved_label: 'ಕೊನೆಯದಾಗಿ ಪಡೆದ ಸಮಯ',
    source_licence_label: 'ಬಳಕೆ ನಿಯಮಗಳು',
    source_status_label: 'ಮಾಹಿತಿ ಸ್ಥಿತಿ',
    source_close_btn: 'ಮುಚ್ಚಿ',
    source_not_available: 'ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ',
    source_terms_unverified: 'ಅಧಿಕೃತ ಮೂಲದಿಂದ ಪರಿಶೀಲಿಸಬೇಕು',
    status_live: 'ನೇರ (Live)',
    status_delayed: 'ತಡವಾದ ಮಾಹಿತಿ (Delayed)',
    status_cached: 'ಉಳಿಸಿದ ಮಾಹಿತಿ (Cached)',
    status_historical: 'ಹಿಂದಿನ ಮಾಹಿತಿ (Historical)',
    status_sample: 'ಮಾದರಿ (Sample)',
    status_unavailable: 'ಲಭ್ಯವಿಲ್ಲ (Unavailable)',

    brand_name: 'AgroGuide',
    brand_tagline_short: 'ಬೀಜದಿಂದ ಮಾರಾಟದವರೆಗೆ',
    nav_home: 'ಮುಖಪುಟ',
    nav_my_farm: 'ನನ್ನ ಜಮೀನು',
    nav_stage_before: '1. ಬಿತ್ತನೆಗೆ ಮುನ್ನ',
    nav_stage_during: '2. ಬೆಳೆಯುವ ಹಂತ',
    nav_stage_before_harvest: '3. ಕಟಾವಿಗೆ ಮುನ್ನ',
    nav_stage_after_harvest: '4. ಕಟಾವಿನ ನಂತರ',
    nav_cta: 'ಬೆಳೆ ಹುಡುಕಿ',
    nav_toggle_aria: 'ನ್ಯಾವಿಗೇಷನ್ ಮೆನು ತೆರೆಯಿರಿ',
    lang_select_aria: 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',

    hero_eyebrow: 'AgroGuide – ಬೀಜದಿಂದ ಮಾರಾಟದವರೆಗೆ',
    hero_headline: 'ನಿಮ್ಮ ಕಠಿಣ ಶ್ರಮಕ್ಕೆ ಉತ್ತಮ ಬೆಳೆ ಫಲ ಸಿಗಬೇಕು.',
    hero_subtitle: 'ರೈತರಿಗೆ ಉತ್ತಮ ನಿರ್ಧಾರಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳಲು ನೆರವಾಗುವ ಸ್ಮಾರ್ಟ್ ಬೆಳೆ ಶಿಫಾರಸುಗಳು ಮತ್ತು ಪ್ರಾಯೋಗಿಕ ಕೃಷಿ ಮಾರ್ಗದರ್ಶನ.',
    hero_btn_find: 'ಬೆಳೆ ಹುಡುಕಿ',
    hero_btn_dashboard: 'ನನ್ನ ಜಮೀನು',

    dash_heading: 'ಜಮೀನು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    dash_subtitle: 'ನಿಮ್ಮ ಜಮೀನಿನ ಸಾರಾಂಶ, ಹವಾಮಾನ ಮತ್ತು ಕೃಷಿಯ 4 ಹಂತಗಳು.',
    dash_listen_btn: 'ಕೇಳಿ',
    dash_speech_tpl: '{district}, {state}, {acres} ಎಕರೆ ಜಮೀನಿನ ಸಾರಾಂಶ. {weather}. {market}.',
    dash_farm_label: 'ನನ್ನ ಜಮೀನು',
    dash_farm_edit: 'ವಿವರ ಬದಲಿಸಿ',
    dash_weather_label: 'ಹವಾಮಾನ ಸಾರಾಂಶ',
    dash_weather_unavailable: 'ಈಗ ಹವಾಮಾನ ಮಾಹಿತಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ.',
    dash_weather_live_tpl: 'ಈಗ {temp}°C · ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ {rain} ಮಿ.ಮೀ. ಮಳೆ ನಿರೀಕ್ಷೆ ({loc}).',
    dash_market_label: 'ಇತ್ತೀಚಿನ ಮಂಡಿ ದರ',
    dash_market_unavailable: 'ದೈನಂದಿನ ಮಂಡಿ ದರಗಳು ಪ್ರಸ್ತುತ ಲಭ್ಯವಿಲ್ಲ.',
    dash_market_open: 'ಮಂಡಿ ದರ ಪಟ್ಟಿ ನೋಡಿ →',
    dash_alerts_label: 'ಕೃಷಿ ಸೂಚನೆಗಳು',
    dash_alerts_none: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಯಾವುದೇ ತೀವ್ರ ಹವಾಮಾನ ಎಚ್ಚರಿಕೆ ಇಲ್ಲ. ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಮಣ್ಣಿನ ತೇವಾಂಶ ನೋಡಿ.',

    weather_heading: 'ಹವಾಮಾನ ಮತ್ತು ಬಿತ್ತನೆ ಸಲಹೆಗಾರ',
    weather_desc: 'ನಿಮ್ಮ ಜಿಲ್ಲೆ ಅಥವಾ ಹಳ್ಳಿಯ 7 ದಿನಗಳ ಹವಾಮಾನ ಮತ್ತು ಬಿತ್ತನೆ ಮಾರ್ಗದರ್ಶಿ.',
    weather_location_label: 'ಹವಾಮಾನ ಸ್ಥಳ:',
    weather_location_note: 'ಜಿಲ್ಲಾ ಕೇಂದ್ರದ ಹವಾಮಾನವು ನಿಮ್ಮ ಹಳ್ಳಿಗಿಂತ ಸ್ವಲ್ಪ ಭಿನ್ನವಾಗಿರಬಹುದು. ಅಗತ್ಯವಿದ್ದರೆ ನಿಮ್ಮ ಊರಿನ ಹೆಸರು ನಮೂದಿಸಿ.',
    weather_village_placeholder: 'ಗ್ರಾಮ ಅಥವಾ ಪಟ್ಟಣ ನಮೂದಿಸಿ (ಉದಾ: Maddur)',
    weather_btn_update_loc: 'ಸ್ಥಳ ಬದಲಿಸಿ',
    weather_btn_reset_loc: 'ಜಿಲ್ಲೆ ಬಳಸಿ',
    weather_btn_refresh: 'ಹವಾಮಾನ ನವೀಕರಿಸಿ',
    weather_loading: '7 ದಿನಗಳ ಹವಾಮಾನ ಮುನ್ಸೂಚನೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ...',
    weather_cached_banner: '{date} ರಂದು ಉಳಿಸಿದ ಮುನ್ಸೂಚನೆಯನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ. ಇದು ಈಗಿನ ಹವಾಮಾನಕ್ಕಿಂತ ಭಿನ್ನವಾಗಿರಬಹುದು.',
    weather_fetch_error: 'Open-Meteo ಸಂಪರ್ಕಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ ಮತ್ತು ಉಳಿಸಿದ ಹವಾಮಾನ ಮಾಹಿತಿ ಇಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    location_not_found: 'ಆ ಊರು ಪತ್ತೆಯಾಗಲಿಲ್ಲ. ಪ್ರಸ್ತುತ ಜಿಲ್ಲೆಯ ಸ್ಥಳವನ್ನೇ ಉಳಿಸಲಾಗಿದೆ.',
    weather_current_temp: 'ಪ್ರಸ್ತುತ ಉಷ್ಣತೆ',
    weather_7day_rain: '7 ದಿನಗಳ ಒಟ್ಟು ಮಳೆ',
    weather_temp_range: 'ಕನಿಷ್ಠ / ಗರಿಷ್ಠ',
    weather_rain_prob: 'ಗರಿಷ್ಠ ಮಳೆ ಸಾಧ್ಯತೆ',
    weather_period_label: 'ಮುನ್ಸೂಚನೆ ಅವಧಿ:',
    weather_daily_heading: '7 ದಿನಗಳ ದೈನಂದಿನ ಮುನ್ಸೂಚನೆ',
    weather_day_col: 'ದಿನಾಂಕ',
    weather_minmax_col: 'ಕನಿಷ್ಠ / ಗರಿಷ್ಠ',
    weather_rain_col: 'ಮಳೆ',
    weather_prob_col: 'ಸಾಧ್ಯತೆ',
    sow_advisory_label: 'ಬಿತ್ತನೆ ಸಲಹೆ',
    sow_advisory_now: 'ಈಗ ಬಿತ್ತನೆ ಮಾಡಬಹುದು (ಮಣ್ಣಿನ ತೇವಾಂಶ ಸರಿಯಿದ್ದರೆ)',
    sow_advisory_wait: 'ಬಿತ್ತನೆಗೆ ಸ್ವಲ್ಪ ಕಾಯಿರಿ',
    sow_reason_good: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಮಧ್ಯಮ ಉಷ್ಣತೆ ({minT}–{maxT}°C) ಮತ್ತು {rain} ಮಿ.ಮೀ. ಮಳೆ ಇದ್ದು, ಭಾರಿ ಮಳೆ ಅಥವಾ ಬಿಸಿಗಾಳಿ ಎಚ್ಚರಿಕೆ ಇಲ್ಲ.',
    sow_reason_hazard: 'ಕಾಯಲು ಕಾರಣ: {reasons}',
    sow_limitation_note: 'ಮಿತಿ: {loc} ನ 7 ದಿನಗಳ ಮುನ್ಸೂಚನೆ ಆಧರಿಸಿದೆ; ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಜಮೀನಿನ ತೇವಾಂಶ ಮತ್ತು ತಳಿಯ ಅಗತ್ಯ ಪರಿಶೀಲಿಸಿ.',
    warn_heavy_rain: 'ಭಾರಿ ಮಳೆ ನಿರೀಕ್ಷೆ (ಒಂದೇ ದಿನದಲ್ಲಿ {maxRain} ಮಿ.ಮೀ.; ಮಿತಿ ≥ 64.5 ಮಿ.ಮೀ.)',
    warn_extreme_heat: 'ತೀವ್ರ ಬಿಸಿಲು ನಿರೀಕ್ಷೆ ({maxTemp}°C ವರೆಗೆ; ಮಿತಿ ≥ 40°C)',
    warn_dry_spell: 'ಒಣ ಹವೆ (ಮುಂಗಾರು/ಕಡಿಮೆ ನೀರಿನ ಬಿತ್ತನೆಗೆ 7 ದಿನಗಳಲ್ಲಿ ಕೇವಲ {totalRain} ಮಿ.ಮೀ. ಮಳೆ)',
    warn_none: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ತೀವ್ರ ಹವಾಮಾನ ಎಚ್ಚರಿಕೆ ಇಲ್ಲ.',
    weather_speech_tpl: '{loc} ಹವಾಮಾನ. ಈಗಿನ ಉಷ್ಣತೆ {temp} ಡಿಗ್ರಿ. 7 ದಿನಗಳಲ್ಲಿ {rain} ಮಿಲಿಮೀಟರ್ ಮಳೆ ನಿರೀಕ್ಷೆ. ಬಿತ್ತನೆ ಸಲಹೆ: {advisory}. {reason}',

    journey_heading: 'ಕೃಷಿಯ 4 ಹಂತಗಳು',
    stage_active_badge: 'ಈಗ ಲಭ್ಯವಿದೆ',
    stage_upcoming_badge: 'ಮುಂದೆ ಬರಲಿದೆ',
    stage1_title: '1. ಬಿತ್ತನೆಗೆ ಮುನ್ನ',
    stage1_desc: 'ಮಣ್ಣು, ಹಂಗಾಮು, ಮಳೆ ಮತ್ತು ನೀರಿಗೆ ತಕ್ಕ ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ.',
    stage2_title: '2. ಬೆಳೆಯುವ ಹಂತ',
    stage2_desc: 'ಬೆಳೆ ವೇಳಾಪಟ್ಟಿ, ನೀರಾವರಿ ಸಲಹೆ ಮತ್ತು ಎಲೆ ರೋಗದ ಪರಿಶೀಲನೆ.',
    stage3_title: '3. ಕಟಾವಿಗೆ ಮುನ್ನ',
    stage3_desc: 'ಕಟಾವು ಸಮಯ ಮತ್ತು ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ ಹೋಲಿಕೆ.',
    stage4_title: '4. ಕಟಾವಿನ ನಂತರ',
    stage4_desc: 'ಸಾಗಣೆ ವೆಚ್ಚದ ನಂತರದ ನಿವ್ವಳ ಆದಾಯ ಮತ್ತು ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು.',

    profile_heading: 'ನನ್ನ ಜಮೀನಿನ ವಿವರಗಳು',
    profile_desc: 'ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲಿಯೇ ತಾನಾಗಿ ಉಳಿಯುತ್ತದೆ. ಲಾಗಿನ್ ಬೇಕಿಲ್ಲ.',
    label_state: 'ರಾಜ್ಯ',
    label_district: 'ಜಿಲ್ಲೆ',
    label_land_size: 'ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)',
    acres_unit: 'ಎಕರೆ',
    profile_saved: 'ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    profile_listen_btn: 'ಕೇಳಿ',
    profile_speech_tpl: 'ಉಳಿಸಿದ ಜಮೀನು: {district}, {state}, {acres} ಎಕರೆ.',

    states: {
      karnataka: 'ಕರ್ನಾಟಕ',
      maharashtra: 'ಮಹಾರಾಷ್ಟ್ರ',
      andhra_pradesh: 'ಆಂಧ್ರ ಪ್ರದೇಶ',
      telangana: 'ತೆಲಂಗಾಣ',
      tamil_nadu: 'ತಮಿಳುನಾಡು',
      other: 'ಇತರೆ ರಾಜ್ಯ'
    },

    finder_badge: '1. ಬಿತ್ತನೆಗೆ ಮುನ್ನ',
    finder_heading: 'ನನ್ನ ಬೆಳೆ ಹುಡುಕಿ',
    finder_desc: 'ನಿಮ್ಮ ಮಣ್ಣು, ಹಂಗಾಮು, ಮಳೆ ಮತ್ತು ನೀರಿನ ಲಭ್ಯತೆಯನ್ನು ನಮೂದಿಸಿ ಅಗ್ರ 3 ಸೂಕ್ತ ಬೆಳೆಗಳನ್ನು ನೋಡಿ.',
    label_soil: 'ಮಣ್ಣಿನ ಪ್ರಕಾರ',
    hint_soil: 'ನಿಮ್ಮ ಜಮೀನಿನಲ್ಲಿರುವ ಪ್ರಮುಖ ಮಣ್ಣಿನ ವಿಧವನ್ನು ಆರಿಸಿ.',
    label_season: 'ಬೆಳೆ ಹಂಗಾಮು',
    label_rainfall: 'ವಾರ್ಷಿಕ ಮಳೆ',
    unit_mm: 'ಮಿ.ಮೀ.',
    label_water: 'ನೀರಿನ ಲಭ್ಯತೆ',
    hint_water: 'ಕಾಲುವೆ, ಬೋರ್‌ವೆಲ್ ಮತ್ತು ಕೃಷಿ ಹೊಂಡದ ನೀರು.',
    btn_recommend: 'ಬೆಳೆಗಳನ್ನು ಶಿಫಾರಸು ಮಾಡಿ',
    soil_guide_toggle: 'ನಿಮ್ಮ ಮಣ್ಣಿನ ಪ್ರಕಾರ ತಿಳಿಯುವುದು ಮತ್ತು ಉಚಿತ ಮಣ್ಣು ಕಾರ್ಡ್ ಪಡೆಯುವುದು ಹೇಗೆ',
    soil_guide_intro: 'ಮಣ್ಣಿನ ಬಣ್ಣ ಮತ್ತು ಸ್ಪರ್ಶದ ಆಧಾರದಲ್ಲಿ ಹತ್ತಿರದ ಆಯ್ಕೆ ಆರಿಸಿ:',
    soil_guide_red: 'ಕೆಂಪು ಮಣ್ಣು: ಕೆಂಪು-ಕಂದು ಬಣ್ಣ, ನೀರು ಬೇಗ ಬಸಿಯುತ್ತದೆ (ಮಂಡ್ಯ/ತುಮಕೂರು/ಕೋಲಾರ ಒಣಭೂಮಿಯಲ್ಲಿ ಸಾಮಾನ್ಯ).',
    soil_guide_black: 'ಕಪ್ಪು ಮಣ್ಣು: ನೀರು ಹಿಡಿದಿಡುವ ಜಿಗುಟಾದ ಕಪ್ಪು ಮಣ್ಣು, ಒಣಗಿದಾಗ ಬಿರುಕು ಬಿಡುತ್ತದೆ.',
    soil_guide_alluvial: 'ಮೆಕ್ಕಲು ಮಣ್ಣು: ನದಿ ಮತ್ತು ಕಾಲುವೆ ಬದಿಯ ಫಲವತ್ತಾದ ಗೋಡು ಮಣ್ಣು.',
    soil_guide_clay_loam: 'ಜೇಡಿ ಮಿಶ್ರಿತ ಗೋಡು ಮಣ್ಣು: ಮೃದುವಾದ ಕಡುಕಂದು ಸಮತೋಲಿತ ಮಣ್ಣು.',
    soil_guide_laterite: 'ಲ್ಯಾಟರೈಟ್ ಮಣ್ಣು: ಕರಾವಳಿ/ಮಲೆನಾಡಿನ ಕಲ್ಲುಮಿಶ್ರಿತ ಕೆಂಪು-ಕಿತ್ತಳೆ ಮಣ್ಣು.',
    soil_guide_sandy: 'ಮರಳು ಮಣ್ಣು: ಬೇಗ ಒಣಗುವ ಸಡಿಲ ಮರಳು ಮಿಶ್ರಿತ ಮಣ್ಣು.',
    soil_guide_shc_tip: 'ಲ್ಯಾಬ್ pH, N, P, K ಮತ್ತು ಸಾವಯವ ಇಂಗಾಲ (OC) ಪರೀಕ್ಷೆಗೆ ನಿಮ್ಮ ಹತ್ತಿರದ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK) ಅಥವಾ KVK ಗೆ ಮಣ್ಣಿನ ಮಾದರಿ ನೀಡಿ (soilhealth.dac.gov.in).',
    label_irrigation_source: 'ನೀರಾವರಿ ಮೂಲ (ಐಚ್ಛಿಕ)',
    hint_irrigation_source: 'ನೀರಿನ ಕೊರತೆಯ ಅಪಾಯಗಳನ್ನು ಗುರುತಿಸಲು ನೆರವಾಗುತ್ತದೆ (ಗೊತ್ತಿಲ್ಲದಿದ್ದರೆ ಖಾಲಿ ಬಿಡಿ).',
    irrigation_opts: {
      any: 'ನಮೂದಿಸಿಲ್ಲ / ಯಾವುದೇ',
      rainfed: 'ಮಳೆಯಾಶ್ರಿತ ಮಾತ್ರ (ಮುಂಗಾರು)',
      canal: 'ಕಾಲುವೆ ನೀರಾವರಿ',
      borewell: 'ಬೋರ್‌ವೆಲ್ / ತೆರೆದ ಬಾವಿ',
      farm_pond: 'ಕೃಷಿ ಹೊಂಡ / ಕೆರೆ',
      drip_sprinkler: 'ಹನಿ / ತುಂತುರು ನೀರಾವರಿ'
    },
    label_sowing_date: 'ಬಿತ್ತನೆ ಮಾಡುವ ದಿನಾಂಕ',
    hint_sowing_date: 'ಸೂಕ್ತ ಬೆಳೆಗಳ ಕಟಾವು ತಿಂಗಳನ್ನು ಅಂದಾಜಿಸಲು ಬಳಸಲಾಗುತ್ತದೆ.',
    label_shc: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ (ಐಚ್ಛಿಕ)',
    btn_shc_toggle: 'N / P / K / pH / OC ಸೇರಿಸಿ',
    shc_n_label: 'ಸಾರಜನಕ N',
    shc_p_label: 'ರಂಜಕ P',
    shc_k_label: 'ಪೊಟ್ಯಾಷ್ K',
    shc_ph_label: 'ಮಣ್ಣಿನ pH',
    shc_oc_label: 'ಸಾವಯವ ಇಂಗಾಲ (%)',
    hint_shc: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ ವಿವರಗಳು ಮೂಲ ಬೆಳೆ ಅಂಕವನ್ನು ಬದಲಾಯಿಸದೆ ಮಣ್ಣಿನ ಸ್ಥಿತಿ ಮತ್ತು ಸಲಹೆ ನೀಡುತ್ತವೆ.',
    soil_interp_heading: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ ವಿವರಣೆ (ICAR ಮಾರ್ಗಸೂಚಿ)',
    soil_interp_param: {
      ph: 'ಮಣ್ಣಿನ pH',
      oc: 'ಸಾವಯವ ಇಂಗಾಲ (OC)',
      n: 'ಸಾರಜನಕ (N)',
      p: 'ರಂಜಕ (P)',
      k: 'ಪೊಟ್ಯಾಷ್ (K)'
    },
    soil_interp_levels: {
      strongly_acidic: 'ತೀವ್ರ ಆಮ್ಲೀಯ',
      slightly_acidic: 'ಸ್ವಲ್ಪ ಆಮ್ಲೀಯ',
      neutral: 'ತಟಸ್ಥ (ಉತ್ತಮ)',
      mildly_alkaline: 'ಸ್ವಲ್ಪ ಕ್ಷಾರೀಯ',
      strongly_alkaline: 'ತೀವ್ರ ಕ್ಷಾರೀಯ',
      low: 'ಕಡಿಮೆ',
      medium: 'ಮಧ್ಯಮ',
      high: 'ಹೆಚ್ಚು'
    },
    soil_interp_advice: {
      ph_strongly_acidic: '5.5 ಕ್ಕಿಂತ ಕಡಿಮೆ: ಬಿತ್ತನೆಗೆ ಮುನ್ನ RSK ಯಲ್ಲಿ ಸುಣ್ಣದ ಅಗತ್ಯ ಪರಿಶೀಲಿಸಿ.',
      ph_slightly_acidic: '5.5–6.4: ರಾಗಿ, ಶೇಂಗಾ, ಭತ್ತಕ್ಕೆ ಸೂಕ್ತ; ಇತರೆ ಬೆಳೆಗಳನ್ನು ಗಮನಿಸಿ.',
      ph_neutral: '6.5–7.5: ಬಹುತೇಕ ಬೆಳೆಗಳಿಗೆ ಪೋಷಕಾಂಶ ಹೀರಿಕೊಳ್ಳಲು ಉತ್ತಮ.',
      ph_mildly_alkaline: '7.6–8.5: ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ / ಹಸಿರೆಲೆ ಗೊಬ್ಬರ ಸೇರಿಸಿ.',
      ph_strongly_alkaline: '8.5 ಕ್ಕಿಂತ ಹೆಚ್ಚು: ಜಿಪ್ಸಂ ಮತ್ತು ಸಾವಯವ ಗೊಬ್ಬರದ ಬಗ್ಗೆ RSK/KVK ಕೇಳಿ.',
      oc_low: '0.50% ಕ್ಕಿಂತ ಕಡಿಮೆ: ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ, ಕಾಂಪೋಸ್ಟ್ ಅಥವಾ ಹಸಿರೆಲೆ ಗೊಬ್ಬರ ಹಾಕಿ.',
      oc_medium: '0.50–0.75%: ಸಾವಯವ ಗೊಬ್ಬರದೊಂದಿಗೆ ತೇವಾಂಶ ಕಾಪಾಡಿ.',
      oc_high: '0.75% ಕ್ಕಿಂತ ಹೆಚ್ಚು: ಉತ್ತಮ ಸಾವಯವ ಅಂಶವಿದೆ.',
      n_low: '280 kg/ha ಗಿಂತ ಕಡಿಮೆ: ದ್ವಿದಳ ಧಾನ್ಯ ಬೆಳೆ ಆವರ್ತನೆ ಮತ್ತು RSK ಸಲಹೆ ಪಡೆಯಿರಿ.',
      n_medium: '280–560 kg/ha: ಮಧ್ಯಮ ಸಾರಜನಕ ಮಟ್ಟ.',
      n_high: '560 kg/ha ಗಿಂತ ಹೆಚ್ಚು: ಹೆಚ್ಚುವರಿ ಯೂರಿಯಾ ತಪ್ಪಿಸಿ.',
      p_low: '10 kg/ha ಗಿಂತ ಕಡಿಮೆ: ಬೇರು ಬೆಳವಣಿಗೆಗೆ RSK ಯಲ್ಲಿ ರಂಜಕ ಪ್ರಮಾಣ ಕೇಳಿ.',
      p_medium: '10–25 kg/ha: ಸಾಕಷ್ಟು ರಂಜಕ ಲಭ್ಯವಿದೆ.',
      p_high: '25 kg/ha ಗಿಂತ ಹೆಚ್ಚು: ಹೆಚ್ಚುವರಿ DAP ತಪ್ಪಿಸಿ.',
      k_low: '108 kg/ha ಗಿಂತ ಕಡಿಮೆ: RSK ಯಲ್ಲಿ ಪೊಟ್ಯಾಷ್ ಪ್ರಮಾಣ ಪರಿಶೀಲಿಸಿ.',
      k_medium: '108–280 kg/ha: ಸಮತೋಲಿತ ಪೊಟ್ಯಾಷ್ ಮಟ್ಟ.',
      k_high: '280 kg/ha ಗಿಂತ ಹೆಚ್ಚು: ಸಾಕಷ್ಟು ಪೊಟ್ಯಾಷ್ ಲಭ್ಯವಿದೆ.'
    },
    soil_interp_expert_warn: 'ಸಲಹೆ: ಕೆಲವು ಮೌಲ್ಯಗಳು ಸಾಮಾನ್ಯ ಮಿತಿಯ ಹೊರಗಿವೆ. ನಿಖರ ಗೊಬ್ಬರ/ಸುಣ್ಣ/ಜಿಪ್ಸಂ ಪ್ರಮಾಣವನ್ನು ಸ್ಥಳೀಯ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK) ಅಥವಾ KVK ಯಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.',
    soil_interp_safe_note: 'ಪ್ರಮಾಣಿತ ICAR ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ ಮಿತಿಗಳ ಆಧಾರದಲ್ಲಿದೆ. ನಿಖರ ಪ್ರಮಾಣಕ್ಕಾಗಿ RSK/KVK ಸಂಪರ್ಕಿಸಿ.',
    btn_refresh_market: 'ದರ ನವೀಕರಿಸಿ',
    source_chip_historical: 'ಹಳೆಯ ದಾಖಲೆ',
    source_chip_delayed: 'Agmarknet · ತಡವಾದ ವರದಿ',
    source_chip_market_live: 'Agmarknet · ವರದಿ',
    dash_market_live_tpl: '{crop}: {market} ನಲ್ಲಿ ಮಾದರಿ ದರ {price}/ಕ್ವಿಂಟಾಲ್ ({date}).',
    results_rules_note: 'ಮೊದಲು ಭೂಮಿಗೆ ಹೊಂದಾಣಿಕೆ ನಿಯಮ: 55% ಕ್ಕಿಂತ ಕಡಿಮೆ ಹೊಂದಾಣಿಕೆಯ ಬೆಳೆಗಳನ್ನು ದರ ಹೆಚ್ಚಿದ್ದರೂ ಕೈಬಿಡಲಾಗುತ್ತದೆ. ಬೆಲೆ ಅಪಾಯಕ್ಕೆ ಕಟಾವು ತಿಂಗಳ ಕನಿಷ್ಠ 3 ವರ್ಷದ ಮಾಹಿತಿ ಬೇಕು (CV < 10% ಕಡಿಮೆ, 10–20% ಮಧ್ಯಮ, > 20% ಹೆಚ್ಚು).',
    scoring_how_title: 'ಈ ಶಿಫಾರಸನ್ನು ಹೇಗೆ ಲೆಕ್ಕಹಾಕಲಾಗಿದೆ?',
    scoring_how_desc: 'ಪ್ರತಿ ಬೆಳೆಯನ್ನು 100 ಅಂಕಗಳಿಗೆ ಅಳೆಯಲಾಗುತ್ತದೆ: ಮಣ್ಣಿನ ಹೊಂದಾಣಿಕೆ (30 ಅಂಕ), ಹಂಗಾಮು ಹೊಂದಾಣಿಕೆ (30 ಅಂಕ), ವಾರ್ಷಿಕ ಮಳೆ (25 ಅಂಕ) ಮತ್ತು ನೀರಿನ ಲಭ್ಯತೆ (15 ಅಂಕ). 55% ಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂಕ ಪಡೆದ ಬೆಳೆಗಳನ್ನು ಕೈಬಿಡಲಾಗುತ್ತದೆ; ಆದ್ದರಿಂದ ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ಹೆಚ್ಚಿದ್ದರೂ ಸೂಕ್ತವಲ್ಲದ ಬೆಳೆಗಳನ್ನು ಶಿಫಾರಸು ಮಾಡುವುದಿಲ್ಲ.',
    market_unavailable_notice: 'ದೃಢೀಕೃತ ನೇರ APMC ಮಂಡಿ ದರಗಳು ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ಸರ್ಕಾರಿ MSP ದರಗಳನ್ನು ತೋರಿಸಲಾಗಿದೆ.',
    market_cached_notice: '{date} ರಂದು ಉಳಿಸಿದ ಮಂಡಿ ದರಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ. ಈಗಿನ ದರ ಬದಲಾಗಿರಬಹುದು.',
    mandi_section_title: 'ಮಂಡಿ ದರ ಮತ್ತು ಸರ್ಕಾರಿ MSP',
    label_modal_price: 'ಮಾದರಿ ದರ:',
    label_price_range: 'ಕನಿಷ್ಠ – ಗರಿಷ್ಠ:',
    label_mandi_market: 'ಮಾರುಕಟ್ಟೆ:',
    label_variety: 'ತಳಿ:',
    variety_unspecified: 'ನಮೂದಿಸಿಲ್ಲ',
    label_report_date: 'ವರದಿ ದಿನಾಂಕ:',
    label_verified_msp: 'ಸರ್ಕಾರಿ MSP / FRP:',
    msp_none_crop: 'ಸರ್ಕಾರಿ MSP ಇಲ್ಲ (ಬೇಗ ಹಾಳಾಗುವ ಬೆಳೆ)',
    mandi_board_eyebrow: 'ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ ಫಲಕ',
    mandi_board_heading: 'ದೈನಂದಿನ ಎಪಿಎಂಸಿ ಮಂಡಿ ದರ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಹೋಲಿಕೆ',
    mandi_board_desc: 'ರಾಜ್ಯ, ಜಿಲ್ಲೆ, ಬೆಳೆ ಮತ್ತು ಎಪಿಎಂಸಿ ಮಂಡಿ ಆಯ್ಕೆಮಾಡಿ ₹/ಕ್ವಿಂಟಾಲ್ ದರಗಳನ್ನು ನೋಡಿ.',
    mandi_label_crop: 'ಬೆಳೆ / ಸರಕು ಹುಡುಕಿ',
    mandi_crop_placeholder: 'ಉದಾ: ರಾಗಿ, ಭತ್ತ, ಮೆಕ್ಕೆಜೋಳ, ಟೊಮೆಟೊ',
    mandi_label_state: 'ರಾಜ್ಯ',
    mandi_all_states: 'ಎಲ್ಲಾ ರಾಜ್ಯಗಳು',
    mandi_label_district: 'ಜಿಲ್ಲೆ',
    mandi_label_market: 'ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ',
    mandi_all_districts: 'ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು',
    mandi_all_markets: 'ಎಲ್ಲಾ ಮಾರುಕಟ್ಟೆಗಳು',
    mandi_btn_search: 'ದರ ಪರಿಶೀಲಿಸಿ',
    mandi_btn_compare: 'ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ ಹೋಲಿಸಿ',
    mandi_btn_retry: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    mandi_msp_badge: 'ಅಧಿಕೃತ ಸರ್ಕಾರಿ MSP / FRP (ಮಂಡಿ ದರವಲ್ಲ)',
    mandi_msp_explain: 'MSP ಎಂದರೆ ಅರ್ಹ ಬೆಳೆಗಳಿಗೆ ಸರ್ಕಾರ ಘೋಷಿಸಿದ ಕನಿಷ್ಠ ಬೆಂಬಲ ಬೆಲೆ; APMC ಮಾದರಿ ದರವು ಮಾರುಕಟ್ಟೆಯ ವರದಿಯಾದ ಬೆಲೆಯಾಗಿದೆ. ಇವೆರಡನ್ನೂ ಒಂದರ ಬದಲಾಗಿ ಇನ್ನೊಂದಾಗಿ ಬಳಸಬಾರದು.',
    mandi_col_commodity: 'ಬೆಳೆ',
    mandi_col_market: 'ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ',
    mandi_col_district: 'ಜಿಲ್ಲೆ',
    mandi_col_variety: 'ತಳಿ',
    mandi_col_date: 'ವರದಿ ದಿನಾಂಕ',
    mandi_col_min: 'ಕನಿಷ್ಠ (₹/ಕ್ವಿಂ)',
    mandi_col_max: 'ಗರಿಷ್ಠ (₹/ಕ್ವಿಂ)',
    mandi_col_modal: 'ಮಾದರಿ (₹/ಕ್ವಿಂ)',
    mandi_col_source: 'ಮಾಹಿತಿ ಮೂಲ',
    mandi_loading_banner: '{crop} ಬೆಳೆಯ ಅಧಿಕೃತ Agmarknet ಮತ್ತು ಉಳಿಸಿದ ಮಂಡಿ ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
    mandi_delayed_banner: 'ಇಂದಿನ ಮಂಡಿ ದರ ಇನ್ನೂ ವರದಿಯಾಗಿಲ್ಲ. {date} ರ ಇತ್ತೀಚಿನ ಲಭ್ಯ ದರವನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ (ತಡವಾದ ಮಾಹಿತಿ).',
    mandi_no_records_banner: '{loc} ನಲ್ಲಿ {crop} ಬೆಳೆಗೆ ಮಂಡಿ ದಾಖಲೆಗಳು ಸಿಗಲಿಲ್ಲ. "ಹತ್ತಿರದ ಮಾರುಕಟ್ಟೆ ಹೋಲಿಸಿ" ಪ್ರಯತ್ನಿಸಿ.',
    mandi_unavailable_banner: 'ದೃಢೀಕೃತ ಮಂಡಿ ದರಗಳು ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    mandi_compare_highest: 'ಗರಿಷ್ಠ ಮಾದರಿ ದರ',
    mandi_compare_lowest: 'ಕನಿಷ್ಠ ಮಾದರಿ ದರ',
    mandi_compare_spread: 'ಮಾರುಕಟ್ಟೆ ದರ ವ್ಯತ್ಯಾಸ',
    mandi_apmc_count_tpl: '{count} ಎಪಿಎಂಸಿಗಳು',
    mandi_avg_label: 'ಸರಾಸರಿ',
    unit_per_qtl: '/ಕ್ವಿಂ',
    mandi_trend_heading: 'ಹಳೆಯ ದರ ಪ್ರವೃತ್ತಿ',
    mandi_hist_from_label: 'ಪ್ರಾರಂಭ ದಿನಾಂಕ',
    mandi_hist_to_label: 'ಅಂತಿಮ ದಿನಾಂಕ',
    mandi_hist_apply_btn: 'ಪ್ರವೃತ್ತಿ ತೋರಿಸಿ',
    mandi_hist_reset_btn: 'ದಿನಾಂಕ ಮರುಹೊಂದಿಸಿ',
    mandi_trend_note_ok: 'ಮಾಸಿಕ ಮಾದರಿ ದರ ಪ್ರವೃತ್ತಿ ({start} → {end}, {count} ತಿಂಗಳುಗಳು).',
    mandi_trend_note_insufficient: 'ದರ ಪ್ರವೃತ್ತಿ ಚಾರ್ಟ್ ತೋರಿಸಲು ಕನಿಷ್ಠ 3 ತಿಂಗಳ ಹಳೆಯ ಮಂಡಿ ಮಾಹಿತಿ ಬೇಕು. {reason}',
    admin_upload_open_btn: 'ಅಧಿಕೃತ CSV ಅಪ್‌ಲೋಡ್',
    admin_dialog_title: 'ಅಧಿಕೃತ APMC CSV ಅಪ್‌ಲೋಡ್',
    admin_dialog_desc: 'ಬಾಹ್ಯ ಪೋರ್ಟಲ್‌ಗಳು ತಲುಪದಿದ್ದಾಗಲೂ ರೈತರಿಗೆ ದರ ಕಾಣಿಸಲು ಅಧಿಕೃತ AGMARKNET, data.gov.in ಅಥವಾ e-NAM CSV ಕಡತಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
    admin_setup_intro: 'ಅಧಿಕೃತ CSV ಅಪ್‌ಲೋಡ್ ಸಕ್ರಿಯಗೊಳಿಸಲು ಈ ಸರ್ವರ್‌ಗೆ ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳ ಅಡ್ಮಿನ್ ಪಾಸ್‌ಕೋಡ್ ಹೊಂದಿಸಿ.',
    admin_passcode_label: 'ಅಡ್ಮಿನ್ ಪಾಸ್‌ಕೋಡ್',
    admin_setup_btn: 'ಪಾಸ್‌ಕೋಡ್ ಉಳಿಸಿ ಮತ್ತು ತೆರೆಯಿರಿ',
    admin_login_btn: 'ಸೈನ್ ಇನ್',
    admin_source_label: 'ಅಧಿಕೃತ ಮಾಹಿತಿ ಮೂಲ',
    admin_file_label: 'CSV ಕಡತ ಆಯ್ಕೆಮಾಡಿ (₹/ಕ್ವಿಂಟಾಲ್ ದಾಖಲೆಗಳು)',
    admin_upload_submit: 'ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಮತ್ತು ಪ್ರಕಟಿಸಿ',
    admin_clear_btn: 'ಉಳಿಸಿದ ದರ ಅಳಿಸಿ',
    admin_clear_confirm_btn: 'ಎಲ್ಲವನ್ನೂ ಅಳಿಸಲು ದೃಢಪಡಿಸಿ',
    admin_logout_btn: 'ಅಡ್ಮಿನ್ ಲಾಕ್ ಮಾಡಿ',
    admin_records_count_tpl: '{count} ಅಧಿಕೃತ ದಾಖಲೆಗಳು ಉಳಿದಿವೆ (ಇತ್ತೀಚಿನ ವರದಿ: {date}).',
    admin_no_records: 'ಇನ್ನೂ ಯಾವುದೇ ಅಧಿಕೃತ CSV ದಾಖಲೆಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಲಾಗಿಲ್ಲ.',
    admin_upload_success_tpl: '{accepted} ದಾಖಲೆಗಳನ್ನು ಪ್ರಕಟಿಸಲಾಗಿದೆ (ಇತ್ತೀಚಿನ ವರದಿ: {date}). ಮಂಡಿ ಫಲಕ ನವೀಕರಿಸಲಾಗಿದೆ.',
    admin_upload_error: 'CSV ಅಪ್‌ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಕಡತದ ಮಾದರಿ ಮತ್ತು ಪಾಸ್‌ಕೋಡ್ ಪರಿಶೀಲಿಸಿ.',
    admin_cleared_msg: 'ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ಎಲ್ಲಾ ಅಧಿಕೃತ ಮಂಡಿ ದಾಖಲೆಗಳನ್ನು ತೆರವುಗೊಳಿಸಲಾಗಿದೆ.',
    admin_auth_required: 'ಅಧಿಕೃತ CSV ಮಾಹಿತಿಯನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಲು ಅಥವಾ ಅಳಿಸಲು ನಿಮ್ಮ ಅಡ್ಮಿನ್ ಪಾಸ್‌ಕೋಡ್‌ನೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.',
    label_harvest_month: 'ಅಂದಾಜು ಕಟಾವು:',
    harvest_history_title: 'ಹಳೆಯ ದರ ಪ್ರವೃತ್ತಿ ಮತ್ತು ಕಟಾವು ಅಂದಾಜು',
    label_hist_avg: 'ಹಿಂದಿನ ಸರಾಸರಿ:',
    label_yoy_change: 'ವಾರ್ಷಿಕ ಬದಲಾವಣೆ:',
    label_recent_trend: 'ಇತ್ತೀಚಿನ ಪ್ರವೃತ್ತಿ:',
    label_coverage: 'ಮಾಹಿತಿ ಅವಧಿ:',
    label_harvest_estimate: 'ಕಟಾವು ದರ ಅಂದಾಜು (ಖಾತರಿಯಲ್ಲ):',
    estimate_range_tpl: 'ಕಡಿಮೆ {low} · ನಿರೀಕ್ಷಿತ {expected} · ಹೆಚ್ಚು {high} /ಕ್ವಿಂಟಾಲ್',
    estimate_method_yoy: 'ವಿಧಾನ: ಕಟಾವು ತಿಂಗಳ ಸರಾಸರಿಗೆ ವಾರ್ಷಿಕ ಪ್ರವೃತ್ತಿ ಹೊಂದಾಣಿಕೆ ({period})',
    estimate_method_recent: 'ವಿಧಾನ: ಕಟಾವು ತಿಂಗಳ ಸರಾಸರಿಗೆ ಇತ್ತೀಚಿನ ಪ್ರವೃತ್ತಿ ಹೊಂದಾಣಿಕೆ ({period})',
    estimate_method_mean: 'ವಿಧಾನ: ಬಹು-ವರ್ಷದ ಕಟಾವು ತಿಂಗಳ ಸರಾಸರಿ ({period})',
    estimate_insufficient: 'ಕಟಾವು ದರವನ್ನು ನಂಬಲರ್ಹವಾಗಿ ಅಂದಾಜಿಸಲು ಸಾಕಷ್ಟು ಮಾಸಿಕ ದರ ಇತಿಹಾಸ ಲಭ್ಯವಿಲ್ಲ.',
    risk_label: 'ಬೆಲೆ ಅಪಾಯ:',
    risk_low: 'ಕಡಿಮೆ ಅಪಾಯ (CV {cv}%)',
    risk_medium: 'ಮಧ್ಯಮ ಅಪಾಯ (CV {cv}%)',
    risk_high: 'ಹೆಚ್ಚು ಅಪಾಯ (CV {cv}%)',
    risk_insufficient: 'ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ (3+ ವರ್ಷ ಬೇಕು)',
    risk_explain_tpl: 'ಈ ಕಟಾವು ತಿಂಗಳ {years} ವರ್ಷಗಳ ಬೆಲೆ ವ್ಯತ್ಯಾಸವನ್ನು ಆಧರಿಸಿದೆ.',
    backtest_result_tpl: 'ಹಿಂದಿನ ಪರೀಕ್ಷೆ: ಕಳೆದ ವರ್ಷಗಳಲ್ಲಿ ಈ ಅಂದಾಜು ಸುಮಾರು {err}% ವ್ಯತ್ಯಾಸವಿತ್ತು ({years} ವರ್ಷ ಪರೀಕ್ಷಿಸಲಾಗಿದೆ).',
    backtest_insufficient: 'ಹಿಂದಿನ ಪರೀಕ್ಷೆ: 4+ ವರ್ಷದ ಹಳೆಯ ದರ ಮಾಹಿತಿ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.',
    profit_section_title: 'ಅಂದಾಜು ಲಾಭ ಲೆಕ್ಕಾಚಾರ',
    badge_unverified_assumption: 'ದೃಢೀಕರಿಸದ ಅಂದಾಜು, ಬದಲಾಯಿಸಿ',
    badge_farmer_edited: 'ರೈತರು ನಮೂದಿಸಿದ ಅಂದಾಜು',
    label_yield_input: 'ಇಳುವರಿ (ಕ್ವಿಂಟಾಲ್/ಎಕರೆ)',
    label_cost_input: 'ವೆಚ್ಚ (₹/ಎಕರೆ)',
    label_custom_price_input: 'ನಿಮ್ಮ ಮಾರಾಟ ದರ (₹/ಕ್ವಿಂಟಾಲ್, ಐಚ್ಛಿಕ)',
    label_revenue_acre: 'ಅಂದಾಜು ಆದಾಯ / ಎಕರೆ',
    label_profit_acre: 'ಅಂದಾಜು ಲಾಭ / ಎಕರೆ',
    label_total_profit: 'ಒಟ್ಟು ಅಂದಾಜು ಲಾಭ ({acres} ಎಕರೆ)',
    profit_incomplete: 'ಲಾಭ ಲೆಕ್ಕ ಹಾಕಲು ಇಳುವರಿ, ವೆಚ್ಚ ಮತ್ತು ದರ ನಮೂದಿಸಿ.',
    profit_disclaimer: 'ಹವಾಮಾನ, ಗುಣಮಟ್ಟ, ಕೂಲಿ, ಸಾಗಣೆ ಮತ್ತು ಮಾರುಕಟ್ಟೆ ಕಾರಣದಿಂದ ನಿಜವಾದ ಲಾಭ ಬದಲಾಗಬಹುದು.',
    shc_summary_tpl: 'ಮಣ್ಣು ಕಾರ್ಡ್: pH {ph}, OC {oc}%, N {n}, P {p}, K {k}. ಗೊಬ್ಬರ ಪ್ರಮಾಣವನ್ನು ಕೃಷಿ ಕೇಂದ್ರದಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.',
    shc_ph_low: 'ಆಮ್ಲೀಯ ಮಣ್ಣು (pH < 5.5) — ಸುಣ್ಣದ ಅಗತ್ಯ ಪರಿಶೀಲಿಸಿ.',
    shc_ph_high: 'ಕ್ಷಾರೀಯ ಮಣ್ಣು (pH > 8.2) — ಜಿಪ್ಸಂ / ಸಾವಯವ ಗೊಬ್ಬರ ಪರಿಶೀಲಿಸಿ.',
    excluded_note_tpl: 'ಹೊಂದಾಣಿಕೆ ನಿಯಮದಿಂದ 55% ಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂಕ ಪಡೆದ {count} ಬೆಳೆಗಳನ್ನು ಕೈಬಿಡಲಾಗಿದೆ: {crops}.',
    speech_market_tpl: '{crop}. ಶೇಕಡಾ {score} ಹೊಂದಾಣಿಕೆ. ಅಂದಾಜು ಕಟಾವು {harvest}. ಮಂಡಿ ದರ: {modal}. ಅಪಾಯ: {risk}. {profit}',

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
      kharif: 'ಮುಂಗಾರು: ಜೂನ್ – ಅಕ್ಟೋಬರ್ • ಮಳೆಗಾಲದ ಬೆಳೆ ಹಂಗಾಮು',
      rabi: 'ಹಿಂಗಾರು: ನವೆಂಬರ್ – ಮಾರ್ಚ್ • ಚಳಿಗಾಲದ ಬೆಳೆ ಹಂಗಾಮು',
      zaid: 'ಬೇಸಿಗೆ: ಮಾರ್ಚ್ – ಜೂನ್ • ನೀರಾವರಿ ಬೇಸಿಗೆ ಬೆಳೆಗಳು'
    },
    water_levels: {
      1: 'ಕಡಿಮೆ',
      2: 'ಮಧ್ಯಮ',
      3: 'ಹೆಚ್ಚು'
    },

    results_heading: 'ಅಗ್ರ 3 ಸೂಕ್ತ ಬೆಳೆಗಳು',
    results_summary_default: 'ಮಣ್ಣು, ಹಂಗಾಮು, ಮಳೆ ಮತ್ತು ನೀರಿನ ಹೊಂದಾಣಿಕೆ ಆಧರಿಸಿದೆ. ಕೇಳಲು "ಕೇಳಿ" ಒತ್ತಿ.',
    results_summary_tpl: '{soil}, {season}, {rainfall} {unit} ಮಳೆ ಮತ್ತು {water} ನೀರಿಗೆ ಅಗ್ರ 3 ಬೆಳೆಗಳು ({acres} ಎಕರೆ, {district}).',
    rank_best: '★ #1 ಅತ್ಯುತ್ತಮ ಶಿಫಾರಸು ಬೆಳೆ',
    rank_other: '#{rank} ನೇ ಸೂಕ್ತ ಬೆಳೆ',
    label_suitability: 'ಹೊಂದಾಣಿಕೆ',
    match_suffix: '{score}% ಸೂಕ್ತ',
    label_duration: 'ಬೆಳೆ ಅವಧಿ:',
    result_water_label: 'ನೀರಿನ ಅಗತ್ಯ:',
    result_reasons_heading: 'ನಿಮ್ಮ ಜಮೀನಿಗೆ ಏಕೆ ಸೂಕ್ತ',
    result_considerations_label: 'ಗಮನಿಸಬೇಕಾದ ಮುಖ್ಯ ಅಂಶಗಳು:',
    result_quick_intel_toggle: 'ಮಂಡಿ ದರ, ಕಟಾವು ಪ್ರವೃತ್ತಿ ಮತ್ತು ಲಾಭ ಅಂದಾಜು',
    result_reason_soil_fit: 'ನಿಮ್ಮ {soil} ಮಣ್ಣಿಗೆ ನೇರವಾಗಿ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ.',
    result_reason_soil_alt: '{soils} ಮಣ್ಣಿಗೆ ಹೆಚ್ಚು ಸೂಕ್ತ (ನೀರು ಬಸಿಯುವಿಕೆ ಮತ್ತು ಸಾವಯವ ಗೊಬ್ಬರ ಗಮನಿಸಿ).',
    result_reason_season_fit: '{season} ಹಂಗಾಮಿಗೆ ಉತ್ತಮವಾಗಿ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ.',
    result_reason_season_alt: 'ಸಾಮಾನ್ಯವಾಗಿ {seasons} ಹಂಗಾಮಿನಲ್ಲಿ ಬೆಳೆಯಲಾಗುತ್ತದೆ.',
    result_reason_rain_fit: 'ನಿಮ್ಮ {rainfall} {unit} ಮಳೆಯು ಇದರ ಸೂಕ್ತ ಮಿತಿಯಲ್ಲಿದೆ ({min}–{max} {unit}).',
    result_reason_rain_low: '{min}–{max} {unit} ಮಳೆ ಅಗತ್ಯ ({rainfall} {unit} ಮಳೆಯಾದಾಗ ಹೆಚ್ಚುವರಿ ನೀರಾವರಿ ನೀಡಿ).',
    result_reason_rain_high: '{min}–{max} {unit} ಮಳೆ ಉತ್ತಮ ({max} {unit} ಗಿಂತ ಹೆಚ್ಚಾದಾಗ ಬಸಿಗಾಲುವೆ ಸರಿಪಡಿಸಿ).',
    result_reason_water_fit: 'ನಿಮ್ಮ {water} ನೀರಿನ ಲಭ್ಯತೆಗೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ.',
    result_reason_water_alt: '{cropWater} ನೀರಿನ ಪೂರೈಕೆ ಅಗತ್ಯ (ನಿಮ್ಮದು: {water}).',
    label_tip: 'ಮುಖ್ಯ ಕೃಷಿ ಸಲಹೆ:',
    result_next_step_label: 'ಮುಂದಿನ ಹೆಜ್ಜೆ:',
    btn_listen: 'ಕೇಳಿ',
    btn_listening: 'ಓದುತ್ತಿದೆ...',
    btn_view_crop_guide: 'ಬೆಳೆ ಮಾರ್ಗದರ್ಶಿ ನೋಡಿ',
    breakdown_tpl: 'ವಿವರ: ಮಣ್ಣು {soil}/30 · ಹಂಗಾಮು {season}/30 · ಮಳೆ {rain}/25 · ನೀರು {water}/15',
    suitability_vs_yield_note: 'ಹೊಂದಾಣಿಕೆ ಅಂಕವು ಭೂಮಿ ಮತ್ತು ಹವಾಮಾನದ ಅನುಕೂಲವನ್ನು ಮಾತ್ರ ತೋರಿಸುತ್ತದೆ — ಇಳುವರಿ ಅಥವಾ ಲಾಭದ ಖಾತರಿಯಲ್ಲ.',
    rank_why_higher_profit: '{other} ಗಿಂತ ಏಕೆ #1: +{diff} ಹೆಚ್ಚು ಅಂದಾಜು ಒಟ್ಟು ಲಾಭ (55% ಹೊಂದಾಣಿಕೆ ದಾಟಿದ ನಂತರ).',
    rank_why_profit_complete: '{other} ಗಿಂತ ಏಕೆ #1: ಸಂಪೂರ್ಣ ಬೆಲೆ ಮತ್ತು ಲಾಭದ ಅಂದಾಜು ಲಭ್ಯವಿದೆ.',
    rank_why_higher_suitability: '{other} ಗಿಂತ ಏಕೆ #1: +{diff}% ಹೆಚ್ಚು ಭೂಮಿ, ಹಂಗಾಮು ಮತ್ತು ನೀರಿನ ಹೊಂದಾಣಿಕೆ.',
    rank_why_closer_rain: '{other} ಗಿಂತ ಏಕೆ #1: ಸೂಕ್ತ ಮಳೆ ಮಿತಿಗೆ {diff} ಮಿ.ಮೀ. ಹೆಚ್ಚು ಹತ್ತಿರದಲ್ಲಿದೆ.',
    rank_why_closer_water: '{other} ಗಿಂತ ಏಕೆ #1: ನಿಮ್ಮ ನೀರಿನ ಪೂರೈಕೆಗೆ ಹೆಚ್ಚು ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ.',
    rank_below_higher_profit: '{other} ನಂತರದ ಸ್ಥಾನ: {other} ಬೆಳೆಗೆ +{diff} ಹೆಚ್ಚು ಅಂದಾಜು ಲಾಭವಿತ್ತು.',
    rank_below_profit_complete: '{other} ನಂತರದ ಸ್ಥಾನ: {other} ಬೆಳೆಗೆ ಸಂಪೂರ್ಣ ಲಾಭದ ಮಾಹಿತಿ ಇತ್ತು.',
    rank_below_higher_suitability: '{other} ನಂತರದ ಸ್ಥಾನ: {other} +{diff}% ಹೆಚ್ಚು ಹೊಂದಾಣಿಕೆ ಅಂಕ ಪಡೆಯಿತು.',
    rank_below_closer_rain: '{other} ನಂತರದ ಸ್ಥಾನ: {other} ಮಳೆಯ ಮಿತಿಗೆ {diff} ಮಿ.ಮೀ. ಹೆಚ್ಚು ಹತ್ತಿರವಿತ್ತು.',
    rank_below_closer_water: '{other} ನಂತರದ ಸ್ಥಾನ: {other} ನಿಮ್ಮ ನೀರಿನ ಪೂರೈಕೆಗೆ ಹೆಚ್ಚು ಸರಿಹೊಂದಿತ್ತು.',
    risk_heading: 'ಸಂಭಾವ್ಯ ಅಪಾಯಗಳು ಮತ್ತು ಪರಿಶೀಲನೆ',
    risk_none_major: 'ಪ್ರಸ್ತುತ ಮಾಹಿತಿಗೆ ದೊಡ್ಡ ಮಣ್ಣು, ಮಳೆ ಅಥವಾ 7 ದಿನಗಳ ಹವಾಮಾನ ಅಪಾಯಗಳು ಕಂಡುಬಂದಿಲ್ಲ.',
    risk_codes: {
      soil_mismatch: 'ನಿಮ್ಮ ಮಣ್ಣು ಇದರ ಪ್ರಮುಖ ಆಯ್ಕೆಯಲ್ಲ — ಇಳುವರಿ ಕಡಿಮೆಯಾಗಬಹುದು.',
      rainfall_gap: 'ವಾರ್ಷಿಕ ಮಳೆಯು ಇದರ ಸೂಕ್ತ ಮಿತಿಗಿಂತ {mm} ಮಿ.ಮೀ. ವ್ಯತ್ಯಾಸದಲ್ಲಿದೆ.',
      high_water_demand: 'ಹೆಚ್ಚು ನೀರು ಬೇಡುವ ಬೆಳೆ ನಿಮ್ಮ ಈಗಿನ ನೀರಿನ ಲಭ್ಯತೆಗೆ ಸಂಪೂರ್ಣ ಸರಿಹೊಂದುವುದಿಲ್ಲ.',
      rainfed_water_risk: 'ಮಳೆಯಾಶ್ರಿತ ಬೆಳೆಯಲ್ಲಿ ಮಳೆ ಕಡಿಮೆಯಾದರೆ ಒಣಗುವ ಅಪಾಯ ಹೆಚ್ಚು.',
      soil_ph_caution: 'ಮಣ್ಣಿನ pH ಇದರ ಸೂಕ್ತ ಮಿತಿಯ ({range}) ಹೊರಗಿದೆ — RSK ಯಲ್ಲಿ ಪರಿಶೀಲಿಸಿ.',
      heavy_rain_waterlogging: 'ಭಾರಿ ಮಳೆ ನಿರೀಕ್ಷೆ (≥ 64.5 ಮಿ.ಮೀ./ದಿನ) — ನೀರು ನಿಲ್ಲದಂತೆ ಬಸಿಗಾಲುವೆ ಮಾಡಿ.',
      heat_stress: 'ತೀವ್ರ ಬಿಸಿಲು (≥ 40°C) ಸಸಿಗಳಿಗೆ ಒತ್ತಡ ತರಬಹುದು.',
      dry_spell_rainfed: 'ಮುಂದಿನ 7 ದಿನ ಮಳೆ ಕಡಿಮೆ (< 5 ಮಿ.ಮೀ.) — ಮಳೆಯಾಶ್ರಿತ ಬಿತ್ತನೆಗೆ ಎಚ್ಚರಿಕೆ.',
      market_price_volatility: 'ಕಟಾವು ತಿಂಗಳ ಹಳೆಯ ದರ ಏರಿಳಿತ {level} ಆಗಿದೆ (CV {cv}%).'
    },
    confidence_label: 'ಮಾಹಿತಿ ವಿಶ್ವಾಸಾರ್ಹತೆ',
    confidence_levels: {
      basic: 'ಮೂಲಭೂತ (ಹೊಂದಾಣಿಕೆ ನಿಯಮಗಳು ಮಾತ್ರ)',
      moderate: 'ಮಧ್ಯಮ (ಭಾಗಶಃ ಹವಾಮಾನ/ಮಣ್ಣು/ಮಂಡಿ ಮಾಹಿತಿ)',
      high: 'ಹೆಚ್ಚು (ಮಣ್ಣು + ಹವಾಮಾನ + ಮಂಡಿ ಮಾಹಿತಿ)'
    },
    missing_info_label: 'ಲಭ್ಯವಿಲ್ಲದ / ಪರಿಶೀಲಿಸಬೇಕಾದ ಮಾಹಿತಿ:',
    missing_items: {
      weather_forecast: '7 ದಿನಗಳ ಹವಾಮಾನ',
      soil_health_card: 'ಮಣ್ಣು ಕಾರ್ಡ್ (pH/NPK)',
      apmc_daily_price: 'ಇಂದಿನ APMC ದರ',
      historical_price_trend: '3+ ವರ್ಷದ ಬೆಲೆ ಇತಿಹಾಸ',
      local_yield_cost: 'ಸ್ಥಳೀಯ ಇಳುವರಿ ಮತ್ತು ವೆಚ್ಚ'
    },
    detail_subtitle_tpl: '{duration} · ನೀರಿನ ಅಗತ್ಯ: {water} · ಸೂಕ್ತ ಮಳೆ: {rain}',
    detail_overview_heading: 'ಬೆಳೆ ವಿವರ ಮತ್ತು ಅಗತ್ಯಗಳು',
    detail_soils_label: 'ಸೂಕ್ತ ಮಣ್ಣುಗಳು:',
    detail_seasons_label: 'ಉತ್ತಮ ಹಂಗಾಮು:',
    detail_rainfall_label: 'ಸೂಕ್ತ ವಾರ್ಷಿಕ ಮಳೆ:',
    detail_water_label: 'ನೀರಿನ ಅಗತ್ಯ:',
    detail_suitability_heading: 'ನಿಮ್ಮ ಜಮೀನಿನ ಹೊಂದಾಣಿಕೆ',
    detail_calendar_heading: 'ಬೆಳೆ ಹಂತಗಳ ವೇಳಾಪಟ್ಟಿ (ಪ್ರಾಥಮಿಕ ಮಾರ್ಗದರ್ಶಿ)',
    detail_calendar_disclaimer: 'ಇದು ಪ್ರಾಥಮಿಕ ಮಾದರಿ ವೇಳಾಪಟ್ಟಿ — ತಳಿ ಮತ್ತು ಮಳೆಗೆ ತಕ್ಕಂತೆ ದಿನಗಳು ಬದಲಾಗುತ್ತವೆ. ಸ್ಥಳೀಯ KVK ಯಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.',
    detail_stage_day_tpl: 'ದಿನ {start} ರಿಂದ {end}',
    detail_irrigation_heading: 'ನೀರಾವರಿ ಮಾರ್ಗದರ್ಶಿ',
    detail_irrigation_drip_yes: 'ಹನಿ / ತುಂತುರು ನೀರಾವರಿಗೆ ಸೂಕ್ತ',
    detail_irrigation_drip_no: 'ಸಾಮಾನ್ಯವಾಗಿ ಹರಿವು / ಮಡಿ ನೀರಾವರಿ (ಹನಿ ನೀರಾವರಿ ಸಾಮಾನ್ಯವಲ್ಲ)',
    detail_irrigation_generic: '{water} ನೀರಿನ ಅಗತ್ಯ ಮತ್ತು ಮಣ್ಣಿನ ತೇವಾಂಶಕ್ಕೆ ತಕ್ಕಂತೆ ನೀರು ಕೊಡಿ; RSK/KVK ಸಲಹೆ ಪಡೆಯಿರಿ.',
    detail_irrigation_practices_label: 'ನೀರು ಉಳಿಸುವ ಕ್ರಮಗಳು:',
    detail_irrigation_stages: {
      germination: 'ಮೊಳಕೆ ಹಂತ',
      vegetative: 'ಬೆಳವಣಿಗೆ ಹಂತ',
      flowering: 'ಹೂ ಮತ್ತು ಕಾಳು ಕಟ್ಟುವ ಹಂತ',
      maturity: 'ಪಕ್ವತೆ / ಕಟಾವಿಗೆ ಮುನ್ನ'
    },
    detail_soil_compat_heading: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಮತ್ತು pH ಹೊಂದಾಣಿಕೆ',
    detail_ph_preferred: 'ಸೂಕ್ತ ಮಣ್ಣಿನ pH:',
    detail_ph_your_val: 'ನಿಮ್ಮ ಮಣ್ಣಿನ pH:',
    detail_ph_status: {
      unknown: 'pH ಹೊಂದಾಣಿಕೆ ಪರಿಶೀಲಿಸಲು ಮೇಲಿನ ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್‌ನಲ್ಲಿ pH ನಮೂದಿಸಿ.',
      favorable: 'ನಿಮ್ಮ ಮಣ್ಣಿನ pH ಈ ಬೆಳೆಗೆ ಚೆನ್ನಾಗಿ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ.',
      caution: 'pH ಗಡಿಯಲ್ಲಿದೆ — ಸಾವಯವ ಗೊಬ್ಬರ ಸೇರಿಸಿ ಮತ್ತು ಬೆಳೆಯನ್ನು ಗಮನಿಸಿ.',
      mismatch: 'ಸೂಕ್ತ pH ಹೊರಗಿದೆ — ಬಿತ್ತನೆಗೆ ಮುನ್ನ RSK/KVK ಯಲ್ಲಿ ಸುಣ್ಣ/ಜಿಪ್ಸಂ ಸಲಹೆ ಕೇಳಿ.'
    },
    detail_n_fixer_note: 'ದ್ವಿದಳ ಧಾನ್ಯದ ಲಾಭ: ಗಾಳಿಯ ಸಾರಜನಕವನ್ನು ಮಣ್ಣಿನಲ್ಲಿ ಸ್ಥಿರೀಕರಿಸಿ ಮುಂದಿನ ಬೆಳೆಗೆ ಫಲವತ್ತತೆ ಹೆಚ್ಚಿಸುತ್ತದೆ.',
    detail_market_heading: 'ಸರ್ಕಾರಿ MSP ಮತ್ತು ಇತ್ತೀಚಿನ ಮಂಡಿ ದರ',
    detail_risks_missing_heading: 'ಅಪಾಯಗಳು ಮತ್ತು ಬಾಕಿ ಸ್ಥಳೀಯ ಮಾಹಿತಿ',
    detail_speech_tpl: '{crop}. ಅವಧಿ: {duration}. ನೀರಿನ ಅಗತ್ಯ: {water}. ಸಲಹೆ: {tip}. ಸೂಕ್ತ pH: {phRange}. ಸರ್ಕಾರಿ MSP: {msp}.',
    speech_template: '{crop}. ಶೇಕಡಾ {score} ಹೊಂದಾಣಿಕೆ. {reason} ಬೆಳೆ ಅವಧಿ: {duration}. ರೈತ ಸಲಹೆ: {tip}',

    reason_soil_exact: '{soil}ನಲ್ಲಿ ಚೆನ್ನಾಗಿ ಬೆಳೆಯುತ್ತದೆ',
    reason_soil_other: '{soils} ಮಣ್ಣಿಗೆ ಹೆಚ್ಚು ಸೂಕ್ತವಾಗಿದೆ',
    reason_season_exact: '{season} ಹಂಗಾಮಿಗೆ ಸೂಕ್ತವಾಗಿದೆ',
    reason_season_other: 'ಸಾಮಾನ್ಯವಾಗಿ {seasons} ಹಂಗಾಮಿನಲ್ಲಿ ಬೆಳೆಯಲಾಗುತ್ತದೆ',
    reason_rain_ideal: '{rainfall} {unit} ಮಳೆಯು ಇದರ ಸೂಕ್ತ ಮಿತಿಯಲ್ಲಿದೆ ({min}–{max} {unit})',
    reason_rain_low: '{min}–{max} {unit} ಮಳೆ ಬೇಕು ({rainfall} {unit} ಗಿಂತ ಹೆಚ್ಚು)',
    reason_rain_high: '{min}–{max} {unit} ಮಳೆ ಬೇಕು ({rainfall} {unit} ಗಿಂತ ಕಡಿಮೆ)',
    reason_water_exact: '{water} ನೀರಿನ ಪೂರೈಕೆಗೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತದೆ',
    reason_or: ' ಅಥವಾ ',
    reason_slash: ' / ',
    reason_comma: ', ',
    reason_period: '.',

    crops_heading: 'ನಾವು ಒಳಗೊಂಡಿರುವ ಬೆಳೆಗಳು',
    crops_desc: 'ಸಂಪೂರ್ಣ ಹೊಂದಾಣಿಕೆ, ಬೆಳೆ ಹಂತಗಳು, ನೀರಾವರಿ ಮತ್ತು MSP ಮಾಹಿತಿ ನೋಡಲು ಯಾವುದೇ ಬೆಳೆ ಒತ್ತಿ.',

    stage2_eyebrow: '2. ಬೆಳೆ ಬೆಳವಣಿಗೆ ಹಂತ',
    stage2_heading: 'ಬೆಳೆ ಬೆಳವಣಿಗೆ, ನೀರಾವರಿ ಮತ್ತು ಎಲೆ ಆರೈಕೆ',
    stage2_intro: 'ಬೆಳೆಯ ದಿನಗಳು, ನೀರಾವರಿ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ಎಲೆ ಲಕ್ಷಣಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
    stage2_label_crop: 'ಬೆಳೆಯುತ್ತಿರುವ ಬೆಳೆ',
    stage2_hint_crop: 'ಮೊದಲ ಶಿಫಾರಸು ಬೆಳೆ ಆಯ್ಕೆಯಾಗಿದೆ, ಅಥವಾ ನೀವು ಬೆಳೆದ ಬೆಳೆ ಆರಿಸಿ.',
    stage2_label_sowing_date: 'ಬಿತ್ತನೆ ದಿನಾಂಕ',
    stage2_hint_sowing_date: 'ಹಂತ 1 ರ ಬಿತ್ತನೆ ದಿನಾಂಕದೊಂದಿಗೆ ಸ್ವಯಂ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ.',
    stage2_day_status_label: 'ಬೆಳೆ ಕಾಲಮಿತಿ',
    stage2_top_match_suffix: '#1 ಆಯ್ಕೆ',
    stage2_day_before_tpl: 'ಬಿತ್ತನೆಗೆ {days} ದಿನ ಬಾಕಿ',
    stage2_day_elapsed_tpl: 'ಬಿತ್ತಿದ ನಂತರ ದಿನ {days}',
    stage2_phase_current_tpl: 'ಪ್ರಸ್ತುತ ಹಂತ: {stage}',
    stage2_phase_pre_sowing: 'ಬಿತ್ತನೆಗೆ ಮುನ್ನ ಭೂಮಿ ಸಿದ್ಧತೆ ಹಂತ',
    stage2_phase_harvest_ready: 'ಬೆಳೆ ಅವಧಿ ಪೂರ್ಣವಾಗಿದೆ — ಕಟಾವಿಗೆ ಮುನ್ನ ಕಾಳು/ಕಾಯಿ ಬಲಿತಿದೆಯೇ ಪರಿಶೀಲಿಸಿ',
    stage2_phase_between_tpl: 'ಮುಂದಿನ ಹಂತ: {stage} (ದಿನ {day} ರಿಂದ)',
    stage2_cal_heading: 'ಬೆಳೆ ಬೆಳವಣಿಗೆ ವೇಳಾಪಟ್ಟಿ',
    stage2_cal_disclaimer: 'ಇದು ಪ್ರಾಥಮಿಕ ಮಾದರಿ ವೇಳಾಪಟ್ಟಿ — ತಳಿ ಮತ್ತು ಮಳೆಗೆ ತಕ್ಕಂತೆ ದಿನಗಳು ಬದಲಾಗುತ್ತವೆ. ಸ್ಥಳೀಯ KVK ಯಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.',
    stage2_cal_tag_crop: 'ಪ್ರಾಥಮಿಕ ಮಾರ್ಗದರ್ಶಿ · {crop}',
    stage2_cal_tag_generic: 'ಪ್ರಾಥಮಿಕ ಮಾರ್ಗದರ್ಶಿ · ಸಾಮಾನ್ಯ ವೇಳಾಪಟ್ಟಿ',
    stage2_cal_progress_tpl: 'ಬೆಳೆ ಅವಧಿ: {pct}% ಪೂರ್ಣ',
    stage2_sowing_period_label: 'ಬಿತ್ತನೆ:',
    stage2_harvest_period_label: 'ಕಟಾವು ಅವಧಿ:',
    stage2_cal_activities_label: 'ಮುಖ್ಯ ಕೆಲಸ:',
    stage2_cal_precautions_label: 'ಎಚ್ಚರಿಕೆ:',
    calendar_stage_guides: {
      default: {
        land_preparation: { title: 'ಭೂಮಿ ಸಿದ್ಧತೆ ಮತ್ತು ಬದು ನಿರ್ಮಾಣ', work: 'ಆಳವಾಗಿ ಉಳುಮೆ ಮಾಡಿ, ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಸೇರಿಸಿ, ಜಮೀನು ಸಮತಟ್ಟು ಮಾಡಿ ಬದುಗಳನ್ನು ಸರಿಪಡಿಸಿ.', caution: 'ತೇವವಾದ ಭಾರೀ ಜೇಡಿ ಮಣ್ಣಿನಲ್ಲಿ ಉಳುಮೆ ತಪ್ಪಿಸಿ.' },
        sowing: { title: 'ಬೀಜ ಆಯ್ಕೆ ಮತ್ತು ಬಿತ್ತನೆ', work: 'ಪ್ರಮಾಣೀಕೃತ ಬೀಜ ಬಳಸಿ, ಅಗತ್ಯವಿದ್ದರೆ ಬೀಜೋಪಚಾರ ಮಾಡಿ ಸರಿಯಾದ ಅಂತರದಲ್ಲಿ ಬಿತ್ತಿ.', caution: 'ಗಟ್ಟಿಯಾಗುವ ಮಣ್ಣಿನಲ್ಲಿ 3–5 ಸೆಂ.ಮೀ.ಗಿಂತ ಆಳವಾಗಿ ಬಿತ್ತಬೇಡಿ.' },
        growth_monitoring: { title: 'ಕಳೆ ನಿಯಂತ್ರಣ ಮತ್ತು ಬೆಳವಣಿಗೆ ಪರಿಶೀಲನೆ', work: '20–30 ದಿನಗಳಲ್ಲಿ ಎಡೆಕುಂಟೆ ಅಥವಾ ಕೈಯಿಂದ ಕಳೆ ತೆಗೆದು ಸಸಿಗಳ ಬೆಳವಣಿಗೆ ಗಮನಿಸಿ.', caution: 'ಮೋಡ ಕವಿದ ಮಳೆಯ ವಾತಾವರಣದಲ್ಲಿ ಹೆಚ್ಚುವರಿ ಸಾರಜನಕ ಗೊಬ್ಬರ ತಪ್ಪಿಸಿ.' },
        flowering: { title: 'ಹೂ ಬಿಡುವ ಹಂತ ಮತ್ತು ತೇವಾಂಶ ರಕ್ಷಣೆ', work: 'ಹೂ ಮತ್ತು ಕಾಳು ಕಟ್ಟುವಾಗ ನೀರು ನಿಲ್ಲದಂತೆ ಬೇರಿನ ಭಾಗದಲ್ಲಿ ತೇವಾಂಶ ಕಾಪಾಡಿ.', caution: 'ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಲಿನಲ್ಲಿ ಸಿಂಪಡಣೆ ತಪ್ಪಿಸಿ, ವಾರಕ್ಕೊಮ್ಮೆ ಎಲೆಗಳ ಕೆಳಭಾಗ ನೋಡಿ.' },
        harvest: { title: 'ಪಕ್ವತೆ ಪರಿಶೀಲನೆ ಮತ್ತು ಕಟಾವು', work: 'ಹೊಲದ ಹಲವು ಭಾಗಗಳಲ್ಲಿ ಕಾಳು ಗಟ್ಟಿಯಾದಾಗ ಒಣ ಹವಾಮಾನದಲ್ಲಿ ಕಟಾವು ಮಾಡಿ ಬಿಸಿಲಿನಲ್ಲಿ ಒಣಗಿಸಿ.', caution: 'ಬಿಸಿ ಅಥವಾ ತೇವವಿರುವ ಧಾನ್ಯವನ್ನು ಗಾಳಿಯಾಡದ ಚೀಲಗಳಲ್ಲಿ ತುಂಬಬೇಡಿ.' }
      },
      rice: {
        land_preparation: { title: 'ನರ್ಸರಿ ಮಡಿ ಮತ್ತು ಕೆಸರು ಗದ್ದೆ ಸಿದ್ಧತೆ', work: 'ಎತ್ತರಿಸಿದ ನರ್ಸರಿ ಮಡಿ ತಯಾರಿಸಿ ಮುಖ್ಯ ಗದ್ದೆಯನ್ನು ಸಮತಟ್ಟಾಗಿ ಕೆಸರು ಮಾಡಿ.', caution: 'ನೀರು ಸೋರದಂತೆ ಗದ್ದೆಯ ಬದುಗಳನ್ನು ಗಟ್ಟಿಗೊಳಿಸಿ.' },
        sowing: { title: 'ಬಿತ್ತನೆ / ನಾಟಿ ಮಾಡುವುದು', work: '21–25 ದಿನದ ಸಸಿಗಳನ್ನು 2–3 ಸೆಂ.ಮೀ. ಆಳದಲ್ಲಿ ತೆಳುವಾಗಿ ನಾಟಿ ಮಾಡಿ.', caution: 'ಆಳವಾಗಿ ನಾಟಿ ಮಾಡಿದರೆ ಸಸಿ ಕವಲೊಡೆಯುವುದು ತಡವಾಗುತ್ತದೆ.' },
        growth_monitoring: { title: 'ಕವಲೊಡೆಯುವಿಕೆ ಮತ್ತು ಕಳೆ ನಿರ್ವಹಣೆ', work: '2–5 ಸೆಂ.ಮೀ. ನೀರು ಕಾಯ್ದುಕೊಂಡು 20 ಮತ್ತು 40 ದಿನಕ್ಕೆ ಕಳೆ ತೆಗೆಯಿರಿ.', caution: 'ದಟ್ಟವಾದ ಸಸಿಗಳಲ್ಲಿ ಎಲೆ ಸುರುಳಿ ಹುಳು ಅಥವಾ ಕಾಂಡ ಕೊರಕ ಕೀಟ ಗಮನಿಸಿ.' },
        flowering: { title: 'ತೆನೆ ಹೊರಬರುವಿಕೆ ಮತ್ತು ಹಾಲು ತುಂಬುವಿಕೆ', work: 'ತೆನೆ ಬರುವುದರಿಂದ ಹಾಲು ತುಂಬುವ ಹಂತದವರೆಗೆ ನಿರಂತರ ತೆಳುವಾದ ತೇವಾಂಶ ಕಾಪಾಡಿ.', caution: 'ಹೂ ಬಿಡುವ ಸಮಯದಲ್ಲಿ ಗದ್ದೆ ಒಣಗಿದರೆ ಜೊಳ್ಳು ಕಾಳುಗಳಾಗುತ್ತವೆ.' },
        harvest: { title: 'ನೀರು ಬಸಿದು ಕಟಾವು ಮಾಡಿ', work: 'ಕಟಾವಿಗೆ 7–10 ದಿನ ಮೊದಲು ನೀರು ಬಸಿದು, 80–85% ಕಾಳು ಹೊಂಬಣ್ಣವಾದಾಗ ಕಟಾವು ಮಾಡಿ.', caution: 'ಸಂಗ್ರಹಿಸುವ ಮೊದಲು ಭತ್ತವನ್ನು 14% ತೇವಾಂಶಕ್ಕಿಂತ ಕೆಳಗೆ ಒಣಗಿಸಿ.' }
      },
      ragi: {
        land_preparation: { title: 'ನಯವಾದ ಮಣ್ಣು ಉಳುಮೆ', work: 'ಎರಡು ಬಾರಿ ಉಳುಮೆ ಮಾಡಿ ತೇವಾಂಶ ಹಿಡಿಯಲು ಎಕರೆಗೆ 4–5 ಟನ್ ಕೊಟ್ಟಿಗೆ ಗೊಬ್ಬರ ಸೇರಿಸಿ.', caution: 'ಏಕಪ್ರಕಾರದ ಮೊಳಕೆಗಾಗಿ ದೊಡ್ಡ ಹೆಂಟೆಗಳನ್ನು ಒಡೆಯಿರಿ.' },
        sowing: { title: 'ನೇರ ಬಿತ್ತನೆ ಅಥವಾ ಸಸಿ ನಾಟಿ', work: '22–30 ಸೆಂ.ಮೀ. ಸಾಲಿನಲ್ಲಿ ಬಿತ್ತಿ ಅಥವಾ 3 ವಾರದ ಸಸಿಗಳನ್ನು ನಾಟಿ ಮಾಡಿ.', caution: 'ಸಸಿಗಳು ಒತ್ತೊತ್ತಾಗಿ ಬೆಳೆಯದಂತೆ ಬೇಗ ವಿರಳಗೊಳಿಸಿ.' },
        growth_monitoring: { title: 'ಎಡೆಕುಂಟೆ ಮತ್ತು ವಿರಳಗೊಳಿಸುವಿಕೆ', work: '20–25 ದಿನಕ್ಕೆ ಸಾಲುಗಳ ಮಧ್ಯೆ ಎಡೆಕುಂಟೆ ಹೊಡೆದು ಕಳೆ ತೆಗೆಯಿರಿ.', caution: 'ಮಳೆ ನೀರು ಹಿಡಿಯಲು ಸಣ್ಣ ತೇವಾಂಶ ಸಾಲುಗಳನ್ನು ತೆರೆಯಿರಿ.' },
        flowering: { title: 'ತೆನೆ ಬರುವಿಕೆ ಮತ್ತು ಕಾಳು ತುಂಬುವಿಕೆ', work: 'ಹೂ ಬಿಡುವಾಗ 15 ದಿನಕ್ಕಿಂತ ಹೆಚ್ಚು ಒಣ ಹವೆ ಇದ್ದರೆ ಒಂದು ರಕ್ಷಣಾತ್ಮಕ ನೀರು ಕೊಡಿ.', caution: 'ತೇವದ ತುಂತುರು ಮಳೆಯ ನಂತರ ಕುತ್ತಿಗೆ ಬೆಂಕಿ ರೋಗ ಗಮನಿಸಿ.' },
        harvest: { title: 'ಬಲಿತ ತೆನೆ ಕಟಾವು ಮತ್ತು ಒಣಗಿಸುವಿಕೆ', work: 'ಒಣ ಹವಾಮಾನದಲ್ಲಿ ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿದ ತೆನೆ ಕತ್ತರಿಸಿ ಬಿಸಿಲಿನಲ್ಲಿ ಒಣಗಿಸಿ.', caution: 'ಒಕ್ಕಣೆ ಮಾಡಿದ ರಾಗಿಯನ್ನು ಸ್ವಚ್ಛ ಟಾರ್ಪಾಲಿನ್ ಮೇಲೆ ಒಣಗಿಸಿ.' }
      },
      wheat: {
        land_preparation: { title: 'ಜಮೀನು ಸಮತಟ್ಟು ಮತ್ತು ಮುಂಗಡ ತೇವಾಂಶ', work: 'ಮಡಿಗಳನ್ನು ಸಮತಟ್ಟು ಮಾಡಿ ಉಳಿದ ತೇವಾಂಶದಲ್ಲಿ ಅಥವಾ ಹಗುರ ನೀರಿನ ನಂತರ ಬಿತ್ತಿ.', caution: 'ತೀರ ಒಣಗಿದ ಹೆಂಟೆ ಮಣ್ಣಿನಲ್ಲಿ ಬಿತ್ತಬೇಡಿ.' },
        sowing: { title: 'ಸಾಲಿನಲ್ಲಿ ಬಿತ್ತನೆ', work: '20–22 ಸೆಂ.ಮೀ. ಅಂತರದ ಸಾಲುಗಳಲ್ಲಿ 4–5 ಸೆಂ.ಮೀ. ಆಳದಲ್ಲಿ ಬಿತ್ತಿ.', caution: 'ಕೊನೆಯ ಹಂತದ ಬಿಸಿಲು ತಪ್ಪಿಸಲು ನವೆಂಬರ್‌ನಲ್ಲಿ ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಬಿತ್ತಿ.' },
        growth_monitoring: { title: 'CRI ಹಂತದ ನೀರು ಮತ್ತು ಕಳೆ ನಿಯಂತ್ರಣ', work: 'ಬಿತ್ತಿದ ಸುಮಾರು 21 ದಿನಕ್ಕೆ (ಮುಖ್ಯ ಬೇರು ಹಂತ) ಮೊದಲ ನೀರು ಕೊಟ್ಟು ಕಳೆ ತೆಗೆಯಿರಿ.', caution: '21 ದಿನದ CRI ನೀರಾವರಿಯನ್ನು ಎಂದಿಗೂ ತಪ್ಪಿಸಬೇಡಿ.' },
        flowering: { title: 'ತೆನೆ ಹೊರಬರುವಿಕೆ ಮತ್ತು ಕಾಳು ತುಂಬುವಿಕೆ', work: 'ತೆನೆ ಕಟ್ಟುವಾಗ ಮತ್ತು ಹಾಲು ಹಂತದಲ್ಲಿ ಮಣ್ಣಿನಲ್ಲಿ ಸಮತೋಲಿತ ತೇವಾಂಶ ಇರಲಿ.', caution: 'ಜೋರು ಗಾಳಿ ಬೀಸುವಾಗ ಪೈರು ಬೀಳದಂತೆ ನೀರು ಕೊಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ.' },
        harvest: { title: 'ಹೊಂಬಣ್ಣದ ಬೆಳೆ ಕಟಾವು', work: 'ದಂಟು ಹೊಂಬಣ್ಣವಾಗಿ ಕಾಳು ಉಗುರಿಗೆ ಗಟ್ಟಿಯಾದಾಗ ಕಟಾವು ಮಾಡಿ.', caution: 'ಅಕಾಲಿಕ ಮಳೆಯಿಂದ ಧಾನ್ಯವನ್ನು ರಕ್ಷಿಸಿ.' }
      },
      maize: {
        land_preparation: { title: 'ಏರುಮಡಿ ಮತ್ತು ಬಸಿಗಾಲುವೆ ಸಿದ್ಧತೆ', work: 'ಬಿತ್ತನೆಗೆ ಮುನ್ನ 60 ಸೆಂ.ಮೀ. ಏರುಮಡಿ ಮತ್ತು ನೀರು ಬಸಿಯುವ ಸಾಲು ಮಾಡಿ.', caution: 'ನೀರು ನಿಂತರೆ ಚಿಕ್ಕ ಮೆಕ್ಕೆಜೋಳದ ಬೆಳವಣಿಗೆ ಬೇಗ ಕುಂಠಿತವಾಗುತ್ತದೆ.' },
        sowing: { title: 'ಏರುಮಡಿ ಪಕ್ಕದಲ್ಲಿ ಬಿತ್ತನೆ', work: 'ಏರುಮಡಿಯ ಪಕ್ಕದಲ್ಲಿ 20–25 ಸೆಂ.ಮೀ. ಅಂತರದಲ್ಲಿ ಬೀಜ ನೆಡಿ.', caution: 'ಮೊಳಕೆಯೊಡೆಯುವ ಬೀಜಗಳ ಸುತ್ತ ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿ.' },
        growth_monitoring: { title: 'ಮಣ್ಣು ಏರಿಸುವುದು ಮತ್ತು ಕಳೆ ನಿಯಂತ್ರಣ', work: '20 ದಿನಕ್ಕೆ ಕಳೆ ತೆಗೆದು 30 ದಿನಕ್ಕೆ ಬುಡಕ್ಕೆ ಮಣ್ಣು ಏರಿಸಿ.', caution: 'ಮುಂಜಾನೆ ವೇಳೆ ಸುಳಿ ಎಲೆಗಳಲ್ಲಿ ಸೈನಿಕ ಹುಳು (ಫಾಲ್ ಆರ್ಮಿವರ್ಮ್) ಗಮನಿಸಿ.' },
        flowering: { title: 'ಗೊಂಡೆ ಮತ್ತು ತೆನೆ ತುಂಬುವಿಕೆ', work: 'ಗೊಂಡೆ ಬರುವುದರಿಂದ ತೆನೆ ತುಂಬುವವರೆಗೆ ಬೇರಿನ ಭಾಗದಲ್ಲಿ ತೇವಾಂಶ ಕಾಪಾಡಿ.', caution: 'ರೇಷ್ಮೆ ಕೂದಲು ಬರುವಾಗ ನೀರಿನ ಕೊರತೆಯಾದರೆ ಕಾಳುಗಳು ಸರಿಯಾಗಿ ತುಂಬುವುದಿಲ್ಲ.' },
        harvest: { title: 'ತೆನೆ ಒಣಗಿಸಿ ಕಟಾವು', work: 'ತೆನೆಯ ಹೊರ ಸಿಪ್ಪೆ ತಿಳಿ ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ ಕಾಳಿನ ಬುಡದಲ್ಲಿ ಕಪ್ಪು ಪದರ ಕಂಡಾಗ ಕಟಾವು ಮಾಡಿ.', caution: 'ತೆನೆ ಅಥವಾ ಬಿಡಿಸಿದ ಕಾಳನ್ನು ಚೆನ್ನಾಗಿ ಬಿಸಿಲಿನಲ್ಲಿ ಒಣಗಿಸಿ.' }
      }
    },
    irrigation_crops: {
      rice: {
        stages: {
          germination: 'ಸಸಿ ಮಡಿ ಮತ್ತು ಗದ್ದೆಯಲ್ಲಿ ಆಳವಾಗಿ ನೀರು ನಿಲ್ಲದೆ ತೇವಾಂಶ ಕಾಪಾಡಿ.',
          vegetative: 'ಸಸಿ ಕವಲೊಡೆಯುವ ಹಂತದಲ್ಲಿ 2–5 ಸೆಂ.ಮೀ. ತೆಳುವಾದ ನೀರು ಕಾಯ್ದುಕೊಳ್ಳಿ.',
          flowering: 'ತೆನೆ ಮತ್ತು ಕಾಳು ತುಂಬುವ ಸಮಯ ಅತಿ ಮುಖ್ಯ; ಗದ್ದೆಯಲ್ಲಿ ಬಿರುಕು ಬರದಂತೆ ನೋಡಿ.',
          maturity: 'ಕಟಾವಿಗೆ 10–12 ದಿನ ಮೊದಲು ಗದ್ದೆಯ ನೀರು ಬಸಿದು ನೀರಾವರಿ ನಿಲ್ಲಿಸಿ.'
        },
        practices: ['ಪರ್ಯಾಯ ಒಣಗಿಸುವಿಕೆ ಮತ್ತು ತೇವಗೊಳಿಸುವಿಕೆ (AWD)', 'ಸಮತಟ್ಟಾದ ಗದ್ದೆ ಮತ್ತು ಗಟ್ಟಿಯಾದ ಬದುಗಳು']
      },
      wheat: {
        stages: {
          germination: 'ಸಮಾನ ಮೊಳಕೆಗಾಗಿ ಬಿತ್ತನೆ ಪೂರ್ವ ತೇವಾಂಶ ಅಥವಾ ಹಗುರ ನೀರು ಕೊಡಿ.',
          vegetative: 'ಬಿತ್ತಿದ 20–25 ದಿನಕ್ಕೆ ಮುಖ್ಯ ಬೇರು (CRI) ಹಂತದಲ್ಲಿ ಮೊದಲ ನಿರ್ಣಾಯಕ ನೀರು ಕೊಡಿ.',
          flowering: 'ತೆನೆ, ಹೂ ಮತ್ತು ಹಾಲು ತುಂಬುವ ಹಂತದಲ್ಲಿ ನಿರಂತರ ತೇವಾಂಶ ಕಾಪಾಡಿ.',
          maturity: 'ಕಟಾವಿಗೆ ಸುಮಾರು 2 ವಾರ ಮೊದಲು ಕಾಳು ಗಟ್ಟಿಯಾದಾಗ ನೀರು ನಿಲ್ಲಿಸಿ.'
        },
        practices: ['ಚೆಕ್-ಬೇಸಿನ್ ಅಥವಾ ತುಂತುರು ನೀರಾವರಿ', 'ಕಾಳು ತುಂಬುವಾಗ ಜೋರು ಗಾಳಿಯ ವೇಳೆ ನೀರು ಕೊಡಬೇಡಿ']
      },
      maize: {
        stages: {
          germination: 'ಬೀಜ ಕೊಳೆಯದಂತೆ ಏರುಮಡಿಗಳಲ್ಲಿ ನೀರು ನಿಲ್ಲದೆ ತೇವಾಂಶ ಇರಲಿ.',
          vegetative: 'ಮೊಳಕಾಲೆತ್ತರದ ಹಂತದಲ್ಲಿ 10 ದಿನ ಮಳೆ ಇಲ್ಲದಿದ್ದರೆ ನೀರು ಕೊಡಿ.',
          flowering: 'ಗೊಂಡೆ ಮತ್ತು ರೇಷ್ಮೆ ಕೂದಲು ಬರುವ ಹಂತದಲ್ಲಿ ತೇವಾಂಶ ಕೊರತೆಯಾಗದಂತೆ ನೋಡಿ.',
          maturity: 'ತೆನೆ ಸಿಪ್ಪೆ ಹಳದಿಯಾಗಲು ಪ್ರಾರಂಭಿಸಿದ ನಂತರ ನೀರು ನಿಲ್ಲಿಸಿ.'
        },
        practices: ['ಏರುಮಡಿ ಸಾಲುಗಳಲ್ಲಿ ಪರ್ಯಾಯ ಸಾಲು ನೀರಾವರಿ', 'ಹೆಚ್ಚುವರಿ ಮಳೆ ನೀರನ್ನು ತಕ್ಷಣ ಬಸಿಯಿರಿ']
      },
      cotton: {
        stages: {
          germination: 'ಸಮಾನ ಮೊಳಕೆಗಾಗಿ ಬಿತ್ತನೆ ವೇಳೆ ಹಗುರ ತೇವಾಂಶ ಕಾಪಾಡಿ.',
          vegetative: 'ಬೇರು ಆಳಕ್ಕೆ ಇಳಿಯಲು ಆರಂಭದಲ್ಲಿ ಹೆಚ್ಚುವರಿ ನೀರು ತಪ್ಪಿಸಿ.',
          flowering: 'ಮೊಗ್ಗು ಮತ್ತು ಕಾಯಿ ಕಟ್ಟುವ ಹಂತದಲ್ಲಿ ಒಣ ಹವೆ ಇದ್ದರೆ ನೀರು ಕೊಡಿ.',
          maturity: 'ಕಾಯಿಗಳು ಬಿರಿಯಲು ಪ್ರಾರಂಭಿಸಿದ ಮೇಲೆ ಸ್ವಚ್ಛ ಹತ್ತಿ ಬಿಡಿಸಲು ನೀರು ನಿಲ್ಲಿಸಿ.'
        },
        practices: ['ಏರುಮಡಿಗಳಲ್ಲಿ ಹನಿ ನೀರಾವರಿ', 'ತೇವಾಂಶ ಉಳಿಸಲು ಸಾಲುಗಳ ಮಧ್ಯೆ ಹೊದಿಕೆ ಹಾಕಿ']
      },
      sugarcane: {
        stages: {
          germination: 'ಮೊಗ್ಗುಗಳು ಸಮಾನವಾಗಿ ಮೊಳಕೆಯೊಡೆಯಲು ಆಗಾಗ್ಗೆ ಹಗುರ ನೀರು ಕೊಡಿ.',
          vegetative: 'ಕವಲೊಡೆಯುವ ಮತ್ತು ವೇಗದ ಬೆಳವಣಿಗೆ ಹಂತದಲ್ಲಿ ನಿರಂತರ ತೇವಾಂಶ ಇರಲಿ.',
          flowering: 'ನೀರು ನಿಲ್ಲದಂತೆ ಬೇರಿನ ಭಾಗದಲ್ಲಿ ತೇವಾಂಶ ಕಾಪಾಡಿ.',
          maturity: 'ಸಕ್ಕರೆ ಅಂಶ ಹೆಚ್ಚಿಸಲು ಕಟಾವಿಗೆ 3–4 ವಾರ ಮೊದಲು ನೀರು ಕಡಿಮೆ ಮಾಡಿ.'
        },
        practices: ['ಭೂಮಿಯೊಳಗಿನ ಅಥವಾ ಮೇಲ್ಮೈ ಹನಿ ನೀರಾವರಿ', 'ಪರ್ಯಾಯ ಸಾಲುಗಳಲ್ಲಿ ಕಬ್ಬಿನ ರವದಿ ಹೊದಿಕೆ']
      },
      groundnut: {
        stages: {
          germination: 'ಬಿತ್ತನೆ ವೇಳೆ ಹಗುರ ತೇವಾಂಶ; ಮೊಳಕೆಗೂ ಮುನ್ನ ಮಣ್ಣು ಗಟ್ಟಿಯಾಗದಂತೆ ನೋಡಿ.',
          vegetative: 'ಮೇಲ್ಮಣ್ಣು ಹೆಚ್ಚು ಒಣಗಿದರೆ ಮಾತ್ರ ಮಧ್ಯಮ ನೀರು ಕೊಡಿ.',
          flowering: 'ಹೂ ಬಿಡುವಾಗ ಮತ್ತು ಊಜಿಗಳು ಮಣ್ಣಿಗಿಳಿಯುವಾಗ ಮಣ್ಣು ಸಡಿಲವಾಗಿರಲಿ.',
          maturity: 'ಕಟಾವಿಗೆ ಮುನ್ನ ಹಗುರ ತೇವಾಂಶವಿದ್ದರೆ ಕಾಯಿ ತುಂಡಾಗದೆ ಸುಲಭವಾಗಿ ಬರುತ್ತದೆ.'
        },
        practices: ['ಹಗುರ ಮಣ್ಣಿನಲ್ಲಿ ತುಂತುರು ಅಥವಾ ಹನಿ ನೀರಾವರಿ', 'ಅಗಲ ಮಡಿ ಮತ್ತು ಸಾಲು ಪದ್ಧತಿ']
      },
      ragi: {
        stages: {
          germination: 'ಮಣ್ಣು ಒಣಗಿದ್ದರೆ ಬಿತ್ತನೆ ಅಥವಾ ನಾಟಿ ನಂತರ ಹಗುರ ನೀರು ಕೊಡಿ.',
          vegetative: 'ಬಹುತೇಕ ಮಳೆಯಾಶ್ರಿತ; ದೀರ್ಘಕಾಲ ಮಳೆ ತಪ್ಪಿದರೆ ಮಾತ್ರ ನೀರು ಕೊಡಿ.',
          flowering: 'ತೆನೆ ಹೊರಬರುವಾಗ ಒಣ ಹವೆ ಇದ್ದರೆ ಒಂದು ರಕ್ಷಣಾತ್ಮಕ ನೀರು ಸಹಾಯ ಮಾಡುತ್ತದೆ.',
          maturity: 'ಕಾಳುಗಳು ಗಟ್ಟಿಯಾದ ನಂತರ ನೀರು ಕೊಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ.'
        },
        practices: ['ತೇವಾಂಶ ಸಂರಕ್ಷಣಾ ಸಾಲುಗಳು', 'ಸಾಲುಗಳ ಮಧ್ಯೆ ಸಾವಯವ ಹೊದಿಕೆ']
      },
      chickpea: {
        stages: {
          germination: 'ಉಳಿದಿರುವ ಮಣ್ಣಿನ ತೇವಾಂಶದಲ್ಲಿ ಬಿತ್ತಿ ಅಥವಾ ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಹಗುರ ನೀರು ಕೊಡಿ.',
          vegetative: 'ಚಳಿಗಾಲದ ಮಳೆ ಬಾರದಿದ್ದರೆ ಕವಲೊಡೆಯುವಾಗ ಒಂದು ಹಗುರ ನೀರು ಕೊಡಿ.',
          flowering: 'ಒಣ ಹವೆ ಇದ್ದರೆ ಹೂ ಬಿಡುವ ಮುನ್ನ ಅಥವಾ ಕಾಯಿ ಕಟ್ಟುವಾಗ ಒಂದು ಹಗುರ ನೀರು ಕೊಡಿ.',
          maturity: 'ಅತಿ ಹೆಚ್ಚು ನೀರು ಕೊಡಬೇಡಿ; ಹೆಚ್ಚುವರಿ ನೀರಿನಿಂದ ಬಾಡು ರೋಗ ಬರಬಹುದು.'
        },
        practices: ['ಹರಿವು ನೀರಿನ ಬದಲು ತುಂತುರು ನೀರಾವರಿ', 'ಭಾರೀ ಕಪ್ಪು ಮಣ್ಣಿನಲ್ಲಿ ಏರುಮಡಿ ಬಿತ್ತನೆ']
      },
      soybean: {
        stages: {
          germination: 'ಬಿತ್ತನೆ ವೇಳೆ ಸಾಕಷ್ಟು ತೇವಾಂಶ ಮತ್ತು ಉತ್ತಮ ನೀರು ಬಸಿಯುವ ವ್ಯವಸ್ಥೆ ಇರಲಿ.',
          vegetative: 'ಮುಂಗಾರಿನಲ್ಲಿ ಸಾಮಾನ್ಯವಾಗಿ ಮಳೆಯಾಶ್ರಿತ; ದೀರ್ಘ ಒಣ ಹವೆಯಲ್ಲಿ ಮಾತ್ರ ನೀರು ಕೊಡಿ.',
          flowering: 'ದಪ್ಪ ಕಾಳುಗಳಿಗಾಗಿ ಹೂ ಬಿಡುವ ಮತ್ತು ಕಾಯಿ ತುಂಬುವ ಹಂತದಲ್ಲಿ ತೇವಾಂಶ ಮುಖ್ಯ.',
          maturity: 'ಕಾಯಿಗಳು ಹಳದಿ-ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿದಾಗ ನೀರು ನಿಲ್ಲಿಸಿ.'
        },
        practices: ['ಅಗಲ ಮಡಿ ಮತ್ತು ಸಾಲು ಬಸಿಗಾಲುವೆ ವಿಧಾನ', 'ಸಾಲುಗಳ ಮಧ್ಯೆ ಒಣ ಹುಲ್ಲಿನ ಹೊದಿಕೆ']
      },
      watermelon: {
        stages: {
          germination: 'ಬೀಜದ ಗುಂಡಿಗಳ ಸುತ್ತ ಹಗುರ ತೇವಾಂಶ ಇರಲಿ.',
          vegetative: 'ಬಳ್ಳಿಗಳು ಹರಡಿದಂತೆ ಮಧ್ಯಮ ಪ್ರಮಾಣದ ಹನಿ ನೀರಾವರಿ ನೀಡಿ.',
          flowering: 'ಹೂ ಬಿಡುವಾಗ ಮತ್ತು ಹಣ್ಣು ದೊಡ್ಡದಾಗುವಾಗ ನಿರಂತರ ತೇವಾಂಶ ಇರಲಿ.',
          maturity: 'ಹಣ್ಣಿನಲ್ಲಿ ಸಿಹಿ ಹೆಚ್ಚಿಸಲು ಕಟಾವಿನ ಹತ್ತಿರ ನೀರನ್ನು ಕ್ರಮೇಣ ಕಡಿಮೆ ಮಾಡಿ.'
        },
        practices: ['ಹುಲ್ಲು ಅಥವಾ ಪ್ಲಾಸ್ಟಿಕ್ ಹೊದಿಕೆಯೊಂದಿಗೆ ಹನಿ ನೀರಾವರಿ', 'ಮುಂಜಾನೆ ಸಮಯದಲ್ಲಿ ನೀರು ಕೊಡುವುದು']
      }
    },
    stage2_stage_statuses: {
      done: 'ಮುಗಿದಿದೆ',
      current: 'ಪ್ರಸ್ತುತ',
      upcoming: 'ಮುಂದೆ'
    },
    stage2_irrig_heading: 'ಹವಾಮಾನ ಆಧಾರಿತ ನೀರಾವರಿ ಸಲಹೆ',
    stage2_irrig_decision_label: 'ಮುಂದಿನ 7 ದಿನಗಳ ನೀರಾವರಿ ಯೋಜನೆ',
    stage2_irrig_badge_hold: 'ನೀರಾವರಿ ಕಡಿಮೆ / ನಿಲ್ಲಿಸಿ',
    stage2_irrig_badge_dry: 'ತೇವಾಂಶ ನೋಡಿ ನೀರು ಕೊಡಿ',
    stage2_irrig_badge_monitor: 'ಕೈಯಿಂದ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ',
    stage2_irrig_msg_hold: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ {rain} ಮಿ.ಮೀ. ಮಳೆ ನಿರೀಕ್ಷೆಯಿದೆ ({threshold} ಮಿ.ಮೀ. ಗಿಂತ ಹೆಚ್ಚು). ನೀರಾವರಿ ಮುಂದೂಡಿ ಮತ್ತು ಬಸಿಗಾಲುವೆ ಸರಿಪಡಿಸಿ.',
    stage2_irrig_msg_dry: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಕೇವಲ {rain} ಮಿ.ಮೀ. ಮಳೆ ನಿರೀಕ್ಷೆಯಿದೆ. ಬೇರಿನ ಹತ್ತಿರ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ, ಒಣಗಿದ್ದರೆ ರಕ್ಷಣಾತ್ಮಕ ನೀರು ಕೊಡಿ.',
    stage2_irrig_msg_normal: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಸಾಧಾರಣ ({rain} ಮಿ.ಮೀ.) ಮಳೆ ನಿರೀಕ್ಷೆಯಿದೆ. ನೀರು ಕೊಡುವ ಮೊದಲು ಮಣ್ಣಿನ ತೇವಾಂಶ ಪರಿಶೀಲಿಸಿ.',
    stage2_irrig_msg_unavailable: 'ಪ್ರಸ್ತುತ ನೇರ ಹವಾಮಾನ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ನೀರು ಕೊಡುವ ಮೊದಲು 5–8 ಸೆಂ.ಮೀ. ಆಳದಲ್ಲಿ ಮಣ್ಣಿನ ತೇವಾಂಶ ನೋಡಿ.',
    stage2_irrig_heat_note: '{temp}°C ವರೆಗೆ ಬಿಸಿಲು ನಿರೀಕ್ಷೆಯಿದೆ — ಆವಿಯಾಗುವಿಕೆ ತಪ್ಪಿಸಲು ಮುಂಜಾನೆ ಅಥವಾ ಸಂಜೆ ನೀರು ಕೊಡಿ.',
    stage2_irrig_active_stage_tpl: 'ಪ್ರಸ್ತುತ ನೀರಾವರಿ ಹಂತ: {stage}',
    stage2_irrig_soil_heavy: '{soil} ಮಣ್ಣು ಹೆಚ್ಚು ಕಾಲ ತೇವಾಂಶ ಹಿಡಿದಿಡುತ್ತದೆ — ನೀರು ನಿಲ್ಲದಂತೆ ಎಚ್ಚರ ವಹಿಸಿ.',
    stage2_irrig_soil_light: '{soil} ಮಣ್ಣು ಬೇಗನೆ ಒಣಗುತ್ತದೆ — ಒಣ ಹವಾಮಾನದಲ್ಲಿ ಕಡಿಮೆ ಪ್ರಮಾಣದಲ್ಲಿ ಹಲವು ಬಾರಿ ನೀರು ಕೊಡಿ.',
    stage2_irrig_soil_balanced: '{soil} ಮಣ್ಣಿನಲ್ಲಿ ತೇವಾಂಶ ಸಮತೋಲಿತವಾಗಿರುತ್ತದೆ — ಮೇಲ್ಮಣ್ಣು ಒಣಗಿದಾಗ ನೀರು ಕೊಡಿ.',
    stage2_irrig_drip_mismatch: 'ಸೂಚನೆ: ಹನಿ/ತುಂತುರು ಆಯ್ಕೆಯಾಗಿದೆ, ಆದರೆ {crop} ಬೆಳೆಗೆ ಸಾಮಾನ್ಯವಾಗಿ ಹರಿವು/ಮಡಿ ನೀರಾವರಿ ಬಳಸಲಾಗುತ್ತದೆ.',
    stage2_sym_heading: 'ಸುರಕ್ಷಿತ ಎಲೆ ಮತ್ತು ಸಸ್ಯ ಲಕ್ಷಣ ಪರಿಶೀಲನೆ',
    stage2_sym_desc: 'ಜಮೀನಿನಲ್ಲಿ ಕಾಣುವ ಲಕ್ಷಣಗಳನ್ನು ಆರಿಸಿದರೆ ಸುರಕ್ಷಿತ ಪ್ರಾಥಮಿಕ ಕ್ರಮಗಳು ಮತ್ತು ಮಣ್ಣು ಕಾರ್ಡ್ ಹೊಂದಾಣಿಕೆ ಕಾಣಿಸುತ್ತದೆ.',
    stage2_sym_nondiag_tag: 'ಉಲ್ಲೇಖ ಮಾರ್ಗದರ್ಶಿ · ರೋಗ ನಿರ್ಣಯವಲ್ಲ',
    stage2_sym_checked_for_tpl: 'ಪರಿಶೀಲಿಸಿದ ಬೆಳೆ: {crop}',
    stage2_sym_uncertainty_note: 'ಎಲೆಗಳ ಮೇಲಿನ ಚಿಹ್ನೆಗಳು ಪೋಷಕಾಂಶದ ಕೊರತೆ, ನೀರಿನ ಒತ್ತಡ ಮತ್ತು ಆರಂಭಿಕ ಕೀಟ ಅಥವಾ ರೋಗಗಳಲ್ಲಿ ಒಂದೇ ರೀತಿ ಕಾಣಬಹುದು. ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ಸ್ಥಳೀಯವಾಗಿ ಖಚಿತಪಡಿಸಿ.',
    stage2_sym_opt_leaf_spot_title: 'ಎಲೆಗಳ ಮೇಲೆ ಕಂದು ಅಥವಾ ಬೂದು ಚುಕ್ಕೆಗಳು',
    stage2_sym_opt_leaf_spot_desc: 'ಹಳದಿ ಅಂಚಿನ ಚುಕ್ಕೆಗಳು ಅಥವಾ ತೇವದ ಕಲೆಗಳು.',
    stage2_sym_opt_yellowing_title: 'ಸಂಪೂರ್ಣ ತಿಳಿ ಹಸಿರು ಅಥವಾ ಹಳದಿ ಬಣ್ಣದ ಎಲೆಗಳು',
    stage2_sym_opt_yellowing_desc: 'ಕಪ್ಪು ಚುಕ್ಕೆ ಇಲ್ಲದೆ ಎಲೆಗಳು ಹಳದಿಯಾಗುವುದು.',
    stage2_sym_opt_wilting_title: 'ಹಗಲಿನಲ್ಲಿ ಬಾಡುವುದು ಅಥವಾ ಬೇರುಗಳಲ್ಲಿ ನೀರು ನಿಲ್ಲುವುದು',
    stage2_sym_opt_wilting_desc: 'ಮಣ್ಣು ಒದ್ದೆಯಿದ್ದರೂ ಅಥವಾ ಒಣಗಿದ್ದರೂ ಎಲೆ ಬಾಗುವುದು.',
    stage2_sym_opt_chewing_title: 'ಎಲೆ ತಿಂದ ಗುರುತು, ರಂಧ್ರ ಅಥವಾ ಎಲೆ ಸುತ್ತಿಕೊಳ್ಳುವುದು',
    stage2_sym_opt_chewing_desc: 'ಎಲೆ ಅಂಚು ಕತ್ತರಿಸಿದಂತೆ ಕಾಣುವುದು ಅಥವಾ ಹುಳುಗಳ ಲಕ್ಷಣ.',
    stage2_sym_none_selected: 'ಸುರಕ್ಷಿತ ರಾಸಾಯನಿಕ-ರಹಿತ ಪ್ರಾಥಮಿಕ ಕ್ರಮಗಳನ್ನು ನೋಡಲು ಮೇಲಿನ ಒಂದು ಅಥವಾ ಹೆಚ್ಚು ಲಕ್ಷಣಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    stage2_sym_causes_label: 'ಸಂಭಾವ್ಯ ಕಾರಣಗಳು:',
    stage2_sym_steps_label: 'ಸುರಕ್ಷಿತ ಪ್ರಾಥಮಿಕ ಕ್ರಮಗಳು:',
    stage2_sym_shc_low_n: 'ಮಣ್ಣು ಕಾರ್ಡ್ ಗಮನಿಸಿ: ನಿಮ್ಮ ಸಾರಜನಕ ಅಥವಾ ಸಾವಯವ ಇಂಗಾಲ ಕಡಿಮೆಯಿದೆ — ಇದು ಎಲೆ ಹಳದಿಯಾಗಲು ಕಾರಣವಾಗಬಹುದು.',
    stage2_sym_shc_ph: 'ಮಣ್ಣು ಕಾರ್ಡ್ ಗಮನಿಸಿ: ಮಣ್ಣಿನ pH ತಟಸ್ಥ ಮಿತಿಯಿಂದ ಹೊರಗಿದ್ದು, ಪೋಷಕಾಂಶ ಹೀರುವಿಕೆ ಕಡಿಮೆಯಾಗಬಹುದು.',
    stage2_sym_guides: {
      leaf_spot: {
        title: 'ಎಲೆ ಚುಕ್ಕೆ / ಶಿಲೀಂಧ್ರ ಲಕ್ಷಣಗಳು (ಮಾದರಿ)',
        causes: ['ಹೆಚ್ಚು ತೇವಾಂಶ ಅಥವಾ ಎಲೆಗಳು ದೀರ್ಘಕಾಲ ಒದ್ದೆಯಾಗಿರುವುದು', 'ಸಸಿಗಳು ಬಹಳ ಹತ್ತಿರವಿದ್ದು ಗಾಳಿಯಾಡದಿರುವುದು'],
        steps: [
          'ಪಕ್ಕದ ಗಿಡಗಳಿಗೆ ಚುಕ್ಕೆ ಹರಡುತ್ತಿದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.',
          'ಸಂಜೆ ವೇಳೆ ಮೇಲಿನಿಂದ ನೀರು ಸಿಂಪಡಿಸುವುದನ್ನು ತಪ್ಪಿಸಿ ಎಲೆಗಳು ಬೇಗ ಒಣಗುವಂತೆ ಮಾಡಿ.',
          'ತೀವ್ರವಾಗಿ ಒಣಗಿದ ಕೆಳಗಿನ ಎಲೆಗಳನ್ನು ಕಿತ್ತು ಜಮೀನಿಂದ ದೂರ ವಿಲೇವಾರಿ ಮಾಡಿ.',
          'ಯಾವುದೇ ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ / ಕೃಷಿ ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.'
        ]
      },
      yellowing_chlorosis: {
        title: 'ಸಂಭಾವ್ಯ ಪೋಷಕಾಂಶ ಕೊರತೆ / ಹಳದಿ ರೋಗ (ಮಾದರಿ)',
        causes: ['ಮಣ್ಣಿನಲ್ಲಿ ಸಾರಜನಕ ಅಥವಾ ಸಾವಯವ ಇಂಗಾಲ ಕಡಿಮೆ ಇರುವುದು', 'ನೀರು ನಿಂತು ಬೇರುಗಳು ಪೋಷಕಾಂಶ ಹೀರದಿರುವುದು'],
        steps: [
          'ಬಸಿಗಾಲುವೆ ಸರಿಪಡಿಸಿ ಅನಾವಶ್ಯಕವಾಗಿ ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿಕೊಳ್ಳಿ.',
          'ನಿಮ್ಮ ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್‌ನ N ಮತ್ತು pH ಮಟ್ಟವನ್ನು ಹೋಲಿಸಿ ನೋಡಿ.',
          'ಯಾವುದೇ ಗೊಬ್ಬರ ಅಥವಾ ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ಕೃಷಿ ಅಧಿಕಾರಿಯ ಸಲಹೆ ಪಡೆಯಿರಿ.'
        ]
      },
      wilting_stress: {
        title: 'ತೇವಾಂಶ ಅಥವಾ ಬೇರು ಒತ್ತಡ ಪರಿಶೀಲನೆ (ಮಾದರಿ)',
        causes: ['ನೀರು ನಿಂತು ಬೇರುಗಳಿಗೆ ಗಾಳಿ ಸಿಗದಿರುವುದು', 'ಅತಿಯಾದ ಒಣ ಮಣ್ಣು ಅಥವಾ ಮಧ್ಯಾಹ್ನದ ತೀವ್ರ ಬಿಸಿಲು'],
        steps: [
          'ನೀರು ಕೊಡುವ ಮೊದಲು 5–8 ಸೆಂ.ಮೀ. ಆಳದ ಮಣ್ಣಿನ ತೇವಾಂಶ ಪರೀಕ್ಷಿಸಿ.',
          'ಮಣ್ಣು ಕೆಸರಾಗಿದ್ದರೆ ನೀರು ಕೊಡದೆ ತಕ್ಷಣ ಬಸಿಗಾಲುವೆ ತೆರೆಯಿರಿ.',
          'ಲಕ್ಷಣವಿರುವ ಸಂಪೂರ್ಣ ಸಸಿಯನ್ನು ಹತ್ತಿರದ RSK ಅಥವಾ KVK ತಜ್ಞರಿಗೆ ತೋರಿಸಿ.'
        ]
      },
      chewing_curling: {
        title: 'ಕೀಟ ಹಾನಿ ಅಥವಾ ಎಲೆ ಸುತ್ತುವಿಕೆ ಪರಿಶೀಲನೆ (ಮಾದರಿ)',
        causes: ['ರಸ ಹೀರುವ ಕೀಟಗಳು ಅಥವಾ ಎಲೆ ತಿನ್ನುವ ಹುಳುಗಳು', 'ಬದುಗಳ ಮೇಲಿನ ಕಳೆಗಳಲ್ಲಿ ಕೀಟ ಆಶ್ರಯ'],
        steps: [
          'ಮುಂಜಾನೆ ವೇಳೆ ಬಾಧಿತ ಎಲೆಗಳ ಕೆಳಭಾಗವನ್ನು ಸೂಕ್ಷ್ಮವಾಗಿ ಪರಿಶೀಲಿಸಿ.',
          'ಬದುಗಳ ಮೇಲಿನ ಕಳೆ ತೆಗೆದು, ಮೊಟ್ಟೆ ಅಥವಾ ಹೆಚ್ಚು ಸುತ್ತಿದ ಎಲೆಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಬೇರ್ಪಡಿಸಿ.',
          'ಕೃಷಿ ಅಧಿಕಾರಿ ಅಥವಾ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ (1800-180-1551) ಸಲಹೆ ಇಲ್ಲದೆ ಕೀಟನಾಶಕ ಸಿಂಪಡಿಸಬೇಡಿ.'
        ]
      }
    },
    stage2_safety_title: 'ರಾಸಾಯನಿಕ ಮತ್ತು ಕೀಟನಾಶಕ ಸುರಕ್ಷತಾ ಸೂಚನೆ',
    stage2_safety_body: 'AgroGuide ಯಾವುದೇ ಕೀಟನಾಶಕ ಹೆಸರು ಅಥವಾ ಪ್ರಮಾಣವನ್ನು ಶಿಫಾರಸು ಮಾಡುವುದಿಲ್ಲ. ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ಸ್ಥಳೀಯ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK), ಕೃಷಿ ಅಧಿಕಾರಿ ಅಥವಾ ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ (1800-180-1551) ನಲ್ಲಿ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
    stage2_speech_tpl: '{crop} ಬೆಳೆಯ ಕೃಷಿ ಹಂತದ ಮಾರ್ಗದರ್ಶಿ. {day}. {stage}. ನೀರಾವರಿ ಸಲಹೆ: {irrigation}',

    /* Stage 3: Before Harvest (ಕಟಾವಿಗೆ ಮುನ್ನ) */
    stage3_eyebrow: '3. ಕಟಾವಿಗೆ ಮುನ್ನ',
    stage3_heading: 'ಕಟಾವು ಸಮಯ ಮತ್ತು ಹತ್ತಿರದ APMC ದರ ಪರಿಶೀಲನೆ',
    stage3_intro: 'ಕಟಾವು ಅವಧಿ, ಒಣಗಿಸುವ ಹವಾಮಾನ ಮತ್ತು ಹತ್ತಿರದ APMC ದರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
    stage3_label_crop: 'ಕಟಾವಿಗೆ ಬರುತ್ತಿರುವ ಬೆಳೆ',
    stage3_window_label: 'ಅಂದಾಜು ಕಟಾವು ಅವಧಿ (ಬಿತ್ತನೆ ದಿನಾಂಕದ ಆಧಾರದ ಮೇಲೆ)',
    stage3_badge_ready_window: 'ಕಟಾವಿನ ಅವಧಿಯಲ್ಲಿದೆ',
    stage3_badge_overdue: 'ಕಟಾವಿನ ಸಮಯವಾಗಿದೆ — ಹೊಲ ಪರಿಶೀಲಿಸಿ',
    stage3_badge_days_left_tpl: 'ಕಟಾವು ಅವಧಿಗೆ ಸುಮಾರು {days} ದಿನಗಳು',
    stage3_window_dates_tpl: 'ಅವಧಿ: {start} ರಿಂದ {end} (ಅಂದಾಜು {expected})',
    stage3_weather_window_label: '7 ದಿನಗಳ ಕಟಾವು ಮತ್ತು ಒಣಗಿಸುವ ಹವಾಮಾನ',
    stage3_weather_dry_badge: 'ಒಣಗಿಸಲು ಅನುಕೂಲಕರ ಹವಾಮಾನ',
    stage3_weather_dry_msg: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಕಡಿಮೆ ಮಳೆ ({rain} ಮಿ.ಮೀ.) ನಿರೀಕ್ಷೆಯಿದೆ; ಬೆಳೆ ಬಲಿತಿದ್ದರೆ ಕಟಾವು ಮತ್ತು ಬಿಸಿಲಿನಲ್ಲಿ ಒಣಗಿಸಲು ಉತ್ತಮ.',
    stage3_weather_rain_badge: 'ಮಳೆ ಅಪಾಯದ ಮುನ್ನೆಚ್ಚರಿಕೆ',
    stage3_weather_rain_msg: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ {rain} ಮಿ.ಮೀ. ಮಳೆ (ದಿನಕ್ಕೆ {maxRain} ಮಿ.ಮೀ. ವರೆಗೆ) ನಿರೀಕ್ಷೆಯಿದೆ. ಕಟಾವು ಮಾಡಿದ ಧಾನ್ಯವನ್ನು ರಕ್ಷಿಸಿ ಅಥವಾ ಮಳೆ ನಿಂತ ನಂತರ ಕಟಾವು ಮಾಡಿ.',
    stage3_weather_mod_badge: 'ಹಗುರ ಮಳೆ ಸಾಧ್ಯತೆ',
    stage3_weather_mod_msg: 'ಮುಂದಿನ 7 ದಿನಗಳಲ್ಲಿ ಮಧ್ಯಮ ಮಳೆ ({rain} ಮಿ.ಮೀ.) ಸಾಧ್ಯತೆಯಿದೆ. ಕಾಳು ಒಣಗಿಸಲು ಟಾರ್ಪಾಲಿನ್ ಸಿದ್ಧವಾಗಿಡಿ.',
    stage3_weather_unavail: '7 ದಿನಗಳ ನೇರ ಹವಾಮಾನ ಮಾಹಿತಿ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಕಟಾವು ಮಾಡುವ ಮುನ್ನ ಸ್ಥಳೀಯ ಮೋಡ ಮತ್ತು ಮಳೆ ಪರಿಸ್ಥಿತಿ ನೋಡಿ.',
    stage3_ready_heading: 'ಬೆಳೆ ಬಲಿಯುವಿಕೆ ಮತ್ತು ಸುರಕ್ಷಿತ ಒಣಗಿಸುವ ಪರಿಶೀಲನೆ',
    stage3_maturity_heading_tpl: '{crop} ಕಟಾವಿಗೆ ಸಿದ್ಧವಾಗಿದೆ ಎನ್ನುವ ಲಕ್ಷಣಗಳು',
    stage3_storage_note: 'ಮಂಡಿಗೆ ಕೊಂಡೊಯ್ಯುವ ಮುನ್ನ ಸ್ವಚ್ಛ ಟಾರ್ಪಾಲಿನ್ ಅಥವಾ ಎತ್ತರದ ನೆಲದ ಮೇಲೆ ಕಾಳುಗಳನ್ನು ಚೆನ್ನಾಗಿ ಒಣಗಿಸಿ; ತೇವಾಂಶ ಹೆಚ್ಚಿದ್ದರೆ ಬೆಲೆ ಕಡಿಮೆಯಾಗಬಹುದು.',
    stage3_maturity_signs: {
      rice: [
        'ತೆನೆಯ ಶೇ. 80–85 ರಷ್ಟು ಕಾಳುಗಳು ಹೊಂಬಣ್ಣಕ್ಕೆ ತಿರುಗಿರಬೇಕು.',
        'ಕೆಳಗಿನ ಎಲೆಗಳು ಹಳದಿಯಾಗಿ, ಬೆರಳಿನಿಂದ ಒತ್ತಿದಾಗ ಕಾಳು ಗಟ್ಟಿಯಾಗಿರಬೇಕು.',
        'ಸ್ವಚ್ಛ ಮತ್ತು ಒಣ ಕಾಳು ಸಿಗಲು ಕಟಾವಿಗೆ 7–10 ದಿನಗಳ ಮುನ್ನ ಗದ್ದೆಯ ನೀರು ಬಸಿಯಿರಿ.'
      ],
      wheat: [
        'ಕಾಂಡ ಮತ್ತು ತೆನೆಗಳು ಹೊಂಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ ಎಲೆಗಳು ಸ್ವಾಭಾವಿಕವಾಗಿ ಒಣಗುತ್ತವೆ.',
        'ಉಗುರಿನಿಂದ ಒತ್ತಿದಾಗ ಕಾಳು ಗಟ್ಟಿಯಾಗಿರಬೇಕು.'
      ],
      maize: [
        'ತೆನೆಯ ಹೊರ ಸಿಪ್ಪೆ ತಿಳಿ ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ ಒಣಗುತ್ತದೆ ಮತ್ತು ರೇಷ್ಮೆ ದಾರಗಳು ಒಣಗುತ್ತವೆ.',
        'ಕಾಳಿನ ಬುಡದಲ್ಲಿ ಕಪ್ಪು ಚುಕ್ಕೆ (ಬಲಿತ ಗುರುತು) ಕಾಣಿಸಿಕೊಳ್ಳುತ್ತದೆ.'
      ],
      cotton: [
        'ಕಾಯಿಗಳು ಸಂಪೂರ್ಣವಾಗಿ ಒಡೆದು ಒಣಗಿದ ಬಿಳಿ ಹತ್ತಿ ಹೊರಬಂದಿರುತ್ತದೆ.',
        'ಮಂಜು ಆವಿಯಾದ ನಂತರ ಒಣಗಿದ ಸಮಯದಲ್ಲಿ ಬಿಡಿಸಿ; ಸ್ವಚ್ಛ ಮತ್ತು ಕಲೆ ಹತ್ತಿಯನ್ನು ಬೇರೆ ಇಡಿ.'
      ],
      sugarcane: [
        'ಕೆಳಗಿನ ಎಲೆಗಳು ಒಣಗುತ್ತವೆ ಮತ್ತು ಕಬ್ಬನ್ನು ತಟ್ಟಿದಾಗ ಲೋಹದಂತಹ ಶಬ್ದ ಬರುತ್ತದೆ.',
        'ಕಟಾವು ಮಾಡುವ ಮುನ್ನ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆಯ ಕಟಾವು ಪರ್ಮಿಟ್ ಮತ್ತು ಸಿಹಿ (Brix) ಪರೀಕ್ಷೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.'
      ],
      groundnut: [
        'ಎಲೆಗಳು ಹಳದಿಯಾಗಿ ಉದುರುತ್ತವೆ; ಕಾಯಿ ಸಿಪ್ಪೆಯ ಒಳಭಾಗದಲ್ಲಿ ಕಡು ಕಂದು ಗೆರೆಗಳು ಕಾಣಿಸುತ್ತವೆ.',
        'ಕಾಯಿಗಳು ಕಿತ್ತುಹೋಗದಂತೆ ಸುಲಭವಾಗಿ ಮೇಲೆತ್ತಲು ಮಣ್ಣು ಸ್ವಲ್ಪ ಹಸಿಯಾಗಿರಬೇಕು.'
      ],
      ragi: [
        'ತೆನೆಗಳು ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ, ಅಂಗೈಯಲ್ಲಿ ಉಜ್ಜಿದಾಗ ಗಟ್ಟಿ ಕಾಳು ಸುಲಭವಾಗಿ ಬೀಳುತ್ತದೆ.',
        'ಒಣ ಹವಾಮಾನದಲ್ಲಿ ತೆನೆ ಕತ್ತರಿಸಿ, ಒಕ್ಕಣೆ ಮಾಡುವ ಮುನ್ನ ಚೆನ್ನಾಗಿ ಒಣಗಿಸಿ.'
      ],
      chickpea: [
        'ಎಲೆಗಳು ಒಣಗಿ ಉದುರುತ್ತವೆ ಮತ್ತು ಕಾಯಿಗಳು ತಿಳಿ ಹಳದಿಯಾಗಿ ಅಲ್ಲಾಡಿಸಿದಾಗ ಕಾಳಿನ ಶಬ್ದ ಬರುತ್ತದೆ.'
      ],
      soybean: [
        'ಶೇ. 90 ಕ್ಕಿಂತ ಹೆಚ್ಚು ಕಾಯಿಗಳು ಕಂದು ಬಣ್ಣಕ್ಕೆ ತಿರುಗಿ ಎಲೆಗಳು ಉದುರುತ್ತವೆ; ಕಾಯಿ ಒಡೆಯುವ ಮುನ್ನ ಕಟಾವು ಮಾಡಿ.'
      ],
      watermelon: [
        'ಹಣ್ಣಿನ ತೊಟ್ಟಿನ ಹತ್ತಿರದ ಬಳ್ಳಿ ಕುಡಿ ಒಣಗಿ, ನೆಲಕ್ಕೆ ತಾಗಿದ ಭಾಗ ಹಳದಿ-ಕೆನೆ ಬಣ್ಣಕ್ಕೆ ತಿರುಗುತ್ತದೆ.',
        'ಸಣ್ಣ ತೊಟ್ಟಿನೊಂದಿಗೆ ಮೃದುವಾಗಿ ಕತ್ತರಿಸಿ, ಸಾಗಾಣಿಕೆಯಲ್ಲಿ ಪೆಟ್ಟು ತಾಗದಂತೆ ಎಚ್ಚರ ವಹಿಸಿ.'
      ],
      default: [
        'ಗದ್ದೆಯ ಅಂಚಿನಲ್ಲಿ ಮಾತ್ರವಲ್ಲದೆ ಹಲವು ಭಾಗಗಳಲ್ಲಿ ಕಾಳು ಅಥವಾ ಕಾಯಿ ಬಲಿತಿರುವುದನ್ನು ಪರಿಶೀಲಿಸಿ.',
        'ಒಣ ಹವಾಮಾನದಲ್ಲಿ ಕಟಾವು ಮಾಡಿ; ತೇವ ಅಥವಾ ಬಿಸಿಯಾಗಿರುವಾಗ ಚೀಲಕ್ಕೆ ತುಂಬಬೇಡಿ.'
      ]
    },
    stage3_market_heading: 'ಹತ್ತಿರದ APMC ದರ ಮತ್ತು ಸರ್ಕಾರಿ MSP ಹೋಲಿಕೆ',
    stage3_btn_check_apmc: 'ನೇರ APMC ದರ ಪರಿಶೀಲಿಸಿ',
    stage3_link_mandi_board: 'ಸಂಪೂರ್ಣ ಮಂಡಿ ಬೋರ್ಡ್ ತೆರೆಯಿರಿ ↓',
    stage3_msp_val_tpl: '{msp}/ಕ್ವಿಂಟಾಲ್ ({year} ಅಧಿಕೃತ ಅಧಿಸೂಚನೆ)',
    stage3_market_unavailable: '{crop} ಬೆಳೆಗೆ ನೇರ ಅಥವಾ ಉಳಿಸಿದ APMC ದರಗಳು ಇನ್ನೂ ಲೋಡ್ ಆಗಿಲ್ಲ. "ನೇರ APMC ದರ ಪರಿಶೀಲಿಸಿ" ಒತ್ತಿ ಅಥವಾ ಕೆಳಗಿನ ಮಂಡಿ ಬೋರ್ಡ್ ನೋಡಿ.',
    stage3_above_msp_tpl: 'ವರದಿಯಾದ ಅತ್ಯಧಿಕ APMC ದರವು MSP ಗಿಂತ {diff}/ಕ್ವಿಂ. ಹೆಚ್ಚಾಗಿದೆ.',
    stage3_below_msp_tpl: 'ವರದಿಯಾದ ಅತ್ಯಧಿಕ APMC ದರವು MSP ಗಿಂತ {diff}/ಕ್ವಿಂ. ಕಡಿಮೆಯಿದೆ — ಸರ್ಕಾರಿ ಖರೀದಿ ಕೇಂದ್ರ ಅಥವಾ ಹತ್ತಿರದ ಮಂಡಿ ಪರಿಶೀಲಿಸಿ.',
    stage3_best_market_tpl: 'ಅತ್ಯಧಿಕ ದರದ ಮಾರುಕಟ್ಟೆ: {market} ({price}/ಕ್ವಿಂ.)',
    stage3_spread_tpl: 'ದರ ವ್ಯತ್ಯಾಸ: {spread}/ಕ್ವಿಂ.',
    stage3_speech_tpl: '{crop} ಬೆಳೆಯ ಕಟಾವಿಗೆ ಮುನ್ನದ ಮಾಹಿತಿ. {window}. {weather} {market}',

    /* Stage 4: After Harvest (ಕಟಾವಿನ ನಂತರ) */
    stage4_eyebrow: '4. ಕಟಾವಿನ ನಂತರ',
    stage4_heading: 'ನಿವ್ವಳ ಮಾರಾಟ ಲೆಕ್ಕಾಚಾರ ಮತ್ತು ರೈತ ಯೋಜನೆಗಳು',
    stage4_intro: 'ಮಂಡಿ ವೆಚ್ಚ ಕಳೆದ ನಂತರದ ನಿವ್ವಳ ಆದಾಯ ಮತ್ತು ರೈತ ಯೋಜನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',
    stage4_calc_heading: 'ನಿವ್ವಳ ಮಾರಾಟ ಲಾಭದ ಲೆಕ್ಕಾಚಾರ',
    stage4_calc_tag: 'ನಿಮ್ಮ ವೆಚ್ಚದ ವಿವರ',
    stage4_calc_desc: 'ನಿಮ್ಮ ಬೆಳೆ ಪ್ರಮಾಣ ಮತ್ತು ನಿಜವಾದ ಸಾಗಾಣಿಕೆ ಅಥವಾ ಮಂಡಿ ವೆಚ್ಚವನ್ನು ನಮೂದಿಸಿ.',
    stage4_label_qty: 'ಪ್ರಮಾಣ (ಕ್ವಿಂಟಾಲ್)',
    stage4_label_rate: 'ಪ್ರತಿ ಘಟಕದ ಮಾರಾಟ ದರ (₹ / ಕ್ವಿಂಟಾಲ್)',
    stage4_use_msp_btn_tpl: 'ಸರ್ಕಾರಿ MSP ಬಳಸಿ ({msp})',
    stage4_use_apmc_btn_tpl: 'APMC ದರ ಬಳಸಿ ({rate})',
    stage4_label_transport: 'ಸಾಗಾಣಿಕೆ ವೆಚ್ಚ (₹)',
    stage4_label_fees: 'ಕೂಲಿ / ಮಂಡಿ ವೆಚ್ಚ (₹)',
    stage4_label_storage: 'ಇತರೆ ವೆಚ್ಚಗಳು (₹, ಐಚ್ಛಿಕ)',
    stage4_enter_rate_prompt: 'ನಿವ್ವಳ ಆದಾಯ ಲೆಕ್ಕಹಾಕಲು ಪ್ರಮಾಣ ಮತ್ತು ಪ್ರತಿ ಕ್ವಿಂಟಾಲ್ ಮಾರಾಟ ದರ ನಮೂದಿಸಿ (ಅಥವಾ ಸರ್ಕಾರಿ MSP / APMC ದರ ಒತ್ತಿ).',
    stage4_rate_source_entered: 'ನೀವು ನಮೂದಿಸಿದ ಪ್ರತಿ ಘಟಕದ ಮಾರಾಟ ದರವನ್ನು ಬಳಸಲಾಗುತ್ತಿದೆ.',
    stage4_rate_source_apmc_btn: '{market} ನಲ್ಲಿ ವರದಿಯಾದ APMC ಮಾದರಿ ದರವನ್ನು ಬಳಸಲಾಗುತ್ತಿದೆ (ನೀವು ಮೇಲೆ ಬದಲಾಯಿಸಬಹುದು).',
    stage4_rate_source_apmc_tpl: '{market} ನಲ್ಲಿ ವರದಿಯಾದ ಅತ್ಯಧಿಕ APMC ಮಾದರಿ ದರವನ್ನು ಬಳಸಲಾಗುತ್ತಿದೆ (ನೀವು ಮೇಲೆ ಬದಲಾಯಿಸಬಹುದು).',
    stage4_gross_label: 'ಒಟ್ಟು ಮಾರಾಟ ಮೌಲ್ಯ',
    stage4_costs_label: 'ಕಟಾವು ನಂತರದ ವೆಚ್ಚಗಳು',
    stage4_net_label: 'ಅಂದಾಜು ನಿವ್ವಳ ಆದಾಯ (ಕೈಗೆ ಸಿಗುವುದು)',
    stage4_net_per_qtl_tpl: 'ಪ್ರತಿ ಕ್ವಿಂಟಾಲ್ ನಿವ್ವಳ: {rate}',
    stage4_market_net_heading_tpl: '{qty} ಕ್ವಿಂಟಾಲ್‌ಗೆ ವರದಿಯಾದ APMC ಮಾರುಕಟ್ಟೆಗಳಲ್ಲಿ ನಿವ್ವಳ ಆದಾಯ (ನಿಮ್ಮ ವೆಚ್ಚದೊಂದಿಗೆ)',
    stage4_net_short: 'ನಿವ್ವಳ',
    stage4_schemes_heading: 'ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಮತ್ತು ಬೆಳೆ ವಿಮೆ',
    stage4_schemes_verify_tag: 'ಅಧಿಕೃತ ಪೋರ್ಟಲ್‌ಗಳು',
    stage4_label_category: 'ರೈತರ ವರ್ಗ',
    stage4_cat_small: 'ಸಣ್ಣ ರೈತರು (1–2 ಹೆಕ್ಟೇರ್)',
    stage4_cat_marginal: 'ಅತಿ ಸಣ್ಣ ರೈತರು (< 1 ಹೆಕ್ಟೇರ್)',
    stage4_cat_other: 'ಎಲ್ಲಾ ರೈತರು',
    stage4_schemes_disclaimer: 'ಅರ್ಹತೆ ಮತ್ತು ಸಹಾಯಧನವನ್ನು ನಿಮ್ಮ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK) ಅಥವಾ ಅಧಿಕೃತ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.',
    stage4_scheme_benefit_label: 'ಪ್ರಯೋಜನ:',
    stage4_scheme_elig_label: 'ಅರ್ಹತೆ:',
    stage4_scheme_docs_label: 'ಅಗತ್ಯ ದಾಖಲೆಗಳು:',
    stage4_scheme_visit_portal: 'ಅಧಿಕೃತ ಪೋರ್ಟಲ್',
    stage4_scheme_items: {
      pm_kisan: {
        name: 'PM-KISAN (ಪ್ರಧಾನ ಮಂತ್ರಿ ಕಿಸಾನ್ ಸಮ್ಮಾನ್ ನಿಧಿ)',
        benefit: 'ಅರ್ಹ ರೈತ ಕುಟುಂಬಗಳಿಗೆ ಮೂರು ₹2,000 ಕಂತುಗಳಲ್ಲಿ ವರ್ಷಕ್ಕೆ ₹6,000 ಆದಾಯ ನೆರವು.',
        eligibility: 'ರಾಜ್ಯದ ಭೂ ದಾಖಲೆಗಳು ಮತ್ತು e-KYC ಪ್ರಕಾರ ಕೃಷಿ ಭೂಮಿ ಹೊಂದಿರುವ ರೈತ ಕುಟುಂಬಗಳು.',
        documents: ['ಆಧಾರ್ ಕಾರ್ಡ್ (e-KYC)', 'ಪಹಣಿ / RTC', 'ಆಧಾರ್ ಜೋಡಿತ ಬ್ಯಾಂಕ್ ಪಾಸ್‌ಬುಕ್'],
        howToApply: 'pmkisan.gov.in, CSC ಅಥವಾ ಸ್ಥಳೀಯ ಕಂದಾಯ/ಕೃಷಿ ಕಚೇರಿಯಲ್ಲಿ ನೋಂದಣಿ ಅಥವಾ ಕಂತಿನ ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ.'
      },
      pmfby: {
        name: 'PMFBY (ಪ್ರಧಾನ ಮಂತ್ರಿ ಫಸಲ್ ಬಿಮಾ ಯೋಜನೆ)',
        benefit: 'ಬಿತ್ತನೆ ವೈಫಲ್ಯ, ಬೆಳೆ ಹಾನಿ ಮತ್ತು ಕಟಾವು ನಂತರದ ಪ್ರಕೃತಿ ವಿಕೋಪಗಳಿಗೆ ಬೆಳೆ ವಿಮಾ ರಕ್ಷಣೆ.',
        eligibility: 'ಕೊನೆಯ ದಿನಾಂಕದೊಳಗೆ ಅಧಿಸೂಚಿತ ಹೋಬಳಿ/ತಾಲೂಕಿನಲ್ಲಿ ಅಧಿಸೂಚಿತ ಬೆಳೆ ಬೆಳೆಯುವ ರೈತರು.',
        documents: ['ಆಧಾರ್ ಕಾರ್ಡ್', 'ಬಿತ್ತನೆ ಪ್ರಮಾಣಪತ್ರ / RTC', 'ಬ್ಯಾಂಕ್ ಖಾತೆ ವಿವರ'],
        howToApply: 'ಮುಂಗಾರು/ಹಿಂಗಾರು ಕೊನೆಯ ದಿನಾಂಕದೊಳಗೆ pmfby.gov.in, ಬ್ಯಾಂಕ್ ಶಾಖೆ ಅಥವಾ CSC ಮೂಲಕ ನೋಂದಾಯಿಸಿ.'
      },
      soil_health_card: {
        name: 'ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಕಾರ್ಡ್ ಯೋಜನೆ (Soil Health Card)',
        benefit: 'ಉಚಿತ ಪ್ರಯೋಗಾಲಯ ಮಣ್ಣು ಪರೀಕ್ಷೆ (pH, OC, N, P, K ಮತ್ತು ಸೂಕ್ಷ್ಮ ಪೋಷಕಾಂಶಗಳು) ಹಾಗೂ ಬೆಳೆವಾರು ಸಲಹೆ.',
        eligibility: 'ರಾಜ್ಯ ಕೃಷಿ ಕಚೇರಿ ಅಥವಾ KVK ಕೇಂದ್ರಗಳ ಮೂಲಕ ಮಣ್ಣಿನ ಮಾದರಿ ನೀಡುವ ಎಲ್ಲಾ ರೈತರು.',
        documents: ['ರೈತ ID / ಆಧಾರ್', 'ಸರ್ವೆ / ಜಮೀನಿನ ವಿವರ'],
        howToApply: 'ಹತ್ತಿರದ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK), KVK ಅಥವಾ ಮಣ್ಣು ಪರೀಕ್ಷಾ ಪ್ರಯೋಗಾಲಯದಲ್ಲಿ ಮಾದರಿ ನೀಡಿ.'
      },
      karnataka_raitamitra: {
        name: 'ಕರ್ನಾಟಕ ರೈತ ಮಿತ್ರ / ಕೃಷಿ ಭಾಗ್ಯ ಮತ್ತು FRUITS ಯೋಜನೆಗಳು',
        benefit: 'ಪ್ರಮಾಣೀಕೃತ ಬೀಜಗಳು, ಹನಿ/ತುಂತುರು ನೀರಾವರಿ, ಕೃಷಿ ಹೊಂಡ ಮತ್ತು ಯಂತ್ರೋಪಕರಣಗಳಿಗೆ ರಾಜ್ಯ ಸಹಾಯಧನ.',
        eligibility: 'FRUITS ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಮಾನ್ಯ ರೈತ ID (FID) ಯೊಂದಿಗೆ ನೋಂದಾಯಿತ ಕರ್ನಾಟಕದ ರೈತರು.',
        documents: ['FRUITS ರೈತ ID (FID)', 'RTC / ಪಹಣಿ', 'ಆಧಾರ್ ಮತ್ತು ಬ್ಯಾಂಕ್ ಪಾಸ್‌ಬುಕ್'],
        howToApply: 'ಸ್ಥಳೀಯ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ (RSK) ಅಥವಾ raitamitra.karnataka.gov.in ಮೂಲಕ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ.'
      }
    },
    stage4_speech_net_tpl: '{qty} ಕ್ವಿಂಟಾಲ್‌ಗೆ ಒಟ್ಟು ಮಾರಾಟ {gross}, ವೆಚ್ಚ {costs} ಮತ್ತು ನಿವ್ವಳ ಆದಾಯ {net}.',
    stage4_speech_tpl: '{crop} ಬೆಳೆಯ ಕಟಾವಿನ ನಂತರದ ಮಾಹಿತಿ. {calc}',

    footer_tagline: 'ಬೀಜದಿಂದ ಮಾರಾಟದವರೆಗೆ',
    footer_note: 'AgroGuide ಪ್ರಾಥಮಿಕ ಅಂದಾಜುಗಳನ್ನು ಮಾತ್ರ ನೀಡುತ್ತದೆ; ಇವು ಖಾತರಿಯಲ್ಲ. ಬಿತ್ತನೆಗೆ ಮುನ್ನ ನಿಮ್ಮ ಸ್ಥಳೀಯ ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ ಅಥವಾ ಕೃಷಿ ಅಧಿಕಾರಿಯನ್ನು ಸಂಪರ್ಕಿಸಿ.',

    voice_assistant_heading: 'ಧ್ವನಿಯ ಮೂಲಕ AgroGuide ಕೇಳಿ',
    voice_assistant_desc: 'ಬೆಳೆ, ಬಿತ್ತನೆ, ಹವಾಮಾನ ಅಥವಾ ಮಂಡಿ ದರ ತಿಳಿಯಲು ಮೈಕ್ ಒತ್ತಿ ಅಥವಾ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ.',
    voice_mic_btn: 'ಮಾತನಾಡಿ ಕೇಳಿ',
    voice_mic_listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ... ನಿಲ್ಲಿಸಲು ಒತ್ತಿ',
    voice_retry_btn: 'ಮತ್ತೆ ಮಾತನಾಡಿ',
    voice_unsupported_msg: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ. ಕೆಳಗೆ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮಾದರಿ ಪ್ರಶ್ನೆ ಒತ್ತಿ.',
    voice_perm_denied_msg: 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
    voice_no_speech_msg: 'ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಮಾತನಾಡಿ ಒತ್ತಿ ಅಥವಾ ಕೆಳಗೆ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ.',
    voice_recog_error_msg: 'ಮಾತು ಸ್ಪಷ್ಟವಾಗಿ ಅರ್ಥವಾಗಲಿಲ್ಲ. ಕೆಳಗಿನ ಪಠ್ಯವನ್ನು ಸರಿಪಡಿಸಿ ಅಥವಾ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    voice_listening_status: 'ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ... ನಿಮ್ಮ ಕೃಷಿ ಪ್ರಶ್ನೆ ಕೇಳಿ.',
    voice_heard_status: 'ಕೇಳಿಸಿದ್ದು: "{text}". ತಪ್ಪಿದ್ದರೆ ಕೆಳಗೆ ಸರಿಪಡಿಸಿ.',
    voice_input_placeholder: 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ತಿದ್ದಿ (ಉದಾ: ನನ್ನ ಜಮೀನಿಗೆ ಯಾವ ಬೆಳೆ ಸೂಕ್ತ?)',
    voice_ask_btn: 'ಉತ್ತರ ಪಡೆಯಿರಿ',
    voice_examples_label: 'ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ:',
    voice_q_crop: 'ನನ್ನ ಜಮೀನಿಗೆ ಯಾವ ಬೆಳೆ ಸೂಕ್ತ?',
    voice_q_sow: 'ಈಗ ಬಿತ್ತನೆ ಮಾಡಬಹುದಾ?',
    voice_q_price: 'ಮಾರುಕಟ್ಟೆಯಲ್ಲಿ ಬೆಲೆ ಎಷ್ಟು?',
    voice_q_weather: 'ಮಳೆ ಬರುತ್ತದೆಯಾ?',
    voice_answer_heading: 'AgroGuide ಉತ್ತರ',
    voice_jump_section: 'ವಿವರ ನೋಡಿ ↓',
    voice_unknown_msg: 'ಪ್ರಶ್ನೆ ಸ್ಪಷ್ಟವಾಗಿ ಹೊಂದಾಣಿಕೆಯಾಗಲಿಲ್ಲ. ಮೇಲಿನ ಒಂದು ಪ್ರಶ್ನೆ ಒತ್ತಿ ಅಥವಾ ಬೆಳೆ, ಬಿತ್ತನೆ, ಮಳೆ ಅಥವಾ ಬೆಲೆ ಬಗ್ಗೆ ಕೇಳಿ.',
    voice_ans_crop_tpl: '{soil} ಮತ್ತು {season} ಹಂಗಾಮಿಗೆ ಸೂಕ್ತ ಬೆಳೆಗಳು: {crops}. ಅತ್ಯುತ್ತಮ ಆಯ್ಕೆ {bestCrop} ({bestScore}%). ಸಲಹೆ: {tip}',
    voice_ans_crop_none: 'ನಿಮ್ಮ ಆಯ್ಕೆಗಳಿಗೆ ಸೂಕ್ತ ಬೆಳೆಗಳು ಸಿಗಲಿಲ್ಲ. ಮಣ್ಣು, ಹಂಗಾಮು ಅಥವಾ ನೀರಿನ ಆಯ್ಕೆ ಬದಲಾಯಿಸಿ.',
    voice_ans_sow_tpl: '{loc} ಸ್ಥಳಕ್ಕೆ: {advisory}. {reason}',
    voice_ans_weather_tpl: '{loc} ಹವಾಮಾನ: ಈಗ {temp}°C, 7 ದಿನಗಳ ಮಿತಿ {minT}° – {maxT}°C, ನಿರೀಕ್ಷಿತ ಮಳೆ {rain} ಮಿ.ಮೀ. (ಸಾಧ್ಯತೆ {prob}).',
    voice_ans_weather_unavail: 'ಈಗ ನೇರ ಹವಾಮಾನ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಅಥವಾ ಹವಾಮಾನ ವಿಭಾಗ ಪರಿಶೀಲಿಸಿ.',
    voice_ans_price_live_tpl: '{crop} ({market}, {date}) ಇತ್ತೀಚಿನ ಮಾದರಿ ದರ: {modal}/ಕ್ವಿಂಟಾಲ್. ಸರ್ಕಾರಿ MSP: {msp}.',
    voice_ans_price_unavail_tpl: '{crop} ಬೆಳೆಗೆ ದೈನಂದಿನ ಮಂಡಿ ದರ ಈಗ ಲಭ್ಯವಿಲ್ಲ. ಸರ್ಕಾರಿ MSP / FRP: {msp}.',
    voice_ans_harvest_guide: 'ಕಟಾವಿಗೆ ಮುನ್ನ ವಿಭಾಗ ತೆರೆಯಲಾಗಿದೆ. ಅಂದಾಜು ಕಟಾವು ಸಮಯ, 7 ದಿನಗಳ ಒಣ ಹವಾಮಾನ, ಬಲಿಯುವ ಲಕ್ಷಣ ಮತ್ತು ಹತ್ತಿರದ APMC ದರ ಪರಿಶೀಲಿಸಿ.',
    voice_ans_schemes_guide: 'ಕಟಾವಿನ ನಂತರ ವಿಭಾಗ ತೆರೆಯಲಾಗಿದೆ. ಸಾಗಾಣಿಕೆ ಮತ್ತು ಶುಲ್ಕ ಕಳೆದ ನಿವ್ವಳ ಆದಾಯವನ್ನು ಲೆಕ್ಕಹಾಕಿ ಮತ್ತು ಅಧಿಕೃತ ರೈತ ಯೋಜನೆಗಳನ್ನು ನೋಡಿ.',

    crops: {
      rice: {
        name: 'ಭತ್ತ',
        duration: '110–140 ದಿನಗಳು',
        tip: 'ಸಸಿ ಕವಲೊಡೆಯುವಾಗ 2–5 ಸೆಂ.ಮೀ. ನೀರು ನಿಲ್ಲಿಸಿ, ಕಟಾವಿಗೆ 10 ದಿನ ಮೊದಲು ನೀರು ಬಸಿದು ಬಿಡಿ.'
      },
      wheat: {
        name: 'ಗೋಧಿ',
        duration: '115–135 ದಿನಗಳು',
        tip: 'ಬಿತ್ತಿದ ಸುಮಾರು 21 ದಿನಗಳ ನಂತರ ಮುಖ್ಯ ಬೇರು ಬೆಳೆಯುವಾಗ ಮೊದಲ ಹಗುರ ನೀರು ಕೊಡಿ.'
      },
      maize: {
        name: 'ಮೆಕ್ಕೆಜೋಳ',
        duration: '90–110 ದಿನಗಳು',
        tip: 'ಮಳೆ ನೀರು ನಿಲ್ಲದಂತೆ ಏರುಮಡಿಗಳಲ್ಲಿ ಬಿತ್ತಿ, ಗೊಂಡೆ ಮತ್ತು ತೆನೆ ಬರುವಾಗ ತೇವಾಂಶ ಕಾಪಾಡಿ.'
      },
      cotton: {
        name: 'ಹತ್ತಿ',
        duration: '150–180 ದಿನಗಳು',
        tip: 'ಮಳೆಗಾಲಕ್ಕೆ ಮುನ್ನ ಆಳವಾಗಿ ಉಳುಮೆ ಮಾಡಿ ಮತ್ತು ಹತ್ತಿ ಕಾಯಿ ಕಟ್ಟಲು ಹೆಚ್ಚುವರಿ ಯೂರಿಯಾ ತಪ್ಪಿಸಿ.'
      },
      sugarcane: {
        name: 'ಕಬ್ಬು',
        duration: '300–360 ದಿನಗಳು',
        tip: 'ಆಳವಾದ ಸಾಲುಗಳಲ್ಲಿ ಮೂರು ಕಣ್ಣಿನ ಆರೋಗ್ಯಕರ ತುಂಡುಗಳನ್ನು ನೆಡಿ ಮತ್ತು 4 ತಿಂಗಳಿಗೆ ಮಣ್ಣು ಏರಿಸಿ.'
      },
      groundnut: {
        name: 'ಶೇಂಗಾ (ನೆಲಗಡಲೆ)',
        duration: '100–120 ದಿನಗಳು',
        tip: 'ಹೂ ಬಿಡುವ ಸಮಯದಲ್ಲಿ ಜಿಪ್ಸಂ ಹಾಕಿದರೆ ಕಾಯಿಗಳು ಮಣ್ಣಿನೊಳಗೆ ಸುಲಭವಾಗಿ ಇಳಿದು ಚೆನ್ನಾಗಿ ತುಂಬುತ್ತವೆ.'
      },
      ragi: {
        name: 'ರಾಗಿ',
        duration: '100–120 ದಿನಗಳು',
        tip: 'ಒಣ ಕೆಂಪು ಮಣ್ಣಿನಲ್ಲೂ ಚೆನ್ನಾಗಿ ಕವಲೊಡೆಯಲು 3 ವಾರದ ಸಸಿಗಳನ್ನು ಸಮಾನ ಅಂತರದಲ್ಲಿ ನಾಟಿ ಮಾಡಿ.'
      },
      chickpea: {
        name: 'ಕಡಲೆ',
        duration: '95–115 ದಿನಗಳು',
        tip: 'ಹೆಚ್ಚು ಕೊಂಬೆ ಮತ್ತು ಕಾಯಿ ಬರಲು ಬಿತ್ತಿದ 35–40 ದಿನಗಳ ನಂತರ ಮೃದುವಾದ ತುದಿ ಚಿವುಟಿ.'
      },
      soybean: {
        name: 'ಸೋಯಾಬೀನ್',
        duration: '90–105 ದಿನಗಳು',
        tip: 'ಬೇರು ಬೆಳವಣಿಗೆ ಹೆಚ್ಚಿಸಲು ಬಿತ್ತನೆಗೆ ಮುನ್ನ ಬೀಜಗಳಿಗೆ ಲೇಪನ ಪುಡಿಯ ಬಗ್ಗೆ ಕೃಷಿ ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ.'
      },
      watermelon: {
        name: 'ಕಲ್ಲಂಗಡಿ',
        duration: '75–90 ದಿನಗಳು',
        tip: 'ತೇವಾಂಶ ಉಳಿಸಲು ಮತ್ತು ಕಾಯಿ ಕೊಳೆಯದಂತೆ ತಡೆಯಲು ಕಾಯಿಗಳ ಕೆಳಗೆ ಒಣ ಹುಲ್ಲು ಹಾಸಿ.'
      }
    }
  },

  /* ========================================================================
     HINDI (हिन्दी) — Everyday Farmer Language
     ======================================================================== */
  hi: {
    meta: {
      code: 'hi',
      nativeName: 'हिन्दी',
      speechLang: 'hi-IN',
      pageTitle: 'AgroGuide – बीज से बाज़ार तक'
    },

    offline_banner: 'आप ऑफ़लाइन हैं। सहेजी गई खेत की जानकारी, भाषा और फसल मार्गदर्शिका अभी भी काम कर रही है।',
    voice_unavailable: 'इस ब्राउज़र में हिन्दी आवाज़ उपलब्ध नहीं है।',
    results_empty: 'कोई उपयुक्त फसल नहीं मिली। कृपया अपने खेत का विवरण बदलकर फिर से प्रयास करें।',

    source_chip_sample: 'नमूना डेटा',
    source_chip_live: 'Open-Meteo · लाइव',
    source_chip_cached: 'सहेजा गया',
    source_chip_unavailable: 'उपलब्ध नहीं',
    source_chip_aria: 'डेटा स्रोत और तारीख देखें',
    source_panel_title: 'डेटा स्रोत की जानकारी',
    source_name_label: 'स्रोत',
    source_url_label: 'स्रोत वेबसाइट',
    source_report_date_label: 'डेटा रिपोर्ट तारीख',
    source_retrieved_label: 'पिछली बार प्राप्त',
    source_licence_label: 'लाइसेंस / नियम',
    source_status_label: 'डेटा स्थिति',
    source_close_btn: 'बंद करें',
    source_not_available: 'अभी उपलब्ध नहीं',
    source_terms_unverified: 'आधिकारिक स्रोत से सत्यापित करें',
    status_live: 'लाइव (Live)',
    status_delayed: 'देरी से डेटा (Delayed)',
    status_cached: 'कैश किया गया (Cached)',
    status_historical: 'पिछला डेटा (Historical)',
    status_sample: 'नमूना (Sample)',
    status_unavailable: 'उपलब्ध नहीं (Unavailable)',

    brand_name: 'AgroGuide',
    brand_tagline_short: 'बीज से बाज़ार तक',
    nav_home: 'होम',
    nav_my_farm: 'मेरा खेत',
    nav_stage_before: '1. बुवाई से पहले',
    nav_stage_during: '2. फसल के दौरान',
    nav_stage_before_harvest: '3. कटाई से पहले',
    nav_stage_after_harvest: '4. कटाई के बाद',
    nav_cta: 'फसल चुनें',
    nav_toggle_aria: 'नेविगेशन मेनू खोलें',
    lang_select_aria: 'भाषा चुनें',

    hero_eyebrow: 'AgroGuide – बीज से बाज़ार तक',
    hero_headline: 'आपकी मेहनत एक बेहतर फसल की हकदार है।',
    hero_subtitle: 'किसानों को बेहतर निर्णय लेने में मदद करने के लिए स्मार्ट फसल सिफारिशें और व्यावहारिक खेती मार्गदर्शन।',
    hero_btn_find: 'फसल चुनें',
    hero_btn_dashboard: 'मेरा खेत',

    dash_heading: 'खेत डैशबोर्ड',
    dash_subtitle: 'सहेजे गए खेत का सारांश, मौसम और खेती के 4 चरण।',
    dash_listen_btn: 'सुनें',
    dash_speech_tpl: '{district}, {state}, {acres} एकड़ खेत का सारांश। {weather}। {market}।',
    dash_farm_label: 'मेरा खेत',
    dash_farm_edit: 'विवरण बदलें',
    dash_weather_label: 'मौसम सारांश',
    dash_weather_unavailable: 'मौसम की जानकारी अभी लोड नहीं हो सकी।',
    dash_weather_live_tpl: 'अभी {temp}°C · अगले 7 दिनों में {rain} मि.मी. बारिश का अनुमान ({loc})।',
    dash_market_label: 'ताज़ा मंडी भाव',
    dash_market_unavailable: 'दैनिक मंडी भाव अभी उपलब्ध नहीं हैं।',
    dash_market_open: 'मंडी भाव बोर्ड खोलें →',
    dash_alerts_label: 'खेती की सूचनाएँ',
    dash_alerts_none: 'अगले 7 दिनों में कोई गंभीर मौसम चेतावनी नहीं है। बुवाई से पहले नमी जांच लें।',

    weather_heading: 'मौसम और बुवाई सलाहकार',
    weather_desc: 'आपके जिले या गाँव के लिए 7 दिन का मौसम और बुवाई सलाह।',
    weather_location_label: 'मौसम स्थान:',
    weather_location_note: 'जिला केंद्र का मौसम आपके खेत से थोड़ा अलग हो सकता है। ज़रूरत हो तो अपना गाँव या कस्बा लिखें।',
    weather_village_placeholder: 'गाँव या कस्बे का नाम लिखें (जैसे: Maddur)',
    weather_btn_update_loc: 'स्थान बदलें',
    weather_btn_reset_loc: 'जिला चुनें',
    weather_btn_refresh: 'मौसम ताज़ा करें',
    weather_loading: '7 दिन का मौसम पूर्वानुमान लोड हो रहा है...',
    weather_cached_banner: '{date} को सहेजा गया मौसम दिखाया जा रहा है। यह अभी के मौसम से अलग हो सकता है।',
    weather_fetch_error: 'Open-Meteo से संपर्क नहीं हो सका और कोई सहेजा हुआ मौसम उपलब्ध नहीं है। इंटरनेट जांचकर फिर प्रयास करें।',
    location_not_found: 'यह गाँव/कस्बा नहीं मिल सका। मौजूदा जिला स्थान ही रखा गया है।',
    weather_current_temp: 'मौजूदा तापमान',
    weather_7day_rain: 'अगले 7 दिन की बारिश',
    weather_temp_range: 'न्यूनतम / अधिकतम',
    weather_rain_prob: 'अधिकतम बारिश संभावना',
    weather_period_label: 'पूर्वानुमान अवधि:',
    weather_daily_heading: '7 दिन का दैनिक पूर्वानुमान',
    weather_day_col: 'तारीख',
    weather_minmax_col: 'न्यूनतम / अधिकतम',
    weather_rain_col: 'बारिश',
    weather_prob_col: 'संभावना',
    sow_advisory_label: 'बुवाई सलाह',
    sow_advisory_now: 'अभी बुवाई कर सकते हैं (यदि मिट्टी में नमी ठीक हो)',
    sow_advisory_wait: 'बुवाई के लिए थोड़ा रुकें',
    sow_reason_good: 'अगले 7 दिनों में तापमान सामान्य ({minT}–{maxT}°C) और बारिश {rain} मि.मी. है, तथा भारी बारिश या लू की चेतावनी नहीं है।',
    sow_reason_hazard: 'रुकने का कारण: {reasons}',
    sow_limitation_note: 'सीमा: {loc} के 7 दिन के पूर्वानुमान पर आधारित; बुवाई से पहले खेत की नमी और किस्म जरूर जांचें।',
    warn_heavy_rain: 'भारी बारिश का अनुमान (एक दिन में {maxRain} मि.मी.; सीमा ≥ 64.5 मि.मी.)',
    warn_extreme_heat: 'तेज़ गर्मी का अनुमान ({maxTemp}°C तक; सीमा ≥ 40°C)',
    warn_dry_spell: 'सूखा दौर (खरीफ/कम पानी बुवाई के लिए 7 दिनों में केवल {totalRain} मि.मी. बारिश)',
    warn_none: 'अगले 7 दिनों में कोई गंभीर मौसम चेतावनी नहीं है।',
    weather_speech_tpl: '{loc} का मौसम। अभी तापमान {temp} डिग्री है। अगले 7 दिनों में {rain} मिलीमीटर बारिश की संभावना है। बुवाई सलाह: {advisory}। {reason}',

    journey_heading: 'खेती के 4 चरण',
    stage_active_badge: 'अभी उपलब्ध',
    stage_upcoming_badge: 'जल्द आ रहा है',
    stage1_title: '1. बुवाई से पहले',
    stage1_desc: 'मिट्टी, मौसम, बारिश और पानी के अनुसार सही फसल चुनें।',
    stage2_title: '2. फसल के दौरान',
    stage2_desc: 'फसल कैलेंडर, सिंचाई सलाह और पत्ती लक्षण जांच।',
    stage3_title: '3. कटाई से पहले',
    stage3_desc: 'कटाई का समय और नजदीकी मंडी भाव की तुलना।',
    stage4_title: '4. कटाई के बाद',
    stage4_desc: 'परिवहन के बाद शुद्ध कमाई और सरकारी योजनाएं।',

    profile_heading: 'मेरे खेत का विवरण',
    profile_desc: 'आपके फ़ोन में अपने आप सहेजा जाता है। लॉगिन की ज़रूरत नहीं।',
    label_state: 'राज्य',
    label_district: 'जिला',
    label_land_size: 'ज़मीन का आकार (एकड़)',
    acres_unit: 'एकड़',
    profile_saved: 'डिवाइस पर सहेजा गया',
    profile_listen_btn: 'सुनें',
    profile_speech_tpl: 'सहेजा गया खेत विवरण: {district}, {state}, {acres} एकड़।',

    states: {
      karnataka: 'कर्नाटक',
      maharashtra: 'महाराष्ट्र',
      andhra_pradesh: 'आंध्र प्रदेश',
      telangana: 'तेलंगाना',
      tamil_nadu: 'तमिलनाडु',
      other: 'अन्य राज्य'
    },

    finder_badge: '1. बुवाई से पहले',
    finder_heading: 'मेरी फसल चुनें',
    finder_desc: 'अपनी मिट्टी, मौसम, बारिश और पानी की जानकारी भरें और सबसे अच्छी 3 फसलें देखें।',
    label_soil: 'मिट्टी का प्रकार',
    hint_soil: 'अपने खेत की मुख्य मिट्टी चुनें।',
    label_season: 'बुवाई का मौसम',
    label_rainfall: 'वार्षिक वर्षा',
    unit_mm: 'मि.मी.',
    label_water: 'पानी की उपलब्धता',
    hint_water: 'नहर, बोरवेल और खेत के तालाब का पानी।',
    btn_recommend: 'फसलें सुझाएं',
    soil_guide_toggle: 'अपनी मिट्टी पहचानने और मुफ्त मृदा स्वास्थ्य कार्ड पाने का तरीका',
    soil_guide_intro: 'मिट्टी के रंग और बनावट से सबसे नज़दीकी विकल्प चुनें:',
    soil_guide_red: 'लाल मिट्टी: लाल-भूरी, जल्दी पानी सोखने वाली (सूखे इलाकों में आम)।',
    soil_guide_black: 'काली मिट्टी: नमी रोकने वाली गहरी चिकनी मिट्टी जो सूखने पर दरारें बनाती है।',
    soil_guide_alluvial: 'जलोढ़ मिट्टी: नदियों और नहरों के पास की उपजाऊ दोमट मिट्टी।',
    soil_guide_clay_loam: 'चिकनी दोमट: नरम, गहरे भूरे रंग की संतुलित मिट्टी।',
    soil_guide_laterite: 'लैटेराइट: तटीय या पहाड़ी इलाकों की कंकड़ीली लाल-नारंगी मिट्टी।',
    soil_guide_sandy: 'बलुई मिट्टी: जल्दी सूखने वाली भुरभुरी रेतीली मिट्टी।',
    soil_guide_shc_tip: 'लैब pH, N, P, K और ऑर्गेनिक कार्बन जांच के लिए अपने नज़दीकी कृषि केंद्र (RSK/KVK) में मिट्टी का नमूना दें (soilhealth.dac.gov.in)।',
    label_irrigation_source: 'सिंचाई की सुविधा (वैकल्पिक)',
    hint_irrigation_source: 'अज्ञात होने पर भी सिफारिश नहीं रुकेगी; पानी की कमी के जोखिम बताने में मदद करता है।',
    irrigation_opts: {
      any: 'दर्ज नहीं / कोई भी',
      rainfed: 'केवल वर्षा आधारित (मानसून)',
      canal: 'नहर सिंचाई',
      borewell: 'बोरवेल / कुआँ',
      farm_pond: 'खेत तालाब / टैंक',
      drip_sprinkler: 'ड्रिप / स्प्रिंकलर'
    },
    label_sowing_date: 'बुवाई की योजना तारीख',
    hint_sowing_date: 'उपयुक्त फसलों की कटाई का महीना जानने के लिए उपयोग होता है।',
    label_shc: 'मृदा स्वास्थ्य कार्ड (वैकल्पिक)',
    btn_shc_toggle: 'N / P / K / pH / OC जोड़ें',
    shc_n_label: 'नाइट्रोजन N',
    shc_p_label: 'फास्फोरस P',
    shc_k_label: 'पोटाश K',
    shc_ph_label: 'मिट्टी pH',
    shc_oc_label: 'ऑर्गेनिक कार्बन (%)',
    hint_shc: 'मृदा कार्ड के मान मुख्य फसल स्कोर बदले बिना पोषक तत्वों की स्थिति और सलाह दिखाते हैं।',
    soil_interp_heading: 'मृदा स्वास्थ्य कार्ड व्याख्या (ICAR मानक)',
    soil_interp_param: {
      ph: 'मिट्टी pH',
      oc: 'ऑर्गेनिक कार्बन (OC)',
      n: 'नाइट्रोजन (N)',
      p: 'फास्फोरस (P)',
      k: 'पोटाश (K)'
    },
    soil_interp_levels: {
      strongly_acidic: 'अधिक अम्लीय',
      slightly_acidic: 'हल्की अम्लीय',
      neutral: 'सामान्य (उत्तम)',
      mildly_alkaline: 'हल्की क्षारीय',
      strongly_alkaline: 'अधिक क्षारीय',
      low: 'कम',
      medium: 'मध्यम',
      high: 'अधिक'
    },
    soil_interp_advice: {
      ph_strongly_acidic: '5.5 से कम: बुवाई से पहले कृषि केंद्र में चूने की जरूरत जांचें।',
      ph_slightly_acidic: '5.5–6.4: रागी, मूँगफली व धान के लिए ठीक; अन्य फसलों पर ध्यान दें।',
      ph_neutral: '6.5–7.5: अधिकांश फसलों के लिए सबसे बेहतर pH।',
      ph_mildly_alkaline: '7.6–8.5: गोबर की खाद या हरी खाद मिलाएं।',
      ph_strongly_alkaline: '8.5 से अधिक: जिप्सम और जैविक खाद की सलाह कृषि केंद्र से लें।',
      oc_low: '0.50% से कम: गोबर की खाद, कम्पोस्ट या हरी खाद डालें।',
      oc_medium: '0.50–0.75%: जैविक खाद से नमी व उपजाऊपन बनाए रखें।',
      oc_high: '0.75% से अधिक: अच्छी जैविक मात्रा मौजूद है।',
      n_low: '280 kg/ha से कम: दलहनी फसल चक्र अपनाएं व कृषि केंद्र से खाद पूछें।',
      n_medium: '280–560 kg/ha: नाइट्रोजन संतुलित है।',
      n_high: '560 kg/ha से अधिक: अतिरिक्त यूरिया न डालें।',
      p_low: '10 kg/ha से कम: शुरुआती जड़ों के लिए कृषि केंद्र से फास्फोरस मात्रा पूछें।',
      p_medium: '10–25 kg/ha: पर्याप्त फास्फोरस उपलब्ध है।',
      p_high: '25 kg/ha से अधिक: अतिरिक्त DAP से बचें।',
      k_low: '108 kg/ha से कम: बुवाई से पहले कृषि केंद्र से पोटाश जांच कराएं।',
      k_medium: '108–280 kg/ha: पोटाश संतुलित है।',
      k_high: '280 kg/ha से अधिक: पर्याप्त पोटाश उपलब्ध है।'
    },
    soil_interp_expert_warn: 'सुझाव: एक या अधिक मान सामान्य सीमा से बाहर हैं। खाद, चूना या जिप्सम की सही मात्रा नज़दीकी कृषि केंद्र (RSK/KVK) से पूछकर ही डालें।',
    soil_interp_safe_note: 'मानक भारतीय मृदा स्वास्थ्य कार्ड सीमाओं पर आधारित। फसल के अनुसार सही खाद मात्रा के लिए कृषि केंद्र से संपर्क करें।',
    btn_refresh_market: 'भाव ताज़ा करें',
    source_chip_historical: 'पिछला डेटा',
    source_chip_delayed: 'Agmarknet · देरी से रिपोर्ट',
    source_chip_market_live: 'Agmarknet · रिपोर्ट',
    dash_market_live_tpl: '{crop}: {market} में मॉडल भाव {price}/क्विंटल ({date})।',
    results_rules_note: 'उपयुक्तता-प्रथम नियम: 55% से कम उपयुक्त फसलें ऊँचे भाव होने पर भी बाहर रखी जाती हैं। कीमत जोखिम के लिए कटाई माह के कम से कम 3 साल का डेटा चाहिए (CV < 10% कम, 10–20% मध्यम, > 20% अधिक)।',
    scoring_how_title: 'यह सिफारिश कैसे निकाली जाती है?',
    scoring_how_desc: 'प्रत्येक फसल को 100 अंकों पर परखा जाता है: मिट्टी मेल (30 अंक), मौसम मेल (30 अंक), वार्षिक बारिश (25 अंक), और पानी की उपलब्धता (15 अंक)। 55% से कम अंक वाली फसलें हटा दी जाती हैं ताकि ऊँचे भाव के कारण गलत फसल न चुनी जाए।',
    market_unavailable_notice: 'सत्यापित लाइव APMC मंडी भाव अभी उपलब्ध नहीं हैं। सरकारी MSP दरें दिखाई जा रही हैं।',
    market_cached_notice: '{date} को सहेजे गए मंडी भाव दिखाए जा रहे हैं। बाज़ार भाव अब बदल सकते हैं।',
    mandi_section_title: 'मंडी भाव और सरकारी MSP',
    label_modal_price: 'मॉडल भाव:',
    label_price_range: 'न्यूनतम – अधिकतम:',
    label_mandi_market: 'मंडी:',
    label_variety: 'किस्म:',
    variety_unspecified: 'दर्ज नहीं',
    label_report_date: 'रिपोर्ट तारीख:',
    label_verified_msp: 'सरकारी MSP / FRP:',
    msp_none_crop: 'कोई सरकारी MSP नहीं (जल्दी खराब होने वाली फसल)',
    mandi_board_eyebrow: 'एपीएमसी मंडी बोर्ड',
    mandi_board_heading: 'दैनिक एपीएमसी मंडी भाव और बाज़ार तुलना',
    mandi_board_desc: 'राज्य, जिला, फसल और एपीएमसी मंडी चुनें और ₹/क्विंटल में भाव देखें।',
    mandi_label_crop: 'फसल / जिंस खोजें',
    mandi_crop_placeholder: 'जैसे: रागी, धान, मक्का, टमाटर',
    mandi_label_state: 'राज्य',
    mandi_all_states: 'सभी राज्य',
    mandi_label_district: 'जिला',
    mandi_label_market: 'एपीएमसी मंडी',
    mandi_all_districts: 'सभी जिले',
    mandi_all_markets: 'सभी मंडियां',
    mandi_btn_search: 'भाव देखें',
    mandi_btn_compare: 'नजदीकी मंडियों की तुलना करें',
    mandi_btn_retry: 'फिर से कोशिश करें',
    mandi_msp_badge: 'सरकारी MSP / FRP (मंडी भाव नहीं)',
    mandi_msp_explain: 'MSP पात्र फसलों के लिए सरकार द्वारा घोषित न्यूनतम समर्थन मूल्य है; APMC मॉडल भाव मंडी में दर्ज बाज़ार मूल्य है और इन्हें एक-दूसरे के विकल्प के रूप में नहीं लेना चाहिए।',
    mandi_col_commodity: 'फसल',
    mandi_col_market: 'एपीएमसी मंडी',
    mandi_col_district: 'जिला',
    mandi_col_variety: 'किस्म',
    mandi_col_date: 'रिपोर्ट तारीख',
    mandi_col_min: 'न्यूनतम (₹/क्विं)',
    mandi_col_max: 'अधिकतम (₹/क्विं)',
    mandi_col_modal: 'मॉडल (₹/क्विं)',
    mandi_col_source: 'डेटा स्रोत',
    mandi_loading_banner: '{crop} के लिए आधिकारिक Agmarknet और सहेजे गए मंडी भाव जांचे जा रहे हैं...',
    mandi_delayed_banner: 'आज के मंडी भाव अभी दर्ज नहीं हुए हैं। {date} का नवीनतम उपलब्ध डेटा दिखाया जा रहा है (देरी से डेटा)।',
    mandi_no_records_banner: '{loc} में {crop} के लिए कोई मंडी रिकॉर्ड नहीं मिला। "नजदीकी मंडियों की तुलना करें" आज़माएं।',
    mandi_unavailable_banner: 'सत्यापित मंडी भाव अभी उपलब्ध नहीं हैं। कृपया थोड़ी देर बाद फिर से कोशिश करें।',
    mandi_compare_highest: 'अधिकतम मॉडल भाव',
    mandi_compare_lowest: 'न्यूनतम मॉडल भाव',
    mandi_compare_spread: 'मंडी भाव अंतर',
    mandi_apmc_count_tpl: '{count} मंडियाँ',
    mandi_avg_label: 'औसत',
    unit_per_qtl: '/क्विंटल',
    mandi_trend_heading: 'पिछला भाव रुझान',
    mandi_hist_from_label: 'शुरुआती तारीख',
    mandi_hist_to_label: 'अंतिम तारीख',
    mandi_hist_apply_btn: 'रुझान अपडेट करें',
    mandi_hist_reset_btn: 'तारीख रीसेट करें',
    mandi_trend_note_ok: 'मासिक मॉडल भाव रुझान ({start} → {end}, {count} महीने)।',
    mandi_trend_note_insufficient: 'भाव रुझान चार्ट के लिए कम से कम 3 महीने का पिछला मंडी डेटा चाहिए। {reason}',
    admin_upload_open_btn: 'आधिकारिक CSV अपलोड',
    admin_dialog_title: 'आधिकारिक APMC CSV अपलोड',
    admin_dialog_desc: 'बाहरी पोर्टल न चलने पर भी किसानों को सही भाव दिखाने के लिए आधिकारिक AGMARKNET, data.gov.in या e-NAM की CSV फ़ाइल अपलोड करें।',
    admin_setup_intro: 'आधिकारिक CSV अपलोड चालू करने के लिए इस सर्वर हेतु कम से कम 6 अक्षरों का एडमिन पासकोड सेट करें।',
    admin_passcode_label: 'एडमिन पासकोड',
    admin_setup_btn: 'पासकोड सहेजें और खोलें',
    admin_login_btn: 'साइन इन करें',
    admin_source_label: 'आधिकारिक डेटा स्रोत',
    admin_file_label: 'CSV फ़ाइल चुनें (₹/क्विंटल रिकॉर्ड)',
    admin_upload_submit: 'अपलोड करें और प्रकाशित करें',
    admin_clear_btn: 'सहेजा डेटा मिटाएं',
    admin_clear_confirm_btn: 'सभी रिकॉर्ड मिटाने की पुष्टि करें',
    admin_logout_btn: 'एडमिन लॉक करें',
    admin_records_count_tpl: '{count} आधिकारिक रिकॉर्ड सहेजे गए हैं (ताज़ा रिपोर्ट: {date})।',
    admin_no_records: 'अभी कोई आधिकारिक CSV रिकॉर्ड अपलोड नहीं किया गया है।',
    admin_upload_success_tpl: '{accepted} रिकॉर्ड प्रकाशित किए गए (ताज़ा रिपोर्ट: {date})। मंडी बोर्ड अपडेट हो गया।',
    admin_upload_error: 'CSV अपलोड नहीं हो सका। फ़ाइल का फॉर्मेट और पासकोड जांचें।',
    admin_cleared_msg: 'अपलोड किए गए सभी आधिकारिक मंडी रिकॉर्ड हटा दिए गए हैं।',
    admin_auth_required: 'आधिकारिक CSV डेटा अपलोड करने या हटाने के लिए एडमिन पासकोड से साइन इन करें।',
    label_harvest_month: 'अनुमानित कटाई:',
    harvest_history_title: 'पुराना भाव रुझान और कटाई अनुमान',
    label_hist_avg: 'पुराना औसत:',
    label_yoy_change: 'सालाना बदलाव:',
    label_recent_trend: 'हालिया रुझान:',
    label_coverage: 'डेटा अवधि:',
    label_harvest_estimate: 'कटाई भाव अनुमान (गारंटी नहीं):',
    estimate_range_tpl: 'न्यूनतम {low} · संभावित {expected} · अधिकतम {high} /क्विंटल',
    estimate_method_yoy: 'विधि: कटाई माह के औसत में सालाना रुझान समायोजन ({period})',
    estimate_method_recent: 'विधि: कटाई माह के औसत में हालिया रुझान समायोजन ({period})',
    estimate_method_mean: 'विधि: कई वर्षों के कटाई माह का औसत ({period})',
    estimate_insufficient: 'कटाई भाव का विश्वसनीय अनुमान लगाने के लिए पर्याप्त मासिक भाव इतिहास नहीं है।',
    risk_label: 'कीमत जोखिम:',
    risk_low: 'कम जोखिम (CV {cv}%)',
    risk_medium: 'मध्यम जोखिम (CV {cv}%)',
    risk_high: 'अधिक जोखिम (CV {cv}%)',
    risk_insufficient: 'पर्याप्त डेटा नहीं (3+ साल चाहिए)',
    risk_explain_tpl: 'कटाई माह के {years} वर्षों के भाव उतार-चढ़ाव पर आधारित।',
    backtest_result_tpl: 'पिछली जांच: पुराने वर्षों में यह अनुमान लगभग {err}% अलग था ({years} साल जांचे गए)।',
    backtest_insufficient: 'पिछली जांच: अभी 4+ वर्षों का पूरा इतिहास उपलब्ध नहीं है।',
    profit_section_title: 'अनुमानित लाभ कैलकुलेटर',
    badge_unverified_assumption: 'असत्यापित अनुमान, इसे बदलें',
    badge_farmer_edited: 'किसान द्वारा दर्ज अनुमान',
    label_yield_input: 'उपज (क्विंटल/एकड़)',
    label_cost_input: 'लागत (₹/एकड़)',
    label_custom_price_input: 'आपकी बिक्री कीमत (₹/क्विंटल, वैकल्पिक)',
    label_revenue_acre: 'अनुमानित आय / एकड़',
    label_profit_acre: 'अनुमानित लाभ / एकड़',
    label_total_profit: 'कुल अनुमानित लाभ ({acres} एकड़)',
    profit_incomplete: 'लाभ गणना के लिए उपज, लागत और कीमत दर्ज करें।',
    profit_disclaimer: 'मौसम, गुणवत्ता, मजदूरी, ढुलाई और मंडी स्थिति के अनुसार वास्तविक लाभ बदल सकता है।',
    shc_summary_tpl: 'मृदा कार्ड दर्ज: pH {ph}, OC {oc}%, N {n}, P {p}, K {k}। खाद मात्रा के लिए स्थानीय कृषि केंद्र से पुष्टि करें।',
    shc_ph_low: 'अम्लीय मिट्टी (pH < 5.5) — चूना उपयोग की जांच करें।',
    shc_ph_high: 'क्षारीय मिट्टी (pH > 8.2) — जिप्सम / जैविक खाद की जांच करें।',
    excluded_note_tpl: 'उपयुक्तता नियम के कारण 55% से कम अंक वाली {count} फसलें हटा दी गईं: {crops}।',
    speech_market_tpl: '{crop}। {score} प्रतिशत उपयुक्तता। अनुमानित कटाई {harvest}। मंडी भाव: {modal}। जोखिम: {risk}। {profit}',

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
      kharif: 'खरीफ: जून – अक्टूबर • बारिश का मौसम',
      rabi: 'रबी: नवंबर – मार्च • ठंडा व साफ़ फसल मौसम',
      zaid: 'जायद: मार्च – जून • सिंचित गर्मी की फसलें'
    },
    water_levels: {
      1: 'कम',
      2: 'मध्यम',
      3: 'अधिक'
    },

    results_heading: 'शीर्ष 3 उपयुक्त फसलें',
    results_summary_default: 'मिट्टी, मौसम, बारिश और पानी के आधार पर। सुनने के लिए "सुनें" दबाएं।',
    results_summary_tpl: '{soil}, {season}, {rainfall} {unit} वर्षा और {water} पानी के लिए शीर्ष 3 फसलें ({acres} एकड़, {district})।',
    rank_best: '★ #1 सर्वश्रेष्ठ फसल सिफारिश',
    rank_other: '#{rank} उपयुक्त फसल',
    label_suitability: 'उपयुक्तता',
    match_suffix: '{score}% उपयुक्त',
    label_duration: 'फसल अवधि:',
    result_water_label: 'पानी की जरूरत:',
    result_reasons_heading: 'यह आपके खेत के लिए क्यों उपयुक्त है',
    result_considerations_label: 'ध्यान रखने योग्य मुख्य बातें:',
    result_quick_intel_toggle: 'मंडी भाव, कटाई रुझान व लाभ अनुमान',
    result_reason_soil_fit: 'आपकी {soil} से सीधे मेल खाती है।',
    result_reason_soil_alt: '{soils} के लिए अधिक उपयुक्त (खेत की निकासी व जैविक खाद पर ध्यान दें)।',
    result_reason_season_fit: '{season} के मौसम के लिए बहुत अनुकूल है।',
    result_reason_season_alt: 'आमतौर पर {seasons} में उगाई जाती है।',
    result_reason_rain_fit: 'आपकी {rainfall} {unit} बारिश इसकी आदर्श सीमा ({min}–{max} {unit}) में है।',
    result_reason_rain_low: '{min}–{max} {unit} वर्षा चाहिए ({rainfall} {unit} बारिश में अतिरिक्त सिंचाई दें)।',
    result_reason_rain_high: '{min}–{max} {unit} वर्षा उपयुक्त ({max} {unit} से अधिक बारिश में जल निकासी रखें)।',
    result_reason_water_fit: 'आपकी {water} पानी उपलब्धता से मेल खाती है।',
    result_reason_water_alt: '{cropWater} पानी की जरूरत है (आपका स्रोत: {water})।',
    label_tip: 'मुख्य खेती सलाह:',
    result_next_step_label: 'अगला कदम:',
    btn_listen: 'सुनें',
    btn_listening: 'बोल रहा है...',
    btn_view_crop_guide: 'फसल गाइड देखें',
    breakdown_tpl: 'विवरण: मिट्टी {soil}/30 · मौसम {season}/30 · वर्षा {rain}/25 · पानी {water}/15',
    suitability_vs_yield_note: 'उपयुक्तता स्कोर केवल ज़मीन और मौसम का मेल दिखाता है — उपज या मुनाफे की गारंटी नहीं।',
    rank_why_higher_profit: '{other} से #1 क्यों: +{diff} अधिक अनुमानित कुल लाभ (55% उपयुक्तता के बाद)।',
    rank_why_profit_complete: '{other} से #1 क्यों: पूरा भाव और लाभ अनुमान उपलब्ध है।',
    rank_why_higher_suitability: '{other} से #1 क्यों: +{diff}% अधिक मिट्टी, मौसम व पानी उपयुक्तता।',
    rank_why_closer_rain: '{other} से #1 क्यों: आदर्श वर्षा सीमा के {diff} मि.मी. अधिक करीब।',
    rank_why_closer_water: '{other} से #1 क्यों: आपके पानी की उपलब्धता से बेहतर मेल।',
    rank_below_higher_profit: '{other} से नीचे क्यों: {other} में +{diff} अधिक अनुमानित लाभ था।',
    rank_below_profit_complete: '{other} से नीचे क्यों: {other} का लाभ आकलन पूरा उपलब्ध था।',
    rank_below_higher_suitability: '{other} से नीचे क्यों: {other} का उपयुक्तता स्कोर +{diff}% अधिक था।',
    rank_below_closer_rain: '{other} से नीचे क्यों: {other} आदर्श वर्षा के {diff} मि.मी. अधिक करीब थी।',
    rank_below_closer_water: '{other} से नीचे क्यों: {other} पानी के स्रोत से अधिक मेल खाती थी।',
    risk_heading: 'संभावित जोखिम और जांच',
    risk_none_major: 'मौजूदा जानकारी के अनुसार मिट्टी, वर्षा या 7 दिन के मौसम का कोई बड़ा जोखिम नहीं मिला।',
    risk_codes: {
      soil_mismatch: 'आपकी मिट्टी इसकी प्रमुख पसंद नहीं है — उपज थोड़ी कम हो सकती है।',
      rainfall_gap: 'आपकी वार्षिक वर्षा इसकी आदर्श सीमा से {mm} मि.मी. अलग है।',
      high_water_demand: 'अधिक पानी वाली फसल आपके मौजूदा पानी स्रोत से पूरी तरह मेल नहीं खाती।',
      rainfed_water_risk: 'केवल बारिश आधारित सिंचाई में सूखे समय पानी की कमी का जोखिम रहता है।',
      soil_ph_caution: 'दर्ज मिट्टी pH इसकी उपयुक्त सीमा ({range}) से बाहर है — कृषि केंद्र से पूछें।',
      heavy_rain_waterlogging: 'अगले 7 दिन भारी बारिश (≥ 64.5 मि.मी./दिन) से जलभराव का खतरा — निकासी रखें।',
      heat_stress: 'तेज़ गर्मी (≥ 40°C) से नए पौधों को नुकसान हो सकता है।',
      dry_spell_rainfed: 'अगले 7 दिन बहुत कम बारिश (< 5 मि.मी.) — वर्षा आधारित बुवाई में सावधानी रखें।',
      market_price_volatility: 'कटाई माह के पिछले भाव में उतार-चढ़ाव {level} है (CV {cv}%)।'
    },
    confidence_label: 'डेटा विश्वसनीयता',
    confidence_levels: {
      basic: 'बुनियादी (केवल उपयुक्तता नियम)',
      moderate: 'मध्यम (आंशिक मौसम/मिट्टी/मंडी डेटा)',
      high: 'उच्च (मिट्टी + मौसम + मंडी डेटा)'
    },
    missing_info_label: 'अधूरी / असत्यापित जानकारी:',
    missing_items: {
      weather_forecast: '7 दिन का मौसम',
      soil_health_card: 'मृदा स्वास्थ्य कार्ड',
      apmc_daily_price: 'आज का मंडी भाव',
      historical_price_trend: '3+ साल का पुराना भाव',
      local_yield_cost: 'स्थानीय उपज और लागत'
    },
    detail_subtitle_tpl: '{duration} · पानी की जरूरत: {water} · आदर्श बारिश: {rain}',
    detail_overview_heading: 'फसल विवरण और जरूरतें',
    detail_soils_label: 'उपयुक्त मिट्टी:',
    detail_seasons_label: 'सही मौसम:',
    detail_rainfall_label: 'आदर्श वार्षिक वर्षा:',
    detail_water_label: 'पानी की जरूरत:',
    detail_suitability_heading: 'आपके खेत की उपयुक्तता',
    detail_calendar_heading: 'फसल चरण कैलेंडर (शुरुआती गाइड)',
    detail_calendar_disclaimer: 'यह शुरुआती उदाहरण कैलेंडर है — किस्म और मौसम के अनुसार दिन बदलते हैं। स्थानीय KVK से जांचें।',
    detail_stage_day_tpl: 'दिन {start} से {end}',
    detail_irrigation_heading: 'सिंचाई मार्गदर्शन',
    detail_irrigation_drip_yes: 'ड्रिप / स्प्रिंकलर के अनुकूल',
    detail_irrigation_drip_no: 'आमतौर पर सतही / क्यारी सिंचाई (ड्रिप सामान्य नहीं)',
    detail_irrigation_generic: '{water} पानी की मांग और मिट्टी की नमी देखकर सिंचाई करें; कृषि केंद्र से पुष्टि करें।',
    detail_irrigation_practices_label: 'पानी बचाने के तरीके:',
    detail_irrigation_stages: {
      germination: 'अंकुरण चरण',
      vegetative: 'बढ़वार चरण',
      flowering: 'फूल व दाना भराव',
      maturity: 'पकने / कटाई से पहले'
    },
    detail_soil_compat_heading: 'मिट्टी स्वास्थ्य व pH अनुकूलता',
    detail_ph_preferred: 'उपयुक्त मिट्टी pH:',
    detail_ph_your_val: 'आपकी मिट्टी का pH:',
    detail_ph_status: {
      unknown: 'pH अनुकूलता देखने के लिए ऊपर मृदा स्वास्थ्य कार्ड में pH दर्ज करें।',
      favorable: 'आपकी मिट्टी का pH इस फसल के लिए ठीक है।',
      caution: 'सीमा पर pH — जैविक खाद मिलाएं और फसल की निगरानी करें।',
      mismatch: 'आदर्श pH से बाहर — बुवाई से पहले कृषि केंद्र से चूना/जिप्सम सलाह लें।'
    },
    detail_n_fixer_note: 'दलहनी लाभ: यह फसल मिट्टी में नाइट्रोजन बढ़ाती है जिससे अगली फसल को फायदा होता है।',
    detail_market_heading: 'सरकारी MSP और ताज़ा मंडी भाव',
    detail_risks_missing_heading: 'जोखिम और अधूरी स्थानीय जानकारी',
    detail_speech_tpl: '{crop}। अवधि: {duration}। पानी की जरूरत: {water}। सलाह: {tip}। उपयुक्त pH: {phRange}। सरकारी MSP: {msp}।',
    speech_template: '{crop}। {score} प्रतिशत मेल। {reason} फसल अवधि: {duration}। किसान सलाह: {tip}',

    reason_soil_exact: '{soil} में अच्छी तरह उगती है',
    reason_soil_other: '{soils} के लिए अधिक उपयुक्त है',
    reason_season_exact: '{season} के मौसम के अनुकूल है',
    reason_season_other: 'आमतौर पर {seasons} में उगाई जाती है',
    reason_rain_ideal: '{rainfall} {unit} बारिश इसकी आदर्श सीमा ({min}–{max} {unit}) में है',
    reason_rain_low: '{min}–{max} {unit} वर्षा चाहिए ({rainfall} {unit} से अधिक)',
    reason_rain_high: '{min}–{max} {unit} वर्षा चाहिए ({rainfall} {unit} से कम)',
    reason_water_exact: '{water} पानी की उपलब्धता से मेल खाती है',
    reason_or: ' या ',
    reason_slash: ' / ',
    reason_comma: ', ',
    reason_period: '।',

    crops_heading: 'शामिल की गई फसलें',
    crops_desc: 'पूरी उपयुक्तता, फसल चरण, सिंचाई और MSP जानकारी देखने के लिए किसी भी फसल पर टैप करें।',

    stage2_eyebrow: '2. खेती के दौरान',
    stage2_heading: 'फसल बढ़वार, सिंचाई और पत्तियों की देखभाल',
    stage2_intro: 'फसल के दिन, सिंचाई योजना और पत्तियों के लक्षण देखें।',
    stage2_label_crop: 'लगी हुई फसल',
    stage2_hint_crop: 'आपकी सबसे उपयुक्त फसल चुनी गई है, या अपनी बोई गई फसल चुनें।',
    stage2_label_sowing_date: 'बुवाई की तारीख',
    stage2_hint_sowing_date: 'ऊपर चरण 1 की बुवाई तारीख से स्वतः जुड़ा है।',
    stage2_day_status_label: 'फसल समयरेखा',
    stage2_top_match_suffix: '#1 पसंद',
    stage2_day_before_tpl: 'बुवाई में {days} दिन शेष',
    stage2_day_elapsed_tpl: 'बुवाई के {days} दिन बाद',
    stage2_phase_current_tpl: 'वर्तमान चरण: {stage}',
    stage2_phase_pre_sowing: 'बुवाई से पहले खेत तैयारी का समय',
    stage2_phase_harvest_ready: 'फसल अवधि पूरी — कटाई से पहले दाने/फल पकने की जांच करें',
    stage2_phase_between_tpl: 'अगला चरण: {stage} (दिन {day} से)',
    stage2_cal_heading: 'फसल बढ़वार कैलेंडर',
    stage2_cal_disclaimer: 'यह शुरुआती उदाहरण कैलेंडर है — किस्म और बारिश के अनुसार दिन बदलते हैं। स्थानीय KVK से जांचें।',
    stage2_cal_tag_crop: 'शुरुआती गाइड · {crop}',
    stage2_cal_tag_generic: 'शुरुआती गाइड · सामान्य समयरेखा',
    stage2_cal_progress_tpl: 'फसल अवधि: {pct}% पूरी',
    stage2_sowing_period_label: 'बुवाई:',
    stage2_harvest_period_label: 'कटाई समय:',
    stage2_cal_activities_label: 'मुख्य काम:',
    stage2_cal_precautions_label: 'सावधानी:',
    calendar_stage_guides: {
      default: {
        land_preparation: { title: 'खेत तैयारी और मेड़बंदी', work: 'गहरी जुताई करें, गोबर की खाद मिलाएँ, खेत समतल करें और मेड़ साफ रखें।', caution: 'गीली और भारी चिकनी मिट्टी में जुताई न करें।' },
        sowing: { title: 'बीज चुनाव और बुवाई', work: 'प्रमाणित बीज चुनें, सलाह होने पर बीजोपचार करें और सही दूरी पर बोएँ।', caution: 'पपड़ी जमने वाली मिट्टी में 3–5 सेमी से अधिक गहराई में न बोएँ।' },
        growth_monitoring: { title: 'निराई-गुड़ाई और बढ़वार जांच', work: '20–30 दिन में निराई-गुड़ाई करें और पौधों की संख्या जांचें।', caution: 'बादल और बारिश के मौसम में अतिरिक्त यूरिया डालने से बचें।' },
        flowering: { title: 'फूल अवस्था और नमी देखभाल', work: 'फूल और दाने बनते समय जलभराव के बिना जड़ क्षेत्र में नमी बनाए रखें।', caution: 'दोपहर की तेज़ धूप में छिड़काव न करें; सप्ताह में एक बार पत्तियों के नीचे देखें।' },
        harvest: { title: 'पकाई जांच और कटाई', work: 'खेत के कई हिस्सों में दाना कड़ा होने पर सूखे मौसम में काटें और धूप में सुखाएँ।', caution: 'गर्म या गीली उपज को हवाबंद बोरियों में कभी न भरें।' }
      },
      rice: {
        land_preparation: { title: 'नर्सरी और लेव (पडलिंग) तैयारी', work: 'उठी हुई नर्सरी मड़ियाँ बनाएँ और मुख्य खेत में समतल लेव करें।', caution: 'मेड़ों की जांच करें ताकि पानी बाहर न रिसे।' },
        sowing: { title: 'रोपाई / बुवाई', work: '21–25 दिन की पौध की 2–3 सेमी गहराई पर उथली रोपाई करें।', caution: 'गहरी रोपाई से कल्ले निकलने में देरी होती है।' },
        growth_monitoring: { title: 'कल्ले निकलना और खरपतवार नियंत्रण', work: '2–5 सेमी पानी रखें और 20 व 40 दिन पर निराई करें।', caution: 'घने पौधों में पत्ती लपेटक और तना छेदक कीट पर नजर रखें।' },
        flowering: { title: 'बाली निकलना और दूधिया अवस्था', work: 'बाली निकलने से दूधिया अवस्था तक लगातार हल्की नमी बनाए रखें।', caution: 'फूल के समय खेत सूखने से दाने खाली रह जाते हैं।' },
        harvest: { title: 'पानी निकालें और कटाई करें', work: 'कटाई से 7–10 दिन पहले पानी निकालें; 80–85% दाने सुनहरे होने पर काटें।', caution: 'भंडारण से पहले धान को 14% नमी से नीचे सुखाएँ।' }
      },
      ragi: {
        land_preparation: { title: 'भुरभुरी जुताई', work: 'दो बार जुताई करें और नमी रोकने के लिए प्रति एकड़ 4–5 टन गोबर की खाद मिलाएँ।', caution: 'समान अंकुरण के लिए बड़े ढेले तोड़ दें।' },
        sowing: { title: 'सीधी बुवाई या रोपाई', work: '22–30 सेमी की कतारों में बुवाई करें या 3 सप्ताह की पौध रोपें।', caution: 'पौधों को बहुत घना न रखें; समय पर विरलीकरण करें।' },
        growth_monitoring: { title: 'अंतर-खेती और विरलीकरण', work: '20–25 दिन में कतारों के बीच कुदाली/कोल्पा चलाकर खरपतवार हटाएँ।', caution: 'बारिश का पानी रोकने के लिए छोटी नालियाँ बनाएँ।' },
        flowering: { title: 'बाली निकलना और दाना भराव', work: 'फूल अवस्था में 15 दिन से अधिक सूखा पड़े तो एक हल्की सिंचाई दें।', caution: 'नमी वाली फुहार के बाद नेक ब्लास्ट रोग की जांच करें।' },
        harvest: { title: 'पकी बालियाँ काटें और सुखाएँ', work: 'सूखे मौसम में भूरी पकी बालियाँ काटें और धूप में अच्छी तरह सुखाएँ।', caution: 'मड़ाई के बाद दाने को साफ तिरपाल पर सुखाएँ।' }
      },
      wheat: {
        land_preparation: { title: 'समतलीकरण और पलेवा नमी', work: 'खेत समतल करें और अच्छी बची हुई नमी या हल्के पलेवा के बाद बुवाई करें।', caution: 'बहुत सूखे और ढेलेदार खेत में बुवाई न करें।' },
        sowing: { title: 'कतार में बुवाई', work: '20–22 सेमी दूरी की कतारों में 4–5 सेमी गहराई पर बीज डालें।', caution: 'पछेती गर्मी से बचने के लिए नवंबर में समय पर बुवाई करें।' },
        growth_monitoring: { title: 'CRI अवस्था और निराई', work: 'बुवाई के करीब 21 दिन पर (मुख्य जड़ निकलने पर) पहली सिंचाई और निराई करें।', caution: '21 दिन वाली पहली सिंचाई कभी न छोड़ें।' },
        flowering: { title: 'बाली आना और दाना भरना', work: 'गभोट और दूधिया अवस्था में मिट्टी में समान नमी रखें।', caution: 'तेज़ हवा चलते समय फसल गिरने से बचाने के लिए सिंचाई टालें।' },
        harvest: { title: 'सुनहरी फसल की कटाई', work: 'डंठल सुनहरे होने और नाखून से दबाने पर दाना सख्त लगने पर काटें।', caution: 'बेमौसम बारिश से अनाज को ढककर बचाएँ।' }
      },
      maize: {
        land_preparation: { title: 'मेड़ और नाली तैयारी', work: 'बुवाई से पहले 60 सेमी दूरी की मेड़ें और जल निकासी नालियाँ बनाएँ।', caution: 'पानी भरने से छोटे मक्के की बढ़वार जल्दी रुक जाती है।' },
        sowing: { title: 'मेड़ के किनारे बुवाई', work: 'मेड़ों के किनारे 20–25 सेमी दूरी पर बीज लगाएँ।', caution: 'उगते हुए बीजों के पास पानी खड़ा न होने दें।' },
        growth_monitoring: { title: 'मिट्टी चढ़ाना और निराई', work: '20 दिन पर निराई करें और 30 दिन के आसपास जड़ों पर मिट्टी चढ़ाएँ।', caution: 'सुबह के समय गोभ की पत्तियों में फॉल आर्मीवर्म कीट की जांच करें।' },
        flowering: { title: 'नर मंजरी और भुट्टा भराव', work: 'मंजरी निकलने से भुट्टा भरने तक जड़ क्षेत्र में नमी रखें।', caution: 'रेशे निकलते समय सूखे से भुट्टों में दाने कम भरते हैं।' },
        harvest: { title: 'भुट्टा सुखाना और कटाई', work: 'भुट्टे का बाहरी छिलका हल्का भूरा होने और दाने की जड़ में काला धब्बा बनने पर तोड़ें।', caution: 'भुट्टों या दानों को धूप में अच्छी तरह सुखाएँ।' }
      }
    },
    irrigation_crops: {
      rice: {
        stages: {
          germination: 'नर्सरी और खेत में गहरा पानी भरे बिना हल्की नमी रखें।',
          vegetative: 'कल्ले निकलते समय खेत में 2–5 सेमी उथला पानी बनाए रखें।',
          flowering: 'बाली निकलने और दाना भरने का समय सबसे अहम है; मिट्टी में दरार न पड़ने दें।',
          maturity: 'कटाई से 10–12 दिन पहले पानी निकालकर सिंचाई बंद कर दें।'
        },
        practices: ['वैकल्पिक तर-बतर सिंचाई (AWD)', 'समतल खेत और मजबूत मेड़ें']
      },
      wheat: {
        stages: {
          germination: 'समान अंकुरण के लिए पलेवा नमी या हल्की सिंचाई दें।',
          vegetative: 'बुवाई के 20–25 दिन बाद मुख्य जड़ (CRI) अवस्था पर पहली जरूरी सिंचाई करें।',
          flowering: 'गभोट, फूल और दूधिया अवस्था में लगातार नमी बनाए रखें।',
          maturity: 'कटाई से करीब 2 सप्ताह पहले दाना सख्त होने पर पानी देना बंद करें।'
        },
        practices: ['क्यारी या स्प्रिंकलर सिंचाई', 'दाना भरते समय तेज़ हवा में सिंचाई से बचें']
      },
      maize: {
        stages: {
          germination: 'बीज सड़ने से बचाने के लिए पानी जमा किए बिना मेड़ों में नमी रखें।',
          vegetative: 'घुटने तक की ऊँचाई पर 10 दिन से ज्यादा सूखा हो तो सिंचाई करें।',
          flowering: 'नर मंजरी और रेशे निकलते समय नमी की कमी बिल्कुल न होने दें।',
          maturity: 'भुट्टे का छिलका पीला पड़ने लगे तो सिंचाई बंद कर दें।'
        },
        practices: ['मेड़-नाली में एक छोड़कर एक नाली सिंचाई', 'मानसून का अतिरिक्त पानी तुरंत निकालें']
      },
      cotton: {
        stages: {
          germination: 'समान पौध के लिए बुवाई समय हल्की नमी रखें।',
          vegetative: 'जड़ें गहरी जाने के लिए शुरुआत में अधिक सिंचाई से बचें।',
          flowering: 'कलियाँ और टिंडे बनते समय सूखा पड़े तो जरूरी सिंचाई दें।',
          maturity: 'टिंडे खिलने लगें तो साफ चुनाई के लिए पानी बंद कर दें।'
        },
        practices: ['मेड़ों पर ड्रिप सिंचाई', 'नमी बचाने के लिए कतारों के बीच पलवार (मल्च)']
      },
      sugarcane: {
        stages: {
          germination: 'अच्छी फूट के लिए बार-बार हल्की सिंचाई करें।',
          vegetative: 'कल्ले निकलने और तेज़ बढ़वार के समय नियमित नमी रखें।',
          flowering: 'जलभराव के बिना जड़ क्षेत्र में नमी बनाए रखें।',
          maturity: 'मिठास बढ़ाने के लिए कटाई से 3–4 सप्ताह पहले सिंचाई कम कर दें।'
        },
        practices: ['ड्रिप सिंचाई प्रणाली', 'एक छोड़कर एक नाली में सूखी पत्ती (ट्राश) मल्चिंग']
      },
      groundnut: {
        stages: {
          germination: 'बुवाई के समय हल्की नमी; अंकुरण से पहले पपड़ी न बनने दें।',
          vegetative: 'ऊपरी मिट्टी ज्यादा सूखने पर ही मध्यम सिंचाई करें।',
          flowering: 'फूल आने और सूइयाँ मिट्टी में उतरते समय मिट्टी को भुरभुरा और नम रखें।',
          maturity: 'खुदाई से पहले हल्की नमी रहने से फलियाँ बिना टूटे निकलती हैं।'
        },
        practices: ['हल्की मिट्टी में स्प्रिंकलर या ड्रिप सिंचाई', 'चौड़ी मेड़ और नाली नमी संरक्षण']
      },
      ragi: {
        stages: {
          germination: 'मिट्टी सूखी हो तो बुवाई या रोपाई के बाद हल्की सिंचाई दें।',
          vegetative: 'आमतौर पर वर्षा आधारित; केवल लंबे सूखे दौर में पानी दें।',
          flowering: 'बाली निकलते समय सूखा हो तो एक रक्षक सिंचाई से दाने अच्छे भरते हैं।',
          maturity: 'दाने सख्त होने के बाद पानी देना बंद करें।'
        },
        practices: ['नमी संरक्षण नालियाँ', 'कतारों के बीच जैविक पलवार']
      },
      chickpea: {
        stages: {
          germination: 'बची हुई नमी में बोएँ या बुवाई से पहले हल्का पलेवा दें।',
          vegetative: 'सर्दी की बारिश न हो तो शाखाएँ निकलते समय एक हल्की सिंचाई करें।',
          flowering: 'सूखे की स्थिति में फूल आने से पहले या फली बनते समय एक हल्की सिंचाई दें।',
          maturity: 'अधिक सिंचाई न करें; ज्यादा पानी से पौधा बढ़ता है और उकठा रोग आ सकता है।'
        },
        practices: ['बाढ़ सिंचाई की जगह स्प्रिंकलर सिंचाई', 'भारी काली मिट्टी में मेड़ पर बुवाई']
      },
      soybean: {
        stages: {
          germination: 'बुवाई पर पर्याप्त नमी और अच्छी सतही जल निकासी रखें।',
          vegetative: 'मानसून में प्रायः वर्षा आधारित; केवल लंबे सूखे अंतराल में पानी दें।',
          flowering: 'मोटे दानों के लिए फूल और फली भराव अवस्था में नमी जरूरी है।',
          maturity: 'फलियाँ पीली-भूरी होने पर सिंचाई बंद करें।'
        },
        practices: ['चौड़ी मेड़-नाली जल निकासी एवं संरक्षण', 'कतारों के बीच पुआल मल्च']
      },
      watermelon: {
        stages: {
          germination: 'बीज के गड्ढों के पास हल्की नमी रखें।',
          vegetative: 'बेल फैलने पर मध्यम ड्रिप सिंचाई दें।',
          flowering: 'फूल आने और फल बढ़ने के दौरान लगातार नमी बनाए रखें।',
          maturity: 'फल में मिठास बढ़ाने के लिए कटाई के पास पानी धीरे-धीरे कम करें।'
        },
        practices: ['प्लास्टिक या पुआल मल्च के साथ ड्रिप सिंचाई', 'सुबह के समय सिंचाई']
      }
    },
    stage2_stage_statuses: {
      done: 'पूर्ण',
      current: 'अभी',
      upcoming: 'आगामी'
    },
    stage2_irrig_heading: 'मौसम आधारित सिंचाई सलाह',
    stage2_irrig_decision_label: 'अगले 7 दिनों की सिंचाई योजना',
    stage2_irrig_badge_hold: 'सिंचाई रोकें / कम करें',
    stage2_irrig_badge_dry: 'नमी जांचकर सिंचाई करें',
    stage2_irrig_badge_monitor: 'हल्की जांच करें',
    stage2_irrig_msg_hold: 'अगले 7 दिनों में {rain} मि.मी. बारिश की संभावना है ({threshold} मि.मी. सीमा से अधिक)। सिंचाई रोकें और जल निकासी साफ रखें।',
    stage2_irrig_msg_dry: 'अगले 7 दिनों में केवल {rain} मि.मी. बारिश अनुमानित है। जड़ क्षेत्र में नमी देखें और सूखा हो तो हल्की सिंचाई दें।',
    stage2_irrig_msg_normal: 'अगले 7 दिनों में हल्की ({rain} मि.मी.) बारिश संभावित है। पानी देने से पहले हाथ से ऊपरी मिट्टी की नमी जांचें।',
    stage2_irrig_msg_unavailable: 'अभी ताज़ा मौसम पूर्वानुमान उपलब्ध नहीं है। पानी देने से पहले 5–8 सेमी गहराई पर मिट्टी की नमी जांचें।',
    stage2_irrig_heat_note: '{temp}°C तक गर्मी संभावित है — भाप से पानी उड़ना कम करने के लिए सुबह या शाम को सिंचाई करें।',
    stage2_irrig_active_stage_tpl: 'वर्तमान सिंचाई चरण: {stage}',
    stage2_irrig_soil_heavy: '{soil} मिट्टी नमी अधिक देर रोकती है — खेत में पानी जमा न होने दें।',
    stage2_irrig_soil_light: '{soil} मिट्टी जल्दी सूखती है — सूखे समय में हल्की और थोड़ी जल्दी-जल्दी सिंचाई दें।',
    stage2_irrig_soil_balanced: '{soil} मिट्टी में नमी संतुलित रहती है — ऊपरी सतह सूखने पर पानी दें।',
    stage2_irrig_drip_mismatch: 'सूचना: ड्रिप/स्प्रिंकलर चुना गया है, लेकिन {crop} आमतौर पर सतही/क्यारी सिंचाई से उगाई जाती है।',
    stage2_sym_heading: 'सुरक्षित पत्ती और पौधा लक्षण जांच',
    stage2_sym_desc: 'खेत में दिख रहे लक्षण चुनें ताकि सुरक्षित शुरुआती उपाय और मृदा स्वास्थ्य कार्ड जांच देख सकें।',
    stage2_sym_nondiag_tag: 'संदर्भ गाइड · बीमारी निदान नहीं',
    stage2_sym_checked_for_tpl: 'जांची गई फसल: {crop}',
    stage2_sym_uncertainty_note: 'पत्तियों के दिखने वाले संकेत पोषक तत्व की कमी, नमी तनाव और शुरुआती कीट या रोग में एक जैसे हो सकते हैं। छिड़काव से पहले स्थानीय जांच जरूर करें।',
    stage2_sym_opt_leaf_spot_title: 'पत्तियों पर भूरे या धूसर धब्बे',
    stage2_sym_opt_leaf_spot_desc: 'पीले किनारे वाले धब्बे या गीले दाग।',
    stage2_sym_opt_yellowing_title: 'पूरी पत्तियों का हल्का हरा या पीला पड़ना',
    stage2_sym_opt_yellowing_desc: 'बिना काले धब्बों के पूरी पत्ती पीली पड़ना।',
    stage2_sym_opt_wilting_title: 'दिन में मुरझाना या जड़ों में पानी भरा होना',
    stage2_sym_opt_wilting_desc: 'गीली या सूखी मिट्टी में पत्तियों का लटकना।',
    stage2_sym_opt_chewing_title: 'कटी पत्तियाँ, छेद या पत्तियों का मुड़ना',
    stage2_sym_opt_chewing_desc: 'किनारों से कटी पत्तियाँ या कीट के संकेत।',
    stage2_sym_none_selected: 'बिना रसायन वाले सुरक्षित शुरुआती कदम देखने के लिए ऊपर एक या अधिक लक्षण चुनें।',
    stage2_sym_causes_label: 'संभावित कारण:',
    stage2_sym_steps_label: 'सुरक्षित शुरुआती कदम:',
    stage2_sym_shc_low_n: 'मृदा कार्ड जांच: आपके द्वारा दर्ज नाइट्रोजन या जैविक कार्बन कम है, जो अक्सर पत्तियों के पीलेपन से जुड़ा होता है।',
    stage2_sym_shc_ph: 'मृदा कार्ड जांच: मिट्टी का pH सामान्य सीमा से बाहर है, जिससे पोषक तत्व मिलने में कमी आ सकती है।',
    stage2_sym_guides: {
      leaf_spot: {
        title: 'पत्ती धब्बा / फफूंद जैसे लक्षण (उदाहरण)',
        causes: ['अधिक नमी या पत्तियों का देर तक गीला रहना', 'घनी बुवाई से हवा का कम बहाव'],
        steps: [
          'आस-पास के पौधों को देखें कि क्या धब्बे बढ़ रहे हैं।',
          'शाम को ऊपर से पानी छिड़कना टालें ताकि पत्तियाँ जल्दी सूख सकें।',
          'नीचे की बहुत सूखी पत्तियाँ तोड़कर खेत से दूर हटा दें।',
          'किसी भी छिड़काव से पहले अपने स्थानीय कृषि केंद्र या अधिकारी से सलाह लें।'
        ]
      },
      yellowing_chlorosis: {
        title: 'संभावित पोषक तत्व कमी / पीलापन (उदाहरण)',
        causes: ['मिट्टी में नाइट्रोजन या जैविक कार्बन की कमी', 'जलभराव से जड़ों का पोषक तत्व न ले पाना'],
        steps: [
          'खेत की जल निकासी जांचें और बेवजह पानी न भरने दें।',
          'पत्तियों के लक्षण अपने मृदा स्वास्थ्य कार्ड के N और pH से मिलाकर देखें।',
          'किसी भी खाद या छिड़काव से पहले स्थानीय कृषि अधिकारी से पूछें।'
        ]
      },
      wilting_stress: {
        title: 'नमी या जड़ तनाव जांच (उदाहरण)',
        causes: ['पानी भरने से जड़ों में हवा की कमी', 'अधिक सूखी मिट्टी या दोपहर की तेज़ गर्मी'],
        steps: [
          'पानी देने से पहले 5–8 सेमी नीचे मिट्टी की नमी जरूर देखें।',
          'यदि मिट्टी कीचड़ जैसी है, तो सिंचाई न करें और तुरंत निकास नाली खोलें।',
          'प्रभावित पौधे का नमूना नजदीकी कृषि केंद्र (RSK/KVK) में दिखाएँ।'
        ]
      },
      chewing_curling: {
        title: 'कीट या पत्ती मुड़ने की जांच (उदाहरण)',
        causes: ['रस चूसने वाले या पत्ती खाने वाले कीट', 'खेत की मेड़ों पर खरपतवार में कीटों का पनपना'],
        steps: [
          'सुबह के समय प्रभावित पत्तियों के निचले हिस्से को ध्यान से देखें।',
          'मेड़ों की घास साफ रखें और अंडे या ज्यादा मुड़ी पत्तियों को सुरक्षित हटा दें।',
          'कृषि अधिकारी या किसान कॉल सेंटर (1800-180-1551) की सलाह के बिना कोई कीटनाशक न छिड़कें।'
        ]
      }
    },
    stage2_safety_title: 'रासायनिक और कीटनाशक सुरक्षा सूचना',
    stage2_safety_body: 'AgroGuide किसी कीटनाशक का नाम या मात्रा तय नहीं करता। छिड़काव से पहले हमेशा अपने नजदीकी कृषि केंद्र, कृषि अधिकारी या किसान कॉल सेंटर (1800-180-1551) से जांच कराएँ।',
    stage2_speech_tpl: '{crop} के लिए खेती के दौरान की जानकारी। {day}। {stage}। सिंचाई सलाह: {irrigation}',

    /* Stage 3: Before Harvest (कटाई से पहले) */
    stage3_eyebrow: '3. कटाई से पहले',
    stage3_heading: 'कटाई का समय और नज़दीकी मंडी (APMC) जांच',
    stage3_intro: 'कटाई का समय, सुखाने का मौसम और नज़दीकी APMC भाव देखें।',
    stage3_label_crop: 'कटाई के करीब की फसल',
    stage3_window_label: 'अनुमानित कटाई समय (आपकी बुवाई की तारीख के आधार पर)',
    stage3_badge_ready_window: 'कटाई के समय में है',
    stage3_badge_overdue: 'कटाई का समय आ गया — खेत जांचें',
    stage3_badge_days_left_tpl: 'कटाई शुरू होने में करीब {days} दिन',
    stage3_window_dates_tpl: 'समय: {start} से {end} (अनुमानित {expected})',
    stage3_weather_window_label: '7-दिन कटाई और सुखाने का मौसम',
    stage3_weather_dry_badge: 'कटाई व सुखाने के लिए सूखा मौसम',
    stage3_weather_dry_msg: 'अगले 7 दिनों में कम बारिश ({rain} मि.मी.) का अनुमान है; फसल पकने पर कटाई और धूप में सुखाने के लिए अच्छा है।',
    stage3_weather_rain_badge: 'बारिश से नुकसान का जोखिम',
    stage3_weather_rain_msg: 'अगले 7 दिनों में {rain} मि.मी. बारिश (प्रतिदिन {maxRain} मि.मी. तक) संभव है। कटी फसल को ढकें या साफ मौसम का इंतजार करें।',
    stage3_weather_mod_badge: 'हल्की बारिश संभव',
    stage3_weather_mod_msg: 'अगले 7 दिनों में मध्यम बारिश ({rain} मि.मी.) संभव है। अनाज सुखाने के लिए तिरपाल तैयार रखें।',
    stage3_weather_unavail: '7 दिनों का लाइव मौसम अभी उपलब्ध नहीं है। फसल काटने से पहले स्थानीय आकाश और हवा देख लें।',
    stage3_ready_heading: 'फसल पकने और सुरक्षित सुखाने की जांच सूची',
    stage3_maturity_heading_tpl: '{crop} पकने के मुख्य संकेत',
    stage3_storage_note: 'मंडी ले जाने से पहले साफ तिरपाल या ऊँची जगह पर अनाज अच्छी तरह सुखा लें ताकि नमी से भाव कम न हो।',
    stage3_maturity_signs: {
      rice: [
        'बाली के 80–85% दाने सुनहरे पीले हो गए हों।',
        'निचली पत्तियाँ पीली पड़ने लगें और दबाने पर दाना कड़ा लगे।',
        'साफ और सूखे दाने के लिए कटाई से 7–10 दिन पहले खेत से पानी निकाल दें।'
      ],
      wheat: [
        'डंठल और बालियाँ सुनहरी पीली हो जाएँ और पत्तियाँ अपने आप सूखने लगें।',
        'नाखून से दबाने पर दाना कड़ा रहे और आसानी से निशान न पड़े।'
      ],
      maize: [
        'भुट्टे का बाहरी छिलका हल्का भूरा व सूखा हो जाए और रेशे सूख जाएँ।',
        'दाने के निचले सिरे पर छोटा काला धब्बा दिखने लगे।'
      ],
      cotton: [
        'टिंडे पूरी तरह खुलकर सूखी सफेद रुई बाहर दिखने लगे।',
        'सुबह की ओस सूखने के बाद साफ समय में चुनाई करें; साफ और दाग वाली रुई अलग रखें।'
      ],
      sugarcane: [
        'निचली पत्तियाँ सूख जाएँ और थपथपाने पर गन्ने से धातु जैसी आवाज़ आए।',
        'कटाई से पहले चीनी मिल की पर्ची और मिठास (Brix) जांच पक्की कर लें।'
      ],
      groundnut: [
        'पत्तियाँ पीली होकर झड़ने लगें और फली खोलने पर अंदर गहरी भूरी धारियाँ दिखें।',
        'मिट्टी हल्की भुरभुरी हो ताकि फलियां बिना टूटे साफ निकलें।'
      ],
      ragi: [
        'बालियाँ भूरी हो जाएँ और हथेली पर मसलने से कड़े दाने आसानी से झड़ें।',
        'सूखे मौसम में बालियाँ काटकर गहाई से पहले अच्छी तरह सुखाएँ।'
      ],
      chickpea: [
        'पत्तियाँ सूखकर झड़ जाएँ और फलियां हल्की पीली होकर हिलाने पर बीज बजने लगें।'
      ],
      soybean: [
        '90% से ज्यादा फलियां भूरी होकर पत्तियाँ गिर जाएँ; फली चटकने से पहले कटाई करें।'
      ],
      watermelon: [
        'फल के डंठल के पास की तंतु सूख जाए और जमीन से लगा हिस्सा क्रीम-पीला हो जाए।',
        'छोटे डंठल के साथ सावधानी से काटें और लादते समय चोट न लगने दें।'
      ],
      default: [
        'खेत के किनारे ही नहीं, बीच के कई हिस्सों में दाने या फली की पकाई जांचें।',
        'सूखे समय में कटाई करें और गीली या गर्म उपज को सीधे बोरी में न भरें।'
      ]
    },
    stage3_market_heading: 'नज़दीकी APMC भाव बनाम सरकारी MSP तुलना',
    stage3_btn_check_apmc: 'ताज़ा APMC भाव देखें',
    stage3_link_mandi_board: 'पूरा मंडी बोर्ड खोलें ↓',
    stage3_msp_val_tpl: '{msp}/क्विंटल ({year} आधिकारिक अधिसूचना)',
    stage3_market_unavailable: '{crop} के लिए अभी कोई लाइव या सहेजा गया APMC भाव लोड नहीं है। "ताज़ा APMC भाव देखें" दबाएँ या नीचे मंडी बोर्ड देखें।',
    stage3_above_msp_tpl: 'शीर्ष APMC भाव MSP से {diff}/क्विंटल अधिक है।',
    stage3_below_msp_tpl: 'शीर्ष APMC भाव MSP से {diff}/क्विंटल कम है — सरकारी खरीद केंद्र या नज़दीकी मंडी जांचें।',
    stage3_best_market_tpl: 'सबसे ऊँचा भाव: {market} ({price}/क्विंटल)',
    stage3_spread_tpl: 'भाव का अंतर: {spread}/क्विंटल',
    stage3_speech_tpl: '{crop} के लिए कटाई से पहले की जानकारी। {window}। {weather} {market}',

    /* Stage 4: After Harvest (कटाई के बाद) */
    stage4_eyebrow: '4. कटाई के बाद',
    stage4_heading: 'शुद्ध बिक्री कैलकुलेटर और किसान योजनाएँ',
    stage4_intro: 'मंडी खर्च घटाकर शुद्ध कमाई जानें और सरकारी किसान योजनाएँ देखें।',
    stage4_calc_heading: 'शुद्ध बिक्री कमाई कैलकुलेटर',
    stage4_calc_tag: 'आपके दर्ज किए खर्च',
    stage4_calc_desc: 'अपनी उपज की मात्रा और वास्तविक परिवहन या मंडी खर्च दर्ज करें।',
    stage4_label_qty: 'मात्रा (क्विंटल)',
    stage4_label_rate: 'प्रति इकाई बिक्री भाव (₹ / क्विंटल)',
    stage4_use_msp_btn_tpl: 'सरकारी MSP भरें ({msp})',
    stage4_use_apmc_btn_tpl: 'APMC भाव भरें ({rate})',
    stage4_label_transport: 'परिवहन खर्च (₹)',
    stage4_label_fees: 'मजदूरी / मंडी खर्च (₹)',
    stage4_label_storage: 'अन्य खर्च (₹, वैकल्पिक)',
    stage4_enter_rate_prompt: 'शुद्ध कमाई जानने के लिए मात्रा और प्रति क्विंटल बिक्री भाव दर्ज करें (या सरकारी MSP / APMC भाव चुनें)।',
    stage4_rate_source_entered: 'आपके दर्ज किए गए प्रति इकाई बिक्री भाव का उपयोग हो रहा है।',
    stage4_rate_source_apmc_btn: '{market} के दर्ज APMC मॉडल भाव का उपयोग हो रहा है (आप ऊपर इसे बदल सकते हैं)।',
    stage4_rate_source_apmc_tpl: '{market} के शीर्ष APMC मॉडल भाव का उपयोग हो रहा है (आप ऊपर इसे बदल सकते हैं)।',
    stage4_gross_label: 'कुल बिक्री मूल्य',
    stage4_costs_label: 'कटाई के बाद के खर्च',
    stage4_net_label: 'अनुमानित शुद्ध कमाई (हाथ में)',
    stage4_net_per_qtl_tpl: 'शुद्ध औसत भाव: {rate}/क्विंटल',
    stage4_market_net_heading_tpl: '{qty} क्विंटल के लिए दर्ज APMC मंडियों में शुद्ध कमाई (आपके समान खर्च पर)',
    stage4_net_short: 'शुद्ध',
    stage4_schemes_heading: 'सरकारी योजनाएँ और फसल बीमा',
    stage4_schemes_verify_tag: 'आधिकारिक पोर्टल',
    stage4_label_category: 'किसान श्रेणी',
    stage4_cat_small: 'लघु किसान (1–2 हेक्टेयर)',
    stage4_cat_marginal: 'सीमांत किसान (< 1 हेक्टेयर)',
    stage4_cat_other: 'सभी किसान',
    stage4_schemes_disclaimer: 'पात्रता और सब्सिडी की जानकारी अपने कृषि केंद्र (RSK) या आधिकारिक पोर्टल पर जांचें।',
    stage4_scheme_benefit_label: 'लाभ:',
    stage4_scheme_elig_label: 'पात्रता:',
    stage4_scheme_docs_label: 'सामान्य दस्तावेज़:',
    stage4_scheme_visit_portal: 'आधिकारिक पोर्टल',
    stage4_scheme_items: {
      pm_kisan: {
        name: 'PM-KISAN (प्रधानमंत्री किसान सम्मान निधि)',
        benefit: 'पात्र किसान परिवारों को तीन ₹2,000 की किस्तों में प्रति वर्ष ₹6,000 की आय सहायता।',
        eligibility: 'राज्य भूमि अभिलेख और e-KYC सत्यापन के अनुसार खेती योग्य भूमि धारक किसान परिवार।',
        documents: ['आधार कार्ड (e-KYC)', 'भूमि अभिलेख / खतौनी / RTC', 'आधार-लिंक्ड बैंक पासबुक'],
        howToApply: 'pmkisan.gov.in, CSC या स्थानीय राजस्व/कृषि कार्यालय के माध्यम से पंजीकरण या किस्त स्थिति जांचें।'
      },
      pmfby: {
        name: 'PMFBY (प्रधानमंत्री फसल बीमा योजना)',
        benefit: 'रोकी गई बुवाई, खड़ी फसल के नुकसान और कटाई के बाद आपदाओं के लिए फसल बीमा सुरक्षा।',
        eligibility: 'अंतिम तिथि से पहले अधिसूचित क्षेत्र में अधिसूचित फसल उगाने वाले पंजीकृत किसान।',
        documents: ['आधार कार्ड', 'बुवाई प्रमाणपत्र / RTC', 'बैंक खाता विवरण'],
        howToApply: 'खरीफ/रबी की अंतिम तिथि से पहले pmfby.gov.in, बैंक शाखा या CSC के माध्यम से नामांकन कराएँ।'
      },
      soil_health_card: {
        name: 'मृदा स्वास्थ्य कार्ड योजना (Soil Health Card)',
        benefit: 'मुफ्त लैब मिट्टी जांच (pH, OC, N, P, K व सूक्ष्म पोषक तत्व) और फसलवार खाद सलाह।',
        eligibility: 'राज्य कृषि कार्यालय या KVK केंद्रों के माध्यम से मिट्टी का नमूना देने वाले सभी किसान।',
        documents: ['किसान ID / आधार', 'खसरा / सर्वे विवरण'],
        howToApply: 'अपने नज़दीकी कृषि केंद्र (RSK), KVK या मिट्टी जांच प्रयोगशाला में मिट्टी का नमूना दें।'
      },
      karnataka_raitamitra: {
        name: 'कर्नाटक रैयत मित्र / कृषि भाग्य एवं FRUITS योजनाएँ',
        benefit: 'प्रमाणित बीज, ड्रिप/स्प्रिंकलर सिंचाई, खेत तालाब और कृषि यंत्रों पर राज्य अनुदान।',
        eligibility: 'FRUITS पोर्टल पर वैध किसान ID (FID) के साथ पंजीकृत कर्नाटक के किसान।',
        documents: ['FRUITS किसान ID (FID)', 'RTC / पहनी', 'आधार एवं बैंक पासबुक'],
        howToApply: 'अपने स्थानीय रैयत संपर्क केंद्र (RSK) या raitamitra.karnataka.gov.in के माध्यम से आवेदन करें।'
      }
    },
    stage4_speech_net_tpl: '{qty} क्विंटल पर कुल बिक्री {gross}, खर्च {costs} और शुद्ध कमाई {net} है।',
    stage4_speech_tpl: '{crop} के लिए कटाई के बाद की जानकारी। {calc}',

    footer_tagline: 'बीज से बाज़ार तक',
    footer_note: 'AgroGuide अनुमान और प्रारंभिक जानकारी देता है, कोई गारंटी नहीं। बुवाई या उपचार से पहले अपने नजदीकी कृषि कार्यालय से सलाह लें।',

    voice_assistant_heading: 'बोलकर AgroGuide से पूछें',
    voice_assistant_desc: 'फसल, बुवाई, मौसम या मंडी भाव जानने के लिए माइक दबाएं या अपना सवाल लिखें।',
    voice_mic_btn: 'बोलकर पूछें',
    voice_mic_listening: 'सुन रहा हूँ... रोकने के लिए दबाएं',
    voice_retry_btn: 'फिर से बोलें',
    voice_unsupported_msg: 'इस ब्राउज़र में आवाज़ पहचान (माइक इनपुट) उपलब्ध नहीं है। नीचे अपना सवाल लिखें या उदाहरण चुनें।',
    voice_perm_denied_msg: 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग में अनुमति दें या नीचे सवाल लिखें।',
    voice_no_speech_msg: 'कोई आवाज़ सुनाई नहीं दी। फिर से बोलें दबाएं या नीचे अपना सवाल लिखें।',
    voice_recog_error_msg: 'आवाज़ ठीक से समझ नहीं आई। नीचे टेक्स्ट सुधारें या फिर से कोशिश करें।',
    voice_listening_status: 'हिन्दी में सुन रहा हूँ... अपना खेती से जुड़ा सवाल पूछें।',
    voice_heard_status: 'सुना गया: "{text}"। गलत होने पर नीचे सुधारें।',
    voice_input_placeholder: 'अपना सवाल लिखें या सुधारें (जैसे: मेरी जमीन के लिए कौन सी फसल अच्छी है?)',
    voice_ask_btn: 'जवाब पाएं',
    voice_examples_label: 'सामान्य सवाल चुनें:',
    voice_q_crop: 'मेरी जमीन के लिए कौन सी फसल अच्छी है?',
    voice_q_sow: 'क्या अभी बुवाई करनी चाहिए?',
    voice_q_price: 'मंडी में आज क्या भाव है?',
    voice_q_weather: 'क्या बारिश होगी?',
    voice_answer_heading: 'AgroGuide का जवाब',
    voice_jump_section: 'पूरा विवरण देखें ↓',
    voice_unknown_msg: 'यह सवाल स्पष्ट नहीं समझा जा सका। ऊपर दिए किसी विषय को चुनें या फसल, बुवाई, मौसम या मंडी भाव पूछें।',
    voice_ans_crop_tpl: '{soil} और {season} के लिए उपयुक्त फसलें: {crops}। सबसे अच्छी फसल {bestCrop} ({bestScore}%) है। सलाह: {tip}',
    voice_ans_crop_none: 'मौजूदा जानकारी के लिए कोई उपयुक्त फसल नहीं मिली। मिट्टी, मौसम या पानी के विकल्प बदलकर देखें।',
    voice_ans_sow_tpl: '{loc} के लिए: {advisory}। {reason}',
    voice_ans_weather_tpl: '{loc} का मौसम: अभी {temp}°C, 7 दिन की सीमा {minT}° से {maxT}°C, संभावित बारिश {rain} मि.मी. (संभावना {prob})।',
    voice_ans_weather_unavail: 'अभी मौसम की जानकारी उपलब्ध नहीं है। इंटरनेट या मौसम अनुभाग जांचें।',
    voice_ans_price_live_tpl: '{crop} का {market} ({date}) में ताज़ा मॉडल भाव: {modal}/क्विंटल। सरकारी MSP: {msp}।',
    voice_ans_price_unavail_tpl: '{crop} के लिए दैनिक मंडी भाव अभी उपलब्ध नहीं हैं। सरकारी MSP / FRP: {msp}।',
    voice_ans_harvest_guide: 'कटाई से पहले अनुभाग खुल गया है। अनुमानित कटाई समय, 7 दिन का सुखाने का मौसम, पकने के संकेत और नज़दीकी मंडी भाव देखें।',
    voice_ans_schemes_guide: 'कटाई के बाद अनुभाग खुल गया है। किराया व खर्च घटाकर शुद्ध कमाई का हिसाब करें और आधिकारिक किसान योजनाएँ देखें।',

    crops: {
      rice: {
        name: 'धान (चावल)',
        duration: '110–140 दिन',
        tip: 'पौधों में कल्ले निकलते समय 2–5 सेमी हल्का पानी रखें और कटाई से 10 दिन पहले पानी निकाल दें।'
      },
      wheat: {
        name: 'गेहूँ',
        duration: '115–135 दिन',
        tip: 'बुवाई के करीब 21 दिन बाद जब मुख्य जड़ें निकलने लगें, तब पहली हल्की सिंचाई करें।'
      },
      maize: {
        name: 'मक्का',
        duration: '90–110 दिन',
        tip: 'पानी जमा होने से बचाने के लिए मेड़ों पर बुवाई करें और भुट्टे बनते समय नमी बनाए रखें।'
      },
      cotton: {
        name: 'कपास',
        duration: '150–180 दिन',
        tip: 'मानसून से पहले गहरी जुताई करें और टिंडे बनने पर अतिरिक्त यूरिया न डालें।'
      },
      sugarcane: {
        name: 'गन्ना',
        duration: '300–360 दिन',
        tip: 'गहरी नालियों में तीन आँखों वाले स्वस्थ टुकड़े लगाएँ और 4 महीने पर जड़ों पर मिट्टी चढ़ाएँ।'
      },
      groundnut: {
        name: 'मूँगफली',
        duration: '100–120 दिन',
        tip: 'फूल आने पर खेत में जिप्सम डालने से फलियाँ मिट्टी में आसानी से जाती हैं और अच्छी भरती हैं।'
      },
      ragi: {
        name: 'रागी (मडुआ)',
        duration: '100–120 दिन',
        tip: 'सूखी लाल मिट्टी में भी अच्छे कल्लों के लिए 3 सप्ताह की पौध को समान दूरी पर रोपें।'
      },
      chickpea: {
        name: 'चना',
        duration: '95–115 दिन',
        tip: 'अधिक शाखाएँ और फलियाँ पाने के लिए बुवाई के 35–40 दिन बाद पौधे की ऊपरी नर्म कली तोड़ दें।'
      },
      soybean: {
        name: 'सोयाबीन',
        duration: '90–105 दिन',
        tip: 'अच्छी जड़ बढ़वार के लिए बुवाई से पहले बीज उपचार पाउडर के बारे में कृषि कार्यालय से पूछें।'
      },
      watermelon: {
        name: 'तरबूज़',
        duration: '75–90 दिन',
        tip: 'नमी बनाए रखने और फल को सड़न से बचाने के लिए बढ़ते तरबूज़ों के नीचे सूखी पुआल बिछाएँ।'
      }
    }
  }
};
