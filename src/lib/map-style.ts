// Чиста логика на картата (MapLibre GL JS + OpenFreeMap): стил, GeoJSON на зоните, надписи на български.
// Без импорт от maplibre-gl (само типове) → тества се във Node; самата карта е в src/components/map/.
//
// Подложката е „Positron“ на OpenFreeMap (векторни плочки по схемата на OpenMapTiles, данни на OpenStreetMap).
// Без ключове и без акаунт: https://openfreemap.org/

import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { zoneShortLabel } from '@/components/zone/labels';
import { ZONE_COLORS } from '@/lib/constants';
import type { Locale, ZoneDTO } from '@/types/domain';
import { labelPoint } from '@/lib/geo';
import type { LatLng, ZoneGeometry } from '@/types/geo';

/** Точката за надписа на зоната — винаги върху зоната (src/lib/geo.ts → labelPoint). */
const labelCoordinates = (g: ZoneGeometry): [number, number] => {
  const p = labelPoint(g);
  return [p.lng, p.lat];
};

/** Стилът на подложката. Positron е спокойна сива основа — цветовете на зоните се открояват; улиците се четат лесно. */
export const BASEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
/** Тъмният стил на OpenFreeMap („dark“, същите плочки и схема) — ползва се при тъмна тема. */
export const DARK_BASEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
/** Подложката според темата. */
export const basemapStyleUrl = (dark: boolean): string => (dark ? DARK_BASEMAP_STYLE_URL : BASEMAP_STYLE_URL);
/** Плочките на OpenFreeMap са до z14, по-нагоре MapLibre ги „разтяга“ (векторно — остава рязко). */
export const MAX_ZOOM = 19;
export const MIN_ZOOM = 5;
/** Текстовите етикети на зоните се показват от това приближение нагоре — по-надолу се слепват. */
export const LABEL_MIN_ZOOM = 14;

export const ZONES_SOURCE = 'zones';
/**
 * Надписите на зоните са в ОТДЕЛЕН източник: символните слоеве чакат шрифтовете (glyphs) от OpenFreeMap, а докато
 * не дойдат, целият източник не е „зареден“. С отделен източник полигоните на зоните се рисуват и могат да се избират
 * веднага, дори когато сървърът за шрифтове е бавен; надписите се появяват, щом шрифтовете пристигнат.
 */
export const ZONE_LABELS_SOURCE = 'zone-labels';
export const USER_SOURCE = 'user';

/** Разделя колекцията на зоните на полигони (ZONES_SOURCE) и точки за надписите (ZONE_LABELS_SOURCE). */
export function splitZoneFeatures(fc: MapFeatureCollection): { zones: MapFeatureCollection; labels: MapFeatureCollection } {
  return {
    zones: { type: 'FeatureCollection', features: fc.features.filter((f) => f.properties.kind === 'zone') },
    labels: { type: 'FeatureCollection', features: fc.features.filter((f) => f.properties.kind === 'label') },
  };
}

/** Идентификатори на нашите слоеве. */
export const LAYER = {
  fill: 'zones-fill',
  line: 'zones-line',
  selectedFill: 'zones-selected-fill',
  selectedLine: 'zones-selected-line',
  labels: 'zones-labels',
  selectedLabel: 'zones-selected-label',
  userAccuracy: 'user-accuracy',
  userAccuracyLine: 'user-accuracy-line',
  userPoint: 'user-point',
} as const;

/** Слоевете, по които се улучва зона с клик/докосване (отгоре надолу). */
export const ZONE_HIT_LAYERS = [LAYER.selectedLabel, LAYER.labels, LAYER.selectedFill, LAYER.fill] as const;

type Expression = unknown[];

/** Етикетите на улици и места: български, при липса на превод — местното име. На английски: name:en → name. */
export function labelTextField(locale: Locale): Expression {
  return locale === 'en'
    ? ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']]
    : ['coalesce', ['get', 'name:bg'], ['get', 'name']];
}

const mentionsName = (v: unknown): boolean => /"name/.test(JSON.stringify(v ?? null));

/**
 * Сменя `text-field` на всеки символен слой, който показва име (улици, квартали, води…), с българския вариант.
 * Щитовете с номера на пътища (`ref`) и иконите без текст не се пипат. Връща копие — оригиналът не се променя.
 */
export function localizeLabels(layers: readonly LayerSpecification[], locale: Locale): LayerSpecification[] {
  const field = labelTextField(locale);
  return layers.map((layer) => {
    if (layer.type !== 'symbol' || !mentionsName(layer.layout?.['text-field'])) return layer;
    return { ...layer, layout: { ...layer.layout, 'text-field': field } } as LayerSpecification;
  });
}

/* ───────────── GeoJSON на зоните ───────────── */

