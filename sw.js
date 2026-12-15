const CACHE_NAME = 'jpmine-shell-v48';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=48',
  './css/style.css?v=48',
  './js/config.js?v=48',
  './js/app.js?v=48',
  './日麥商標.png',
  './data/slide-1.jpg?v=48',
  './data/slide-2.jpg?v=48',
  './data/slide-3.jpg?v=48',
  './data/slide-4.jpg?v=48'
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
          .filter((k) => k !== CACHE_NAME)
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

  // 跨網域外部圖片與 API 交由瀏覽器原生載入，避免 no-cors 不透明快取導致圖片失敗
  if (url.origin !== self.location.origin) {
    return;
  }

  // 網頁主架構（index.html）：優先取最新版（2.5 秒逾時改讀快取）
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetch(req, { cache: 'no-cache', signal: AbortSignal.timeout(2500) });
          if (fresh && fresh.ok) {
            cache.put('./index.html', fresh.clone());
            return fresh;
          }
        } catch (_) {}
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      })
    );
    return;
  }

  // 同源帶版本號靜態檔
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req, { cache: 'no-cache' });
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      } catch (_) {
        return Response.error();
      }
    })
  );
});
