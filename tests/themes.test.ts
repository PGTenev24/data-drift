import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ZONE_COLORS } from '@/lib/constants';
import {
  ACCENTS,
  BASE_TOKENS,
  buildPrefsScript,
  contrastRatio,
  DARK_CHROME,
  parseAccent,
  themeColor,
  tokens,
  type Accent,
  type Mode,
  type Tokens,
} from '@/lib/themes';

const MODES: Mode[] = ['light', 'dark'];
const combos = ACCENTS.flatMap((a) => MODES.map((m) => [a, m] as const));
const surfaces = (t: Tokens) => [t.bg, t.surface, t.surface2];

describe('contrastRatio', () => {
  it('known values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#767676', '#ffffff')).toBeGreaterThan(4.5); // the classic AA grey
    expect(contrastRatio('#777777', '#ffffff')).toBeLessThan(4.5);
    expect(contrastRatio('#ffffff', '#000000')).toBe(contrastRatio('#000000', '#ffffff'));
  });
  it('rejects non-hex input', () => {
    expect(() => contrastRatio('red', '#fff')).toThrow();
  });
});

describe('every accent x mode meets WCAG AA', () => {
  it.each(combos)('%s / %s', (accent, mode) => {
    const t = tokens(accent, mode);
    const hc = accent === 'contrast';
    const text = hc ? 7 : 4.5;
    // text on the primary button
    expect(contrastRatio(t.onPrimary, t.primary)).toBeGreaterThanOrEqual(text);
    for (const s of surfaces(t)) {
      expect(contrastRatio(t.primary, s), `primary on ${s}`).toBeGreaterThanOrEqual(text);
      expect(contrastRatio(t.text, s), `text on ${s}`).toBeGreaterThanOrEqual(text);
      expect(contrastRatio(t.muted, s), `muted on ${s}`).toBeGreaterThanOrEqual(text);
      expect(contrastRatio(t.focus, s), `focus on ${s}`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(t.success, s), `success on ${s}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.danger, s), `danger on ${s}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(t.onSuccess, t.success)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.onDanger, t.danger)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.warningText, t.warningBg)).toBeGreaterThanOrEqual(4.5);
    // the accent button must stand out from the page (non-text, 3:1) — also when selected chips sit on a surface
    for (const s of surfaces(t)) expect(contrastRatio(t.primary, s)).toBeGreaterThanOrEqual(3);
    if (hc) for (const s of surfaces(t)) expect(contrastRatio(t.border, s), `border on ${s}`).toBeGreaterThanOrEqual(7);
  });

  it('prints a measured table', () => {
    const rows = combos.map(([a, m]) => {
      const t = tokens(a, m);
      return `${a}/${m}: primary ${t.primary} on-primary ${t.onPrimary} = ${contrastRatio(t.onPrimary, t.primary).toFixed(2)}, ` +
        `vs surface-2 ${contrastRatio(t.primary, t.surface2).toFixed(2)}`;
    });
    expect(rows).toHaveLength(12);
  });

  it('the pink/orange/green/purple accents differ from each other and from blue', () => {
    for (const m of MODES) {
      const set = new Set(ACCENTS.map((a) => tokens(a, m).primary));
      expect(set.size).toBe(ACCENTS.length);
    }
  });
});

