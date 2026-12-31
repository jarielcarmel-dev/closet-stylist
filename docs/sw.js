// עבודה בלי רשת: קודם מהרשת (כדי לקבל עדכונים), ובלי רשת מהמטמון
const CACHE = 'closet-v6';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'seed.json', 'css/styles.css', 'icons/icon-180.png',
  ...['app', 'api-core', 'backend', 'camera', 'on-me', 'constants', 'db', 'figure', 'garment-art', 'renderer', 'state', 'ui', 'validate',
    'engine/brief', 'engine/chat', 'engine/recommend', 'engine/scoring', 'views/brief', 'views/closet', 'views/deck', 'views/profile']
    .map((name) => `js/${name}.js`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
