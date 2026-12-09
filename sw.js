// AgroGuide Service Worker — Offline cache for app shell, translations, and static datasets
const CACHE_NAME = 'agroguide-v11';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/translations.js',
  '/market_intel.js',
  '/soil_interpreter.js',
  '/cultivation_advisor.js',
  '/harvest_market_advisor.js',
  '/voice_assistant.js',
  '/script.js',
  '/data/crops.json',
  '/data/districts.json',
  '/data/locations.json',
  '/data/market_config.json',
  '/data/calendar.json',
  '/data/irrigation.json',
  '/data/diseases.json',
  '/data/schemes.json',
  '/assets/landscape.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  if (reqUrl.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkRes) => {
        if (networkRes && networkRes.ok) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => caches.match(event.request))
  );
});
