import { describe, expect, it } from 'vitest';
import {
  BASEMAP,
  BASEMAP_STYLE_ID,
  OSM_COPYRIGHT_URL,
  PUBLIC_TILE_SERVICE,
  basemapLanguage,
  resolveBasemap,
} from '@/lib/basemap';

describe('resolveBasemap', () => {
  it('без ключ: публичният World Street Map, без ключ в данните', () => {
    for (const k of [null, undefined, '', '   ']) {
      const b = resolveBasemap(k);
      expect(b.kind).toBe('tiles');
      expect(b.keyed).toBe(false);
      if (b.kind === 'tiles') expect(b.serviceUrl).toBe(PUBLIC_TILE_SERVICE);
      expect(JSON.stringify(b)).not.toMatch(/token|apiKey/);
    }
    expect(PUBLIC_TILE_SERVICE).toBe('https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer');
    expect(BASEMAP.keyed).toBe(false);
  });

  it('с ключ: официалният стил arcgis/streets, ключът е изчистен от интервали', () => {
    const b = resolveBasemap('  abc123  ');
    expect(b).toMatchObject({ kind: 'style', keyed: true, styleId: BASEMAP_STYLE_ID, apiKey: 'abc123' });
    expect(BASEMAP_STYLE_ID).toBe('arcgis/streets');
  });

  it('същото максимално приближение с и без ключ', () => {
    expect(resolveBasemap('k').maxZoom).toBe(resolveBasemap(null).maxZoom);
  });
});

describe('basemapLanguage и OSM', () => {
  it('bg по подразбиране, en за английски', () => {
    expect(basemapLanguage('bg')).toBe('bg');
    expect(basemapLanguage('en')).toBe('en');
  });
  it('връзката към авторските права на OSM', () => {
    expect(OSM_COPYRIGHT_URL).toBe('https://www.openstreetmap.org/copyright');
  });
});