describe('globals.css matches themes.ts', () => {
  const css = readFileSync('src/app/globals.css', 'utf8');
  const block = (selector: string): Record<string, string> | null => {
    const start = css.indexOf(`${selector} {`);
    if (start === -1) return null;
    const end = css.indexOf('}', start);
    const out: Record<string, string> = {};
    for (const m of css.slice(start, end).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
    return out;
  };
  const vars: Record<keyof Tokens, string> = {
    bg: 'bg',
    surface: 'surface',
    surface2: 'surface-2',
    text: 'text',
    muted: 'muted',
    border: 'border',
    primary: 'primary',
    onPrimary: 'on-primary',
    success: 'success',
    onSuccess: 'on-success',
    danger: 'danger',
    onDanger: 'on-danger',
    warningBg: 'warning-bg',
    warningText: 'warning-text',
    focus: 'focus',
  };

  it.each(combos)('%s / %s', (accent, mode) => {
    const base = block(mode === 'light' ? ':root' : "[data-theme='dark']")!;
    const over = block(`:root[data-theme='${mode}'][data-accent='${accent}']`) ?? {};
    const t = tokens(accent, mode);
    for (const [key, name] of Object.entries(vars)) {
      expect(over[name] ?? base[name], `${accent}/${mode} --${name}`).toBe(t[key as keyof Tokens]);
    }
    // an override block must not set anything that themes.ts does not know about
    for (const name of Object.keys(over)) expect(Object.values(vars)).toContain(name);
  });

  it('base tokens equal the blue accent', () => {
    for (const m of MODES) expect(tokens('blue', m)).toEqual(BASE_TOKENS[m]);
  });

  it('theme CSS never touches zone colours', () => {
    const themeBlocks = css.slice(0, css.indexOf('.accent-swatch'));
    for (const z of Object.values(ZONE_COLORS)) expect(themeBlocks.toLowerCase()).not.toContain(z.bg.toLowerCase());
  });
});

describe('theme-color', () => {
  it('is different for every accent in light mode and follows the mode', () => {
    expect(new Set(ACCENTS.map((a) => themeColor(a, 'light'))).size).toBe(ACCENTS.length);
    expect(new Set(ACCENTS.map((a) => themeColor(a, 'dark'))).size).toBe(ACCENTS.length);
    for (const a of ACCENTS.filter((x) => x !== 'contrast')) expect(themeColor(a, 'light')).not.toBe(themeColor(a, 'dark'));
    expect(themeColor('blue', 'light')).toBe('#1749c9');
    expect(themeColor('blue', 'dark')).toBe('#0b1220');
  });
  it('dark chrome stays dark enough for light status icons', () => {
    for (const a of ACCENTS) expect(contrastRatio(DARK_CHROME[a], '#ffffff')).toBeGreaterThan(15);
  });
  it('light chrome gives white status icons AA contrast', () => {
    for (const a of ACCENTS) expect(contrastRatio(themeColor(a, 'light'), '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('parseAccent', () => {
  it('falls back to blue', () => {
    expect(parseAccent(null)).toBe('blue');
    expect(parseAccent('nope')).toBe('blue');
    expect(parseAccent('__proto__')).toBe('blue');
    expect(parseAccent('pink')).toBe('pink');
  });
});

describe('prefs script (runs before first paint)', () => {
  const keys = { theme: 'pbg:theme', textSize: 'pbg:text', accent: 'pbg:accent' };
  function run(store: Record<string, string> | 'throws', dark: boolean) {
    const attrs: Record<string, string> = {};
    const meta = { content: 'server', setAttribute: (_: string, v: string) => (meta.content = v) };
    const doc = { documentElement: { dataset: attrs }, querySelector: (s: string) => (s === 'meta[name="theme-color"]' ? meta : null) };
    const ls = {
      getItem: (k: string) => {
        if (store === 'throws') throw new Error('denied');
        return store[k] ?? null;
      },
    };
    const win = { matchMedia: () => ({ matches: dark }) };
    new Function('document', 'localStorage', 'window', buildPrefsScript(keys))(doc, ls, win);
    return { attrs, color: meta.content };
  }

  it('applies stored theme, accent and text size and the matching theme-color', () => {
    const r = run({ 'pbg:theme': 'light', 'pbg:accent': 'green', 'pbg:text': 'large' }, true);
    expect(r.attrs).toEqual({ theme: 'light', accent: 'green', text: 'large' });
    expect(r.color).toBe(themeColor('green', 'light'));
  });
  it('system follows the device', () => {
    expect(run({ 'pbg:accent': 'orange' }, true).attrs.theme).toBe('dark');
    expect(run({ 'pbg:accent': 'orange' }, true).color).toBe(themeColor('orange', 'dark'));
    expect(run({}, false).attrs.theme).toBe('light');
  });
  it('unknown values and blocked storage fall back to defaults', () => {
    expect(run({ 'pbg:accent': 'bogus' }, false).attrs.accent).toBe('blue');
    const r = run('throws', false);
    expect(r.attrs).toEqual({ theme: 'light', accent: 'blue' });
    expect(r.color).toBe(themeColor('blue', 'light'));
  });
  it('creates the single theme-color meta when none exists', () => {
    const created: { name?: string; content?: string }[] = [];
    const doc = {
      documentElement: { dataset: {} as Record<string, string> },
      querySelector: () => null,
      createElement: () => {
        const el: { name?: string; content?: string; setAttribute: (k: string, v: string) => void } = {
          setAttribute: (k, v) => {
            if (k === 'name') el.name = v;
            if (k === 'content') el.content = v;
          },
        };
        return el;
      },
      head: { appendChild: (el: { name?: string; content?: string }) => created.push(el) },
    };
    new Function('document', 'localStorage', 'window', buildPrefsScript(keys))(
      doc,
      { getItem: (k: string) => (k === 'pbg:accent' ? 'pink' : null) },
      { matchMedia: () => ({ matches: false }) },
    );
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ name: 'theme-color', content: themeColor('pink', 'light') });
  });
  it('marks the splash as seen only when sessionStorage says so', () => {
    const go = (seen: string | null | 'throws') => {
      const attrs: Record<string, string> = {};
      const doc = { documentElement: { dataset: attrs }, querySelector: () => ({ setAttribute: () => {} }) };
      const ss = {
        getItem: (k: string) => {
          if (seen === 'throws') throw new Error('denied');
          return k === 'pbg:splashSeen' ? seen : null;
        },
      };
      new Function('document', 'localStorage', 'window', 'sessionStorage', buildPrefsScript({ ...keys, splashSeen: 'pbg:splashSeen' }))(
        doc,
        { getItem: () => null },
        { matchMedia: () => ({ matches: false }) },
        ss,
      );
      return attrs.splash;
    };
    expect(go('1')).toBe('seen');
    expect(go(null)).toBeUndefined();
    expect(go('throws')).toBeUndefined();
  });
  it('covers every accent', () => {
    for (const a of ACCENTS as readonly Accent[]) {
      expect(run({ 'pbg:accent': a, 'pbg:theme': 'dark' }, false).color).toBe(themeColor(a, 'dark'));
    }
  });
});
