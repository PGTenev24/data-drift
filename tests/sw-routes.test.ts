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
  it('install page, QR files and the manifest are never cached', () => {
    expect(get('/install', 'navigate')).toBe('network-first-page'); // HTML: само мрежа, нищо не се пише в кеша
    expect(get('/install?x=1', 'navigate')).toBe('network-first-page');
    expect(get('/install-qr.png')).toBe('network-only');
    expect(get('/install-qr.json')).toBe('network-only');
    expect(get('/.parkit/tunnel.json')).toBe('network-only');
    expect(get('/manifest.webmanifest')).toBe('bypass');
    expect(get('/sw.js')).toBe('bypass');
  });
  it('no page or personal API strategy ever caches', () => {
    for (const p of ['/', '/history', '/vehicles', '/settings', '/install', '/session/abc', '/receipt/1']) {
      expect(get(p, 'navigate')).toBe('network-first-page');
    }
    for (const p of ['/api/sessions', '/api/vehicles', '/api/receipts/1', '/api/auth/session', '/api/me']) {
      expect(get(p)).toBe('network-only');
    }
  });
  it('sw.js never caches page HTML and is bumped to v9 (install page + QR)', () => {
    const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
    expect(sw).toContain("const VERSION = 'v9'");
    expect(sw).toContain('self.skipWaiting()');
    expect(sw).toContain('self.clients.claim()');
    // networkOnlyPage не пише в кеша
    const page = /async function networkOnlyPage[\s\S]*?\n\}/.exec(sw)?.[0] ?? '';
    expect(page).not.toMatch(/put\(|cache\.put|caches\.open/);
    expect(sw).not.toMatch(/PAGES_CACHE/);
    expect(sw).not.toMatch(/caches\.open\([^)]*openfreemap/i);
  });
});
