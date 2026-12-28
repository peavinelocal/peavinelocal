/* Peavine Local: keeps a copy of the app on the phone so it opens with or without a signal.
   With a connection it loads the newest version and refreshes the saved copy.
   Without one (or on a very slow one) it opens from the saved copy.
   Items and photos are not handled here; they already live on the phone. */
const CACHE = 'peavine-local-app-v2';
const FONTS = 'peavine-local-fonts-v1';
const APP_FILES = ['./', 'index.html', 'sortable.min.js', 'cropper.min.js', 'cropper.min.css'];
const SLOW_MS = 3500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_FILES.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) event.respondWith(newestThenSaved(req));
  else if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) event.respondWith(savedThenNetwork(req));
});

async function newestThenSaved(req) {
  const cache = await caches.open(CACHE);
  let saved = await cache.match(req, { ignoreSearch: true });
  if (!saved && req.mode === 'navigate') saved = await cache.match('./');
  const fresh = fetch(req.url, { cache: 'no-cache' }).then(async (res) => {
    if (res && res.ok) await cache.put(req.url, res.clone());
    return res;
  });
  if (!saved) return fresh;
  try {
    const res = await Promise.race([
      fresh,
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow connection')), SLOW_MS)),
    ]);
    return res && res.ok ? res : saved;
  } catch (err) {
    fresh.catch(() => {});
    return saved;
  }
}

async function savedThenNetwork(req) {
  const cache = await caches.open(FONTS);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
  return res;
}
