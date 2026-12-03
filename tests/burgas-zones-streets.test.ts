import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Контролните точки в burgas-zones.json са наистина върхове от осите на OSM пътищата (по кеша osm-cache.json)
// и пътищата носят очакваното име.

interface OsmWay {
  id: number;
  tags: Record<string, string>;
  geometry: { lat: number; lon: number }[];
}
interface Sample {
  street: string;
  osmWayId: number;
  point: [number, number];
}
interface JsonZone {
  key: string;
  sampleListed: Sample;
  sampleInterior: Sample | null;
  sampleUnpaid: Sample;
  osmWayIds: number[];
}

const root = join(__dirname, '..');
const data = JSON.parse(readFileSync(join(root, 'prisma', 'data', 'burgas-zones.json'), 'utf8')) as { zones: JsonZone[] };
const cachePath = join(root, 'scripts', 'burgas-zones', 'osm-cache.json');
const cache = JSON.parse(readFileSync(cachePath, 'utf8')) as { streets: OsmWay[]; highways: OsmWay[]; areas: OsmWay[]; extra: OsmWay[] };

const ways = new Map<number, OsmWay>();
for (const w of [...cache.highways, ...cache.streets, ...cache.areas, ...cache.extra]) ways.set(w.id, w);

const KY = 111_320;
const KX = KY * Math.cos((42.5 * Math.PI) / 180);
const norm = (n: string) => n.replace(/^бул\.\s*/, '');

/** Най-близкият връх на пътя до точката, м. */
const nearestVertexM = (w: OsmWay, [lng, lat]: [number, number]) =>
  Math.min(...w.geometry.map((p) => Math.hypot((p.lon - lng) * KX, (p.lat - lat) * KY)));

describe('burgas-zones — контролни точки са върху OSM пътищата', () => {
  it('кешът съдържа вътрешните улици (highways)', () => {
    expect(existsSync(cachePath)).toBe(true);
    expect(cache.highways.length).toBeGreaterThan(1000);
  });

  it.each(data.zones.map((z) => [z.key, z] as const))('%s', (_k, z) => {
    for (const s of [z.sampleListed, z.sampleUnpaid, ...(z.sampleInterior ? [z.sampleInterior] : [])]) {
      const w = ways.get(s.osmWayId);
      expect(w, `OSM way ${s.osmWayId}`).toBeDefined();
      expect(w!.tags.highway).toBeTruthy();
      expect(norm(w!.tags.name ?? '')).toBe(s.street);
      expect(nearestVertexM(w!, s.point)).toBeLessThan(0.5);
    }
  });

  it('имената на изброените гранични улици (OSM) са именувани улици, а не само кодове', () => {
    for (const z of data.zones) expect(z.sampleListed.street.length).toBeGreaterThan(2);
  });
});
