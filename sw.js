// AgroGuide Service Worker — Base-aware offline cache for app shell, translations, and static datasets
const CACHE_NAME = 'agroguide-v17';
const SW_BASE_URL = new URL('./', self.location.href);
const SW_SCOPE_PATH = SW_BASE_URL.pathname.endsWith('/')
  ? SW_BASE_URL.pathname
  : `${SW_BASE_URL.pathname}/`;
const swUrl = (relPath) =>
  new URL(String(relPath || '').replace(/^\/+/, ''), SW_BASE_URL).pathname;
const INDEX_CACHE_KEY = swUrl('index.html');
const ROOT_CACHE_KEY = swUrl('./');

const STATIC_ASSETS = [
  ROOT_CACHE_KEY,
  INDEX_CACHE_KEY,
  swUrl('404.html'),
  swUrl('style.css'),
  swUrl('translations.js'),
  swUrl('market_intel.js'),
  swUrl('soil_interpreter.js'),
  swUrl('cultivation_advisor.js'),
  swUrl('harvest_market_advisor.js'),
  swUrl('voice_assistant.js'),
  swUrl('script.js'),
  swUrl('data/crops.json'),
  swUrl('data/districts.json'),
  swUrl('data/locations.json'),
  swUrl('data/market_config.json'),
  swUrl('data/prices.json'),
  swUrl('data/calendar.json'),
  swUrl('data/irrigation.json'),
  swUrl('data/diseases.json'),
  swUrl('data/schemes.json'),
  swUrl('assets/landscape.jpg')
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await Promise.all(
          STATIC_ASSETS.map(async (assetPath) => {
            try {
              const req =
                typeof Request === 'function'
                  ? new Request(assetPath, { cache: 'reload' })
                  : assetPath;
              const res = await fetch(req);
              if (res && res.ok) {
                await cache.put(assetPath, res);
              }
            } catch (_) {}
          })
        );
      } catch (_) {}
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== SW_BASE_URL.origin) return;
  if (reqUrl.pathname === swUrl('sw.js')) return;
  if (reqUrl.pathname.startsWith('/api/') || reqUrl.pathname.startsWith(swUrl('api/'))) return;

  const scopeNoSlash = SW_SCOPE_PATH.replace(/\/+$/, '') || '/';
  if (reqUrl.pathname !== scopeNoSlash && !reqUrl.pathname.startsWith(SW_SCOPE_PATH)) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const clone = networkRes.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => {
                cache.put(INDEX_CACHE_KEY, clone.clone()).catch(() => {});
                cache.put(ROOT_CACHE_KEY, clone).catch(() => {});
              })
              .catch(() => {});
          }
          return networkRes;
        })
        .catch(async () => {
          const hit =
            (await caches.match(INDEX_CACHE_KEY, { ignoreSearch: true })) ||
            (await caches.match(ROOT_CACHE_KEY, { ignoreSearch: true }));
          return hit || (typeof Response === 'function' ? Response.error() : undefined);
        })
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
      .catch(async () => {
        const hit =
          (await caches.match(event.request)) ||
          (await caches.match(reqUrl.pathname, { ignoreSearch: true }));
        return hit || (typeof Response === 'function' ? Response.error() : undefined);
      })
  );
});
