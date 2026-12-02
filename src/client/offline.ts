/** Кешовете на service worker-а, в които може да има лични данни (страници, отговори от API). */
const PRIVATE_CACHE_PREFIXES = ['pbg-pages-', 'pbg-api-'];

/**
 * Изтрива офлайн копията на страниците и данните при изход и при изтриване на профила.
 * Кешираните страници съдържат името на влезлия потребител; на споделен телефон следващият
 * не трябва да го вижда. Статичният кеш (икони, офлайн страница) няма лични данни и остава.
 * Тихо не прави нищо, ако браузърът няма Cache Storage (напр. HTTP без TLS).
 */
export async function clearPrivateCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    const own = keys.filter((key) => PRIVATE_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix)));
    await Promise.all(own.map((key) => caches.delete(key)));
  } catch {
    /* Кешът не е достъпен — изходът продължава нормално. */
  }
}
