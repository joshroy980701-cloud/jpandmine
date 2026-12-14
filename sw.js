const CACHE_NAME = 'jpmine-shell-v39';
const IMG_CACHE = 'jpmine-images-v39';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=39',
  './css/style.css?v=39',
  './js/config.js?v=39',
  './js/app.js?v=39',
  './日麥商標.jpg',
  './data/slide-1.jpg?v=39',
  './data/slide-2.jpg?v=39',
  './data/slide-3.jpg?v=39',
  './data/slide-4.jpg?v=39'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== IMG_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit.googleapis.com') ||
    url.hostname.includes('r.jina.ai') ||
    url.hostname.includes('codetabs.com') ||
    url.hostname.includes('allorigins.win') ||
    url.hostname.includes('calendar.google.com')
  ) {
    return;
  }

  // 外部圖片快取優先
  if (
    req.destination === 'image' ||
    url.hostname.includes('googleusercontent.com') ||
    url.hostname.includes('wsrv.nl')
  ) {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) {
            cache.put(req, res.clone());
          }
          return res;
        } catch (_) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // 同源網頁與腳本改採 Network-First，確保 AppMint 每次都能拿到最新版本
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetch(req, { cache: 'no-cache' });
          if (fresh && fresh.ok) cache.put(req, fresh.clone());
          return fresh;
        } catch (_) {
          return (await cache.match(req)) || Response.error();
        }
      })
    );
  }
});
