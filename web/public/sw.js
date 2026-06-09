/* Salon OS · basic PWA service worker (C1 foundation).
 *
 * Rationale:
 *   next-pwa / @serwist/next don't yet play cleanly with @opennextjs/cloudflare
 *   (ESM worker + Cloudflare edge). To unblock Phase 1 we ship a minimal
 *   hand-rolled SW that satisfies installability (scope + fetch handler) and
 *   caches static assets. Upgrade to Workbox / Serwist lands in C7 once the
 *   build pipeline stabilises.
 */
const CACHE = 'salon-os-v2';
// Precache CONCRETE localized shells. NOT '/', which 307-redirects to a locale
// and would cache as an unusable redirect/opaque response. `start_url` is /zh-CN.
const CORE_ASSETS = ['/zh-CN', '/en', '/manifest.json', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // Add individually (allSettled) so one missing asset can't abort the whole
    // precache the way an atomic cache.addAll() would.
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((asset) => cache.add(asset)))
    )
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

  // Navigations: network-first to stay fresh; offline → cached page, else the
  // matching localized shell. (The old `caches.match(req) || caches.match('/')`
  // was dead code — caches.match returns a Promise, always truthy.)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        const shell = url.pathname.startsWith('/en') ? '/en' : '/zh-CN';
        return (await caches.match(shell)) || Response.error();
      })
    );
    return;
  }

  // Immutable, content-hashed build assets → cache-first (safe, never stale).
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Everything else (RSC payloads, JSON, images) → network-first so a deploy
  // isn't masked by a permanently-cached old response; fall back to cache offline.
  event.respondWith(fetch(req).catch(() => caches.match(req)));
});
