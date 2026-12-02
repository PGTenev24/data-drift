/**
 * Адресът, към който връщаме потребителя след вход (параметърът ?next=).
 * Приемаме само път в същия сайт. Всичко, което би извело навън, става „/“:
 * „//evil.example“, „/\evil.example“ (браузърът чете „\“ като „/“) и пълни адреси.
 * Проверката е чрез истинско парсване на URL спрямо нашия origin, не чрез низове.
 * @param raw Стойността на ?next= (или null).
 * @param origin Origin на сайта, напр. window.location.origin.
 */
export function safeNextPath(raw: string | null, origin: string): string {
  if (!raw || !raw.startsWith('/')) return '/';
  try {
    const url = new URL(raw, origin);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
}
