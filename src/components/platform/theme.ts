import { STORAGE } from '@/lib/constants';
import { getPref, setPref } from '@/client/prefs';
import { type Accent, DEFAULT_ACCENT, parseAccent, themeColor } from '@/lib/themes';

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
  syncThemeColor();
}

/** Слага цвета на лентата на браузъра (единственият <meta name="theme-color">) според текущия акцент и режим. */
export function syncThemeColor() {
  const el = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', themeColor(parseAccent(el.dataset.accent), el.dataset.theme === 'dark' ? 'dark' : 'light'));
}

export function readAccentPref(): Accent {
  return parseAccent(getPref(STORAGE.accent));
}

/** Слага data-accent на <html> (и цвета на лентата на браузъра). */
export function applyAccent(accent: Accent) {
  document.documentElement.dataset.accent = accent;
  syncThemeColor();
}

/** Запазва акцента (синьото е по подразбиране и не се пази) и го прилага веднага. */
export function saveAccent(accent: Accent) {
  setPref(STORAGE.accent, accent === DEFAULT_ACCENT ? null : accent);
  applyAccent(accent);
  window.dispatchEvent(new Event(PREFS_EVENT));
}

/** Прилага всичко запазено (тема, акцент, голям текст) — при промяна от друг раздел. */
export function applyStoredPrefs() {
  applyTheme(readThemePref());
  applyAccent(readAccentPref());
  if (readLargeText()) document.documentElement.dataset.text = 'large';
  else delete document.documentElement.dataset.text;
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