export interface ZoneFeatureProps {
  kind: 'zone' | 'label';
  id: string;
  color: string;
  textColor: string;
  border: string;
  borderDark: string;
  text: string;
}

export type MapFeature = {
  type: 'Feature';
  properties: ZoneFeatureProps;
  geometry: ZoneGeometry | { type: 'Point'; coordinates: [number, number] };
};

export type MapFeatureCollection = { type: 'FeatureCollection'; features: MapFeature[] };

/**
 * ЕДИН източник за всички зони: по един полигон и по една точка за надписа на зона.
 * Цветовете са в свойствата, така че слоевете ползват само изрази (`['get', …]`).
 */
export function zonesFeatureCollection(
  zones: readonly Pick<ZoneDTO, 'id' | 'color' | 'polygon' | 'name' | 'nameEn' | 'shortName' | 'shortNameEn'>[],
  locale: Locale,
  withLabels = true,
): MapFeatureCollection {
  const features: MapFeature[] = [];
  for (const z of zones) {
    const c = ZONE_COLORS[z.color];
    const base = { id: z.id, color: c.bg, textColor: c.text, border: c.bg, borderDark: c.darkBorder, text: zoneShortLabel(z, locale) };
    features.push({ type: 'Feature', properties: { ...base, kind: 'zone' }, geometry: z.polygon });
    if (withLabels) features.push({ type: 'Feature', properties: { ...base, kind: 'label' }, geometry: { type: 'Point', coordinates: labelCoordinates(z.polygon) } });
  }
  return { type: 'FeatureCollection', features };
}

/** Кръг с радиус в метри като полигон (за точността на GPS); достатъчно точен за малки радиуси. */
export function circlePolygon(center: LatLng, radiusMeters: number, steps = 48): [number, number][] {
  const mPerDegLat = 111_320;
  const mPerDegLng = mPerDegLat * Math.cos((center.lat * Math.PI) / 180);
  const ring: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([center.lng + (Math.cos(a) * radiusMeters) / mPerDegLng, center.lat + (Math.sin(a) * radiusMeters) / mPerDegLat]);
  }
  ring.push(ring[0]);
  return ring;
}

/** „Ти си тук“: точката и (ако е известна и разумна) кръгът на точността. */
export function userFeatureCollection(point: LatLng | null, accuracy: number | null | undefined) {
  const features: unknown[] = [];
  if (point) {
    if (accuracy && accuracy < 500) {
      features.push({
        type: 'Feature',
        properties: { kind: 'accuracy' },
        geometry: { type: 'Polygon', coordinates: [circlePolygon(point, Math.max(5, accuracy))] },
      });
    }
    features.push({ type: 'Feature', properties: { kind: 'user' }, geometry: { type: 'Point', coordinates: [point.lng, point.lat] } });
  }
  return { type: 'FeatureCollection' as const, features };
}

/* ───────────── Слоеве ───────────── */

export const USER_COLOR = '#1749c9';

const isKind = (kind: string): Expression => ['==', ['get', 'kind'], kind];
const isSelected = (id: string | null): Expression => ['==', ['get', 'id'], id ?? ''];
const notSelected = (id: string | null): Expression => ['!=', ['get', 'id'], id ?? ''];
/** Цветът на контура: светъл или тъмен вариант на цвета на зоната (сменя се със setPaintProperty при смяна на темата). */
export const borderColor = (dark: boolean): Expression => ['get', dark ? 'borderDark' : 'border'];

export type ZoneLayerMode = 'main' | 'others';

/** Филтрите на слоевете, които зависят от избраната зона (сменят се със setFilter — без прерисуване на данните). */
export function selectionFilters(selectedId: string | null) {
  return {
    [LAYER.selectedFill]: ['all', isKind('zone'), isSelected(selectedId)],
    [LAYER.selectedLine]: ['all', isKind('zone'), isSelected(selectedId)],
    [LAYER.selectedLabel]: ['all', isKind('label'), isSelected(selectedId)],
    [LAYER.labels]: ['all', isKind('label'), notSelected(selectedId)],
  } as Record<string, Expression>;
}

/** Слоевете на зоните. `main` — основната карта; `others` — бледи пунктирани зони-ориентир в редактора. */
export function zoneLayers(mode: ZoneLayerMode, selectedId: string | null, dark: boolean): LayerSpecification[] {
  if (mode === 'others') {
    return [
      { id: LAYER.fill, type: 'fill', source: ZONES_SOURCE, filter: isKind('zone') as never, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.1 } },
      {
        id: LAYER.line,
        type: 'line',
        source: ZONES_SOURCE,
        filter: isKind('zone') as never,
        paint: { 'line-color': borderColor(dark), 'line-opacity': 0.6, 'line-width': 1.5, 'line-dasharray': [3, 2] },
      },
    ] as LayerSpecification[];
  }
  const f = selectionFilters(selectedId);
  return [
    { id: LAYER.fill, type: 'fill', source: ZONES_SOURCE, filter: isKind('zone'), paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.26 } },
    { id: LAYER.line, type: 'line', source: ZONES_SOURCE, filter: isKind('zone'), paint: { 'line-color': borderColor(dark), 'line-width': 1.9 }, layout: { 'line-join': 'round' } },
    { id: LAYER.selectedFill, type: 'fill', source: ZONES_SOURCE, filter: f[LAYER.selectedFill], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.45 } },
    { id: LAYER.selectedLine, type: 'line', source: ZONES_SOURCE, filter: f[LAYER.selectedLine], paint: { 'line-color': borderColor(dark), 'line-width': 3.75 }, layout: { 'line-join': 'round' } },
  ] as LayerSpecification[];
}

