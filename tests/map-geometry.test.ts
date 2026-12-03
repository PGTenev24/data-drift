import { describe, expect, it } from 'vitest';
import { closeRing, ringSelfIntersects, signedArea, toGeoJsonPolygon, validatePolygon, validateRing } from '@/lib/map-geometry';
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

describe('toGeoJsonPolygon (от картата/чертането)', () => {
  it('обратен ред без затваряща точка → затворен, обратно на часовника, 6 знака', () => {
    const open = square.coordinates[0]
      .slice(0, -1)
      .reverse() // по часовника, без затваряща точка — както може да дойде от чертането
      .map(([lng, lat]) => [lng + 1e-9, lat]);
    const g = toGeoJsonPolygon([open]);
    const ring = g.coordinates[0];
    expect(g.type).toBe('Polygon');
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(signedArea(ring)).toBeGreaterThan(0);
    expect(new Set(ring.map((p) => p.join(',')))).toEqual(new Set(square.coordinates[0].map((p) => p.join(','))));
    expect(validatePolygon(g)).toBeNull();
  });
  it('вече правилен полигон не се променя', () => {
    expect(toGeoJsonPolygon(square.coordinates)).toEqual(square);
  });
  it('дупките се обръщат по часовника в GeoJSON', () => {
    const hole: Position[] = [
      [27.472, 42.492],
      [27.472, 42.494],
      [27.474, 42.494],
      [27.474, 42.492],
      [27.472, 42.492],
    ];
    const g = toGeoJsonPolygon([[...square.coordinates[0]].reverse(), [...hole].reverse()]);
    expect(signedArea(g.coordinates[0])).toBeGreaterThan(0);
    expect(signedArea(g.coordinates[1])).toBeLessThan(0);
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

describe('geometrySchema и зоните на Бургас', () => {
  it('всяка генерирана зона (ивици с дупки, MultiPolygon) минава валидацията на админа', async () => {
    const { readFileSync } = await import('node:fs');
    const data = JSON.parse(readFileSync('prisma/data/burgas-zones.json', 'utf8')) as { zones: { name: string; geometry: unknown }[] };
    for (const z of data.zones) expect(geometrySchema.safeParse(z.geometry).success, z.name).toBe(true);
  });
});
