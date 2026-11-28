/* ==========================================================================
   AgroGuide – Smart Crop Recommendation System
   script.js (ES Module):
   - Preserved Crop Database, 100-Point Scoring Logic & UI Event Bindings
   - Photorealistic 2.5D Photo-Depth Environment (assets/landscape.jpg +
     assets/depth.png), Subtle Mist & Clouds, God-Rays, Dust Particles,
     PBR InstancedMesh Foreground Crops with Wind Sway, Post-Processing,
     and GSAP ScrollTrigger Camera Choreography
   ========================================================================== */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/* ==========================================================================
   0. EASY-TO-TUNE 2.5D SCENE PARAMETERS
   ========================================================================== */
const SCENE_TUNING = {
  displacement: 0.65,    // Depth displacement in world units (0.3 to 0.8 avoids edge tearing)
  invertDepth: false,    // False = white is near, black is far; set true to flip depth
  overscan: 1.15,        // ~15% overscan so plane edges stay outside the viewport
  maxMistOpacity: 0.21,  // Keep mist subtle (< 0.25) so the photo never looks washed out
  pixelRatioCap: 1.5     // Cap devicePixelRatio at 1.5 for smooth performance
};

/* ==========================================================================
   1. CROP DATABASE (Single Editable Array — Preserved)
   Each crop stores agronomic suitability rules and visual properties:
   - name: Display name of the crop
   - suitableSoils: Array of soil types where the crop thrives
   - seasons: Array of Indian cropping seasons ('Kharif', 'Rabi', 'Zaid')
   - rainfallRange: Ideal annual rainfall window in millimeters { min, max }
   - waterNeed: 1 = Low, 2 = Medium, 3 = High irrigation requirement
   - duration: Typical seed-to-harvest growing period
   - tip: Practical cultivation tip shown on the result card
   - colour: Accent hex color used for UI swatches and botanical leaf/grain tints
   - shape: Plant morphology style ('blades', 'ears', 'stalks', 'balls', 'bushes')
   ========================================================================== */
const CROPS = [
  {
    id: 'rice',
    name: 'Rice',
    suitableSoils: ['alluvial', 'clay_loam', 'laterite'],
    seasons: ['kharif', 'rabi'],
    rainfallRange: { min: 1100, max: 2500 },
    waterNeed: 3,
    duration: '110–140 days',
    tip: 'Maintain 2–5 cm standing water during active tillering and drain the field 10 days before harvest.',
    colour: '#8BE04E',
    shape: 'blades'
  },
  {
    id: 'wheat',
    name: 'Wheat',
    suitableSoils: ['alluvial', 'clay_loam', 'black'],
    seasons: ['rabi'],
    rainfallRange: { min: 400, max: 1000 },
    waterNeed: 2,
    duration: '115–135 days',
    tip: 'Give the first irrigation at the Crown Root Initiation (CRI) stage around 21 days after sowing.',
    colour: '#F2C94C',
    shape: 'ears'
  },
  {
    id: 'maize',
    name: 'Maize',
    suitableSoils: ['alluvial', 'red', 'black', 'clay_loam'],
    seasons: ['kharif', 'rabi', 'zaid'],
    rainfallRange: { min: 500, max: 1100 },
    waterNeed: 2,
    duration: '90–110 days',
    tip: 'Sow on raised ridges to prevent waterlogging and ensure moisture during tasseling and silking.',
    colour: '#F5D547',
    shape: 'stalks'
  },
  {
    id: 'cotton',
    name: 'Cotton',
    suitableSoils: ['black', 'alluvial', 'red'],
    seasons: ['kharif'],
    rainfallRange: { min: 500, max: 1000 },
    waterNeed: 2,
    duration: '150–180 days',
    tip: 'Use deep ploughing before monsoon onset and avoid excess nitrogen so plants focus on boll formation.',
    colour: '#F6F8F1',
    shape: 'balls'
  },
  {
    id: 'sugarcane',
    name: 'Sugarcane',
    suitableSoils: ['alluvial', 'black', 'clay_loam', 'laterite'],
    seasons: ['kharif', 'rabi'],
    rainfallRange: { min: 1000, max: 2200 },
    waterNeed: 3,
    duration: '300–360 days',
    tip: 'Plant healthy three-budded setts in deep furrows and earth up the rows at 4 months for stalk support.',
    colour: '#79D94C',
    shape: 'stalks'
  },
  {
    id: 'groundnut',
    name: 'Groundnut',
    suitableSoils: ['sandy', 'red', 'alluvial', 'laterite'],
    seasons: ['kharif', 'zaid'],
    rainfallRange: { min: 500, max: 1100 },
    waterNeed: 1,
    duration: '100–120 days',
    tip: 'Apply gypsum at the flowering stage to support strong peg penetration and well-filled pods.',
    colour: '#A8F04A',
    shape: 'bushes'
  },
  {
    id: 'ragi',
    name: 'Ragi',
    suitableSoils: ['red', 'laterite', 'sandy'],
    seasons: ['kharif', 'rabi'],
    rainfallRange: { min: 400, max: 1000 },
    waterNeed: 1,
    duration: '100–120 days',
    tip: 'Transplant 21-day-old seedlings at uniform spacing to boost tillering even in dryland red soils.',
    colour: '#9AD95A',
    shape: 'blades'
  },
  {
    id: 'chickpea',
    name: 'Chickpea',
    suitableSoils: ['black', 'alluvial', 'sandy', 'clay_loam'],
    seasons: ['rabi'],
    rainfallRange: { min: 300, max: 750 },
    waterNeed: 1,
    duration: '95–115 days',
    tip: 'Nip the apical buds 35–40 days after sowing to encourage lateral branches and more pods.',
    colour: '#7DC95E',
    shape: 'bushes'
  },
  {
    id: 'soybean',
    name: 'Soybean',
    suitableSoils: ['black', 'clay_loam', 'red'],
    seasons: ['kharif'],
    rainfallRange: { min: 600, max: 1200 },
    waterNeed: 2,
    duration: '90–105 days',
    tip: 'Treat seeds with Rhizobium culture before sowing to naturally improve nitrogen fixation in the soil.',
    colour: '#8CE063',
    shape: 'bushes'
  },
  {
    id: 'watermelon',
    name: 'Watermelon',
    suitableSoils: ['sandy', 'alluvial', 'red', 'laterite'],
    seasons: ['zaid'],
    rainfallRange: { min: 200, max: 650 },
    waterNeed: 2,
    duration: '75–90 days',
    tip: 'Use straw mulch under developing fruits to keep moisture steady and prevent soil rot.',
    colour: '#42A84D',
    shape: 'balls'
  }
];

/* Language dictionary helper (reads from window.TRANSLATIONS loaded before script.js) */
const LANG_STORAGE_KEY = 'agroguide_lang';

function getTranslationsMap() {
  return (typeof window !== 'undefined' && window.TRANSLATIONS) ? window.TRANSLATIONS : {};
}

function getLangPack(lang = appState.lang) {
  const map = getTranslationsMap();
  return map[lang] || map.en || null;
}

function formatTemplate(template, vars) {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : ''
  );
}

