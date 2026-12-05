/* Service worker: офлайн страница, кеш на статични файлове и публични данни (без плочки на картата — те не се прихващат).
 * Страниците (HTML) не се кешират никога — съдържат името на влезлия потребител (виж sw-routes.js). */
importScripts('/sw-routes.js');
const { strategyFor, cacheKeyFor } = SW_ROUTES;

// Нова версия = нови кешове; старите се трият при активиране. skipWaiting + clients.claim: новият worker поема
// при следващото отваряне (страниците са само през мрежата, затова няма риск от смесване на версии).
const VERSION = 'v9';
const STATIC_CACHE = `pbg-static-${VERSION}`;
const API_CACHE = `pbg-api-${VERSION}`;
// Кешът на страници (pbg-pages-*) вече не се ползва; старите версии се трият при активиране.
const ALL_CACHES = [STATIC_CACHE, API_CACHE];
// Горна граница на записите в статичния кеш (без предварително заредените); най-старите се изхвърлят.
const MAX_STATIC_ENTRIES = 120;

const OFFLINE_URL = '/offline.html';
const PRECACHE = [
  OFFLINE_URL,
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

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

// Пази отговора в кеша само ако е успешен.
async function put(cacheName, request, response) {
  if (response && response.ok) {
    const cache = await caches.open(cacheName);
    await cache.put(cacheKeyFor(request.url), response.clone());
  }
  return response;
}

// Изхвърля най-старите записи (редът на cache.keys() е по време на добавяне), без предварително заредените.
async function trimStatic() {
  const cache = await caches.open(STATIC_CACHE);
  const keys = await cache.keys();
  const pre = new Set(PRECACHE.map((p) => new URL(p, self.location.origin).href));
  const evictable = keys.filter((k) => !pre.has(k.url));
  for (const k of evictable.slice(0, Math.max(0, evictable.length - MAX_STATIC_ENTRIES))) await cache.delete(k);
}

// Първо кеш, при липса — мрежа (само за файлове с хеш в името).
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(cacheKeyFor(request.url), { cacheName });
  if (cached) return cached;
  const response = await fetch(request);
  await put(cacheName, request, response);
  if (cacheName === STATIC_CACHE) trimStatic().catch(() => {});
  return response;
}

// Страница: само мрежа; при липса на връзка — офлайн страницата. Нищо не се кешира.
async function networkOnlyPage(request) {
  try {
    return await fetch(request);
  } catch {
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
    const cached = await caches.match(cacheKeyFor(request.url), { cacheName: API_CACHE });
    return cached || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}

// Връща кеширания отговор веднага и обновява кеша във фонов режим.
async function staleWhileRevalidate(request, cacheName) {
  const cached = await caches.match(cacheKeyFor(request.url), { cacheName });
  const refresh = fetch(request)
    .then((response) => (response.ok ? put(cacheName, request, response) : response))
    .catch(() => null);
  if (cached) return cached;
  const fresh = await refresh;
  return fresh || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const strategy = strategyFor(request.url, request, self.location.origin);
  // 'bypass' и 'network-only': не се прихваща — браузърът го зарежда директно, нищо не се кешира.
  if (strategy === 'cache-first') event.respondWith(cacheFirst(request, STATIC_CACHE));
  else if (strategy === 'network-first-page') event.respondWith(networkOnlyPage(request));
  else if (strategy === 'network-first-api') event.respondWith(networkFirstApi(request));
  else if (strategy === 'swr') {
    const icon = new URL(request.url).pathname.startsWith('/icons/');
    event.respondWith(staleWhileRevalidate(request, icon ? STATIC_CACHE : API_CACHE));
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
