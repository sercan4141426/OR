/* OrthoRehab AI service worker: offline app shell + cached MediaPipe runtime/model. */
const VERSION = 'orthorehab-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isModel = url.hostname === 'storage.googleapis.com' && url.pathname.includes('mediapipe-models');
  if (!sameOrigin && !isModel) return;
  // the v2/v3/v4 previews under ./v2/, ./v3/ and ./v4/ have their own service workers
  if (sameOrigin && ['./v2/', './v3/', './v4/'].some((p) => url.pathname.startsWith(new URL(p, self.location).pathname))) return;

  // HTML: network first so updates arrive quickly, cache fallback offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }
  // Static assets, WASM, models: cache first (hashed / versioned files).
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
