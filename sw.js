const CACHE_NAME = 'jpmine-shell-v45';
const IMG_CACHE = 'jpmine-images-v45';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=45',
  './css/style.css?v=45',
  './js/config.js?v=45',
  './js/app.js?v=45',
  './日麥商標.png',
  './data/slide-1.jpg?v=45',
  './data/slide-2.jpg?v=45',
  './data/slide-3.jpg?v=45',
  './data/slide-4.jpg?v=45'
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

  // 網頁主架構（index.html）：優先取最新版（2.5 秒逾時改讀快取），確保版本號即時更新
  if (
    url.origin === self.location.origin &&
    (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html'))
  ) {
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

  // 同源帶版本號靜態檔：嚴格比對完整網址（不忽略 ?v= 參數）
  if (url.origin === self.location.origin) {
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
  }
});
