// Общи помощници за геометрия на зони — чист модул (без карта), тества се във Node.
// Картата (MapLibre GL JS) и чертането (terra-draw) работят директно с GeoJSON [lng, lat] в WGS84,
// така че тук няма проекции: само затваряне/ориентация на пръстени и валидация.
//
// GeoJSON (RFC 7946): външният пръстен е обратно на часовника, дупките — по часовника.

import type { GeoJsonPolygon, LinearRing, Position, ZoneGeometry } from '@/types/geo';

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Ориентирана площ (формула на Гаус). > 0 → обратно на часовника в координати x надясно, y нагоре. */
export function signedArea(ring: readonly Position[]): number {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return s / 2;
}

const samePoint = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];

/** Маха поредните повторения и затваря пръстена (последната точка = първата). */
export function closeRing(points: readonly Position[]): LinearRing {
  const out: Position[] = [];
  for (const p of points) if (!out.length || !samePoint(out[out.length - 1], p)) out.push([p[0], p[1]]);
  if (out.length && !samePoint(out[0], out[out.length - 1])) out.push([out[0][0], out[0][1]]);
  return out;
}

/** Пръстенът с исканата посока: ccw = true → обратно на часовника. */
function orient(ring: LinearRing, ccw: boolean): LinearRing {
  return signedArea(ring) > 0 === ccw ? ring : [...ring].reverse();
}

/**
 * Пръстени от картата/чертането → GeoJSON Polygon ([lng, lat], WGS84, 6 знака, затворени пръстени).
 * Първият пръстен е външният контур (обратно на часовника), останалите — дупки (по часовника).
 */
export function toGeoJsonPolygon(rings: readonly (readonly (readonly number[])[])[]): GeoJsonPolygon {
  return {
    type: 'Polygon',
    coordinates: rings.map((ring, i) =>
      orient(closeRing(ring.map(([lng, lat]) => [round6(lng), round6(lat)] as Position)), i === 0),
    ),
  };
}

/** Чертежът на картата (terra-draw) редактира само прост полигон: един контур, без дупки. */
export const isEditableGeometry = (g: ZoneGeometry): g is GeoJsonPolygon => g.type === 'Polygon' && g.coordinates.length === 1;

/* ───────────── Валидация ───────────── */

type Pt = readonly [number, number];

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const onSegment = (p: Pt, a: Pt, b: Pt) =>
  Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);

/** Дали отсечките ab и cd имат обща точка (вкл. допиране и застъпване по права). */
function segmentsTouch(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return (
    (d1 === 0 && onSegment(a, c, d)) ||
    (d2 === 0 && onSegment(b, c, d)) ||
    (d3 === 0 && onSegment(c, a, b)) ||
    (d4 === 0 && onSegment(d, a, b))
  );
}

/** Дали затвореният пръстен се пресича сам (несъседни страни имат обща точка). */
export function ringSelfIntersects(ring: readonly Position[]): boolean {
  const n = ring.length - 1; // брой страни (последната точка = първата)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // Съседните страни делят връх — това не е пресичане. Първата и последната също са съседни.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsTouch(ring[i], ring[i + 1], ring[j], ring[j + 1])) return true;
    }
  }
  return false;
}

export type RingProblem = 'notClosed' | 'tooFewPoints' | 'selfIntersecting' | 'zeroArea';

/** Проверка на един пръстен: затворен, поне 3 различни точки, без самопресичане, с площ. */
export function validateRing(ring: readonly Position[]): RingProblem | null {
  if (ring.length < 2 || !samePoint(ring[0], ring[ring.length - 1])) return 'notClosed';
  const distinct = new Set(ring.slice(0, -1).map((p) => `${p[0]},${p[1]}`));
  if (distinct.size < 3) return 'tooFewPoints';
  // Самопресичането се проверява преди площта: симетричната „пеперуда“ има нулева ориентирана площ.
  if (ringSelfIntersects(ring)) return 'selfIntersecting';
  if (signedArea(ring) === 0) return 'zeroArea';
  return null;
}

/** Проверка на целия полигон (всички пръстени). Връща първия проблем или null. */
export function validatePolygon(polygon: GeoJsonPolygon): RingProblem | null {
  if (!polygon.coordinates.length) return 'tooFewPoints';
  for (const ring of polygon.coordinates) {
    const problem = validateRing(ring);
    if (problem) return problem;
  }
  return null;
}
