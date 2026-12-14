const CACHE_NAME = 'jpmine-shell-v43';
const IMG_CACHE = 'jpmine-images-v43';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=43',
  './css/style.css?v=43',
  './js/config.js?v=43',
  './js/app.js?v=43',
  './日麥商標.png',
  './data/slide-1.jpg?v=43',
  './data/slide-2.jpg?v=43',
  './data/slide-3.jpg?v=43',
  './data/slide-4.jpg?v=43'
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

  // Firebase 即時資料庫與代理請求直接走網路
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit.googleapis.com') ||
    url.hostname.includes('r.jina.ai') ||
    url.hostname.includes('codetabs.com') ||
    url.hostname.includes('allorigins.win')
  ) {
    return;
  }

  // 外部圖片：Cache-First（有快取直接秒讀）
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

  // 同源核心檔案：Stale-While-Revalidate（0ms 立即回傳快取，同時背景抓新版）
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req) || await cache.match(req, { ignoreSearch: true });
        const fetchPromise = fetch(req, { cache: 'no-cache' })
          .then((fresh) => {
            if (fresh && fresh.ok) cache.put(req, fresh.clone());
            return fresh;
          })
          .catch(() => null);

        return cached || (await fetchPromise) || Response.error();
      })
    );
  }
});
