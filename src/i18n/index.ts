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

/** Превод с {променливи}. Непознат ключ → самият ключ (вижда се веднага при разработка). */
export function translate(locale: Locale, key: MessageKey | string, vars?: Vars): string {
  const text = lookup(DICTIONARIES[locale], key) ?? lookup(DICTIONARIES.bg, key) ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export const makeT =
  (locale: Locale): TFunction =>
  (key, vars) =>
    translate(locale, key, vars);
