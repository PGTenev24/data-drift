import { describe, expect, it } from 'vitest';
import { safeNextPath } from '@/lib/url';

const ORIGIN = 'https://parkiraibg.example';

// След вход връщаме само към страница от същия сайт.
describe('safeNextPath', () => {
  it('keeps a normal path with its query and hash', () => {
    expect(safeNextPath('/history?page=2#top', ORIGIN)).toBe('/history?page=2#top');
  });

  it('falls back to the home page when there is nothing', () => {
    expect(safeNextPath(null, ORIGIN)).toBe('/');
    expect(safeNextPath('', ORIGIN)).toBe('/');
  });

  it('blocks addresses that would leave the site', () => {
    expect(safeNextPath('//evil.example', ORIGIN)).toBe('/');
    expect(safeNextPath('/\\evil.example', ORIGIN)).toBe('/');
    expect(safeNextPath('https://evil.example/x', ORIGIN)).toBe('/');
    expect(safeNextPath('javascript:alert(1)', ORIGIN)).toBe('/');
  });
});
