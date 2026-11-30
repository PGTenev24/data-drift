import { distanceMeters, findZoneAt } from '@/lib/geo';
import { latLngSchema } from '@/lib/schemas';
import type { DetectZoneResponse } from '@/types/api';
import { prisma } from '@/server/db';
import { handle, json, validate } from '@/server/http';
import { listZones } from '@/server/services/zones';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const point = validate(latLngSchema, { lat: Number(sp.get('lat')), lng: Number(sp.get('lng')) });
  const [zones, municipalities] = await Promise.all([listZones(), prisma.municipality.findMany()]);
  const zone = findZoneAt(zones, point);
  let nearest: string | null = null;
  let best = Infinity;
  for (const m of municipalities) {
    const d = distanceMeters(point, { lat: m.centerLat, lng: m.centerLng });
    if (d < best) {
      best = d;
      nearest = m.id;
    }
  }
  return json<DetectZoneResponse>({ zone, municipalityId: zone?.municipalityId ?? nearest });
});
