import type { Locale } from '@/types/domain';
import { bg } from './messages/bg';
import { en } from './messages/en';
import type { MessageKey, Messages, TFunction, Vars } from './types';

export type { MessageKey, TFunction } from './types';

export const LOCALES: Locale[] = ['bg', 'en'];
export const DEFAULT_LOCALE: Locale = 'bg';

const DICTIONARIES: Record<Locale, Messages> = { bg, en };

export const isLocale = (v: unknown): v is Locale => v === 'bg' || v === 'en';

function lookup(messages: Messages, key: string): string | undefined {
  let node: unknown = messages;
  for (const part of key.split('.')) {
    if (node && typeof node === 'object' && part in node) node = (node as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * Единствено и множествено число: текст „{n} зона|{n} зони“ дава първата форма за 1 и втората
 * за всичко друго. Формата се избира с Intl.PluralRules по {n}; българският и английският имат
 * точно две форми (one и other). Без {n} се ползва множественото число.
 */
function pickPluralForm(locale: Locale, text: string, vars?: Vars): string {
  if (!text.includes('|')) return text;
  const [one, other] = text.split('|');
  const n = vars?.n;
  return typeof n === 'number' && new Intl.PluralRules(locale).select(n) === 'one' ? one : other;
}

/** Превод с {променливи}. Непознат ключ → самият ключ (вижда се веднага при разработка). */
export function translate(locale: Locale, key: MessageKey | string, vars?: Vars): string {
  const raw = lookup(DICTIONARIES[locale], key) ?? lookup(DICTIONARIES.bg, key) ?? key;
  const text = pickPluralForm(locale, raw, vars);
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export const makeT =
  (locale: Locale): TFunction =>
  (key, vars) =>
    translate(locale, key, vars);
