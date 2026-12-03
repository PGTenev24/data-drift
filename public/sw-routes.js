/* Чиста логика за маршрутите на service worker-а (без достъп до caches/fetch), за да се тества във vitest.
 * Зарежда се в sw.js през importScripts и се експортира и като CommonJS модул. */
const SW_ROUTES = (() => {
  // Само тези публични данни се кешират; всичко друго от /api/ е само през мрежата (лични данни!).
  const PUBLIC_API = ['/api/zones', '/api/municipalities'];
  // Настройките носят часа на сървъра — винаги от мрежата, кешът е само за офлайн.
  const FRESH_API = ['/api/config'];
  // Нищо от Esri НЕ се прихваща и не се кешира (условия на Esri): плочки, стилове, SDK, шрифтове.
  const ESRI_HOST_SUFFIXES = ['arcgisonline.com', 'arcgis.com'];

  function isEsriHost(hostname) {
    const h = String(hostname).toLowerCase();
    return ESRI_HOST_SUFFIXES.some((s) => h === s || h.endsWith('.' + s));
  }

  /**
   * Как да се обработи заявката:
   *  'bypass'             – не се прихваща (Esri, друг произход, не-GET, неизвестни ресурси)
   *  'network-only'       – същият произход, но личен API → никога кеш (не се прихваща)
   *  'cache-first'        – /_next/static/ (имената са с хеш на съдържанието)
   *  'swr'                – /icons/ и публичните API (stale-while-revalidate)
   *  'network-first-api'  – /api/config
   *  'network-first-page' – навигации: мрежа, при липса офлайн страницата. HTML НИКОГА не се кешира:
   *      оформлението показва името на влезлия потребител, а service worker-ът не може да чете HttpOnly
   *      бисквитката на сесията, за да различи гост от потребител. Затова няма кеш на страници изобщо.
   */
  function strategyFor(url, request, selfOrigin) {
    const u = typeof url === 'string' ? new URL(url) : url;
    if (request && request.method && request.method !== 'GET') return 'bypass';
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'bypass';
    if (isEsriHost(u.hostname)) return 'bypass';
    if (selfOrigin && u.origin !== selfOrigin) return 'bypass';
    const p = u.pathname;
    if (p.startsWith('/api/')) {
      if (FRESH_API.includes(p)) return 'network-first-api';
      if (PUBLIC_API.includes(p)) return 'swr';
      return 'network-only';
    }
    if (p.startsWith('/_next/static/')) return 'cache-first';
    if (p.startsWith('/icons/')) return 'swr';
    if (request && request.mode === 'navigate') return 'network-first-page';
    return 'bypass';
  }

  /** Ключ в кеша: иконите се пазят без ?query (?v=…), за да няма дубликати. Другото — както е. */
  function cacheKeyFor(url) {
    const u = new URL(typeof url === 'string' ? url : url.href);
    if (u.pathname.startsWith('/icons/')) u.search = '';
    return u.href;
  }

  return { strategyFor, cacheKeyFor, isEsriHost, PUBLIC_API, FRESH_API };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SW_ROUTES;
