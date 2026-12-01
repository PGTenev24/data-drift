import { describe, expect, it } from 'vitest';
import { BASEMAP, BASEMAP_ATTRIBUTION, resolveBasemap } from '@/lib/basemap';

describe('атрибуция на подложката', () => {
  it('съдържа Powered by Esri, източниците и © OpenStreetMap с връзка', () => {
    expect(BASEMAP_ATTRIBUTION).toContain('Powered by Esri');
    expect(BASEMAP_ATTRIBUTION).toContain('https://www.esri.com');
    expect(BASEMAP_ATTRIBUTION).toContain('Sources: Esri, HERE, Garmin');
    expect(BASEMAP_ATTRIBUTION).toContain('https://www.openstreetmap.org/copyright');
    expect(BASEMAP_ATTRIBUTION).toContain('OpenStreetMap');
  });
  it('е еднаква с и без ключ', () => {
    expect(resolveBasemap('k').attribution).toBe(resolveBasemap(null).attribution);
  });
});

describe('resolveBasemap', () => {
  it('без ключ: публични плочки, без token', () => {
    for (const k of [null, undefined, '', '   ']) {
      const b = resolveBasemap(k);
      expect(b.keyed).toBe(false);
      expect(b.url).toContain('server.arcgisonline.com');
      expect(b.url).not.toContain('token');
    }
    expect(BASEMAP.keyed).toBe(false);
  });
  it('с ключ: официалната услуга и token в адреса', () => {
    const b = resolveBasemap('abc123');
    expect(b.keyed).toBe(true);
    expect(b.url).toContain('ibasemaps-api.arcgis.com');
    expect(b.url).toContain('{z}/{y}/{x}?token=abc123');
  });
  it('ключът се кодира за URL', () => {
    const b = resolveBasemap(' a b&c=d/ ');
    expect(b.url).toContain('token=a%20b%26c%3Dd%2F');
    expect(b.url).not.toContain('&c=d');
  });
});
