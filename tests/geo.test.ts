import { describe, expect, it } from 'vitest';
import { BURGAS_DEMO_POINT, ZONES } from '../prisma/seed-data';
import { DEMO_LOCATION } from '@/lib/constants';
import {
  bboxOf,
  distanceMeters,
  findZoneAt,
  findZoneNear,
  inBBox,
  isNearOrInside,
  labelPoint,
  pointInGeometry,
  type Locatable,
} from '@/lib/geo';
import type { Position, ZoneGeometry } from '@/types/geo';

/** Квадрат 23.00..23.01 × 42.00..42.01 (затворен пръстен). */
const square = (lng: number, lat: number, size = 0.01): Position[] => [
  [lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat],
];

const SQUARE: ZoneGeometry = { type: 'Polygon', coordinates: [square(23, 42)] };

const polygonOf = (ring: Position[]): ZoneGeometry => ({ type: 'Polygon', coordinates: [ring] });

describe('pointInGeometry', () => {
  it('inside and outside a Polygon', () => {
    expect(pointInGeometry({ lat: 42.005, lng: 23.005 }, SQUARE)).toBe(true);
    expect(pointInGeometry({ lat: 42.02, lng: 23.005 }, SQUARE)).toBe(false);
    expect(pointInGeometry({ lat: 42.005, lng: 22.99 }, SQUARE)).toBe(false);
  });

  it('works with a MultiPolygon', () => {
    const multi: ZoneGeometry = { type: 'MultiPolygon', coordinates: [[square(23, 42)], [square(24, 43)]] };
    expect(pointInGeometry({ lat: 42.005, lng: 23.005 }, multi)).toBe(true);
    expect(pointInGeometry({ lat: 43.005, lng: 24.005 }, multi)).toBe(true);
    expect(pointInGeometry({ lat: 42.5, lng: 23.5 }, multi)).toBe(false);
  });

  it('a hole is outside', () => {
    const withHole: ZoneGeometry = {
      type: 'Polygon',
      coordinates: [square(23, 42), square(23.004, 42.004, 0.002)],
    };
    expect(pointInGeometry({ lat: 42.005, lng: 23.005 }, withHole)).toBe(false);
    expect(pointInGeometry({ lat: 42.001, lng: 23.001 }, withHole)).toBe(true);
  });
});

describe('bboxOf / inBBox', () => {
  it('bbox of a Polygon', () => {
    expect(bboxOf(SQUARE)).toEqual({ minLat: 42, minLng: 23, maxLat: 42.01, maxLng: 23.01 });
  });

  it('bbox of a MultiPolygon covers all parts', () => {
    const multi: ZoneGeometry = { type: 'MultiPolygon', coordinates: [[square(23, 42)], [square(24, 43)]] };
    expect(bboxOf(multi)).toEqual({ minLat: 42, minLng: 23, maxLat: 43.01, maxLng: 24.01 });
  });

  it('inBBox with and without padding', () => {
    const b = bboxOf(SQUARE);
    expect(inBBox({ lat: 42.005, lng: 23.005 }, b)).toBe(true);
    expect(inBBox({ lat: 42.0105, lng: 23.005 }, b)).toBe(false);
    expect(inBBox({ lat: 42.0105, lng: 23.005 }, b, 0.001)).toBe(true);
    expect(inBBox({ lat: 41.9985, lng: 22.9985 }, b, 0.001)).toBe(false);
  });
});

describe('findZoneAt', () => {
  const zone = (ring: Position[], isActive?: boolean) => {
    const polygon = polygonOf(ring);
    return { polygon, bbox: bboxOf(polygon), isActive };
  };
  const a = { id: 'a', ...zone(square(23, 42)) };
  const b = { id: 'b', ...zone(square(24, 43)) };

  it('finds the zone containing the point', () => {
    expect(findZoneAt([a, b], { lat: 43.005, lng: 24.005 })?.id).toBe('b');
  });

  it('returns null outside all zones', () => {
    expect(findZoneAt([a, b], { lat: 50, lng: 10 })).toBeNull();
    expect(findZoneAt([] as Locatable[], { lat: 42.005, lng: 23.005 })).toBeNull();
  });

  it('skips an inactive zone', () => {
    const off = { id: 'off', ...zone(square(23, 42), false) };
    expect(findZoneAt([off], { lat: 42.005, lng: 23.005 })).toBeNull();
    expect(findZoneAt([off, a], { lat: 42.005, lng: 23.005 })?.id).toBe('a');
  });

  it('a point in the bbox but outside the polygon is not found', () => {
    const triangle = zone([[23, 42], [23.01, 42], [23, 42.01], [23, 42]]);
    expect(findZoneAt([triangle], { lat: 42.009, lng: 23.009 })).toBeNull();
  });
});

