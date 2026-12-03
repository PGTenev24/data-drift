import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  exportMapUrl,
  insideView,
  MAX_ZOOM,
  MIN_ZOOM,
  panByFraction,
  panByPixels,
  positionFromTransform,
  STREET_MAP_SOURCES,
  staticView,
  toPixel,
  zonePath,
  zoomAround,
} from '@/lib/static-map';

const burgas = { lat: 42.4965, lng: 27.4765 };

describe('staticView', () => {
  it('центърът е в средата на картинката', () => {
    const v = staticView(burgas, 15, 800, 500);
    const [x, y] = toPixel(v, burgas.lng, burgas.lat);
    expect(x).toBeCloseTo(400, 6);
    expect(y).toBeCloseTo(250, 6);
    expect(v.width).toBe(800);
    expect(v.height).toBe(500);
  });
  it('мащаб: ширината на bbox = ширина × метри на пиксел при това приближение', () => {
    const v = staticView(burgas, 15, 800, 500);
    expect(v.bbox[2] - v.bbox[0]).toBeCloseTo((800 * 156543.03392804097) / 2 ** 15, 3);
  });
  it('север е горе, изток е вдясно', () => {
    const v = staticView(burgas, 15, 800, 500);
    expect(toPixel(v, burgas.lng, burgas.lat + 0.001)[1]).toBeLessThan(250);
    expect(toPixel(v, burgas.lng + 0.001, burgas.lat)[0]).toBeGreaterThan(400);
  });
});

describe('exportMapUrl', () => {
  it('публичният World Street Map /export с bbox, size, png и f=image', () => {
    const url = new URL(exportMapUrl(staticView(burgas, 15, 800, 500)));
    expect(url.origin + url.pathname).toBe('https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/export');
    expect(url.searchParams.get('f')).toBe('image');
    expect(url.searchParams.get('format')).toBe('png');
    expect(url.searchParams.get('size')).toBe('800,500');
    expect(url.searchParams.get('bboxSR')).toBe('3857');
    expect(url.searchParams.get('bbox')!.split(',')).toHaveLength(4);
    expect(url.searchParams.has('token')).toBe(false);
  });
  it('остра картинка на телефон (×2), но не над 2048 px', () => {
    expect(new URL(exportMapUrl(staticView(burgas, 15, 400, 300), 3)).searchParams.get('size')).toBe('800,600');
    expect(new URL(exportMapUrl(staticView(burgas, 15, 1600, 400), 2)).searchParams.get('size')).toBe('2048,512');
  });
});

describe('zonePath и insideView', () => {
  it('затворен път по пръстена', () => {
    const v = staticView(burgas, 15, 800, 500);
    const d = zonePath(v, {
      type: 'Polygon',
      coordinates: [
        [
          [27.475, 42.496],
          [27.478, 42.496],
          [27.478, 42.498],
          [27.475, 42.496],
        ],
      ],
    });
    expect(d.startsWith('M')).toBe(true);
    expect(d.trim().endsWith('Z')).toBe(true);
    expect(d.match(/L/g)).toHaveLength(3);
  });
  it('точка извън картинката', () => {
    const v = staticView(burgas, 15, 800, 500);
    expect(insideView(v, toPixel(v, burgas.lng, burgas.lat))).toBe(true);
    expect(insideView(v, toPixel(v, 23.32, 42.69))).toBe(false); // София
  });
  it('атрибуцията на слоя съдържа Esri и OpenStreetMap', () => {
    expect(STREET_MAP_SOURCES).toContain('Esri');
    expect(STREET_MAP_SOURCES).toContain('OpenStreetMap contributors');
  });
});

