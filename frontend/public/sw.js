/*
 * Bizora Service Worker — App-Shell Offline Support + Safe Financial Updates
 *
 * Caching policy:
 *  - App shell & static assets (HTML, hashed JS/CSS, icons, images): cached for offline launch.
 *  - ALL /api/* calls, Firebase/Google Auth calls, and non-GET requests: STRICTLY network-only.
 *    Financial postings, invoices, payments, and inventory mutations never queue or fake success offline.
 *  - Updates wait cleanly until the user clicks "Refresh when ready" (SKIP_WAITING message),
 *    so active invoice/expense forms are never interrupted.
 */

const CACHE_NAME = 'bizora-shell-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME && k.startsWith('bizora-')).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isBypassRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname === '/sw.js') return true;
  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Strictly network-only for APIs, auth, third-party origins, and mutations
  if (isBypassRequest(request, url)) {
    return;
  }

  // Navigation requests (SPA pages): network-first, fall back to cached shell, then offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Only app routes (no file extension) refresh the cached shell; other HTML files never replace it.
          // Only the app's own routes refresh the cached shell. Static pages (landing pages, files) never do.
          const path = new URL(request.url).pathname;
          const isAppRoute = path === '/' || path.startsWith('/app') || ['/login', '/register', '/reset-password', '/reviews'].includes(path);
          if (res && res.ok && isAppRoute) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cachedShell = (await caches.match('/index.html')) || (await caches.match('/'));
          if (cachedShell) return cachedShell;
          return (await caches.match('/offline.html')) || new Response('Offline', { status: 503 });
        })
    );
    return;
  }

  // Static assets (JS/CSS/images/icons/manifest): cache-first with background refresh
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
