import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from 'maplibre-gl';
import { projectZonePoints } from '@/lib/map-points';
import {
  BASEMAP_STYLE_URL,
  basemapStyleUrl,
  buildStyle,
  circlePolygon,
  DARK_BASEMAP_STYLE_URL,
  EMPTY_BASE_STYLE,
  emptyBaseStyle,
  LABEL_MIN_ZOOM,
  LAYER,
  labelTextField,
  localizeLabels,
  overlayLayers,
  selectionFilters,
  userFeatureCollection,
  zoneLayers,
  splitZoneFeatures,
  zonesFeatureCollection,
} from '@/lib/map-style';
import type { ZoneDTO } from '@/types/domain';

const square = (x: number, y: number) =>
  ({ type: 'Polygon', coordinates: [[[x, y], [x + 0.01, y], [x + 0.01, y + 0.01], [x, y + 0.01], [x, y]]] }) as ZoneDTO['polygon'];

const zones = [
  { id: 'z1', color: 'blue', name: 'Синя зона – Подзона 1', nameEn: 'Blue zone – Subzone 1', shortName: 'Синя 1', shortNameEn: 'Blue 1', polygon: square(27.47, 42.49) },
  {
    id: 'z2',
    color: 'green',
    name: 'Зелена зона',
    nameEn: null,
    shortName: null,
    shortNameEn: null,
    polygon: { type: 'MultiPolygon', coordinates: [square(27.5, 42.5).coordinates as never] } as ZoneDTO['polygon'],
  },
] as unknown as ZoneDTO[];

