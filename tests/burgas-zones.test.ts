import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as pc from 'polyclip-ts';
import { describe, expect, it } from 'vitest';
import { validateRing } from '@/lib/map-geometry';
import { bboxOf, findZoneAt, pointInGeometry, type Locatable } from '@/lib/geo';
import type { Position, ZoneGeometry } from '@/types/geo';

// Тест на генерираните полигони на 14-те платени подзони (prisma/data/burgas-zones.json):
// ивици около улиците (виж scripts/burgas-zones/README.md).

interface Sample {
  street: string;
  osmWayId: number;
  point: Position;
}
interface JsonZone {
  key: string;
  color: 'blue' | 'green';
  name: string;
  nameEn: string;
  shortName: string;
  shortNameEn: string;
  district: string;
  districtEn: string;
  boundary: string;
  sourceUrl: string;
  approximation: string;
  dataStatus: 'OFFICIAL' | 'DEMO';
  statusReason: string;
  streets: { kind: string; name: string; section?: string }[];
  rules: {
    priceCentsPerHour: number;
    schedule: { weekly: Record<string, { from: string; to: string }[]>; seasons?: { from: string; to: string }[] };
    sms: { number: string; format: string; minutesPerMessage: number };
    sources: string[];
    verifiedAt: string;
    missing: string[];
  };
  geometry: ZoneGeometry;
  stats: { vertices: number; polygons: number; areaM2: number };
  ring: Position[];
  sampleInside: Position;
  sampleListed: Sample;
  sampleInterior: Sample | null;
  sampleUnpaid: Sample & { distToZoneM: number };
  osmWayIds: number[];
}
interface Data {
  generatedAt: string;
  officialSource: { blue: string; green: string; officialAsOf: string; verifiedAt: string };
  method: { halfWidthM: number };
  demoPoint: Position;
  demoPointInfo: { zone: string; street: string; osmWayId: number; highway: string };
  zones: JsonZone[];
}

const data = JSON.parse(readFileSync(join(__dirname, '..', 'prisma', 'data', 'burgas-zones.json'), 'utf8')) as Data;
const BBOX = { minLat: 42.48, maxLat: 42.54, minLng: 27.44, maxLng: 27.51 };

type Z = JsonZone & Locatable;
const zones: Z[] = data.zones.map((z) => ({ ...z, polygon: z.geometry, bbox: bboxOf(z.geometry) }));

// ---- плоска геометрия в метри (достатъчна за мащаба на града)
const KY = 111_320;
const KX = KY * Math.cos((42.5 * Math.PI) / 180);
type XY = [number, number];
const toXY = ([lng, lat]: Position): XY => [lng * KX, lat * KY];
const polysOf = (g: ZoneGeometry): Position[][][] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const signed = (ring: Position[]) => {
  const p = ring.map(toXY);
  let s = 0;
  for (let i = 0; i < p.length - 1; i++) s += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1];
  return s / 2;
};
const areaOf = (g: ZoneGeometry) => polysOf(g).reduce((s, poly) => s + Math.abs(signed(poly[0])) - poly.slice(1).reduce((t, h) => t + Math.abs(signed(h)), 0), 0);
const toPc = (g: ZoneGeometry): pc.Geom => polysOf(g).map((poly) => poly.map((r) => r.map(toXY))) as pc.Geom;
const xyArea = (ring: XY[]) => {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(s / 2);
};
const pcArea = (g: ReturnType<typeof pc.intersection>) =>
  (g as unknown as XY[][][]).reduce((s: number, poly: XY[][]) => s + xyArea(poly[0]) - poly.slice(1).reduce((t: number, h: XY[]) => t + xyArea(h), 0), 0);

/** Собствено пресичане на два сегмента (само вътрешни точки, не по-близо от 0,5 м до край). */
function crosses(a: XY, b: XY, c: XY, d: XY): boolean {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return false;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) return false;
  const hit: XY = [a[0] + t * r[0], a[1] + t * r[1]];
  return ![a, b, c, d].some((q) => Math.hypot(q[0] - hit[0], q[1] - hit[1]) < 0.5);
}

const lonlat = (p: Position) => ({ lng: p[0], lat: p[1] });
const inside = (z: Z, p: Position) => pointInGeometry(lonlat(p), z.polygon);

