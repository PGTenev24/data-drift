/**
 * Адресът, към който връщаме потребителя след вход (параметърът ?next=).
 * Приемаме само път в същия сайт. Всичко, което би извело навън, става „/“:
 * „//evil.example“, „/\evil.example“ (браузърът чете „\“ като „/“) и пълни адреси.
 * Проверката е чрез истинско парсване на URL спрямо нашия origin, не чрез низове.
 * Проверяваме и резултата, не само входа: „/x/..//evil.example“ се парсва като адрес в нашия сайт,
 * но пътят му става „//evil.example“, а браузърът чете такъв път като адрес на друг сайт.
 * @param raw Стойността на ?next= (или null).
 * @param origin Origin на сайта, напр. window.location.origin.
 */
export function safeNextPath(raw: string | null, origin: string): string {
  if (!raw || !raw.startsWith('/')) return '/';
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return '/';
    const path = `${url.pathname}${url.search}${url.hash}`;
    // Път, който започва с „//“ или „/\“, е адрес без протокол — води към друг сайт.
    return /^[/\\]{2}/.test(path) ? '/' : path;
  } catch {
    return '/';
  }
}