describe('навигация', () => {
  it('panByPixels: +dx е на изток, +dy е на юг, и точката се измества точно с толкова пиксела', () => {
    const before = staticView(burgas, 15, 800, 500);
    const c = panByPixels(burgas, 15, 100, -50);
    expect(c.lng).toBeGreaterThan(burgas.lng);
    expect(c.lat).toBeGreaterThan(burgas.lat);
    const [x, y] = toPixel(before, c.lng, c.lat);
    expect(x).toBeCloseTo(500, 4);
    expect(y).toBeCloseTo(200, 4);
  });
  it('zoomAround държи котвата на място (1e-6 px)', () => {
    const w = 800;
    const h = 500;
    for (const [nz, a] of [
      [16, { x: 100, y: 80 }],
      [14.3, { x: 700, y: 450 }],
      [15.5, { x: 400, y: 250 }],
    ] as const) {
      const old = staticView(burgas, 15, w, h);
      // географската точка под котвата
      const [xmin, ymin, xmax, ymax] = old.bbox;
      const mx = xmin + (a.x / w) * (xmax - xmin);
      const my = ymax - (a.y / h) * (ymax - ymin);
      const next = zoomAround(burgas, 15, nz, a, w, h);
      const nv = staticView(next.center, next.zoom, w, h);
      const px = ((mx - nv.bbox[0]) / (nv.bbox[2] - nv.bbox[0])) * w;
      const py = ((nv.bbox[3] - my) / (nv.bbox[3] - nv.bbox[1])) * h;
      expect(px).toBeCloseTo(a.x, 6);
      expect(py).toBeCloseTo(a.y, 6);
      expect(next.zoom).toBeCloseTo(nz, 9);
    }
  });
  it('clampZoom и зумът извън границите', () => {
    expect(clampZoom(1)).toBe(MIN_ZOOM);
    expect(clampZoom(30)).toBe(MAX_ZOOM);
    expect(clampZoom(12.5)).toBe(12.5);
    expect(zoomAround(burgas, 18, 25, { x: 10, y: 10 }, 400, 300).zoom).toBe(MAX_ZOOM);
  });
  it('стрелките: 40 % от изгледа по подразбиране', () => {
    const c = panByFraction(burgas, 15, 800, 500, 1, 0);
    const [x, y] = toPixel(staticView(burgas, 15, 800, 500), c.lng, c.lat);
    expect(x).toBeCloseTo(400 + 320, 4);
    expect(y).toBeCloseTo(250, 4);
    const d = panByFraction(burgas, 15, 800, 500, 0, -1, 0.5);
    expect(toPixel(staticView(burgas, 15, 800, 500), d.lng, d.lat)[1]).toBeCloseTo(0, 4);
  });
  it('positionFromTransform: влачене и мащаб', () => {
    const id = positionFromTransform(burgas, 15, 800, 500, { tx: 0, ty: 0, s: 1 });
    expect(id.center.lat).toBeCloseTo(burgas.lat, 9);
    expect(id.center.lng).toBeCloseTo(burgas.lng, 9);
    expect(id.zoom).toBeCloseTo(15, 9);
    // картата е дръпната надясно с 100 px → центърът отива с 100 px наляво
    const drag = positionFromTransform(burgas, 15, 800, 500, { tx: 100, ty: 0, s: 1 });
    expect(toPixel(staticView(burgas, 15, 800, 500), drag.center.lng, drag.center.lat)[0]).toBeCloseTo(300, 4);
    // двойно увеличение около котва съвпада със zoomAround
    const a = { x: 600, y: 100 };
    const z = positionFromTransform(burgas, 15, 800, 500, { tx: a.x - a.x * 2, ty: a.y - a.y * 2, s: 2 });
    const ref = zoomAround(burgas, 15, 16, a, 800, 500);
    expect(z.zoom).toBeCloseTo(16, 9);
    expect(z.center.lng).toBeCloseTo(ref.center.lng, 9);
    expect(z.center.lat).toBeCloseTo(ref.center.lat, 9);
  });
  it('exportMapUrl за новия изглед: по-малък bbox при по-голямо приближение', () => {
    const w = (u: string) => {
      const b = new URL(u).searchParams.get('bbox')!.split(',').map(Number);
      return b[2] - b[0];
    };
    const a = exportMapUrl(staticView(burgas, 15, 800, 500));
    const b = exportMapUrl(staticView(burgas, 16.5, 800, 500));
    expect(w(b)).toBeCloseTo(w(a) / 2 ** 1.5, 0);
  });
});
