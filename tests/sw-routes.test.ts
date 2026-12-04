import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { strategyFor, cacheKeyFor, isMapHost } = require('../public/sw-routes.js') as {
  strategyFor: (url: string, req: { method?: string; mode?: string }, origin?: string) => string;
  cacheKeyFor: (url: string) => string;
  isMapHost: (host: string) => boolean;
};

const O = 'https://parkit.example';
const get = (path: string, mode = 'cors') => strategyFor(O + path, { method: 'GET', mode }, O);

describe('service worker routes', () => {
  it('never intercepts OpenFreeMap (tiles, style, glyphs, sprites)', () => {
    for (const path of [
      '/styles/positron',
      '/planet/20261122_124456_pt/14/9300/6100.pbf',
      '/fonts/Noto%20Sans%20Bold/0-255.pbf',
      '/sprites/ofm_f384/ofm.json',
      '/sprites/ofm_f384/ofm@2x.png',
      '/natural_earth/ne2sr/3/4/2.png',
    ]) {
      // и със, и без известен собствен произход
      expect(strategyFor(`https://tiles.openfreemap.org${path}`, { method: 'GET' }, O)).toBe('bypass');
      expect(strategyFor(`https://tiles.openfreemap.org${path}`, { method: 'GET', mode: 'navigate' })).toBe('bypass');
    }
    expect(isMapHost('openfreemap.org')).toBe(true);
    expect(isMapHost('tiles.openfreemap.org')).toBe(true);
    expect(isMapHost('notopenfreemap.org')).toBe(false);
  });
  it('bypasses other origins and non-GET', () => {
    expect(strategyFor('https://cdn.example.com/a.js', { method: 'GET' }, O)).toBe('bypass');
    expect(strategyFor(O + '/api/zones', { method: 'POST' }, O)).toBe('bypass');
  });
  it('api: private is network-only, public is swr, config is network-first', () => {
    expect(get('/api/sessions')).toBe('network-only');
    expect(get('/api/me')).toBe('network-only');
    expect(get('/api/zones')).toBe('swr');
    expect(get('/api/municipalities')).toBe('swr');
    expect(get('/api/config')).toBe('network-first-api');
  });
  it('static, icons, pages', () => {
    expect(get('/_next/static/chunks/a-123.js')).toBe('cache-first');
    expect(get('/icons/icon-192.png?v=2')).toBe('swr');
    expect(get('/', 'navigate')).toBe('network-first-page');
    expect(get('/?nowebgl=1', 'navigate')).toBe('network-first-page');
    expect(get('/history', 'navigate')).toBe('network-first-page');
    expect(get('/something.json')).toBe('bypass');
  });
  it('normalizes the cache key for icons', () => {
    expect(cacheKeyFor(O + '/icons/icon.svg?v=3')).toBe(O + '/icons/icon.svg');
    expect(cacheKeyFor(O + '/api/zones?a=1')).toBe(O + '/api/zones?a=1');
  });
  it('sw.js never caches page HTML and is bumped to v8 (ParkIt rename)', () => {
    const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
    expect(sw).toContain("const VERSION = 'v8'");
    expect(sw).not.toMatch(/PAGES_CACHE/);
    expect(sw).not.toMatch(/caches\.open\([^)]*openfreemap/i);
  });
});
