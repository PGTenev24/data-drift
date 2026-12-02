import { describe, expect, it } from 'vitest';
import { safeNextPath } from '@/lib/url';

const ORIGIN = 'https://parkiraibg.example';

// След вход връщаме само към страница от същия сайт.
describe('safeNextPath', () => {
  it('keeps a normal path with its query and hash', () => {
    expect(safeNextPath('/history?page=2#top', ORIGIN)).toBe('/history?page=2#top');
    expect(safeNextPath('/a/../history', ORIGIN)).toBe('/history');
  });

  // Dot segments can turn a same-site path into "//evil.example", which the browser reads as another site.
  it('blocks paths that become protocol-relative after parsing', () => {
    expect(safeNextPath('/x/..//evil.example', ORIGIN)).toBe('/');
    expect(safeNextPath('/.//evil.example', ORIGIN)).toBe('/');
    expect(safeNextPath('/..//evil.example', ORIGIN)).toBe('/');
    expect(safeNextPath('/%2e%2e//evil.example', ORIGIN)).toBe('/');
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
