import type { Locale } from '@/types/domain';
import { intlLocale } from './time';

const formatters = new Map<string, Intl.NumberFormat>();

/** 200 → „2,00 €“ (bg) / „€2.00“ (en). */
export function formatMoney(cents: number, locale: Locale = 'bg', currency = 'EUR'): string {
  const key = locale + currency;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency });
    formatters.set(key, f);
  }
  return f.format(cents / 100);
}