/** Надписите „Синя 3“ (от LABEL_MIN_ZOOM) и надписът на избраната зона (винаги), и „Ти си тук“ — отгоре над всичко. */
export function overlayLayers(selectedId: string | null): LayerSpecification[] {
  const f = selectionFilters(selectedId);
  const text = (size: number) => ({
    'text-field': ['get', 'text'],
    'text-font': ['Noto Sans Bold'],
    'text-size': size,
    'text-padding': 2,
  });
  const paint = (halo: number) => ({
    'text-color': ['get', 'textColor'],
    'text-halo-color': ['get', 'color'],
    'text-halo-width': halo,
  });
  return [
    {
      id: LAYER.labels,
      type: 'symbol',
      source: ZONE_LABELS_SOURCE,
      minzoom: LABEL_MIN_ZOOM,
      filter: f[LAYER.labels],
      layout: text(12),
      paint: paint(2.5),
    },
    {
      id: LAYER.selectedLabel,
      type: 'symbol',
      source: ZONE_LABELS_SOURCE,
      filter: f[LAYER.selectedLabel],
      layout: { ...text(14), 'text-allow-overlap': true },
      paint: { ...paint(3), 'text-halo-blur': 0 },
    },
    {
      id: LAYER.userAccuracy,
      type: 'fill',
      source: USER_SOURCE,
      filter: isKind('accuracy'),
      paint: { 'fill-color': USER_COLOR, 'fill-opacity': 0.12 },
    },
    {
      id: LAYER.userAccuracyLine,
      type: 'line',
      source: USER_SOURCE,
      filter: isKind('accuracy'),
      paint: { 'line-color': USER_COLOR, 'line-width': 0.75 },
    },
    {
      id: LAYER.userPoint,
      type: 'circle',
      source: USER_SOURCE,
      filter: isKind('user'),
      paint: { 'circle-color': USER_COLOR, 'circle-radius': 8, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 },
    },
  ] as LayerSpecification[];
}

export interface BuildStyleOptions {
  locale: Locale;
  mode: ZoneLayerMode;
  selectedId: string | null;
  dark: boolean;
  zones: MapFeatureCollection;
}

/** Празен стил само със сив фон и шрифтовете на OpenFreeMap — ако стилът на подложката не може да се свали (офлайн). */
export const EMPTY_BASE_STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eceff1' } }],
};

/** Същото, но с тъмен фон при тъмна тема. */
export const emptyBaseStyle = (dark: boolean): StyleSpecification =>
  dark
    ? { ...EMPTY_BASE_STYLE, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#0c0c0c' } }] }
    : EMPTY_BASE_STYLE;

/**
 * Стилът на подложката + нашите източници и слоеве, в един JSON — картата се създава веднъж и вече е пълна:
 * - надписите на улиците са на български;
 * - зоните (fill + line) са под надписите на улиците, а етикетите на зоните и „Ти си тук“ — отгоре.
 */
export function buildStyle(base: StyleSpecification, o: BuildStyleOptions): StyleSpecification {
  const baseLayers = localizeLabels(base.layers, o.locale);
  const firstSymbol = baseLayers.findIndex((l) => l.type === 'symbol');
  const at = firstSymbol === -1 ? baseLayers.length : firstSymbol;
  const zl = zoneLayers(o.mode, o.selectedId, o.dark);
  const layers = [...baseLayers.slice(0, at), ...zl, ...baseLayers.slice(at), ...(o.mode === 'main' ? overlayLayers(o.selectedId) : [])];
  const { zones, labels } = splitZoneFeatures(o.zones);
  return {
    ...base,
    sources: {
      ...base.sources,
      [ZONES_SOURCE]: {
        type: 'geojson',
        data: zones as never,
        // Опростяване според приближението (geojson-vt): по-малко върхове при отдалечаване.
        tolerance: 0.6,
        maxzoom: 17,
        buffer: 32,
      },
      [ZONE_LABELS_SOURCE]: { type: 'geojson', data: labels as never },
      [USER_SOURCE]: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers,
  };
}
