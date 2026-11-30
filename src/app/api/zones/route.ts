import type { ZonesResponse } from '@/types/api';
import { handle, json } from '@/server/http';
import { listZones } from '@/server/services/zones';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const slug = new URL(req.url).searchParams.get('municipality')?.trim() || undefined;
  const zones = await listZones({ municipalitySlug: slug });
  return json<ZonesResponse>({ zones, serverNow: new Date().toISOString() });
});
