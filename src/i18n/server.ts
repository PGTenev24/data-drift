import 'server-only';
import { cookies } from 'next/headers';
import { LANG_COOKIE } from '@/lib/constants';
import type { Locale } from '@/types/domain';
import { DEFAULT_LOCALE, isLocale, makeT } from './index';

/** Езикът от бисквитката pbg_lang (по подразбиране български). */
export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function getT() {
  const locale = await getLocale();
  return { locale, t: makeT(locale) };
}