function getNestedValue(obj, dotPath) {
  return dotPath.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

/* ==========================================================================
   2. CROP SCORING LOGIC (Preserved Separate, Well-Commented Function)
   Uses stable internal IDs so scores and top 3 crops are identical in all languages.
   Total possible score = 100 points:
   - Soil match      : 30 points
   - Season match    : 30 points
   - Rainfall fit    : 25 points
   - Water-need fit  : 15 points
   ========================================================================== */

/**
 * Builds a localized explanation sentence from translated parts (never joins English strings).
 */
function buildLocalizedReason(crop, input, metrics, lang = appState.lang) {
  const t = getLangPack(lang);
  if (!t) return '';

  const { soilExact, seasonExact, rainfallDistance, waterDiff } = metrics;
  const { min, max } = crop.rainfallRange;
  const soilLabel = t.soils[input.soil] || input.soil;
  const seasonLabel = t.seasons[input.season] || input.season;
  const waterLabel = t.water_levels[input.water] || String(input.water);
  const unit = t.unit_mm || 'mm';

  const parts = [];

  if (soilExact) {
    parts.push(formatTemplate(t.reason_soil_exact, { soil: soilLabel }));
  } else {
    const preferredSoils = crop.suitableSoils
      .slice(0, 2)
      .map((sId) => t.soils[sId] || sId)
      .join(t.reason_or || ' / ');
    parts.push(formatTemplate(t.reason_soil_other, { soils: preferredSoils }));
  }

  if (seasonExact) {
    parts.push(formatTemplate(t.reason_season_exact, { season: seasonLabel }));
  } else {
    const typicalSeasons = crop.seasons
      .map((seId) => t.seasons[seId] || seId)
      .join(t.reason_slash || ' / ');
    parts.push(formatTemplate(t.reason_season_other, { seasons: typicalSeasons }));
  }

  if (rainfallDistance === 0) {
    parts.push(formatTemplate(t.reason_rain_ideal, { rainfall: input.rainfall, min, max, unit }));
  } else if (input.rainfall < min) {
    parts.push(formatTemplate(t.reason_rain_low, { rainfall: input.rainfall, min, max, unit }));
  } else {
    parts.push(formatTemplate(t.reason_rain_high, { rainfall: input.rainfall, min, max, unit }));
  }

  if (waterDiff === 0) {
    parts.push(formatTemplate(t.reason_water_exact, { water: waterLabel }));
  }

  const joined = parts.join(t.reason_comma || ', ') + (t.reason_period || '.');
  return lang === 'en' ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined;
}

/**
 * Calculates how well a single crop fits the farmer's field conditions.
 * @param {Object} crop - One crop entry from the CROPS array.
 * @param {Object} input - User inputs with stable IDs { soil, season, rainfall, water }.
 * @returns {Object} Detailed result with total score (0-100), breakdown, and metrics.
 */
function scoreCrop(crop, input) {
  // 1. Soil Match (max 30 points)
  const soilExact = crop.suitableSoils.includes(input.soil);
  const soilScore = soilExact ? 30 : 0;

  // 2. Season Match (max 30 points)
  const seasonExact = crop.seasons.includes(input.season);
  const seasonScore = seasonExact ? 30 : 0;

  // 3. Rainfall Fit (max 25 points)
  const { min, max } = crop.rainfallRange;
  let rainfallDistance = 0;
  if (input.rainfall < min) {
    rainfallDistance = min - input.rainfall;
  } else if (input.rainfall > max) {
    rainfallDistance = input.rainfall - max;
  }
  const rainfallScore =
    rainfallDistance === 0
      ? 25
      : Math.max(0, Math.round(25 - (rainfallDistance / 550) * 25));

  // 4. Water-Need Fit (max 15 points)
  const waterDiff = Math.abs(crop.waterNeed - input.water);
  let waterScore = 0;
  if (waterDiff === 0) {
    waterScore = 15;
  } else if (waterDiff === 1) {
    waterScore = 8;
  }

  const totalScore = soilScore + seasonScore + rainfallScore + waterScore;
  const metrics = { soilExact, seasonExact, rainfallDistance, waterDiff };

  return {
    crop,
    score: totalScore,
    rainfallDistance,
    waterDiff,
    metrics,
    breakdown: { soilScore, seasonScore, rainfallScore, waterScore },
    reason: buildLocalizedReason(crop, input, metrics)
  };
}

/**
 * Scores all crops in CROPS, sorts from highest to lowest, and returns top 3.
 * @param {Object} input - { soil, season, rainfall, water }
 * @returns {Array<Object>} Top 3 scored crop objects
 */
function getTopRecommendations(input) {
  return CROPS.map((crop) => scoreCrop(crop, input))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.rainfallDistance !== b.rainfallDistance) {
        return a.rainfallDistance - b.rainfallDistance;
      }
      return a.waterDiff - b.waterDiff;
    })
    .slice(0, 3);
}

/* ==========================================================================
   3. APPLICATION STATE (Uses Stable Internal IDs)
   ========================================================================== */
const appState = {
  lang: 'en',
  soil: 'alluvial',
  season: 'kharif',
  rainfall: 1200,
  water: 2,
  activeCropId: 'rice',
  speakingCropId: null,
  recommendations: []
};

/* ==========================================================================
   4. PHOTOREALISTIC 2.5D PHOTO-DEPTH SCENE, ATMOSPHERE, PBR CROPS & POST-FX
   ========================================================================== */