// Подмножество на „Positron“: фон, път, надписи с name_en, щит с ref, икона без текст.
const nameField = ['case', ['has', 'name:nonlatin'], ['concat', ['get', 'name:latin'], ' ', ['get', 'name:nonlatin']], ['coalesce', ['get', 'name_en'], ['get', 'name']]];
const base = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'background', type: 'background' },
    { id: 'road', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
    { id: 'highway-name-minor', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation_name', layout: { 'text-field': nameField, 'text-font': ['Noto Sans Regular'] } },
    { id: 'highway-shield', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation_name', layout: { 'text-field': ['to-string', ['get', 'ref']] } },
    { id: 'poi-icon', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', layout: { 'icon-image': 'office' } },
    { id: 'label_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', layout: { 'text-field': nameField } },
  ],
} as unknown as StyleSpecification;

describe('подложка', () => {
  it('подложката следва темата: positron (светла) / dark (тъмна), без ключове', () => {
  expect(basemapStyleUrl(false)).toBe(BASEMAP_STYLE_URL);
  expect(basemapStyleUrl(true)).toBe(DARK_BASEMAP_STYLE_URL);
  expect(DARK_BASEMAP_STYLE_URL).toBe('https://tiles.openfreemap.org/styles/dark');
  expect(DARK_BASEMAP_STYLE_URL).not.toMatch(/key|token|apikey/i);
  expect(emptyBaseStyle(false)).toBe(EMPTY_BASE_STYLE);
  expect(emptyBaseStyle(true).layers[0]).toMatchObject({ type: 'background', paint: { 'background-color': '#0c0c0c' } });
  expect(emptyBaseStyle(true).glyphs).toBe(EMPTY_BASE_STYLE.glyphs);
});

it('е OpenFreeMap Positron — без ключове', () => {
    expect(BASEMAP_STYLE_URL).toBe('https://tiles.openfreemap.org/styles/positron');
    expect(BASEMAP_STYLE_URL).not.toMatch(/key|token|apikey/i);
  });
  it('етикетите са български, при липса — местното име; на английски — name:en', () => {
    expect(labelTextField('bg')).toEqual(['coalesce', ['get', 'name:bg'], ['get', 'name']]);
    expect(labelTextField('en')).toEqual(['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']]);
  });
});

describe('localizeLabels (text-field на всеки символен слой с име)', () => {
  const out = localizeLabels(base.layers, 'bg');
  const field = (id: string) => (out.find((l) => l.id === id) as { layout?: Record<string, unknown> }).layout?.['text-field'];
  it('сменя слоевете с име', () => {
    expect(field('highway-name-minor')).toEqual(labelTextField('bg'));
    expect(field('label_city')).toEqual(labelTextField('bg'));
  });
  it('не пипа щитовете (ref), иконите, пътищата и фона', () => {
    expect(field('highway-shield')).toEqual(['to-string', ['get', 'ref']]);
    expect(out.find((l) => l.id === 'poi-icon')).toBe(base.layers[4]);
    expect(out.find((l) => l.id === 'road')).toBe(base.layers[1]);
    expect(out.find((l) => l.id === 'background')).toBe(base.layers[0]);
  });
  it('не променя оригинала и запазва останалото оформление', () => {
    expect((base.layers[2] as { layout: Record<string, unknown> }).layout['text-field']).toBe(nameField);
    expect((out[2] as { layout: Record<string, unknown> }).layout['text-font']).toEqual(['Noto Sans Regular']);
  });
});

describe('zonesFeatureCollection', () => {
  const fc = zonesFeatureCollection(zones, 'bg');
  it('по един полигон и по една точка за надпис на зона', () => {
    expect(fc.features).toHaveLength(4);
    expect(fc.features.filter((f) => f.properties.kind === 'zone')).toHaveLength(2);
    expect(fc.features.filter((f) => f.properties.kind === 'label')).toHaveLength(2);
  });
  it('свойства: id, цветове, текст на езика', () => {
    const label = fc.features.find((f) => f.properties.kind === 'label' && f.properties.id === 'z1')!;
    expect(label.properties).toMatchObject({ id: 'z1', color: '#1D4ED8', textColor: '#FFFFFF', text: 'Синя 1' });
    expect(label.geometry).toEqual({ type: 'Point', coordinates: [27.475, 42.495].map((n) => expect.closeTo(n, 6)) });
    expect(zonesFeatureCollection(zones, 'en').features.find((f) => f.properties.id === 'z1')!.properties.text).toBe('Blue 1');
    // без кратко име → пълното
    expect(fc.features.find((f) => f.properties.id === 'z2')!.properties.text).toBe('Зелена зона');
  });
  it('геометрията е на зоната (и MultiPolygon се приема)', () => {
    expect(fc.features[0].geometry).toBe(zones[0].polygon);
    expect(fc.features.find((f) => f.properties.id === 'z2' && f.properties.kind === 'zone')!.geometry.type).toBe('MultiPolygon');
  });
  it('без надписи (редакторът) → само полигони', () => {
    expect(zonesFeatureCollection(zones, 'bg', false).features.every((f) => f.properties.kind === 'zone')).toBe(true);
  });
});

describe('circlePolygon / userFeatureCollection', () => {
  const c = { lat: 42.4965, lng: 27.4765 };
  it('кръгът е затворен и с точния радиус', () => {
    const ring = circlePolygon(c, 100);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    const dLat = (Math.max(...ring.map((p) => p[1])) - c.lat) * 111_320;
    expect(dLat).toBeCloseTo(100, 0);
    const dLng = (Math.max(...ring.map((p) => p[0])) - c.lng) * 111_320 * Math.cos((c.lat * Math.PI) / 180);
    expect(dLng).toBeCloseTo(100, 0);
  });
  it('няма точка → празно; с добра точност → кръг + точка; с лоша (≥ 500 m) → само точка', () => {
    expect(userFeatureCollection(null, 20).features).toHaveLength(0);
    expect(userFeatureCollection(c, 20).features).toHaveLength(2);
    expect(userFeatureCollection(c, 800).features).toHaveLength(1);
    expect(userFeatureCollection(c, null).features).toHaveLength(1);
  });
});

describe('слоеве и стил', () => {
  it('избраната зона се сменя само с филтри', () => {
    const f = selectionFilters('z1');
    expect(Object.keys(f).sort()).toEqual([LAYER.labels, LAYER.selectedFill, LAYER.selectedLabel, LAYER.selectedLine].sort());
    expect(JSON.stringify(f[LAYER.selectedFill])).toContain('"z1"');
    expect(JSON.stringify(f[LAYER.labels])).toContain('"!="');
    expect(JSON.stringify(selectionFilters(null)[LAYER.selectedFill])).toContain('""'); // нищо не съвпада
  });
  it('надписите на зоните са от LABEL_MIN_ZOOM нагоре, избраният — винаги', () => {
    const o = overlayLayers(null);
    expect(LABEL_MIN_ZOOM).toBe(14);
    expect(o.find((l) => l.id === LAYER.labels)!.minzoom).toBe(LABEL_MIN_ZOOM);
    expect(o.find((l) => l.id === LAYER.selectedLabel)!.minzoom).toBeUndefined();
  });
  it('в режим others — само бледи зони, без избор и надписи', () => {
    expect(zoneLayers('others', null, false).map((l) => l.id)).toEqual([LAYER.fill, LAYER.line]);
  });
  const style = buildStyle(base, { locale: 'bg', mode: 'main', selectedId: 'z1', dark: false, zones: zonesFeatureCollection(zones, 'bg') });
  it('полигоните и надписите на зоните са в отделни източници + източник за „Ти си тук“; подложката е запазена', () => {
    expect(Object.keys(style.sources).sort()).toEqual(['openmaptiles', 'user', 'zone-labels', 'zones']);
    const src = style.sources.zones as { type: string; tolerance: number; data: { features: { properties: { kind: string } }[] } };
    expect(src.type).toBe('geojson');
    expect(src.tolerance).toBeGreaterThan(0);
    expect(style.glyphs).toBe(base.glyphs);
    // Полигоните нямат надписи (не чакат шрифтовете); надписите са само точки.
    expect(src.data.features.every((f) => f.properties.kind === 'zone')).toBe(true);
    const labels = style.sources['zone-labels'] as unknown as { data: { features: { properties: { kind: string } }[] } };
    expect(labels.data.features.length).toBe(zones.length);
    expect(labels.data.features.every((f) => f.properties.kind === 'label')).toBe(true);
  });
  it('символните слоеве на зоните ползват само източника на надписите', () => {
    const symbols = style.layers.filter((l) => l.type === 'symbol' && 'source' in l && (l.source === 'zones' || l.source === 'zone-labels'));
    expect(symbols.map((l) => (l as { source: string }).source)).toEqual(['zone-labels', 'zone-labels']);
  });
  it('splitZoneFeatures разделя колекцията без загуби', () => {
    const fc = zonesFeatureCollection(zones, 'bg');
    const { zones: z, labels: l } = splitZoneFeatures(fc);
    expect(z.features.length + l.features.length).toBe(fc.features.length);
  });
  it('зоните са под надписите на улиците, а надписите им и „Ти си тук“ — най-отгоре', () => {
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf(LAYER.fill)).toBe(ids.indexOf('highway-name-minor') - 4);
    expect(ids.indexOf(LAYER.selectedLine)).toBeLessThan(ids.indexOf('highway-name-minor'));
    expect(ids.slice(-5)).toEqual([LAYER.labels, LAYER.selectedLabel, LAYER.userAccuracy, LAYER.userAccuracyLine, LAYER.userPoint]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('надписите на улиците са български във вградения стил', () => {
    expect((style.layers.find((l) => l.id === 'label_city') as { layout: Record<string, unknown> }).layout['text-field']).toEqual(labelTextField('bg'));
  });
  it('празният стил (офлайн) също работи — само зоните върху фон', () => {
    const s = buildStyle(EMPTY_BASE_STYLE, { locale: 'bg', mode: 'main', selectedId: null, dark: true, zones: zonesFeatureCollection(zones, 'bg') });
    expect(s.layers[0].id).toBe('background');
    expect(s.layers.some((l) => l.id === LAYER.fill)).toBe(true);
    expect(s.glyphs).toContain('openfreemap.org');
  });
});

describe('projectZonePoints', () => {
  it('връща само зоните, чийто надпис е в кадъра', () => {
    const map = {
      project: ([lng]: [number, number]) => ({ x: (lng - 27.47) * 10000, y: 100 }),
      getContainer: () => ({ clientWidth: 300, clientHeight: 400 }),
    };
    const pts = projectZonePoints(map, zones);
    expect(Object.keys(pts)).toEqual(['z1']);
    expect(pts.z1).toEqual([50, 100]);
  });
});
