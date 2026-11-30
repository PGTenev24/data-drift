import { normalizePlate } from './plate';

/** Текстът на SMS-а: шаблонът с попълнен номер ({plate}). Номерът се праща на латиница, без интервали. */
export const buildSmsBody = (format: string | null | undefined, plate: string) =>
  (format && format.includes('{plate}') ? format : '{plate}').replaceAll('{plate}', normalizePlate(plate));

/** iPhone/iPad (вкл. iPadOS, който се представя като Mac с тъч екран). */
export function isIOS(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPad|iPhone|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

/**
 * sms: линк, който отваря SMS приложението с попълнени номер и текст.
 * Форматът „sms:<номер>?&body=<текст>“ попълва текста и на iPhone, и на Android.
 */
export const buildSmsHref = (number: string, body: string) =>
  `sms:${number.replace(/\s+/g, '')}?&body=${encodeURIComponent(body)}`;
