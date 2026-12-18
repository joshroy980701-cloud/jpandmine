const CACHE_NAME = 'jpmine-shell-v52';
const IMAGE_CACHE_NAME = 'jpmine-images-v1';
const MAX_CACHED_IMAGES = 250;

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=52',
  './css/style.css?v=52',
  './js/config.js?v=52',
  './js/app.js?v=52',
  './日麥商標.png',
  './data/slide-1.jpg?v=52',
  './data/slide-2.jpg?v=52',
  './data/slide-3.jpg?v=52',
  './data/slide-4.jpg?v=52'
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
