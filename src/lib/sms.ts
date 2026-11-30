/** Текстът на SMS-а: шаблонът с попълнен номер ({plate}). */
export const buildSmsBody = (format: string | null | undefined, plate: string) =>
  (format && format.includes('{plate}') ? format : '{plate}').replaceAll('{plate}', plate);

/** iPhone/iPad (вкл. iPadOS, който се представя като Mac с тъч екран). */
export function isIOS(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPad|iPhone|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

/** sms: линк, който отваря SMS приложението с попълнени номер и текст. iOS иска „&body=“, останалите „?body=“. */
export const buildSmsHref = (number: string, body: string, ios: boolean) =>
  `sms:${number}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
