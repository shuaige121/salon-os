/* Salon OS · basic PWA service worker (C1 foundation).
 *
 * Rationale:
 *   next-pwa / @serwist/next don't yet play cleanly with @opennextjs/cloudflare
 *   (ESM worker + Cloudflare edge). To unblock Phase 1 we ship a minimal
 *   hand-rolled SW that satisfies installability (scope + fetch handler) and
 *   caches static assets. Upgrade to Workbox / Serwist lands in C7 once the
 *   build pipeline stabilises.
 */
const CACHE = 'salon-os-v1';
const CORE_ASSETS = ['/', '/manifest.json', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Network-first for navigations (keeps app fresh), cache-first for assets.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match(req) || caches.match('/'))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
