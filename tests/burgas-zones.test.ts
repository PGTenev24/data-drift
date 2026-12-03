import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateRing } from '@/lib/arcgis-geometry';
import { bboxOf, distanceToEdgeMeters, findZoneAt, pointInGeometry, type Locatable } from '@/lib/geo';
import { geometrySchema } from '@/lib/schemas';
import type { Position, ZoneGeometry } from '@/types/geo';

// Тест на генерираните приблизителни полигони на 14-те платени подзони (prisma/data/burgas-zones.json).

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
  ring: Position[];
  sampleInside: Position;
  osmWayIds: number[];
}
interface Data {
  generatedAt: string;
  officialSource: { blue: string; green: string; officialAsOf: string; verifiedAt: string };
  demoPoint: Position;
  zones: JsonZone[];
}

const data = JSON.parse(readFileSync(join(__dirname, '..', 'prisma', 'data', 'burgas-zones.json'), 'utf8')) as Data;
const BBOX = { minLat: 42.48, maxLat: 42.54, minLng: 27.44, maxLng: 27.51 };

type Z = JsonZone & Locatable;
const zones: Z[] = data.zones.map((z) => {
  const polygon: ZoneGeometry = { type: 'Polygon', coordinates: [z.ring] };
  return { ...z, polygon, bbox: bboxOf(polygon) };
});

// ---- плоска геометрия в метри (достатъчна за мащаба на града)
const KY = 111_320;
const KX = KY * Math.cos((42.5 * Math.PI) / 180);
type XY = [number, number];
const toXY = ([lng, lat]: Position): XY => [lng * KX, lat * KY];
const area = (ring: Position[]) => {
  const p = ring.map(toXY);
  let s = 0;
  for (let i = 0; i < p.length - 1; i++) s += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1];
  return s / 2;
};

/** Собствено пресичане на два сегмента (само вътрешни точки, не по-близо от 1,5 м до край); връща и ъгъла между тях в градуси. */
function cross(a: XY, b: XY, c: XY, d: XY): { angle: number } | null {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  const e = 1e-6;
  if (t <= e || t >= 1 - e || u <= e || u >= 1 - e) return null;
  const cos = Math.abs(r[0] * s[0] + r[1] * s[1]) / (Math.hypot(...(r as XY)) * Math.hypot(...(s as XY)));
  // допир „Т“ — пресечната точка е до край на сегмент (в рамките на закръгляването до 6 знака) — не е пресичане
  const hit: XY = [a[0] + t * r[0], a[1] + t * r[1]];
  if ([a, b, c, d].some((q) => Math.hypot(q[0] - hit[0], q[1] - hit[1]) < 1.5)) return null;
  return { angle: (Math.acos(Math.min(1, cos)) * 180) / Math.PI };
}

const lonlat = (p: Position) => ({ lng: p[0], lat: p[1] });
const inside = (z: Z, p: Position) => pointInGeometry(lonlat(p), z.polygon);
const distM = (z: Z, p: Position) => distanceToEdgeMeters(lonlat(p), z.polygon);

