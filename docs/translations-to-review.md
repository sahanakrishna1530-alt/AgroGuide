# Translations to Review (Native Speaker Checklist)

All user-facing Kannada (`kn`) and Hindi (`hi`) strings generated for **AgroGuide – From Seed to Sale** are stored in `translations.js`. Please have a native speaker or local agricultural extension worker review the items below for natural regional phrasing.

## Kannada (`kn`) Strings to Review
- **Navigation & Dashboard:**
  - `nav_stage_before`: `1. ಬಿತ್ತನೆಗೆ ಮುನ್ನ`
  - `nav_stage_during`: `2. ಬೆಳೆಯುವ ಹಂತ`
  - `nav_stage_before_harvest`: `3. ಕಟಾವಿಗೆ ಮುನ್ನ`
  - `nav_stage_after_harvest`: `4. ಕಟಾವಿನ ನಂತರ`
  - `dash_weather_unavailable`: `ಹವಾಮಾನ ಮಾಹಿತಿ ಇನ್ನೂ ಸಂಪರ್ಕಗೊಂಡಿಲ್ಲ.`
  - `dash_market_unavailable`: `ದೈನಂದಿನ ಮಂಡಿ ದರ ಇನ್ನೂ ಸಂಪರ್ಕಗೊಂಡಿಲ್ಲ.`
  - `dash_alerts_none`: `ಪ್ರಸ್ತುತ ಯಾವುದೇ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ. ಬಿತ್ತನೆಗೂ ಮುನ್ನ ಮಣ್ಣು ಮತ್ತು ಸ್ಥಳೀಯ ಮಳೆ ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ.`
- **Data Status & Source Info Panel:**
  - `status_live`, `status_cached`, `status_historical`, `status_sample`, `status_unavailable`
  - `source_panel_title`, `source_name_label`, `source_url_label`, `source_report_date_label`, `source_retrieved_label`, `source_licence_label`, `source_status_label`
- **Soil & Crop Names / Simplified Farmer Tips:**
  - `soils.laterite`: `ಲ್ಯಾಟರೈಟ್ (ಜಂಬಿಟ್ಟಿಗೆ) ಮಣ್ಣು`
  - `soils.clay_loam`: `ಜೇಡಿ ಮಿಶ್ರಿತ ಗೋಡು ಮಣ್ಣು`
  - `crops.groundnut.name`: `ಶೇಂಗಾ (ನೆಲಗಡಲೆ)` (confirm regional preference across North/South Karnataka)
  - Simplified everyday cultivation tips across `crops.*.tip` (e.g., `wheat`, `soybean`, `chickpea`).

## Hindi (`hi`) Strings to Review
- **Navigation & Dashboard:**
  - `nav_stage_before`: `1. बुवाई से पहले`
  - `nav_stage_during`: `2. फसल के दौरान`
  - `nav_stage_before_harvest`: `3. कटाई से पहले`
  - `nav_stage_after_harvest`: `4. कटाई के बाद`
  - `dash_weather_unavailable`: `मौसम की जानकारी अभी जुड़ी नहीं है।`
  - `dash_market_unavailable`: `दैनिक मंडी भाव अभी जुड़ा नहीं है।`
  - `dash_alerts_none`: `अभी कोई चेतावनी नहीं है। बुवाई से पहले स्थानीय मिट्टी और बारिश की स्थिति जांच लें।`
- **Soil & Crop Names / Simplified Farmer Tips:**
  - `crops.ragi.name`: `रागी (मडुआ)`
  - `soils.clay_loam`: `चिकनी दोमट मिट्टी`
  - Simplified everyday cultivation tips across `crops.*.tip`.

## Part 3 Weather & Sowing Advisor Strings (`kn` & `hi`)
- `weather_heading`, `weather_desc`, `weather_location_note`, `weather_village_placeholder`, `weather_btn_update_loc`, `weather_btn_reset_loc`, `weather_btn_refresh`
- `weather_current_temp`, `weather_7day_rain`, `weather_temp_range`, `weather_rain_prob`
- `sow_advisory_now`, `sow_advisory_wait`, `sow_limitation_note`
- `warn_heavy_rain`, `warn_extreme_heat`, `warn_dry_spell`, `warn_none`
- `weather_cached_banner`, `weather_fetch_error`, `location_not_found`

## Part 4 Market Intelligence, Risk, Chart & Profit Strings (`kn` & `hi`)
- `label_sowing_date`, `hint_sowing_date`, `label_shc`, `btn_shc_toggle`, `shc_n_label`, `shc_p_label`, `shc_k_label`, `shc_ph_label`, `hint_shc`
- `btn_refresh_market`, `source_chip_historical`, `source_chip_market_live`, `dash_market_live_tpl`
- `results_rules_note`, `market_unavailable_notice`, `market_cached_notice`
- `mandi_section_title`, `label_modal_price`, `label_price_range`, `label_mandi_market`, `label_report_date`, `label_verified_msp`, `msp_none_crop`, `label_harvest_month`
- `harvest_history_title`, `label_hist_avg`, `label_yoy_change`, `label_recent_trend`, `label_coverage`, `label_harvest_estimate`, `estimate_range_tpl`, `estimate_method_yoy`, `estimate_method_recent`, `estimate_method_mean`, `estimate_insufficient`
- `risk_label`, `risk_low`, `risk_medium`, `risk_high`, `risk_insufficient`, `risk_explain_tpl`
- `backtest_result_tpl`, `backtest_insufficient`
- `profit_section_title`, `badge_unverified_assumption`, `badge_farmer_edited`, `label_yield_input`, `label_cost_input`, `label_custom_price_input`, `label_revenue_acre`, `label_profit_acre`, `label_total_profit`, `profit_incomplete`, `profit_disclaimer`
- `shc_summary_tpl`, `shc_ph_low`, `shc_ph_high`, `excluded_note_tpl`, `speech_market_tpl`

## Part 5 Voice-First Farmer Assistant Strings (`kn` & `hi`)
- `voice_assistant_heading`, `voice_assistant_desc`, `voice_mic_btn`, `voice_mic_listening`, `voice_retry_btn`
- `voice_unsupported_msg`, `voice_perm_denied_msg`, `voice_no_speech_msg`, `voice_recog_error_msg`, `voice_listening_status`, `voice_heard_status`
- `voice_input_placeholder`, `voice_ask_btn`, `voice_examples_label`, `voice_q_crop`, `voice_q_sow`, `voice_q_price`, `voice_q_weather`
- `voice_answer_heading`, `voice_jump_section`, `voice_unknown_msg`
- `voice_ans_crop_tpl`, `voice_ans_crop_none`, `voice_ans_sow_tpl`, `voice_ans_weather_tpl`, `voice_ans_weather_unavail`, `voice_ans_price_live_tpl`, `voice_ans_price_unavail_tpl`