describe('Демо локация', () => {
  // Изисква prisma/data/burgas-zones.json (генерира се от scripts/burgas-zones).
  const zones = ZONES.map((z) => {
    const polygon = z.geometry ?? polygonOf(z.ring);
    return { ...z, polygon, bbox: bboxOf(polygon) };
  });

  it('зоните на Бургас са 14: 9 сини и 5 зелени', () => {
    const burgas = zones.filter((z) => z.municipality === 'burgas');
    expect(burgas).toHaveLength(14);
    expect(burgas.filter((z) => z.color === 'blue')).toHaveLength(9);
    expect(burgas.filter((z) => z.color === 'green')).toHaveLength(5);
    // Статусът е по зона (генераторът): OFFICIAL само ако и правилата, и улиците са сверени.
    expect(burgas.every((z) => z.dataStatus === 'OFFICIAL' || z.dataStatus === 'DEMO')).toBe(true);
    expect(burgas.some((z) => z.dataStatus === 'OFFICIAL')).toBe(true);
  });

  it('is inside exactly one Blue zone of Burgas', () => {
    const inside = zones.filter((z) => pointInGeometry(DEMO_LOCATION, z.polygon));
    expect(inside).toHaveLength(1);
    expect(inside[0].municipality).toBe('burgas');
    expect(inside[0].color).toBe('blue');
  });

  it('findZoneAt gives the same zone', () => {
    const found = findZoneAt(zones, DEMO_LOCATION);
    expect(found?.municipality).toBe('burgas');
    expect(found?.color).toBe('blue');
  });

  it('is the demo point from the geometry file', () => {
    expect(BURGAS_DEMO_POINT).not.toBeNull();
    expect(DEMO_LOCATION).toEqual({ lat: BURGAS_DEMO_POINT![1], lng: BURGAS_DEMO_POINT![0] });
  });
});

describe('isNearOrInside', () => {
  // 1 м по дължина на ширина 42° ≈ 1 / (111320 · cos 42°) градуса
  const lngPerMeter = 1 / (111_320 * Math.cos((42.005 * Math.PI) / 180));
  const eastEdge = 23.01;
  const lat = 42.005;

  it('a point inside is true', () => {
    expect(isNearOrInside({ lat, lng: 23.005 }, SQUARE, 30)).toBe(true);
  });

  it('~20 m outside the edge is true with tolerance 30', () => {
    expect(isNearOrInside({ lat, lng: eastEdge + 20 * lngPerMeter }, SQUARE, 30)).toBe(true);
  });

  it('~100 m outside the edge is false with tolerance 30', () => {
    expect(isNearOrInside({ lat, lng: eastEdge + 100 * lngPerMeter }, SQUARE, 30)).toBe(false);
  });

  it('the tolerance matters', () => {
    const p = { lat, lng: eastEdge + 20 * lngPerMeter };
    expect(isNearOrInside(p, SQUARE, 10)).toBe(false);
    expect(isNearOrInside(p, SQUARE, 30)).toBe(true);
  });
});

describe('distanceMeters', () => {
  it('1 degree of latitude is about 111 km', () => {
    const d = distanceMeters({ lat: 42, lng: 23 }, { lat: 43, lng: 23 });
    expect(d).toBeGreaterThan(110_500);
    expect(d).toBeLessThan(111_800);
  });

  it('is 0 for the same point and symmetric', () => {
    const p = { lat: 42.6966, lng: 23.321 };
    const q = { lat: 42.14, lng: 24.75 };
    expect(distanceMeters(p, p)).toBe(0);
    expect(distanceMeters(p, q)).toBeCloseTo(distanceMeters(q, p), 6);
  });

  it('~10 m for 0.00009 degrees of latitude', () => {
    const d = distanceMeters({ lat: 42, lng: 23 }, { lat: 42.00009, lng: 23 });
    expect(d).toBeGreaterThan(9.5);
    expect(d).toBeLessThan(10.5);
  });
});

// GPS точка до ръба на зона: същият толеранс като на сървъра.
describe('findZoneNear', () => {
  const lngPerMeter = 1 / (111_320 * Math.cos((42.005 * Math.PI) / 180));
  const lat = 42.005;
  const zone: Locatable = { polygon: SQUARE, bbox: bboxOf(SQUARE) };

  it('finds the zone for a point inside', () => {
    expect(findZoneNear([zone], { lat, lng: 23.005 }, 30)).toBe(zone);
  });

  it('finds the zone ~15 m outside its edge with tolerance 30', () => {
    expect(findZoneNear([zone], { lat, lng: 23.01 + 15 * lngPerMeter }, 30)).toBe(zone);
  });

  it('finds nothing ~100 m outside', () => {
    expect(findZoneNear([zone], { lat, lng: 23.01 + 100 * lngPerMeter }, 30)).toBeNull();
  });

  it('an exact hit in the neighbouring zone wins over a nearby edge', () => {
    const next = polygonOf(square(23.01, 42));
    const neighbour: Locatable = { polygon: next, bbox: bboxOf(next) };
    expect(findZoneNear([zone, neighbour], { lat, lng: 23.01 + 5 * lngPerMeter }, 30)).toBe(neighbour);
  });

  it('skips an inactive zone', () => {
    const off: Locatable = { ...zone, isActive: false };
    expect(findZoneNear([off], { lat, lng: 23.01 + 15 * lngPerMeter }, 30)).toBeNull();
  });
});

describe('labelPoint', () => {
  it('надписът на всяка зона е върху самата зона (и при ивици с дупки)', () => {
    for (const z of ZONES) {
      const g = z.geometry ?? polygonOf(z.ring);
      expect(pointInGeometry(labelPoint(g), g), `${z.municipality} / ${z.name}`).toBe(true);
    }
  });
});
