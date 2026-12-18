const CACHE_NAME = 'jpmine-shell-v51';
const IMAGE_CACHE_NAME = 'jpmine-images-v1';
const MAX_CACHED_IMAGES = 250;

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=51',
  './css/style.css?v=51',
  './js/config.js?v=51',
  './js/app.js?v=51',
  './日麥商標.png',
  './data/slide-1.jpg?v=51',
  './data/slide-2.jpg?v=51',
  './data/slide-3.jpg?v=51',
  './data/slide-4.jpg?v=51'
];

const isExternalImageRequest = (req, url) => {
  if (req.destination === 'image') return true;
  if (url.hostname === 'wsrv.nl') return true;
  if (url.hostname.endsWith('googleusercontent.com') && !url.hostname.includes('firebase')) return true;
  if (/\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(url.pathname)) return true;
  return false;
};

const trimImageCache = async (cache) => {
  try {
    const keys = await cache.keys();
    if (keys.length > MAX_CACHED_IMAGES) {
      const removeCount = keys.length - MAX_CACHED_IMAGES;
      for (let i = 0; i < removeCount; i++) {
        await cache.delete(keys[i]);
      }
    }
  } catch (_) {}
};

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
          .filter((k) => k !== CACHE_NAME && k !== IMAGE_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'DELETE_CACHED_IMAGE' && data.url) {
    event.waitUntil(
      caches.open(IMAGE_CACHE_NAME)
        .then((cache) => cache.delete(data.url))
        .catch(() => {})
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (!url.protocol.startsWith('http')) return;

  // 外部圖片：Cache-First 離線永久快取（含 Google Sites 簽章圖、wsrv.nl 備援圖與其他圖床）
  if (url.origin !== self.location.origin) {
    if (!isExternalImageRequest(req, url)) return;
    const cacheKey = req.url;

    event.respondWith(
      caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;

        try {
          const fresh = await fetch(req);
          if (fresh && (fresh.ok || fresh.type === 'opaque')) {
            const isValidType =
              fresh.type === 'opaque' ||
              (fresh.headers.get('content-type') || '').startsWith('image/');
            if (isValidType) {
              cache.put(cacheKey, fresh.clone())
                .then(() => trimImageCache(cache))
                .catch(() => {});
            }
          }
          return fresh;
        } catch (_) {
          return Response.error();
        }
      })
    );
    return;
  }

  // HTML 主頁面：連線優先，斷網秒回快取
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

  // 同網域靜態資源（含輪播圖）：快取優先，若 ./data/ 帶時間戳且離線則忽略查詢參數回傳快取圖
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req, { cache: 'no-cache' });
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone());
          return fresh;
        }
      } catch (_) {}
      if (url.pathname.includes('/data/')) {
        const fuzzy = await cache.match(req, { ignoreSearch: true });
        if (fuzzy) return fuzzy;
      }
      return Response.error();
    })
  );
});
