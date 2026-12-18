/* Smart Teacher Studio Mobile — PWA Service Worker (Network-First App Shell) */
const CACHE_NAME = 'sts-mobile-pwa-v20261218m1';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './qr.js',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never intercept cross-origin APIs (Google, NEIS) or local /api/ endpoints
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;

  // Network-first so GitHub Pages updates apply immediately, falling back to cache offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          const cleanUrl = new URL(req.url);
          cleanUrl.search = '';
          caches.open(CACHE_NAME).then((cache) => cache.put(cleanUrl.toString(), copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cleanUrl = new URL(req.url);
        cleanUrl.search = '';
        const cached = await caches.match(cleanUrl.toString(), { ignoreSearch: true });
        if (cached) return cached;
        if (req.mode === 'navigate') {
          const fallback = await caches.match('./index.html', { ignoreSearch: true });
          if (fallback) return fallback;
        }
        return new Response('오프라인 상태입니다. 네트워크 연결 후 다시 시도해 주세요.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetTab = (event.notification.data && event.notification.data.tab) || 'todos';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          try { client.postMessage({ type: 'OPEN_TAB', tab: targetTab }); } catch {}
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(`./?tab=${encodeURIComponent(targetTab)}`);
      }
    })
  );
});
