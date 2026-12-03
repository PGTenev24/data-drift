import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import type { BBox, LatLng, Position, ZoneGeometry } from '@/types/geo';

const rings = (g: ZoneGeometry): Position[][] => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat());
const outerRings = (g: ZoneGeometry): Position[][] =>
  g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);

export function bboxOf(g: ZoneGeometry): BBox {
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const ring of outerRings(g)) {
    for (const [lng, lat] of ring) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  }
  return { minLat, minLng, maxLat, maxLng };
}

export const inBBox = (p: LatLng, b: BBox, padDeg = 0) =>
  p.lat >= b.minLat - padDeg && p.lat <= b.maxLat + padDeg && p.lng >= b.minLng - padDeg && p.lng <= b.maxLng + padDeg;

export const pointInGeometry = (p: LatLng, g: ZoneGeometry) =>
  booleanPointInPolygon([p.lng, p.lat], g as Parameters<typeof booleanPointInPolygon>[1]);

/** Разстояние в метри от точка до най-близкия ръб (плоско приближение — достатъчно за десетки метри). */
export function distanceToEdgeMeters(p: LatLng, g: ZoneGeometry): number {
  const mPerDegLat = 111_320;
  const mPerDegLng = 111_320 * Math.cos((p.lat * Math.PI) / 180);
  const toXY = ([lng, lat]: Position) => [(lng - p.lng) * mPerDegLng, (lat - p.lat) * mPerDegLat] as const;
  let best = Infinity;
  for (const ring of rings(g)) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, ay] = toXY(ring[i]);
      const [bx, by] = toXY(ring[i + 1]);
      const dx = bx - ax, dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) best = d;
    }
  }
  return best;
}

/** В зоната или на ≤ toleranceMeters от ръба ѝ. */
export function isNearOrInside(p: LatLng, g: ZoneGeometry, toleranceMeters: number): boolean {
  return pointInGeometry(p, g) || distanceToEdgeMeters(p, g) <= toleranceMeters;
}

export interface Locatable {
  polygon: ZoneGeometry;
  bbox: BBox;
  isActive?: boolean;
}

/** Зоната, в която е точката (бърз филтър по bbox, после точна проверка). */
export function findZoneAt<T extends Locatable>(zones: readonly T[], p: LatLng): T | null {
  for (const z of zones) {
    if (z.isActive === false) continue;
    if (!inBBox(p, z.bbox)) continue;
    if (pointInGeometry(p, z.polygon)) return z;
  }
  return null;
}

/** Метри в един градус географска дължина на 44° с.ш. — най-малката стойност в България (за bbox филтъра). */
const MIN_METERS_PER_DEGREE_BG = 80_000;

/**
 * Зоната за GPS точка със същия толеранс като сървъра: първо точно попадение (то печели, ако
 * точката е в съседна зона); иначе най-близката активна зона, чийто ръб е на ≤ toleranceMeters.
 * Нужно е, защото GPS-ът на телефона не е точен до метър и точка до ръба може да „излезе“ навън.
 */
export function findZoneNear<T extends Locatable>(zones: readonly T[], p: LatLng, toleranceMeters: number): T | null {
  const exact = findZoneAt(zones, p);
  if (exact) return exact;
  const padDeg = toleranceMeters / MIN_METERS_PER_DEGREE_BG;
  let best: T | null = null;
  let bestDistance = toleranceMeters;
  for (const z of zones) {
    if (z.isActive === false || !inBBox(p, z.bbox, padDeg)) continue;
    const d = distanceToEdgeMeters(p, z.polygon);
    if (d <= bestDistance) {
      best = z;
      bestDistance = d;
    }
  }
  return best;
}

const labelCache = new WeakMap<ZoneGeometry, LatLng>();
const LABEL_GRID = 40;

/**
 * Точка за надписа на зоната — винаги ВЪРХУ зоната. Обикновено средният център на външния контур; при зона-ивица
 * около улици (с дупки — кварталите) той често е в дупка, затова тогава от решетка в обхвата на зоната се взима
 * точката, която е най-навътре в ивицата (≥ 80 % от най-голямото разстояние до ръба) и най-близо до центъра.
 */
export function labelPoint(g: ZoneGeometry): LatLng {
  const cached = labelCache.get(g);
  if (cached) return cached;
  const ring = outerRings(g)[0];
  const pts = ring.slice(0, -1);
  const center = {
    lng: pts.reduce((s, [x]) => s + x, 0) / pts.length,
    lat: pts.reduce((s, [, y]) => s + y, 0) / pts.length,
  };
  let result = center;
  if (!pointInGeometry(center, g)) {
    const b = bboxOf(g);
    const inside: { p: LatLng; edge: number }[] = [];
    for (let i = 0; i <= LABEL_GRID; i++) {
      for (let j = 0; j <= LABEL_GRID; j++) {
        const p = { lng: b.minLng + ((b.maxLng - b.minLng) * i) / LABEL_GRID, lat: b.minLat + ((b.maxLat - b.minLat) * j) / LABEL_GRID };
        if (pointInGeometry(p, g)) inside.push({ p, edge: distanceToEdgeMeters(p, g) });
      }
    }
    const maxEdge = Math.max(0, ...inside.map((c) => c.edge));
    let bestD = Infinity;
    for (const c of inside) {
      if (c.edge < maxEdge * 0.8) continue;
      const d = (c.p.lng - center.lng) ** 2 + (c.p.lat - center.lat) ** 2;
      if (d < bestD) {
        bestD = d;
        result = c.p;
      }
    }
  }
  labelCache.set(g, result);
  return result;
}

/** Разстояние между две точки в метри (Haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
