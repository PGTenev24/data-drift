// Цветови теми: акцент (синьо, зелено, лилаво, оранжево, розово, висок контраст) × режим (светъл/тъмен).
// Това е ЕДИНСТВЕНИЯТ източник за стойностите на токените; src/app/globals.css ги повтаря като CSS променливи
// (tests/themes.test.ts проверява, че двете съвпадат и че всяка комбинация е с достатъчен контраст по WCAG AA).
// Цветовете на зоните (ZONE_COLORS) НЕ са тук и никога не се менят с темата.

export const ACCENTS = ['blue', 'green', 'purple', 'orange', 'pink', 'contrast'] as const;
export type Accent = (typeof ACCENTS)[number];
export type Mode = 'light' | 'dark';

export const DEFAULT_ACCENT: Accent = 'blue';

export interface Tokens {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  onPrimary: string;
  success: string;
  onSuccess: string;
  danger: string;
  onDanger: string;
  warningBg: string;
  warningText: string;
  focus: string;
}

/** Базовите токени (синьо, без висок контраст) — съвпадат с `:root` и `[data-theme='dark']` в globals.css. */
export const BASE_TOKENS: Record<Mode, Tokens> = {
  light: {
    bg: '#f6f7f9',
    surface: '#ffffff',
    surface2: '#eef1f5',
    text: '#0f172a',
    muted: '#475569',
    border: '#cbd5e1',
    primary: '#1749c9',
    onPrimary: '#ffffff',
    success: '#137536', // was #157f3b: 4.49:1 on surface-2 (just under AA)
    onSuccess: '#ffffff',
    danger: '#b42318',
    onDanger: '#ffffff',
    warningBg: '#fef0c7',
    warningText: '#7a2e0b',
    focus: '#b45309',
  },
  dark: {
    bg: '#0b1220',
    surface: '#141d30',
    surface2: '#1c2840',
    text: '#f1f5f9',
    muted: '#a9b4c6',
    border: '#334155',
    primary: '#7cb0ff',
    onPrimary: '#0b1220',
    success: '#5bd48a',
    onSuccess: '#0b1220',
    danger: '#ff8a80',
    onDanger: '#0b1220',
    warningBg: '#3a2a06',
    warningText: '#fde68a',
    focus: '#fbbf24',
  },
};

/** Какво сменя всеки акцент спрямо базата. Синьото е базата (няма промени). */
export const ACCENT_OVERRIDES: Record<Accent, Record<Mode, Partial<Tokens>>> = {
  blue: { light: {}, dark: {} },
  green: {
    light: { primary: '#166534', onPrimary: '#ffffff' },
    dark: { primary: '#4ade80', onPrimary: '#0b1220' },
  },
  purple: {
    light: { primary: '#6d28d9', onPrimary: '#ffffff' },
    dark: { primary: '#c4b5fd', onPrimary: '#0b1220' },
  },
  orange: {
    light: { primary: '#9a3412', onPrimary: '#ffffff' },
    dark: { primary: '#fdba74', onPrimary: '#0b1220' },
  },
  pink: {
    light: { primary: '#be185d', onPrimary: '#ffffff' },
    dark: { primary: '#f9a8d4', onPrimary: '#0b1220' },
  },
  // Висок контраст (слабо зрение): черно/бяло/жълто, граници и фокус във всеки режим, поне 7:1 за текста.
  contrast: {
    light: {
      bg: '#ffffff',
      surface: '#ffffff',
      surface2: '#eeeeee',
      text: '#000000',
      muted: '#1a1a1a',
      border: '#000000',
      primary: '#000000',
      onPrimary: '#ffffff',
      success: '#005a1e',
      onSuccess: '#ffffff',
      danger: '#a30000',
      onDanger: '#ffffff',
      warningBg: '#fff3b0',
      warningText: '#000000',
      focus: '#000000',
    },
    dark: {
      bg: '#000000',
      surface: '#000000',
      surface2: '#1a1a1a',
      text: '#ffffff',
      muted: '#e6e6e6',
      border: '#ffffff',
      primary: '#ffeb3b',
      onPrimary: '#000000',
      success: '#6dff9a',
      onSuccess: '#000000',
      danger: '#ff9a9a',
      onDanger: '#000000',
      warningBg: '#1f1a00',
      warningText: '#ffeb3b',
      focus: '#ffeb3b',
    },
  },
};

/** Токените на една комбинация. */
export function tokens(accent: Accent, mode: Mode): Tokens {
  return { ...BASE_TOKENS[mode], ...ACCENT_OVERRIDES[accent][mode] };
}

/**
 * Цветът на лентата на браузъра (<meta name="theme-color">): в светъл режим — акцентът;
 * в тъмен — много тъмен нюанс на акцента (като фона на страницата, но с лек нюанс).
 */
export const DARK_CHROME: Record<Accent, string> = {
  blue: '#0b1220',
  green: '#08150d',
  purple: '#140c22',
  orange: '#1a1007',
  pink: '#1c0c15',
  contrast: '#000000',
};

export function themeColor(accent: Accent, mode: Mode): string {
  return mode === 'dark' ? DARK_CHROME[accent] : tokens(accent, 'light').primary;
}

export function isAccent(v: unknown): v is Accent {
  return typeof v === 'string' && (ACCENTS as readonly string[]).includes(v);
}

export function parseAccent(v: string | null | undefined): Accent {
  return isAccent(v) ? v : DEFAULT_ACCENT;
}

/* ───────────── Контраст (WCAG 2.x) ───────────── */

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Относителна яркост на #rrggbb. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Невалиден цвят: ${hex}`);
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** Контрастно отношение (1…21) между два цвята #rrggbb. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/* ───────────── Скрипт преди първото рисуване ───────────── */

export interface PrefsKeys {
  theme: string;
  textSize: string;
  accent: string;
  /** Ключ в sessionStorage: началният екран вече е показан в тази сесия → data-splash="seen". */
  splashSeen?: string;
}

/**
 * Малък ES5 скрипт за <head>: слага data-theme, data-accent, data-text на <html> и цвета на лентата на браузъра
 * ПРЕДИ първото рисуване (без премигване). Всеки достъп до localStorage е в try/catch.
 */
export function buildPrefsScript(keys: PrefsKeys): string {
  const colors: Record<string, { light: string; dark: string }> = {};
  for (const a of ACCENTS) colors[a] = { light: themeColor(a, 'light'), dark: themeColor(a, 'dark') };
  return (
    `(function(){var d=document.documentElement;var C=${JSON.stringify(colors)};` +
    `function r(k){try{return localStorage.getItem(k)}catch(e){return null}}` +
    `var t=r(${JSON.stringify(keys.theme)})||'system';var dark=false;` +
    `try{dark=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)}catch(e){}` +
    `var a=r(${JSON.stringify(keys.accent)});if(!C.hasOwnProperty(a))a='${DEFAULT_ACCENT}';` +
    `d.dataset.theme=dark?'dark':'light';d.dataset.accent=a;` +
    `if(r(${JSON.stringify(keys.textSize)})==='large')d.dataset.text='large';` +
    (keys.splashSeen ? `try{if(sessionStorage.getItem(${JSON.stringify(keys.splashSeen)}))d.dataset.splash='seen'}catch(e){}` : '') +
    // Единственият таг theme-color се създава тук (не от React: React би го дублирал при хидратация, ако съдържанието се различава).
    `try{var m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement('meta');m.setAttribute('name','theme-color');document.head.appendChild(m)}m.setAttribute('content',C[a][dark?'dark':'light'])}catch(e){}` +
    `})();`
  );
}
