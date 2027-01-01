// עבודה בלי רשת: קודם מהרשת (כדי לקבל עדכונים), ובלי רשת מהמטמון
const CACHE = 'closet-v40';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'seed.json', 'css/styles.css', 'icons/icon-180.png',
  ...['app', 'api-core', 'backend', 'camera', 'cloud', 'on-me', 'constants', 'db', 'garment-art', 'images', 'lookbook', 'renderer', 'state', 'ui', 'validate', 'weather',
    'engine/brief', 'engine/advisor', 'engine/shades', 'views/advisor', 'engine/chat', 'engine/color', 'engine/pairings', 'engine/rules', 'engine/recommend', 'engine/scoring', 'views/brief', 'views/closet', 'views/deck', 'views/profile']
    .map((name) => `js/${name}.js`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: תמיד לבדוק מול השרת, כדי לא לערבב קבצים ישנים וחדשים
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