describe('burgas-zones.json — структура', () => {
  it('точно 14 зони с уникални ключове и имена', () => {
    expect(zones).toHaveLength(14);
    expect(new Set(zones.map((z) => z.key)).size).toBe(14);
    expect(new Set(zones.map((z) => z.name)).size).toBe(14);
    const keys = [...Array.from({ length: 9 }, (_, i) => `burgas-blue-${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `burgas-green-${i + 1}`)];
    expect(zones.map((z) => z.key)).toEqual(keys);
  });

  it('имена, цвят, източник, списък с улици', () => {
    for (const z of zones) {
      const n = Number(z.key.split('-')[2]);
      const [bg, en] = z.color === 'blue' ? ['Синя', 'Blue'] : ['Зелена', 'Green'];
      expect(z.name).toBe(`${bg} зона – Подзона ${n}`);
      expect(z.nameEn).toBe(`${en} zone – Subzone ${n}`);
      expect(z.shortName).toBe(`${bg} ${n}`);
      expect(z.shortNameEn).toBe(`${en} ${n}`);
      expect(z.district.length).toBeGreaterThan(0);
      expect(z.districtEn.length).toBeGreaterThan(0);
      expect(z.boundary.length).toBeGreaterThan(0);
      expect(z.approximation.length).toBeGreaterThan(0);
      expect(z.streets.length).toBeGreaterThan(0);
      expect(z.sourceUrl).toBe(z.color === 'blue' ? data.officialSource.blue : data.officialSource.green);
      expect(z.osmWayIds.length).toBeGreaterThan(0);
    }
    expect(data.officialSource.officialAsOf).toBe('2024-05-07');
  });

  it('правилата са само официалните: 1,00 €/ч, SMS 1356 (синя) / 1357 (зелена), 1 SMS = 1 час', () => {
    for (const z of zones) {
      expect(z.rules.priceCentsPerHour).toBe(100);
      expect(z.rules.sms.number).toBe(z.color === 'blue' ? '1356' : '1357');
      expect(z.rules.sms.format).toContain('{plate}');
      expect(z.rules.sms.minutesPerMessage).toBe(60);
      expect(z.rules.sources.length).toBeGreaterThanOrEqual(3);
      expect(z.rules.verifiedAt).toBe(data.officialSource.verifiedAt);
      const w = z.rules.schedule.weekly;
      expect(w.mon).toEqual([{ from: '09:00', to: '19:00' }]);
      expect(w.sat).toEqual([]);
      if (z.color === 'green') expect(z.rules.schedule.seasons).toEqual([expect.objectContaining({ from: '05-01', to: '09-30' })]);
      else expect(z.rules.schedule.seasons).toBeUndefined();
    }
  });

  it('OFFICIAL само без липсващи данни; DEMO винаги с причина', () => {
    for (const z of zones) {
      if (z.dataStatus === 'OFFICIAL') expect(z.rules.missing).toEqual([]);
      else expect(z.statusReason.length).toBeGreaterThan(10);
    }
  });
});

describe.each(zones)('$key — геометрия', (z) => {
  const polys = polysOf(z.geometry);

  it('валидни затворени пръстени, ≥ 4 точки, в bbox на Бургас', () => {
    expect(polys.length).toBeGreaterThanOrEqual(1);
    for (const poly of polys) {
      for (const ring of poly) {
        expect(ring.length).toBeGreaterThanOrEqual(4);
        expect(ring[0]).toEqual(ring[ring.length - 1]);
        expect(new Set(ring.map((p) => p.join(','))).size).toBeGreaterThanOrEqual(3);
        for (const [lng, lat] of ring) {
          expect(Number.isFinite(lng) && Number.isFinite(lat)).toBe(true);
          expect(lat).toBeGreaterThanOrEqual(BBOX.minLat);
          expect(lat).toBeLessThanOrEqual(BBOX.maxLat);
          expect(lng).toBeGreaterThanOrEqual(BBOX.minLng);
          expect(lng).toBeLessThanOrEqual(BBOX.maxLng);
        }
      }
    }
  });

  it('външни пръстени обратно на часовника, дупки по часовника; площ и брой върхове в разумни граници', () => {
    for (const poly of polys) {
      expect(signed(poly[0])).toBeGreaterThan(0);
      for (const h of poly.slice(1)) expect(signed(h)).toBeLessThan(0);
    }
    expect(areaOf(z.geometry)).toBeGreaterThan(2_000);
    expect(areaOf(z.geometry)).toBeLessThan(1_500_000);
    expect(Math.abs(areaOf(z.geometry) - z.stats.areaM2)).toBeLessThan(z.stats.areaM2 * 0.01 + 5);
    const verts = polys.reduce((s, poly) => s + poly.reduce((t, r) => t + r.length - 1, 0), 0);
    expect(verts).toBe(z.stats.vertices);
    expect(verts).toBeLessThanOrEqual(1500);
  });

  it('никой пръстен не се самопресича ', () => {
    for (const poly of polys) {
      for (const ring of poly) {
        expect(validateRing(ring), 'validateRing от приложението').toBeNull();
        const p = ring.map(toXY);
        const n = p.length - 1;
        for (let i = 0; i < n; i++) {
          for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue;
            expect(crosses(p[i], p[i + 1], p[j], p[j + 1]), `ръбове ${i} и ${j}`).toBe(false);
          }
        }
      }
    }
  });

  it('sampleInside е в собствената зона и в никоя друга', () => {
    expect(findZoneAt(zones, lonlat(z.sampleInside))?.key).toBe(z.key);
    for (const o of zones) if (o !== z) expect(inside(o, z.sampleInside)).toBe(false);
  });
});

describe('точки по улиците', () => {
  it.each(zones.map((z) => [z.key, z] as const))('%s: точка от оста на изброена улица е в зоната, а на близка неплатена улица — в никоя', (_k, z) => {
    expect(inside(z, z.sampleListed.point), `${z.sampleListed.street}`).toBe(true);
    expect(findZoneAt(zones, lonlat(z.sampleListed.point))?.key).toBe(z.key);
    if (z.sampleInterior) {
      expect(inside(z, z.sampleInterior.point)).toBe(true);
      expect(findZoneAt(zones, lonlat(z.sampleInterior.point))?.key).toBe(z.key);
    }
    // близка улица извън платените зони
    expect(z.sampleUnpaid.distToZoneM).toBeGreaterThanOrEqual(40);
    expect(z.sampleUnpaid.distToZoneM).toBeLessThanOrEqual(1500);
    for (const o of zones) expect(inside(o, z.sampleUnpaid.point), `${z.sampleUnpaid.street} е в ${o.key}`).toBe(false);
  });
});

describe('demoPoint', () => {
  it('е точно в една синя зона', () => {
    const hit = zones.filter((z) => inside(z, data.demoPoint));
    expect(hit).toHaveLength(1);
    expect(hit[0].color).toBe('blue');
    expect(findZoneAt(zones, lonlat(data.demoPoint))?.key).toBe(hit[0].key);
    // демо потокът трябва да попада в ОФИЦИАЛНА зона, на улица за коли
    expect(hit[0].dataStatus).toBe('OFFICIAL');
    expect(hit[0].key).toBe(data.demoPointInfo.zone);
    expect(['residential', 'tertiary', 'secondary']).toContain(data.demoPointInfo.highway);
  });
});

describe('зоните не се припокриват', () => {
  const pairs: [Z, Z][] = [];
  for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) pairs.push([zones[i], zones[j]]);

  it.each(pairs.map(([a, b]) => [a.key, b.key, a, b] as const))('%s × %s', (_ka, _kb, a, b) => {
    const lo = { lng: Math.max(a.bbox.minLng, b.bbox.minLng), lat: Math.max(a.bbox.minLat, b.bbox.minLat) };
    const hi = { lng: Math.min(a.bbox.maxLng, b.bbox.maxLng), lat: Math.min(a.bbox.maxLat, b.bbox.maxLat) };
    if (lo.lng > hi.lng || lo.lat > hi.lat) return;
    const inter = pc.intersection(toPc(a.geometry), toPc(b.geometry));
    expect(pcArea(inter)).toBe(0); // между съседните зони има междина < 1 м, припокриване няма
  });
});
