import { describe, expect, it } from 'vitest';
import {
  arcgisToGeoJson,
  closeRing,
  geoJsonToArcgis,
  lngLatToWebMercator,
  ringSelfIntersects,
  signedArea,
  validatePolygon,
  validateRing,
  webMercatorToLngLat,
} from '@/lib/arcgis-geometry';
import { geometrySchema } from '@/lib/schemas';
import type { GeoJsonPolygon, Position } from '@/types/geo';

// Квадрат в центъра на Бургас, обратно на часовника (както иска GeoJSON).
const square: GeoJsonPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [27.47, 42.49],
      [27.48, 42.49],
      [27.48, 42.5],
      [27.47, 42.5],
      [27.47, 42.49],
    ],
  ],
};

describe('Web Mercator ↔ градуси', () => {
  it('отива и се връща без загуба (до 1e-9°)', () => {
    for (const [lng, lat] of [[27.4719, 42.4956], [0, 0], [-122.4, 37.8], [23.32, 42.69]] as Position[]) {
      const [x, y] = lngLatToWebMercator(lng, lat);
      const [lng2, lat2] = webMercatorToLngLat(x, y);
      expect(lng2).toBeCloseTo(lng, 9);
      expect(lat2).toBeCloseTo(lat, 9);
    }
  });
  it('познати стойности', () => {
    const [x, y] = lngLatToWebMercator(0, 0);
    expect(x).toBeCloseTo(0, 6);
    expect(y).toBeCloseTo(0, 6);
    expect(lngLatToWebMercator(180, 0)[0]).toBeCloseTo(20037508.34, 1);
  });
});

describe('GeoJSON → ArcGIS → GeoJSON', () => {
  it('ArcGIS пръстенът е по часовника и в WGS84', () => {
    const a = geoJsonToArcgis(square);
    expect(a.spatialReference.wkid).toBe(4326);
    expect(signedArea(a.rings[0] as Position[])).toBeLessThan(0);
  });
  it('обратното превръщане дава същия полигон (WGS84)', () => {
    expect(arcgisToGeoJson(geoJsonToArcgis(square))).toEqual(square);
  });
  it('от Web Mercator (както връща SketchViewModel): [lng, lat], 6 знака, затворен, обратно на часовника', () => {
    const ringMerc = square.coordinates[0]
      .slice(0, -1)
      .reverse() // по часовника, без затваряща точка — както може да дойде от картата
      .map(([lng, lat]) => lngLatToWebMercator(lng, lat));
    const g = arcgisToGeoJson({ rings: [ringMerc], spatialReference: { wkid: 102100, latestWkid: 3857 } });
    const ring = g.coordinates[0];
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(signedArea(ring)).toBeGreaterThan(0);
    for (const [lng, lat] of ring) {
      expect(Number.isInteger(Math.round(lng * 1e6))).toBe(true);
      expect(lng).toBeGreaterThan(27.46);
      expect(lat).toBeGreaterThan(42.48);
    }
    expect(new Set(ring.map((p) => p.join(',')))).toEqual(new Set(square.coordinates[0].map((p) => p.join(','))));
  });
  it('дупките се обръщат по часовника в GeoJSON', () => {
    const hole: Position[] = [
      [27.472, 42.492],
      [27.472, 42.494],
      [27.474, 42.494],
      [27.474, 42.492],
      [27.472, 42.492],
    ];
    const g = arcgisToGeoJson(geoJsonToArcgis({ type: 'Polygon', coordinates: [square.coordinates[0], hole] }));
    expect(signedArea(g.coordinates[0])).toBeGreaterThan(0);
    expect(signedArea(g.coordinates[1])).toBeLessThan(0);
  });
  it('непозната проекция → грешка', () => {
    expect(() => arcgisToGeoJson({ rings: [[[0, 0]]], spatialReference: { wkid: 32635 } })).toThrow();
  });
});

describe('closeRing', () => {
  it('маха повторенията и затваря', () => {
    expect(
      closeRing([
        [1, 1],
        [1, 1],
        [2, 1],
        [2, 2],
      ]),
    ).toEqual([
      [1, 1],
      [2, 1],
      [2, 2],
      [1, 1],
    ]);
  });
});

describe('валидация на полигон', () => {
  it('правилният квадрат минава', () => {
    expect(validatePolygon(square)).toBeNull();
    expect(geometrySchema.safeParse(square).success).toBe(true);
  });
  it('незатворен пръстен', () => {
    expect(validateRing(square.coordinates[0].slice(0, -1))).toBe('notClosed');
  });
  it('по-малко от 3 различни точки', () => {
    const ring: Position[] = [
      [27.47, 42.49],
      [27.48, 42.49],
      [27.47, 42.49],
      [27.47, 42.49],
    ];
    expect(validateRing(ring)).toBe('tooFewPoints');
    expect(geometrySchema.safeParse({ type: 'Polygon', coordinates: [ring] }).success).toBe(false);
  });
  it('„пеперуда“ (самопресичане) не минава', () => {
    const bowtie: Position[] = [
      [27.47, 42.49],
      [27.48, 42.5],
      [27.48, 42.49],
      [27.47, 42.5],
      [27.47, 42.49],
    ];
    expect(ringSelfIntersects(bowtie)).toBe(true);
    expect(validateRing(bowtie)).toBe('selfIntersecting');
    expect(geometrySchema.safeParse({ type: 'Polygon', coordinates: [bowtie] }).success).toBe(false);
  });
  it('точки на една права (нулева площ)', () => {
    const line: Position[] = [
      [27.47, 42.49],
      [27.48, 42.49],
      [27.49, 42.49],
      [27.47, 42.49],
    ];
    expect(validateRing(line)).toBe('zeroArea');
  });
  it('празен полигон', () => {
    expect(validatePolygon({ type: 'Polygon', coordinates: [] })).toBe('tooFewPoints');
  });
});