const AgroScene3D = (() => {
  const PHOTO_PATH = 'assets/landscape.jpg';
  const DEPTH_PATH = 'assets/depth.png';
  const PHOTO_PLANE_Z = -8.0;
  const CAMERA_BASE_Z = 10.2;

  const urlParams = new URLSearchParams(window.location.search);
  const DEBUG_DEPTH_VIEW = urlParams.has('debug');

  // Detect prefers-reduced-motion live
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefersReducedMotion = motionQuery.matches;

  // Season lighting & atmospheric color grading presets (keyed by stable season ID)
  const SEASON_MOODS = {
    kharif: {
      topSky: new THREE.Color(0x7395b0),
      midValley: new THREE.Color(0x3b6e49),
      lowValley: new THREE.Color(0x1b4029),
      mistColor: new THREE.Color(0xcbdce9),
      mistOpacity: 0.2,
      fogColor: new THREE.Color(0x9fb8c9),
      fogDensity: 0.0052,
      sunColor: new THREE.Color(0xe6eff7),
      sunIntensity: 1.65,
      hemiSky: new THREE.Color(0xc4d8e8),
      hemiGround: new THREE.Color(0x284729),
      gradeWarm: new THREE.Color(0xfff6ea),
      gradeCool: new THREE.Color(0xa6c1d6),
      photoTint: new THREE.Color(0xf6fafd),
      windStrength: 1.15
    },
    rabi: {
      topSky: new THREE.Color(0x6da9db),
      midValley: new THREE.Color(0x478246),
      lowValley: new THREE.Color(0x1e4a2a),
      mistColor: new THREE.Color(0xeaf4fc),
      mistOpacity: 0.14,
      fogColor: new THREE.Color(0xb6d3e8),
      fogDensity: 0.0038,
      sunColor: new THREE.Color(0xfff6e0),
      sunIntensity: 2.1,
      hemiSky: new THREE.Color(0xc6e4ff),
      hemiGround: new THREE.Color(0x2f5228),
      gradeWarm: new THREE.Color(0xfff3db),
      gradeCool: new THREE.Color(0x9bc0e0),
      photoTint: new THREE.Color(0xffffff),
      windStrength: 0.85
    },
    zaid: {
      topSky: new THREE.Color(0xdba96e),
      midValley: new THREE.Color(0x6b8c3f),
      lowValley: new THREE.Color(0x2c4720),
      mistColor: new THREE.Color(0xfce9c7),
      mistOpacity: 0.16,
      fogColor: new THREE.Color(0xd9be96),
      fogDensity: 0.0044,
      sunColor: new THREE.Color(0xffd796),
      sunIntensity: 2.4,
      hemiSky: new THREE.Color(0xffe3b5),
      hemiGround: new THREE.Color(0x474f24),
      gradeWarm: new THREE.Color(0xffe6ba),
      gradeCool: new THREE.Color(0x8aa3bf),
      photoTint: new THREE.Color(0xfff2dc),
      windStrength: 0.95
    }
  };

  let scene, camera, renderer, composer, gradePass, bloomPass;
  let usePostProcessing = true;
  let webglAvailable = true;
  let rafId = null;

  let hemiLight, dirLight, rimLight;
  let fallbackBackdropMesh, depthPhotoMesh;
  let photoAspect = 1600 / 1039;
  let mistLayers = [];
  let cloudLayers = [];
  let godRaysGroup, sunGlowSprite;
  let pollenPoints, rainPoints, rainPositions, rainVelocities, rainMaxCount;

  let foregroundGroup;
  let activeCropMesh = null;
  let activeCropMaterial = null;

  let currentMood = cloneMood(SEASON_MOODS.kharif);
  let targetMood = SEASON_MOODS.kharif;
  let currentRainfall = 1200;
  let cropGrowElapsed = 0;
  let isMobileDevice = window.innerWidth < 768;

  // Clamped camera state driven by GSAP ScrollTrigger + subtle mouse parallax + drift
  const scrollCam = { x: 0, y: 1.25, z: CAMERA_BASE_Z, lookY: 0.35 };
  const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };

  function cloneMood(src) {
    return {
      topSky: src.topSky.clone(),
      midValley: src.midValley.clone(),
      lowValley: src.lowValley.clone(),
      mistColor: src.mistColor.clone(),
      mistOpacity: src.mistOpacity,
      fogColor: src.fogColor.clone(),
      fogDensity: src.fogDensity,
      sunColor: src.sunColor.clone(),
      sunIntensity: src.sunIntensity,
      hemiSky: src.hemiSky.clone(),
      hemiGround: src.hemiGround.clone(),
      gradeWarm: src.gradeWarm.clone(),
      gradeCool: src.gradeCool.clone(),
      photoTint: src.photoTint.clone(),
      windStrength: src.windStrength
    };
  }

  /* ------------------------------------------------------------------------
     A. FALLBACK GRADIENT & 2.5D DEPTH-DISPLACED PHOTOGRAPH (256x256)
     ------------------------------------------------------------------------ */
  function buildGradientFallback() {
    const geo = new THREE.PlaneGeometry(54, 34, 1, 1);
    const mat = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: {
        uTopColor: { value: currentMood.topSky },
        uMidColor: { value: currentMood.midValley },
        uLowColor: { value: currentMood.lowValley }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uLowColor;
        varying vec2 vUv;
        void main() {
          vec3 topMix = mix(uMidColor, uTopColor, smoothstep(0.32, 0.92, vUv.y));
          vec3 col = mix(uLowColor, topMix, smoothstep(0.0, 0.48, vUv.y));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    fallbackBackdropMesh = new THREE.Mesh(geo, mat);
    fallbackBackdropMesh.position.set(0, 1.0, PHOTO_PLANE_Z - 1.5);
    scene.add(fallbackBackdropMesh);
  }

  /**
   * Scales the 2.5D photo plane to behave identically to CSS background-size: cover
   * while maintaining photoAspect and ~15% overscan on any screen size.
   */
  function fitPhotoPlaneToViewport() {
    if (!depthPhotoMesh || !camera) return;

    const maxDistance = CAMERA_BASE_Z - PHOTO_PLANE_Z;
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const visibleH = 2 * maxDistance * Math.tan(fovRad / 2);
    const visibleW = visibleH * camera.aspect;

    const targetW = visibleW * SCENE_TUNING.overscan;
    const targetH = visibleH * SCENE_TUNING.overscan;

    let planeH = targetH;
    let planeW = planeH * photoAspect;
    if (planeW < targetW) {
      planeW = targetW;
      planeH = planeW / photoAspect;
    }

    depthPhotoMesh.scale.set(planeW, planeH, 1);
  }

  function loadPhotoDepthLandscape() {
    const loader = new THREE.TextureLoader();
    let photoTex = null;
    let depthTex = null;

    const tryBuildPhotoPlane = () => {
      if (!photoTex || !depthTex || depthPhotoMesh) return;

      // Exact texture configuration requested for color photo & linear depth map
      photoTex.colorSpace = THREE.SRGBColorSpace;
      photoTex.generateMipmaps = true;
      photoTex.minFilter = THREE.LinearMipmapLinearFilter;
      photoTex.magFilter = THREE.LinearFilter;
      photoTex.wrapS = THREE.ClampToEdgeWrapping;
      photoTex.wrapT = THREE.ClampToEdgeWrapping;

      depthTex.colorSpace = THREE.NoColorSpace;
      depthTex.generateMipmaps = true;
      depthTex.minFilter = THREE.LinearMipmapLinearFilter;
      depthTex.magFilter = THREE.LinearFilter;
      depthTex.wrapS = THREE.ClampToEdgeWrapping;
      depthTex.wrapT = THREE.ClampToEdgeWrapping;

      if (photoTex.image && photoTex.image.height) {
        photoAspect = photoTex.image.width / photoTex.image.height;
      }

      // Unit 1x1 plane finely subdivided 256x256 and scaled smoothly via fitPhotoPlaneToViewport()
      const geo = new THREE.PlaneGeometry(1, 1, 256, 256);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uPhotoMap: { value: photoTex },
          uDepthMap: { value: depthTex },
          uDisplacement: { value: SCENE_TUNING.displacement },
          uInvertDepth: { value: SCENE_TUNING.invertDepth ? 1.0 : 0.0 },
          uDebugDepth: { value: DEBUG_DEPTH_VIEW ? 1.0 : 0.0 },
          uMouse: { value: new THREE.Vector2(0, 0) },
          uSeasonTint: { value: currentMood.photoTint },
          uMistColor: { value: currentMood.mistColor },
          uAerialHaze: { value: 0.14 }
        },
        vertexShader: `
          uniform sampler2D uDepthMap;
          uniform float uDisplacement;
          uniform float uInvertDepth;
          uniform vec2 uMouse;
          varying vec2 vUv;
          varying float vDepth;

          void main() {
            vUv = uv;
            float rawDepth = texture2D(uDepthMap, uv).r;
            // Convention: white (1.0) = near, black (0.0) = far; uInvertDepth flips if needed
            float depth = mix(rawDepth, 1.0 - rawDepth, uInvertDepth);
            vDepth = depth;

            vec4 worldPos = modelMatrix * vec4(position, 1.0);

            // Restrained Z displacement in world units (0.3 to 0.8 prevents tearing)
            worldPos.z += (depth - 0.35) * uDisplacement;

            // Depth-weighted parallax motion when the mouse moves
            worldPos.x += uMouse.x * (depth - 0.2) * 0.28;
            worldPos.y += uMouse.y * (depth - 0.2) * 0.14;

            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform sampler2D uPhotoMap;
          uniform float uDebugDepth;
          uniform vec3 uSeasonTint;
          uniform vec3 uMistColor;
          uniform float uAerialHaze;
          varying vec2 vUv;
          varying float vDepth;

          void main() {
            // ?debug URL option: show raw grayscale depth map directly
            if (uDebugDepth > 0.5) {
              gl_FragColor = vec4(vec3(vDepth), 1.0);
              return;
            }

            vec3 photo = texture2D(uPhotoMap, vUv).rgb * uSeasonTint;

            // Subtle depth-based atmospheric separation in distant valleys/peaks
            float farMask = 1.0 - smoothstep(0.12, 0.72, vDepth);
            vec3 color = mix(photo, uMistColor, farMask * uAerialHaze);

            gl_FragColor = vec4(color, 1.0);
          }
        `
      });

      depthPhotoMesh = new THREE.Mesh(geo, mat);
      depthPhotoMesh.position.set(0, 0.85, PHOTO_PLANE_Z);
      fitPhotoPlaneToViewport();
      scene.add(depthPhotoMesh);

      if (fallbackBackdropMesh) {
        fallbackBackdropMesh.visible = false;
      }
    };

    loader.load(
      PHOTO_PATH,
      (tex) => {
        photoTex = tex;
        tryBuildPhotoPlane();
      },
      undefined,
      () => {
        console.warn(`[AgroGuide] Failed to load ${PHOTO_PATH}. Ensure the file exists and the site is served via Live Server or HTTP.`);
      }
    );

    loader.load(
      DEPTH_PATH,
      (tex) => {
        depthTex = tex;
        tryBuildPhotoPlane();
      },
      undefined,
      () => {
        console.warn(`[AgroGuide] Failed to load ${DEPTH_PATH}. Ensure the file exists and the site is served via Live Server or HTTP.`);
      }
    );
  }

  /* ------------------------------------------------------------------------
     B. ATMOSPHERE: SUBTLE MIST LAYERS, DRIFTING CLOUDS, GOD-RAYS, DUST & RAIN
     ------------------------------------------------------------------------ */
  function createSoftWispTexture(alphaScale = 1.0) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);

    const puffs = [
      [135, 138, 118, 0.22 * alphaScale],
      [256, 126, 146, 0.28 * alphaScale],
      [378, 142, 112, 0.2 * alphaScale],
      [205, 152, 108, 0.18 * alphaScale],
      [318, 112, 98, 0.16 * alphaScale]
    ];
    puffs.forEach(([px, py, r, alpha]) => {
      const g = ctx.createRadialGradient(px, py, r * 0.1, px, py, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(0.55, `rgba(255, 255, 255, ${alpha * 0.42})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createRadialGlowTexture(innerRgba, outerRgba) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.35, outerRgba);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createGodRayTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');

    const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
    vGrad.addColorStop(0, 'rgba(255, 245, 215, 0.5)');
    vGrad.addColorStop(0.5, 'rgba(255, 245, 215, 0.2)');
    vGrad.addColorStop(1, 'rgba(255, 245, 215, 0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 256, 512);

    ctx.globalCompositeOperation = 'destination-in';
    const hGrad = ctx.createLinearGradient(0, 0, 256, 0);
    hGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
    hGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 256, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildAtmosphere() {
    if (DEBUG_DEPTH_VIEW) return;

    const mistTex = createSoftWispTexture(1.0);
    const mistSpecs = [
      { x: -2.8, y: 0.25, z: -5.8, w: 22, h: 7.5, speed: 0.09, ratio: 0.9 },
      { x: 3.4, y: -0.4, z: -3.5, w: 20, h: 6.4, speed: -0.12, ratio: 0.72 },
      { x: 0.0, y: -1.1, z: -0.5, w: 18, h: 5.2, speed: 0.14, ratio: 0.52 }
    ];

    mistLayers = mistSpecs.map((spec, idx) => {
      const opacity = Math.min(SCENE_TUNING.maxMistOpacity, currentMood.mistOpacity * spec.ratio);
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: currentMood.mistColor.clone(),
        transparent: true,
        opacity,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), mat);
      mesh.position.set(spec.x, spec.y, spec.z);
      mesh.userData = { originX: spec.x, speed: spec.speed, phase: idx * 2.1, ratio: spec.ratio };
      scene.add(mesh);
      return mesh;
    });

    // Subtle upper-sky drifting atmospheric cloud wisps (non-cartoonish)
    const cloudTex = createSoftWispTexture(0.85);
    const cloudSpecs = [
      { x: -5.5, y: 4.5, z: -6.2, w: 14, h: 4.6, speed: 0.18, op: 0.12 },
      { x: 4.2, y: 4.9, z: -6.0, w: 16, h: 5.0, speed: 0.14, op: 0.1 }
    ];
    cloudLayers = cloudSpecs.map((cs) => {
      const mat = new THREE.MeshBasicMaterial({
        map: cloudTex,
        color: 0xffffff,
        transparent: true,
        opacity: cs.op,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cs.w, cs.h), mat);
      mesh.position.set(cs.x, cs.y, cs.z);
      mesh.userData = { speed: cs.speed, baseOpacity: cs.op };
      scene.add(mesh);
      return mesh;
    });

    // Subtle natural sun glow
    const sunTex = createRadialGlowTexture('rgba(255, 248, 224, 0.78)', 'rgba(255, 222, 160, 0.22)');
    sunGlowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunTex,
        color: currentMood.sunColor,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sunGlowSprite.position.set(-4.8, 5.2, -6.4);
    sunGlowSprite.scale.set(10.5, 10.5, 1);
    scene.add(sunGlowSprite);

    // Soft volumetric-looking sun rays
    godRaysGroup = new THREE.Group();
    const rayTex = createGodRayTexture();
    const rayConfigs = [
      { x: -3.2, y: 2.3, z: -5.2, rot: -0.36, w: 3.4, h: 13.0, op: 0.075 },
      { x: -1.4, y: 2.0, z: -4.6, rot: -0.45, w: 4.2, h: 14.5, op: 0.06 },
      { x: -5.0, y: 2.2, z: -5.5, rot: -0.25, w: 2.8, h: 12.0, op: 0.055 }
    ];
    rayConfigs.forEach((rc, idx) => {
      const rayMat = new THREE.MeshBasicMaterial({
        map: rayTex,
        color: currentMood.sunColor,
        transparent: true,
        opacity: rc.op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(rc.w, rc.h), rayMat);
      ray.position.set(rc.x, rc.y, rc.z);
      ray.rotation.z = rc.rot;
      ray.userData = { baseOpacity: rc.op, phase: idx * 1.7 };
      godRaysGroup.add(ray);
    });
    scene.add(godRaysGroup);

    // Floating sunlit dust / pollen particles (reduced on mobile)
    const pollenCount = isMobileDevice ? 55 : 125;
    const pollenGeo = new THREE.BufferGeometry();
    const pollenPos = new Float32Array(pollenCount * 3);
    const pollenSeeds = new Float32Array(pollenCount);

    for (let i = 0; i < pollenCount; i++) {
      pollenPos[i * 3] = (Math.random() - 0.5) * 16;
      pollenPos[i * 3 + 1] = -2.2 + Math.random() * 6.0;
      pollenPos[i * 3 + 2] = -3.5 + Math.random() * 9.5;
      pollenSeeds[i] = Math.random() * Math.PI * 2;
    }
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
    pollenGeo.setAttribute('aSeed', new THREE.BufferAttribute(pollenSeeds, 1));

    const pollenTex = createRadialGlowTexture('rgba(255, 250, 224, 0.9)', 'rgba(255, 240, 180, 0.3)');
    pollenPoints = new THREE.Points(
      pollenGeo,
      new THREE.PointsMaterial({
        map: pollenTex,
        color: 0xfff5d6,
        size: isMobileDevice ? 0.1 : 0.08,
        transparent: true,
        opacity: prefersReducedMotion ? 0 : 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    scene.add(pollenPoints);
  }

  function createRainStreakTexture() {
    const c = document.createElement('canvas');
    c.width = 12;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(220, 240, 255, 0)');
    g.addColorStop(0.55, 'rgba(220, 240, 255, 0.7)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(4, 2, 4, 60);
    return new THREE.CanvasTexture(c);
  }

  function buildRainSystem() {
    if (DEBUG_DEPTH_VIEW) return;

    rainMaxCount = isMobileDevice ? 360 : 820;
    const geo = new THREE.BufferGeometry();
    rainPositions = new Float32Array(rainMaxCount * 3);
    rainVelocities = new Float32Array(rainMaxCount);

    for (let i = 0; i < rainMaxCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 22;
      rainPositions[i * 3 + 1] = -2.5 + Math.random() * 13;
      rainPositions[i * 3 + 2] = -2.5 + Math.random() * 10;
      rainVelocities[i] = 9.5 + Math.random() * 6.5;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    rainPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: createRainStreakTexture(),
        color: 0xdff0ff,
        size: isMobileDevice ? 0.4 : 0.32,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      })
    );
    scene.add(rainPoints);
    updateRainIntensity(currentRainfall);
  }

  function updateRainIntensity(rainfallMm) {
    currentRainfall = rainfallMm;
    if (!rainPoints) return;

    const norm = Math.max(0, Math.min(1, (rainfallMm - 200) / (2500 - 200)));
    const activeCount = prefersReducedMotion ? 0 : Math.floor(norm * rainMaxCount);
    rainPoints.geometry.setDrawRange(0, activeCount);
    rainPoints.material.opacity = norm < 0.12 || prefersReducedMotion ? 0 : 0.12 + norm * 0.44;
  }

  /* ------------------------------------------------------------------------
     C. REALISTIC FOREGROUND CROP FIELD (InstancedMesh + PBR Leaves & Stems)
     ------------------------------------------------------------------------ */
  function heightToNormalCanvas(heightData, size, strength) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const out = ctx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const ym = (y - 1 + size) % size;
        const yp = (y + 1) % size;

        const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
        const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;

        const len = Math.hypot(-dx, -dy, 1.0);
        const nx = (-dx / len) * 0.5 + 0.5;
        const ny = (-dy / len) * 0.5 + 0.5;
        const nz = (1.0 / len) * 0.5 + 0.5;

        const i = (y * size + x) * 4;
        out.data[i] = Math.round(nx * 255);
        out.data[i + 1] = Math.round(ny * 255);
        out.data[i + 2] = Math.round(nz * 255);
        out.data[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    return c;
  }

  function createSoilPBRTextures() {
    const size = 256;
    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const aCtx = albedoCanvas.getContext('2d');

    const heightData = new Float32Array(size * size);
    const imgData = aCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const furrow = Math.sin((y / size) * Math.PI * 12) * 0.5 + 0.5;
        const grain = (Math.sin(x * 0.45 + y * 0.31) * Math.cos(x * 0.23 - y * 0.57) + 1) * 0.5;
        const h = furrow * 0.45 + grain * 0.55;
        heightData[idx] = h;

        const shade = 0.65 + h * 0.45;
        imgData.data[idx * 4] = Math.min(255, Math.round(84 * shade));
        imgData.data[idx * 4 + 1] = Math.min(255, Math.round(58 * shade));
        imgData.data[idx * 4 + 2] = Math.min(255, Math.round(35 * shade));
        imgData.data[idx * 4 + 3] = 255;
      }
    }
    aCtx.putImageData(imgData, 0, 0);

    const normalCanvas = heightToNormalCanvas(heightData, size, 2.2);
    const map = new THREE.CanvasTexture(albedoCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(4, 2);

    const normalMap = new THREE.CanvasTexture(normalCanvas);
    normalMap.colorSpace = THREE.NoColorSpace;
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(4, 2);

    return { map, normalMap };
  }

  function buildForegroundSoil() {
    foregroundGroup = new THREE.Group();
    if (DEBUG_DEPTH_VIEW) {
      foregroundGroup.visible = false;
    }
    scene.add(foregroundGroup);

    const { map, normalMap } = createSoilPBRTextures();
    const soilGeo = new THREE.PlaneGeometry(24, 9.2, 48, 24);
    soilGeo.rotateX(-Math.PI / 2);

    const pos = soilGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, Math.sin(z * 2.2) * 0.045 + Math.cos(x * 0.7) * 0.025);
    }
    soilGeo.computeVertexNormals();

    const soilMat = new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughness: 0.92,
      metalness: 0.02
    });
    const soilMesh = new THREE.Mesh(soilGeo, soilMat);
    soilMesh.position.set(0, -2.42, 4.6);
    soilMesh.receiveShadow = true;
    foregroundGroup.add(soilMesh);
  }

  function createCropPBRTextures(crop) {
    const size = 256;
    const albedo = document.createElement('canvas');
    albedo.width = size;
    albedo.height = size;
    const ctx = albedo.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');

    ctx.clearRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(140, 140, 140)';
    rCtx.fillRect(0, 0, size, size);

    const baseCol = new THREE.Color(crop.colour);
    const deepFoliage = new THREE.Color(0x1f5427);
    const stemHex = '#' + baseCol.clone().lerp(deepFoliage, 0.5).getHexString();
    const midHex = '#' + baseCol.clone().lerp(deepFoliage, 0.24).getHexString();
    const tipHex = crop.colour;

    const drawLeafBlade = (cx, baseY, tipY, width, bend, topCol, botCol) => {
      const grad = ctx.createLinearGradient(cx, baseY, cx + bend, tipY);
      grad.addColorStop(0, botCol);
      grad.addColorStop(1, topCol);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(cx - width * 0.5, baseY);
      ctx.quadraticCurveTo(cx - width * 0.34 + bend * 0.42, (baseY + tipY) * 0.5, cx + bend, tipY);
      ctx.quadraticCurveTo(cx + width * 0.34 + bend * 0.42, (baseY + tipY) * 0.5, cx + width * 0.5, baseY);
      ctx.closePath();
      ctx.fill();

      // Botanical midrib vein
      ctx.strokeStyle = 'rgba(235, 255, 212, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.quadraticCurveTo(cx + bend * 0.42, (baseY + tipY) * 0.5, cx + bend, tipY + 4);
      ctx.stroke();
    };

    if (crop.shape === 'blades' || crop.shape === 'ears') {
      const bladeSpecs = [
        [86, 254, 46, 20, -28],
        [114, 254, 20, 22, -8],
        [136, 254, 18, 22, 10],
        [166, 254, 42, 20, 30],
        [128, 254, 30, 18, 0]
      ];
      bladeSpecs.forEach(([cx, by, ty, w, bend]) => {
        drawLeafBlade(cx, by, ty, w, bend, crop.shape === 'ears' ? midHex : tipHex, stemHex);
      });

      if (crop.shape === 'ears') {
        [
          [106, 26, -0.15],
          [142, 22, 0.14],
          [128, 36, 0.0]
        ].forEach(([ex, ey, rot]) => {
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(rot);
          ctx.fillStyle = tipHex;
          for (let g = 0; g < 7; g++) {
            ctx.beginPath();
            ctx.ellipse(g % 2 === 0 ? -4 : 4, g * 7, 5, 8, rot, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        });
      }
    } else if (crop.shape === 'stalks') {
      ctx.fillStyle = stemHex;
      ctx.fillRect(122, 24, 12, 230);
      drawLeafBlade(124, 196, 74, 28, -82, tipHex, stemHex);
      drawLeafBlade(132, 166, 56, 28, 82, tipHex, stemHex);
      drawLeafBlade(124, 122, 30, 24, -64, midHex, stemHex);
      drawLeafBlade(132, 96, 20, 24, 62, midHex, stemHex);
    } else if (crop.shape === 'balls') {
      drawLeafBlade(128, 254, 62, 22, 0, midHex, stemHex);
      drawLeafBlade(116, 230, 102, 34, -56, midHex, stemHex);
      drawLeafBlade(140, 225, 98, 34, 56, midHex, stemHex);

      if (crop.name === 'Watermelon') {
        ctx.fillStyle = '#266d33';
        ctx.beginPath();
        ctx.ellipse(128, 202, 42, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8ce063';
        ctx.lineWidth = 4;
        for (let s = -20; s <= 20; s += 13) {
          ctx.beginPath();
          ctx.moveTo(128 + s, 170);
          ctx.quadraticCurveTo(128 + s * 1.2, 202, 128 + s, 234);
          ctx.stroke();
        }
      } else {
        [
          [128, 72, 20],
          [82, 122, 17],
          [172, 118, 17]
        ].forEach(([bx, by, r]) => {
          ctx.fillStyle = '#F6F8F1';
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    } else {
      const leaves = [
        [128, 248, 70, 38, -32],
        [128, 248, 66, 38, 34],
        [102, 250, 104, 34, -62],
        [154, 250, 104, 34, 62],
        [128, 250, 50, 34, 4]
      ];
      leaves.forEach(([cx, by, ty, w, bend], idx) => {
        drawLeafBlade(cx, by, ty, w, bend, idx % 2 === 0 ? tipHex : midHex, stemHex);
      });
    }

    const pixels = ctx.getImageData(0, 0, size, size).data;
    const heightData = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const a = pixels[i * 4 + 3] / 255;
      const lum = (pixels[i * 4] * 0.3 + pixels[i * 4 + 1] * 0.59 + pixels[i * 4 + 2] * 0.11) / 255;
      heightData[i] = a * (0.5 + lum * 0.5);
    }
    const normalCanvas = heightToNormalCanvas(heightData, size, 2.8);

    const map = new THREE.CanvasTexture(albedo);
    map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = new THREE.CanvasTexture(normalCanvas);
    normalMap.colorSpace = THREE.NoColorSpace;
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.colorSpace = THREE.NoColorSpace;

    return { map, normalMap, roughnessMap };
  }

  // Smooth 4-segment intersecting curved botanical tuft geometry
  function createCrossTuftGeometry(height, width) {
    const planes = 3;
    const segs = 4;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let p = 0; p < planes; p++) {
      const angle = (p / planes) * Math.PI;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const baseVertex = p * (segs + 1) * 2;

      for (let row = 0; row <= segs; row++) {
        const v = row / segs;
        const y = v * height;
        const archZ = v * v * 0.16;
        for (let col = 0; col <= 1; col++) {
          const u = col;
          const localX = (u - 0.5) * width;
          const x = localX * cosA - archZ * sinA;
          const z = localX * sinA + archZ * cosA;
          positions.push(x, y, z);
          normals.push(-sinA, 0.35, cosA);
          uvs.push(u, v);
        }
      }

      for (let row = 0; row < segs; row++) {
        const r0 = baseVertex + row * 2;
        const r1 = r0 + 2;
        indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createWindPBRMaterial(textures, uniformsRef) {
    const mat = new THREE.MeshStandardMaterial({
      map: textures.map,
      normalMap: textures.normalMap,
      roughnessMap: textures.roughnessMap,
      roughness: 0.62,
      metalness: 0.03,
      alphaTest: 0.32,
      side: THREE.DoubleSide
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniformsRef.uTime;
      shader.uniforms.uGrowTime = uniformsRef.uGrowTime;
      shader.uniforms.uWindStrength = uniformsRef.uWindStrength;
      shader.uniforms.uReducedMotion = uniformsRef.uReducedMotion;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `
          #include <common>
          attribute float aRowDelay;
          attribute float aSeed;
          uniform float uTime;
          uniform float uGrowTime;
          uniform float uWindStrength;
          uniform float uReducedMotion;
          `
        )
        .replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float localT = clamp((uGrowTime - aRowDelay) / 0.85, 0.0, 1.0);
          float easeGrow = 1.0 - pow(1.0 - localT, 3.0);
          float growScale = mix(easeGrow, 1.0, uReducedMotion);

          transformed.xz *= (0.3 + 0.7 * growScale);
          transformed.y *= max(0.002, growScale);

          float heightFactor = pow(max(transformed.y, 0.0), 1.35);
          float sway = sin(uTime * 1.7 + aSeed * 6.2831 + transformed.y * 1.4) * 0.09;
          float gust = cos(uTime * 0.75 + aSeed * 3.14) * 0.042;
          float windAmt = (sway + gust) * uWindStrength * (1.0 - uReducedMotion) * heightFactor;

          transformed.x += windAmt;
          transformed.z += windAmt * 0.45;
          `
        );
    };

    return mat;
  }

  const cropShaderUniforms = {
    uTime: { value: 0 },
    uGrowTime: { value: 0 },
    uWindStrength: { value: 1.0 },
    uReducedMotion: { value: prefersReducedMotion ? 1.0 : 0.0 }
  };

  function disposeActiveCrop() {
    if (!activeCropMesh) return;
    foregroundGroup.remove(activeCropMesh);
    if (activeCropMesh.geometry) activeCropMesh.geometry.dispose();
    if (activeCropMaterial) {
      if (activeCropMaterial.map) activeCropMaterial.map.dispose();
      if (activeCropMaterial.normalMap) activeCropMaterial.normalMap.dispose();
      if (activeCropMaterial.roughnessMap) activeCropMaterial.roughnessMap.dispose();
      activeCropMaterial.dispose();
    }
    activeCropMesh = null;
    activeCropMaterial = null;
  }

  function buildInstancedCropField(crop) {
    if (!webglAvailable || !foregroundGroup || !crop || DEBUG_DEPTH_VIEW) return;
    disposeActiveCrop();

    cropGrowElapsed = 0;
    cropShaderUniforms.uGrowTime.value = prefersReducedMotion ? 10.0 : 0.0;

    // Lower vegetation density on mobile
    const numRows = isMobileDevice ? 5 : 7;
    const plantsPerRow = isMobileDevice ? 14 : 26;
    const totalInstances = numRows * plantsPerRow;

    const tuftHeight = crop.shape === 'stalks' ? (crop.name === 'Sugarcane' ? 1.5 : 1.3) : 0.9;
    const tuftWidth = crop.shape === 'bushes' || crop.shape === 'balls' ? 0.9 : 0.74;
    const geometry = createCrossTuftGeometry(tuftHeight, tuftWidth);
    const textures = createCropPBRTextures(crop);
    const material = createWindPBRMaterial(textures, cropShaderUniforms);

    const rowDelays = new Float32Array(totalInstances);
    const seeds = new Float32Array(totalInstances);

    const instMesh = new THREE.InstancedMesh(geometry, material, totalInstances);
    instMesh.castShadow = !isMobileDevice;
    instMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let idx = 0;

    for (let r = 0; r < numRows; r++) {
      const zBase = 1.45 + (r / Math.max(1, numRows - 1)) * 5.6;
      const rowDelay = r * 0.22;

      for (let c = 0; c < plantsPerRow; c++) {
        const xSpread = 16.0;
        const xBase = -xSpread / 2 + (c / Math.max(1, plantsPerRow - 1)) * xSpread;
        const jitterX = Math.sin(r * 13.7 + c * 7.3) * 0.14;
        const jitterZ = Math.cos(r * 5.1 + c * 11.9) * 0.09;

        dummy.position.set(xBase + jitterX, -2.42, zBase + jitterZ);
        dummy.rotation.set(0, ((r * 3 + c * 5) % 12) * 0.52, 0);
        const s = 0.86 + ((r * 7 + c * 3) % 5) * 0.08;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();

        instMesh.setMatrixAt(idx, dummy.matrix);
        rowDelays[idx] = rowDelay + (c / plantsPerRow) * 0.12;
        seeds[idx] = (r * 0.37 + c * 0.61) % 1.0;
        idx++;
      }
    }

    geometry.setAttribute('aRowDelay', new THREE.InstancedBufferAttribute(rowDelays, 1));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    instMesh.instanceMatrix.needsUpdate = true;

    activeCropMesh = instMesh;
    activeCropMaterial = material;
    foregroundGroup.add(instMesh);
  }

  /* ------------------------------------------------------------------------
     D. POST-PROCESSING (EffectComposer + Bloom + Grading + Vignette + Grain)
     ------------------------------------------------------------------------ */
  const CinematicPostShader = {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uTime: { value: 0 },
      uGrainAmount: { value: prefersReducedMotion ? 0.0 : 0.02 },
      uWarmHighlight: { value: currentMood.gradeWarm },
      uCoolShadow: { value: currentMood.gradeCool }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uGrainAmount;
      uniform vec3 uWarmHighlight;
      uniform vec3 uCoolShadow;
      varying vec2 vUv;

      float rand(vec2 co) {
        return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
      }

      void main() {
        vec4 sharp = texture2D(tDiffuse, vUv);

        // Gentle atmospheric depth blur only in the distant upper horizon
        float farBlurMask = smoothstep(0.55, 0.95, vUv.y);
        vec2 texel = (1.3 / uResolution) * farBlurMask;
        vec3 blurred = (
          sharp.rgb * 0.4 +
          texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb * 0.15 +
          texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb * 0.15 +
          texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb * 0.15 +
          texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb * 0.15
        );
        vec3 col = mix(sharp.rgb, blurred, farBlurMask * 0.35);

        // Warm highlights & cool shadows without darkening the photograph
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 shadowTinted = mix(col, col * uCoolShadow * 1.12, (1.0 - smoothstep(0.0, 0.42, lum)) * 0.12);
        col = mix(shadowTinted, shadowTinted * uWarmHighlight, smoothstep(0.58, 1.0, lum) * 0.16);

        // Subtle edge vignette
        float distCenter = distance(vUv, vec2(0.5));
        float vignette = smoothstep(0.9, 0.34, distCenter);
        col *= mix(0.88, 1.0, vignette);

        // Light film grain
        float grain = (rand(vUv + fract(uTime)) - 0.5) * uGrainAmount;
        col += grain;

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `
  };

  function setupPostProcessing(width, height) {
    if (DEBUG_DEPTH_VIEW) {
      usePostProcessing = false;
      return;
    }

    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.16,  // Subtle realistic bloom
        0.5,
        0.86
      );
      composer.addPass(bloomPass);

      gradePass = new ShaderPass(CinematicPostShader);
      composer.addPass(gradePass);
      usePostProcessing = true;
    } catch (err) {
      console.info('[AgroGuide] Post-processing unavailable; using standard Three.js renderer.');
      usePostProcessing = false;
      composer = null;
    }
  }

  /* ------------------------------------------------------------------------
     E. RESTRAINED GSAP SCROLLTRIGGER CAMERA CHOREOGRAPHY
     ------------------------------------------------------------------------ */
  function setupScrollCamera() {
    const gsapRef = window.gsap;
    const ScrollTriggerRef = window.ScrollTrigger;

    if (gsapRef && ScrollTriggerRef) {
      gsapRef.registerPlugin(ScrollTriggerRef);

      const tl = gsapRef.timeline({
        scrollTrigger: {
          trigger: '#main-content',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.0
        }
      });

      // Gently move slightly closer toward the foreground field at Find My Crop
      tl.to(scrollCam, {
        y: 0.48,
        z: 8.35,
        lookY: -0.78,
        ease: 'power1.inOut',
        duration: 0.45
      });

      // Ease smoothly back toward wide framing for lower sections
      tl.to(scrollCam, {
        y: 1.1,
        z: 9.6,
        lookY: -0.05,
        ease: 'power1.inOut',
        duration: 0.55
      });
    } else {
      const onScrollFallback = () => {
        const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const p = Math.max(0, Math.min(1, window.scrollY / docH));
        if (p <= 0.45) {
          const t = p / 0.45;
          scrollCam.y = 1.25 - t * 0.77;
          scrollCam.z = CAMERA_BASE_Z - t * 1.85;
          scrollCam.lookY = 0.35 - t * 1.13;
        } else {
          const t = (p - 0.45) / 0.55;
          scrollCam.y = 0.48 + t * 0.62;
          scrollCam.z = 8.35 + t * 1.25;
          scrollCam.lookY = -0.78 + t * 0.73;
        }
      };
      window.addEventListener('scroll', onScrollFallback, { passive: true });
    }
  }

  /* ------------------------------------------------------------------------
     F. MOOD INTERPOLATION & RENDER LOOP (Paused when tab hidden)
     ------------------------------------------------------------------------ */
  function updateMood(dt) {
    const blend = Math.min(1, dt * 2.2);
    currentMood.topSky.lerp(targetMood.topSky, blend);
    currentMood.midValley.lerp(targetMood.midValley, blend);
    currentMood.lowValley.lerp(targetMood.lowValley, blend);
    currentMood.mistColor.lerp(targetMood.mistColor, blend);
    currentMood.fogColor.lerp(targetMood.fogColor, blend);
    currentMood.sunColor.lerp(targetMood.sunColor, blend);
    currentMood.hemiSky.lerp(targetMood.hemiSky, blend);
    currentMood.hemiGround.lerp(targetMood.hemiGround, blend);
    currentMood.gradeWarm.lerp(targetMood.gradeWarm, blend);
    currentMood.gradeCool.lerp(targetMood.gradeCool, blend);
    currentMood.photoTint.lerp(targetMood.photoTint, blend);
    currentMood.mistOpacity += (targetMood.mistOpacity - currentMood.mistOpacity) * blend;
    currentMood.fogDensity += (targetMood.fogDensity - currentMood.fogDensity) * blend;
    currentMood.sunIntensity += (targetMood.sunIntensity - currentMood.sunIntensity) * blend;
    currentMood.windStrength += (targetMood.windStrength - currentMood.windStrength) * blend;

    if (scene.fog) {
      scene.fog.color.copy(currentMood.fogColor);
      scene.fog.density = currentMood.fogDensity;
    }
    if (dirLight) {
      dirLight.color.copy(currentMood.sunColor);
      dirLight.intensity = currentMood.sunIntensity;
    }
    if (hemiLight) {
      hemiLight.color.copy(currentMood.hemiSky);
      hemiLight.groundColor.copy(currentMood.hemiGround);
    }
    if (sunGlowSprite) {
      sunGlowSprite.material.color.copy(currentMood.sunColor);
    }
    if (godRaysGroup) {
      godRaysGroup.children.forEach((ray) => {
        ray.material.color.copy(currentMood.sunColor);
      });
    }
    if (mistLayers.length > 0) {
      mistLayers.forEach((m) => {
        m.material.color.copy(currentMood.mistColor);
        m.material.opacity = Math.min(
          SCENE_TUNING.maxMistOpacity,
          currentMood.mistOpacity * m.userData.ratio
        );
      });
    }
    cropShaderUniforms.uWindStrength.value = currentMood.windStrength;
  }

  let lastTime = performance.now();
  function animate(now) {
    if (!webglAvailable || document.hidden) {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(animate);

    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = now * 0.001;

    updateMood(dt);

    // Smooth mouse parallax + clamped gentle drift so overscan edges never show
    mouse.x += (mouse.targetX - mouse.x) * 0.055;
    mouse.y += (mouse.targetY - mouse.y) * 0.055;

    const driftX = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.16;
    const driftY = prefersReducedMotion ? 0 : Math.cos(elapsed * 0.31) * 0.06;
    const parallaxX = prefersReducedMotion ? 0 : THREE.MathUtils.clamp(mouse.x * 0.32, -0.35, 0.35);
    const parallaxY = prefersReducedMotion ? 0 : THREE.MathUtils.clamp(mouse.y * 0.15, -0.18, 0.18);

    camera.position.set(
      scrollCam.x + driftX + parallaxX,
      scrollCam.y + driftY + parallaxY,
      scrollCam.z
    );
    camera.lookAt(parallaxX * 0.25, scrollCam.lookY, -1.5);

    if (depthPhotoMesh) {
      depthPhotoMesh.material.uniforms.uMouse.value.set(
        prefersReducedMotion ? 0 : mouse.x,
        prefersReducedMotion ? 0 : mouse.y
      );
    }

    if (!prefersReducedMotion) {
      mistLayers.forEach((m) => {
        m.position.x =
          m.userData.originX + Math.sin(elapsed * Math.abs(m.userData.speed) + m.userData.phase) * 2.1;
      });

      cloudLayers.forEach((c) => {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 16) c.position.x = -16;
      });

      if (godRaysGroup) {
        godRaysGroup.children.forEach((ray) => {
          ray.material.opacity =
            ray.userData.baseOpacity * (0.82 + 0.18 * Math.sin(elapsed * 0.45 + ray.userData.phase));
        });
      }

      if (pollenPoints) {
        const pos = pollenPoints.geometry.attributes.position;
        const seeds = pollenPoints.geometry.attributes.aSeed;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) + dt * 0.13;
          let x = pos.getX(i) + Math.sin(elapsed * 0.6 + seeds.getX(i)) * dt * 0.16;
          if (y > 4.2) y = -2.2;
          if (x > 8.5) x = -8.5;
          if (x < -8.5) x = 8.5;
          pos.setXY(i, x, y);
        }
        pos.needsUpdate = true;
      }

      if (rainPoints && rainPoints.geometry.drawRange.count > 0) {
        const drawCount = rainPoints.geometry.drawRange.count;
        const pos = rainPoints.geometry.attributes.position;
        const speedBoost = 0.8 + (currentRainfall / 2500) * 0.85;
        for (let i = 0; i < drawCount; i++) {
          let y = pos.getY(i) - rainVelocities[i] * speedBoost * dt;
          if (y < -2.5) y = 11.0;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    }

    cropShaderUniforms.uTime.value = elapsed;
    if (!prefersReducedMotion) {
      cropGrowElapsed += dt;
      cropShaderUniforms.uGrowTime.value = cropGrowElapsed;
    } else {
      cropShaderUniforms.uGrowTime.value = 10.0;
    }

    if (gradePass) {
      gradePass.uniforms.uTime.value = elapsed;
      gradePass.uniforms.uGrainAmount.value = prefersReducedMotion ? 0.0 : 0.02;
    }

    if (usePostProcessing && composer) {
      try {
        composer.render();
      } catch (err) {
        console.info('[AgroGuide] Post-processing render error; switching to standard renderer.');
        usePostProcessing = false;
        renderer.render(scene, camera);
      }
    } else {
      renderer.render(scene, camera);
    }
  }

  function startRenderLoop() {
    if (!rafId && webglAvailable && !document.hidden) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  }

  function onResize() {
    if (!webglAvailable || !renderer || !camera) return;
    isMobileDevice = window.innerWidth < 768;
    const width = window.innerWidth;
    const height = window.innerHeight;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fitPhotoPlaneToViewport();

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SCENE_TUNING.pixelRatioCap));

    if (composer) composer.setSize(width, height);
    if (bloomPass) bloomPass.resolution.set(width, height);
    if (gradePass) gradePass.uniforms.uResolution.value.set(width, height);
  }

  function enableWebGLFallback() {
    webglAvailable = false;
    document.body.classList.add('webgl-fallback');
    console.info('[AgroGuide] WebGL unavailable; displaying static photo/gradient fallback.');
  }

  function init(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      enableWebGLFallback();
      return;
    }

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      enableWebGLFallback();
    });

    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SCENE_TUNING.pixelRatioCap));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isMobileDevice;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    if (!DEBUG_DEPTH_VIEW) {
      scene.fog = new THREE.FogExp2(currentMood.fogColor.getHex(), currentMood.fogDensity);
    }

    camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(0, scrollCam.y, scrollCam.z);

    // Warm highlights, cool shadows hemisphere + sun key light + gentle rim light
    hemiLight = new THREE.HemisphereLight(currentMood.hemiSky, currentMood.hemiGround, 0.9);
    scene.add(hemiLight);

    dirLight = new THREE.DirectionalLight(currentMood.sunColor, currentMood.sunIntensity);
    dirLight.position.set(-9, 14, 7);
    if (!isMobileDevice) {
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.set(1024, 1024);
      dirLight.shadow.camera.near = 1;
      dirLight.shadow.camera.far = 40;
      dirLight.shadow.camera.left = -12;
      dirLight.shadow.camera.right = 12;
      dirLight.shadow.camera.top = 12;
      dirLight.shadow.camera.bottom = -12;
    }
    scene.add(dirLight);

    rimLight = new THREE.DirectionalLight(0x9bc4e8, 0.42);
    rimLight.position.set(8, 4, -5);
    scene.add(rimLight);

    buildGradientFallback();
    loadPhotoDepthLandscape();
    buildAtmosphere();
    buildRainSystem();
    buildForegroundSoil();

    setupPostProcessing(width, height);
    setupScrollCamera();

    window.addEventListener('pointermove', (e) => {
      mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.targetY = -(e.clientY / window.innerHeight - 0.5) * 2;
    });

    motionQuery.addEventListener('change', (event) => {
      prefersReducedMotion = event.matches;
      cropShaderUniforms.uReducedMotion.value = prefersReducedMotion ? 1.0 : 0.0;
      if (pollenPoints) {
        pollenPoints.material.opacity = prefersReducedMotion ? 0 : 0.55;
      }
      updateRainIntensity(currentRainfall);
    });

    // Pause rendering when browser tab is hidden to avoid unnecessary GPU work
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        startRenderLoop();
      }
    });

    window.addEventListener('resize', onResize);
    startRenderLoop();
  }

  return {
    init,
    setSeason(seasonName) {
      if (SEASON_MOODS[seasonName]) {
        targetMood = SEASON_MOODS[seasonName];
      }
    },
    setRainfall(rainfallMm) {
      updateRainIntensity(rainfallMm);
    },
    growCrop(crop) {
      buildInstancedCropField(crop);
    }
  };
})();

/* ==========================================================================
   5. MULTI-LANGUAGE (i18n), VOICE NARRATION & INTERACTIVE UI BINDINGS
   ========================================================================== */

/**
 * Safely reads saved language preference from localStorage.
 */
function loadSavedLanguage() {
  const map = getTranslationsMap();
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && map[saved]) return saved;
  } catch (_) {
    // localStorage blocked or unavailable; fall back cleanly to English
  }
  return 'en';
}

/**
 * Safely saves language choice in localStorage.
 */
function saveLanguage(lang) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch (_) {
    // Ignore storage errors silently
  }
}

/**
 * Finds a SpeechSynthesis voice matching the active language (e.g. kn-IN, hi-IN, en-IN).
 * Returns null if SpeechSynthesis is unavailable or no matching voice is installed.
 */
function getVoiceForSpeechLang(speechLang) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const targetLower = speechLang.toLowerCase();
    const shortLang = targetLower.split('-')[0];

    return (
      voices.find((v) => v.lang && v.lang.toLowerCase() === targetLower) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(shortLang + '-')) ||
      voices.find((v) => v.lang && v.lang.toLowerCase() === shortLang) ||
      null
    );
  } catch (_) {
    return null;
  }
}

function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (_) {
      // Ignore cancel errors
    }
  }
  appState.speakingCropId = null;
}

/**
 * Reads crop name, match score, and cultivation tip aloud in the selected language.
 */
function speakCropCard(cropId, cropName, score, tip) {
  const t = getLangPack();
  if (!t || typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    return;
  }

  const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const matchedVoice = getVoiceForSpeechLang(speechLang);
  if (!matchedVoice) return;

  // Clicking Listen while already speaking stops narration cleanly
  const wasSame = appState.speakingCropId === cropId && window.speechSynthesis.speaking;
  stopSpeech();
  if (wasSame) {
    renderResults(appState.recommendations);
    return;
  }

  try {
    const text = formatTemplate(t.speech_template, { crop: cropName, score, tip });
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = speechLang;
    utterance.voice = matchedVoice;
    utterance.rate = 0.96;

    appState.speakingCropId = cropId;
    renderResults(appState.recommendations);

    const resetState = () => {
      if (appState.speakingCropId === cropId) {
        appState.speakingCropId = null;
        renderResults(appState.recommendations);
      }
    };
    utterance.onend = resetState;
    utterance.onerror = resetState;

    window.speechSynthesis.speak(utterance);
  } catch (_) {
    appState.speakingCropId = null;
  }
}

/**
 * Applies the chosen language across all data-i18n elements, document lang,
 * dynamic rainfall/season readouts, result cards, and crop chips.
 */
function applyLanguage(lang) {
  const map = getTranslationsMap();
  const safeLang = map[lang] ? lang : 'en';
  const t = map[safeLang];
  if (!t) return;

  appState.lang = safeLang;
  saveLanguage(safeLang);
  stopSpeech();

  document.documentElement.lang = safeLang;
  if (t.meta && t.meta.pageTitle) {
    document.title = t.meta.pageTitle;
  }

  // Update every element carrying a data-i18n key
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const translated = getNestedValue(t, key);
    if (typeof translated === 'string') {
      el.textContent = translated;
    }
  });

  // Update localized aria-labels on interactive chrome
  const navToggle = document.getElementById('nav-toggle');
  if (navToggle && t.nav_toggle_aria) {
    navToggle.setAttribute('aria-label', t.nav_toggle_aria);
  }
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    if (t.lang_select_aria) langSelect.setAttribute('aria-label', t.lang_select_aria);
    langSelect.value = safeLang;
  }

  // Sync live rainfall badge & season hint in the selected language
  const rainfallOutput = document.getElementById('rainfall-value');
  if (rainfallOutput) {
    rainfallOutput.textContent = `${appState.rainfall} ${t.unit_mm || 'mm'}`;
  }
  const seasonHint = document.getElementById('season-hint');
  if (seasonHint && t.season_hints && t.season_hints[appState.season]) {
    seasonHint.textContent = t.season_hints[appState.season];
  }

  // Rebuild localized reason sentences and refresh results + crop chips immediately
  if (appState.recommendations.length > 0) {
    appState.recommendations = appState.recommendations.map((item) => ({
      ...item,
      reason: buildLocalizedReason(item.crop, appState, item.metrics, safeLang)
    }));
    renderResults(appState.recommendations);
  }
  renderCropChips();
}

/**
 * Renders the Top 3 Crop Recommendation cards into #results-grid.
 */
function renderResults(recommendations) {
  const grid = document.getElementById('results-grid');
  const summary = document.getElementById('results-summary');
  const voiceNote = document.getElementById('results-voice-note');
  const t = getLangPack();
  if (!grid || !t) return;

  grid.innerHTML = '';

  const speechLang = (t.meta && t.meta.speechLang) || 'en-IN';
  const matchedVoice = getVoiceForSpeechLang(speechLang);
  const synthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const voicesLoaded = synthSupported && window.speechSynthesis.getVoices().length > 0;
  const showListenBtn = Boolean(matchedVoice);

  if (voiceNote) {
    if (!synthSupported || (voicesLoaded && !matchedVoice)) {
      voiceNote.textContent = t.voice_unavailable;
      voiceNote.hidden = false;
    } else {
      voiceNote.hidden = true;
    }
  }

  if (!recommendations || recommendations.length === 0) {
    if (summary) summary.textContent = t.results_empty;
    const emptyEl = document.createElement('div');
    emptyEl.className = 'glass-card results-empty-msg';
    emptyEl.textContent = t.results_empty;
    grid.appendChild(emptyEl);
    return;
  }

  if (summary) {
    summary.textContent = formatTemplate(t.results_summary_tpl, {
      soil: t.soils[appState.soil] || appState.soil,
      season: t.seasons[appState.season] || appState.season,
      rainfall: appState.rainfall,
      unit: t.unit_mm || 'mm',
      water: t.water_levels[appState.water] || appState.water
    });
  }

  recommendations.forEach((item, index) => {
    const { crop, score, reason } = item;
    const cropInfo = (t.crops && t.crops[crop.id]) || {
      name: crop.name,
      duration: crop.duration,
      tip: crop.tip
    };
    const isSelected = crop.id === appState.activeCropId;
    const isSpeaking = appState.speakingCropId === crop.id;

    // Semantic article card (so Listen <button> is never nested inside another <button>)
    const card = document.createElement('article');
    card.className = `glass-card result-card${isSelected ? ' is-selected' : ''}`;
    card.setAttribute('role', 'listitem');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-pressed', String(isSelected));
    card.setAttribute('aria-label', `${cropInfo.name} - ${formatTemplate(t.match_suffix, { score })}`);

    const rankText = index === 0 ? t.rank_best : formatTemplate(t.rank_other, { rank: index + 1 });
    const matchText = formatTemplate(t.match_suffix, { score });

    card.innerHTML = `
      <div class="result-top">
        <span class="rank-pill">${rankText}</span>
        <span class="growing-status">${isSelected ? t.status_growing : t.status_preview}</span>
      </div>

      <div class="crop-header">
        <span class="crop-swatch" style="background-color: ${crop.colour};" aria-hidden="true"></span>
        <h3 class="crop-name">${cropInfo.name}</h3>
      </div>

      <div>
        <div class="match-row">
          <span>${t.label_suitability}</span>
          <span class="match-percent">${matchText}</span>
        </div>
        <div
          class="match-bar-track"
          role="progressbar"
          aria-valuenow="${score}"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-label="${cropInfo.name} ${matchText}"
        >
          <div class="match-bar-fill" style="width: ${score}%;"></div>
        </div>
      </div>

      <p class="crop-reason">${reason}</p>

      <div class="crop-meta">
        <span><strong>${t.label_duration}</strong> ${cropInfo.duration}</span>
        <span><strong>${t.label_tip}</strong> ${cropInfo.tip}</span>
      </div>

      <div class="result-footer-row">
        <span class="grow-action-hint">
          ${isSelected ? t.hint_growing_now : t.hint_click_grow}
        </span>
        ${
          showListenBtn
            ? `<button type="button" class="listen-btn${isSpeaking ? ' is-speaking' : ''}" aria-label="${t.btn_listen}: ${cropInfo.name}">
                 <span aria-hidden="true">🔊</span>
                 <span>${isSpeaking ? t.btn_listening : t.btn_listen}</span>
               </button>`
            : ''
        }
      </div>
    `;

    const listenBtn = card.querySelector('.listen-btn');
    if (listenBtn) {
      listenBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        speakCropCard(crop.id, cropInfo.name, score, cropInfo.tip);
      });
    }

    card.addEventListener('click', () => {
      selectActiveCrop(crop.id);
    });

    card.addEventListener('keydown', (e) => {
      if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        selectActiveCrop(crop.id);
      }
    });

    grid.appendChild(card);
  });
}

/**
 * Renders clickable chips for every crop in CROPS inside #crop-chips.
 */
function renderCropChips() {
  const container = document.getElementById('crop-chips');
  const t = getLangPack();
  if (!container || !t) return;

  container.innerHTML = '';

  CROPS.forEach((crop) => {
    const cropInfo = (t.crops && t.crops[crop.id]) || { name: crop.name };
    const isActive = crop.id === appState.activeCropId;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `crop-chip${isActive ? ' is-active' : ''}`;
    chip.setAttribute('role', 'listitem');
    chip.setAttribute('aria-pressed', String(isActive));
    chip.setAttribute('aria-label', `${cropInfo.name} (${t.status_preview})`);

    chip.innerHTML = `
      <span class="chip-dot" style="background-color: ${crop.colour};" aria-hidden="true"></span>
      <span>${cropInfo.name}</span>
    `;

    chip.addEventListener('click', () => {
      selectActiveCrop(crop.id);
    });

    container.appendChild(chip);
  });
}

/**
 * Selects a crop by stable ID, updates active UI highlights, and grows it in 3D.
 */
function selectActiveCrop(cropId) {
  const crop = CROPS.find((c) => c.id === cropId);
  if (!crop) return;

  appState.activeCropId = crop.id;
  AgroScene3D.growCrop(crop);

  if (appState.recommendations.length > 0) {
    renderResults(appState.recommendations);
  }
  renderCropChips();
}

/**
 * Runs the scoring engine for current form state, updates results, and grows #1 crop.
 */
function runRecommendation(scrollToResults = false) {
  const topThree = getTopRecommendations({
    soil: appState.soil,
    season: appState.season,
    rainfall: appState.rainfall,
    water: appState.water
  });

  appState.recommendations = topThree;
  if (topThree.length > 0) {
    appState.activeCropId = topThree[0].crop.id;
    AgroScene3D.growCrop(topThree[0].crop);
  }

  renderResults(topThree);
  renderCropChips();

  if (scrollToResults) {
    const resultsSection = document.getElementById('results');
    if (resultsSection) {
      resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

/**
 * Populates the language switcher dropdown dynamically from window.TRANSLATIONS
 * so adding a new language object to translations.js appears automatically.
 */
function initLanguageSwitcher() {
  const langSelect = document.getElementById('lang-select');
  const map = getTranslationsMap();
  if (!langSelect) return;

  langSelect.innerHTML = '';
  Object.keys(map).forEach((code) => {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = (map[code].meta && map[code].meta.nativeName) || code.toUpperCase();
    langSelect.appendChild(opt);
  });

  langSelect.addEventListener('change', (e) => {
    applyLanguage(e.target.value);
  });
}

/**
 * Sets up navigation drawer, language switcher, form inputs, and 3D scene on load.
 */
function initApp() {
  // Initialize 3D landscape canvas
  AgroScene3D.init('agro-canvas');
  AgroScene3D.setSeason(appState.season);
  AgroScene3D.setRainfall(appState.rainfall);

  // Language switcher & saved preference
  initLanguageSwitcher();
  appState.lang = loadSavedLanguage();

  // Re-evaluate voice availability once browser voices finish loading asynchronously
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      if (appState.recommendations.length > 0) {
        renderResults(appState.recommendations);
      }
    });
  }

  // Mobile navigation toggle
  const navToggle = document.getElementById('nav-toggle');
  const navMenu = document.getElementById('nav-menu');
  if (navToggle && navMenu) {
    navToggle.addEventListener('click', () => {
      const expanded = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!expanded));
      navMenu.classList.toggle('is-open', !expanded);
    });

    navMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navToggle.setAttribute('aria-expanded', 'false');
        navMenu.classList.remove('is-open');
      });
    });
  }

  // Soil dropdown listener (uses stable soil ID)
  const soilSelect = document.getElementById('soil-select');
  if (soilSelect) {
    appState.soil = soilSelect.value;
    soilSelect.addEventListener('change', (e) => {
      appState.soil = e.target.value;
    });
  }

  // Season toggle buttons (update 3D atmosphere & localized hint immediately)
  const seasonButtons = document.querySelectorAll('[data-season]');
  const seasonHint = document.getElementById('season-hint');
  seasonButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const selectedSeason = btn.dataset.season;
      appState.season = selectedSeason;

      seasonButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });

      const t = getLangPack();
      if (seasonHint && t && t.season_hints && t.season_hints[selectedSeason]) {
        seasonHint.textContent = t.season_hints[selectedSeason];
      }

      AgroScene3D.setSeason(selectedSeason);
    });
  });

  // Rainfall slider (updates localized readout & 3D rain particles live)
  const rainfallSlider = document.getElementById('rainfall-slider');
  const rainfallOutput = document.getElementById('rainfall-value');
  if (rainfallSlider && rainfallOutput) {
    const syncRainfall = () => {
      const val = Number(rainfallSlider.value);
      appState.rainfall = val;
      const t = getLangPack();
      rainfallOutput.textContent = `${val} ${(t && t.unit_mm) || 'mm'}`;
      AgroScene3D.setRainfall(val);
    };
    rainfallSlider.addEventListener('input', syncRainfall);
    syncRainfall();
  }

  // Water availability toggle buttons
  const waterButtons = document.querySelectorAll('[data-water]');
  waterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.water = Number(btn.dataset.water);
      waterButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  // Form submission triggers scoring, updates cards, and grows top #1 crop
  const cropForm = document.getElementById('crop-form');
  if (cropForm) {
    cropForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runRecommendation(true);
    });
  }

  // Apply initial language & generate initial top 3 recommendations
  runRecommendation(false);
  applyLanguage(appState.lang);

  // Fade out loading screen shortly after scene initialization
  const loadingScreen = document.getElementById('loading-screen');
  if (loadingScreen) {
    window.setTimeout(() => {
      loadingScreen.classList.add('is-hidden');
    }, 450);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
}

export { CROPS, scoreCrop, getTopRecommendations, applyLanguage };
