// Ръчно въведена граница на зона (GeoJSON Polygon като текст) — за редактора без карта (няма WebGL2).
// Чист модул: проверява JSON-а, формата и пръстена със същата валидация като картата и сървъра.

import { validatePolygon, type RingProblem } from '@/lib/arcgis-geometry';
import type { GeoJsonPolygon, Position } from '@/types/geo';

export type PolygonInputError = 'badJson' | 'notPolygon' | RingProblem;

export type PolygonInputResult = { ok: true; polygon: GeoJsonPolygon } | { ok: false; error: PolygonInputError };

const isPosition = (p: unknown): p is Position =>
  Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Текст → GeoJSON Polygon. Приема и Feature с Polygon геометрия. Не затваря пръстена сам — затвореността се проверява. */
export function parsePolygonInput(text: string): PolygonInputResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: 'badJson' };
  }
  if (value && typeof value === 'object' && (value as { type?: unknown }).type === 'Feature') {
    value = (value as { geometry?: unknown }).geometry;
  }
  const v = value as { type?: unknown; coordinates?: unknown } | null;
  if (!v || v.type !== 'Polygon' || !Array.isArray(v.coordinates) || v.coordinates.length === 0) {
    return { ok: false, error: 'notPolygon' };
  }
  const rings = v.coordinates as unknown[];
  if (!rings.every((r) => Array.isArray(r) && r.length > 0 && r.every(isPosition))) return { ok: false, error: 'notPolygon' };
  // Само [lng, lat] (без височина), закръглени до 6 знака като останалите зони.
  const polygon: GeoJsonPolygon = {
    type: 'Polygon',
    coordinates: (rings as number[][][]).map((r) =>
      r.map(([lng, lat]) => [Math.round(lng * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6] as Position),
    ),
  };
  const problem = validatePolygon(polygon);
  return problem ? { ok: false, error: problem } : { ok: true, polygon };
}

/** Красив JSON за текстовото поле (по една точка на ред). */
export function formatPolygonInput(polygon: GeoJsonPolygon | null): string {
  if (!polygon) return '';
  const rings = polygon.coordinates
    .map((ring) => '    [\n' + ring.map(([lng, lat]) => `      [${lng}, ${lat}]`).join(',\n') + '\n    ]')
    .join(',\n');
  return `{\n  "type": "Polygon",\n  "coordinates": [\n${rings}\n  ]\n}`;
}
