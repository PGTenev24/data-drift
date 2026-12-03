// Превръщане между геометрията на ArcGIS (полигон с rings) и GeoJSON, който пазим в базата.
// Чист модул без импорт от SDK-то — тества се във Node.
//
// Разлики, които трябва да се спазят:
// - GeoJSON: координати [lng, lat] в WGS84; външният пръстен е обратно на часовника (RFC 7946), дупките — по часовника.
// - ArcGIS: външният пръстен е ПО часовника, дупките — обратно. Картата работи в Web Mercator (wkid 3857/102100),
//   а SketchViewModel връща геометрията в нейната проекция.

import type { GeoJsonPolygon, LinearRing, Position } from '@/types/geo';

/** Полигон във формата на ArcGIS JSON (както Polygon.toJSON() / fromJSON()). */
export interface ArcgisPolygonJson {
  rings: number[][][];
  spatialReference: { wkid: number; latestWkid?: number };
}

const EARTH_RADIUS = 6378137;
const WEB_MERCATOR_WKIDS = new Set([3857, 102100, 102113, 900913]);
const WGS84_WKID = 4326;

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
const isWebMercator = (sr: ArcgisPolygonJson['spatialReference']) =>
  WEB_MERCATOR_WKIDS.has(sr.wkid) || (sr.latestWkid !== undefined && WEB_MERCATOR_WKIDS.has(sr.latestWkid));

/** Web Mercator (метри) → [lng, lat] в градуси. */
export function webMercatorToLngLat(x: number, y: number): Position {
  const lng = (x / EARTH_RADIUS) * (180 / Math.PI);
  const lat = (2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2) * (180 / Math.PI);
  return [lng, lat];
}

/** [lng, lat] в градуси → Web Mercator (метри). */
export function lngLatToWebMercator(lng: number, lat: number): [number, number] {
  const x = (lng * Math.PI * EARTH_RADIUS) / 180;
  const y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * EARTH_RADIUS;
  return [x, y];
}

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
 * ArcGIS полигон → GeoJSON Polygon ([lng, lat], WGS84, 6 знака, затворени пръстени).
 * Първият пръстен е външният контур, останалите — дупки.
 */
export function arcgisToGeoJson(polygon: ArcgisPolygonJson): GeoJsonPolygon {
  const mercator = isWebMercator(polygon.spatialReference);
  if (!mercator && polygon.spatialReference.wkid !== WGS84_WKID) {
    throw new Error(`Неподдържана проекция: wkid ${polygon.spatialReference.wkid}`);
  }
  const rings = polygon.rings.map((ring, i) => {
    const pts = ring.map(([x, y]) => {
      const [lng, lat] = mercator ? webMercatorToLngLat(x, y) : [x, y];
      return [round6(lng), round6(lat)] as Position;
    });
    return orient(closeRing(pts), i === 0);
  });
  return { type: 'Polygon', coordinates: rings };
}

/** GeoJSON Polygon → ArcGIS полигон в WGS84 (външният пръстен по часовника, дупките обратно). */
export function geoJsonToArcgis(polygon: GeoJsonPolygon): ArcgisPolygonJson {
  return {
    rings: polygon.coordinates.map((ring, i) => orient(closeRing(ring), i !== 0).map(([lng, lat]) => [lng, lat])),
    spatialReference: { wkid: WGS84_WKID },
  };
}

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