describe('burgas-zones.json — структура', () => {
  it('точно 14 зони с уникални ключове и имена', () => {
    expect(zones).toHaveLength(14);
    expect(new Set(zones.map((z) => z.key)).size).toBe(14);
    expect(new Set(zones.map((z) => z.name)).size).toBe(14);
    const keys = [...Array.from({ length: 9 }, (_, i) => `burgas-blue-${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `burgas-green-${i + 1}`)];
    expect(zones.map((z) => z.key)).toEqual(keys);
  });

  it('имена, цвят, източник', () => {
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
      expect(z.sourceUrl).toBe(z.color === 'blue' ? data.officialSource.blue : data.officialSource.green);
      expect(z.osmWayIds.length).toBeGreaterThan(0);
    }
    expect(data.officialSource.officialAsOf).toBe('2024-05-07');
  });
});

describe.each(zones)('$key — геометрия', (z) => {
  it('затворен пръстен, ≥ 4 точки, крайни координати в bbox на Бургас', () => {
    expect(z.ring.length).toBeGreaterThanOrEqual(4);
    expect(z.ring[0]).toEqual(z.ring[z.ring.length - 1]);
    expect(new Set(z.ring.map((p) => p.join(','))).size).toBeGreaterThanOrEqual(4);
    for (const [lng, lat] of z.ring) {
      expect(Number.isFinite(lng) && Number.isFinite(lat)).toBe(true);
      expect(lat).toBeGreaterThanOrEqual(BBOX.minLat);
      expect(lat).toBeLessThanOrEqual(BBOX.maxLat);
      expect(lng).toBeGreaterThanOrEqual(BBOX.minLng);
      expect(lng).toBeLessThanOrEqual(BBOX.maxLng);
    }
  });

  it('минава валидацията на приложението (строго: без допиране на страни, без „шипове“)', () => {
    expect(validateRing(z.ring)).toBeNull();
    expect(geometrySchema.safeParse({ type: 'Polygon', coordinates: [z.ring] }).success).toBe(true);
  });

  it('обратно на часовника, площ 5 000 м² – 2 км², без самопресичане', () => {
    const a = area(z.ring);
    expect(a).toBeGreaterThan(5_000);
    expect(a).toBeLessThan(2_000_000);
    const p = z.ring.map(toXY);
    const n = p.length - 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        expect(cross(p[i], p[i + 1], p[j], p[j + 1]), `ръбове ${i} и ${j}`).toBeNull();
      }
    }
  });

  it('sampleInside е в собствената зона (≥ 15 м от ръба) и в никоя друга', () => {
    expect(findZoneAt(zones, lonlat(z.sampleInside))?.key).toBe(z.key);
    expect(distM(z, z.sampleInside)).toBeGreaterThanOrEqual(15);
    for (const o of zones) if (o !== z) expect(inside(o, z.sampleInside)).toBe(false);
  });
});

describe('demoPoint', () => {
  it('е точно в една синя зона, ≥ 25 м от ръбовете', () => {
    const hit = zones.filter((z) => inside(z, data.demoPoint));
    expect(hit).toHaveLength(1);
    expect(hit[0].color).toBe('blue');
    expect(distM(hit[0], data.demoPoint)).toBeGreaterThanOrEqual(25);
    expect(findZoneAt(zones, lonlat(data.demoPoint))?.key).toBe(hit[0].key);
  });
});

describe('зоните не се припокриват', () => {
  const pairs: [Z, Z][] = [];
  for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) pairs.push([zones[i], zones[j]]);

  it.each(pairs.map(([a, b]) => [a.key, b.key, a, b] as const))('%s × %s', (_ka, _kb, a, b) => {
    // 1) без собствени пресичания на ръбове (общите/колинеарни сегменти и общи върхове се пренебрегват)
    const pa = a.ring.map(toXY), pb = b.ring.map(toXY);
    for (let i = 0; i < pa.length - 1; i++) {
      for (let j = 0; j < pb.length - 1; j++) {
        const c = cross(pa[i], pa[i + 1], pb[j], pb[j + 1]);
        if (c && c.angle > 5) expect.fail(`пресичане на ръб ${i} (${a.key}) с ръб ${j} (${b.key}) под ${c.angle.toFixed(0)}°`);
      }
    }
    // 2) никой връх не е строго вътре в другата зона (допуск 1 м от границата)
    for (const [x, y] of [[a, b], [b, a]] as const) {
      for (const p of x.ring) {
        if (inside(y, p) && distM(y, p) > 1) expect.fail(`връх ${p} на ${x.key} е вътре в ${y.key}`);
      }
    }
    // 3) мрежа ~15 м върху пресичането на bbox-овете: нито една точка не е строго в двете зони
    const lo = { lng: Math.max(a.bbox.minLng, b.bbox.minLng), lat: Math.max(a.bbox.minLat, b.bbox.minLat) };
    const hi = { lng: Math.min(a.bbox.maxLng, b.bbox.maxLng), lat: Math.min(a.bbox.maxLat, b.bbox.maxLat) };
    if (lo.lng > hi.lng || lo.lat > hi.lat) return;
    const dLng = 15 / KX, dLat = 15 / KY;
    for (let lng = lo.lng; lng <= hi.lng; lng += dLng) {
      for (let lat = lo.lat; lat <= hi.lat; lat += dLat) {
        const p: Position = [lng, lat];
        if (inside(a, p) && inside(b, p) && distM(a, p) > 1 && distM(b, p) > 1) {
          expect.fail(`точка ${lng.toFixed(6)},${lat.toFixed(6)} е вътре и в ${a.key}, и в ${b.key}`);
        }
      }
    }
  });
});
