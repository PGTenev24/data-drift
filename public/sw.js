/* Service worker: офлайн страница, кеш на статични файлове и публични данни. */
const VERSION = 'v2';
const STATIC_CACHE = `pbg-static-${VERSION}`;
const PAGES_CACHE = `pbg-pages-${VERSION}`;
const API_CACHE = `pbg-api-${VERSION}`;
const TILES_CACHE = `pbg-tiles-${VERSION}`;
const ALL_CACHES = [STATIC_CACHE, PAGES_CACHE, API_CACHE, TILES_CACHE];

const OFFLINE_URL = '/offline.html';
const PRECACHE = [
  OFFLINE_URL,
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

// Само тези публични данни се кешират; всичко друго от /api/ е само през мрежата.
const PUBLIC_API = ['/api/zones', '/api/municipalities'];
// Настройките носят часа на сървъра — винаги от мрежата, кешът е само за офлайн.
const FRESH_API = ['/api/config'];
// Само публичните страници се пазят за офлайн; личните (история, коли, админ…) — никога.
const PUBLIC_PAGES = ['/', '/zones', '/login', '/register'];
const TILE_HOST = 'tile.openstreetmap.org';
const TILE_LIMIT = 300;

// Инсталиране: записва офлайн страницата и иконите.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

// Активиране: трие кешовете от стари версии и поема отворените страници.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !ALL_CACHES.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Пази отговора в кеша само ако е успешен (или „непрозрачен“ за плочките).
async function put(cacheName, request, response) {
  if (response && (response.ok || response.type === 'opaque')) {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  }
  return response;
}

// Първо кеш, при липса — мрежа.
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request, { cacheName });
  if (cached) return cached;
  const response = await fetch(request);
  return put(cacheName, request, response);
}

// Първо мрежа; при грешка — кеширана страница или офлайн страницата.
async function networkFirstPage(request) {
  try {
    const response = await fetch(request);
    // Само успешни страници; пренасочвания и грешки не се запазват.
    const path = new URL(request.url).pathname;
    if (response.ok && response.type === 'basic' && PUBLIC_PAGES.includes(path)) {
      await put(PAGES_CACHE, request, response);
    }
    return response;
  } catch {
    const cached = await caches.match(request, { cacheName: PAGES_CACHE });
    if (cached) return cached;
    const offline = await caches.match(OFFLINE_URL);
    return offline || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

// Първо мрежа; кешираният отговор е само за офлайн.
async function networkFirstApi(request) {
  try {
    const response = await fetch(request);
    return response.ok ? put(API_CACHE, request, response) : response;
  } catch {
    const cached = await caches.match(request, { cacheName: API_CACHE });
    return cached || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}

// Връща кеширания отговор веднага и обновява кеша във фонов режим.
async function staleWhileRevalidate(request, cacheName) {
  const cached = await caches.match(request, { cacheName });
  const refresh = fetch(request)
    .then((response) => (response.ok ? put(cacheName, request, response) : response))
    .catch(() => null);
  if (cached) return cached;
  const fresh = await refresh;
  return fresh || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
}

// Плочки: кеш първо, като пази най-много TILE_LIMIT записа (трие най-старите).
async function tile(request) {
  const cached = await caches.match(request, { cacheName: TILES_CACHE });
  if (cached) return cached;
  const response = await fetch(request);
  await put(TILES_CACHE, request, response);
  const cache = await caches.open(TILES_CACHE);
  const keys = await cache.keys();
  if (keys.length > TILE_LIMIT) {
    await Promise.all(keys.slice(0, keys.length - TILE_LIMIT).map((k) => cache.delete(k)));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Плочки на картата.
  if (url.hostname.endsWith(TILE_HOST)) {
    event.respondWith(tile(request).catch(() => Response.error()));
    return;
  }

  // Всичко останало — само от същия адрес.
  if (url.origin !== self.location.origin) return;

  // API: само публичните данни се кешират, личните са винаги през мрежата.
  if (url.pathname.startsWith('/api/')) {
    if (FRESH_API.includes(url.pathname)) event.respondWith(networkFirstApi(request));
    else if (PUBLIC_API.includes(url.pathname)) event.respondWith(staleWhileRevalidate(request, API_CACHE));
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
  }
});

// Докосване на известие: затваря го и показва отворен прозорец или отваря нов.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          if ('navigate' in client && new URL(client.url).pathname !== target) client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
