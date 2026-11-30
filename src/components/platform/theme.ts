import { STORAGE } from '@/lib/constants';
import { getPref, setPref } from '@/client/prefs';

export type ThemePref = 'system' | 'light' | 'dark';

export const DARK_QUERY = '(prefers-color-scheme: dark)';

const PREFS_EVENT = 'pbg:prefs-changed';

/** Подписка за промяна на настройките (в този или друг раздел). */
export function subscribePrefs(cb: () => void) {
  window.addEventListener(PREFS_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(PREFS_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

export function readThemePref(): ThemePref {
  const v = getPref(STORAGE.theme);
  return v === 'light' || v === 'dark' ? v : 'system';
}

/** Слага data-theme на <html> според избора (при „system“ — според устройството). */
export function applyTheme(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia(DARK_QUERY).matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

/** Запазва избора за тема и го прилага веднага. */
export function saveTheme(pref: ThemePref) {
  setPref(STORAGE.theme, pref === 'system' ? null : pref);
  applyTheme(pref);
  window.dispatchEvent(new Event(PREFS_EVENT));
}

export function readLargeText(): boolean {
  return getPref(STORAGE.textSize) === 'large';
}

/** Запазва и прилага „Голям текст“. */
export function saveLargeText(on: boolean) {
  setPref(STORAGE.textSize, on ? 'large' : null);
  if (on) document.documentElement.dataset.text = 'large';
  else delete document.documentElement.dataset.text;
  window.dispatchEvent(new Event(PREFS_EVENT));
}
