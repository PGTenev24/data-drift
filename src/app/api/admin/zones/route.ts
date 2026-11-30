import type { AdminZoneResponse, AdminZonesResponse } from '@/types/api';
import { requireAdmin } from '@/server/auth-guards';
import { handle, json, readJson } from '@/server/http';
import { createZone } from '@/server/services/admin';
import { listZones } from '@/server/services/zones';

export const GET = handle(async () => {
  const admin = await requireAdmin();
  const zones = await listZones({ municipalityId: admin.municipalityId, includeInactive: true });
  return json<AdminZonesResponse>({ zones, serverNow: new Date().toISOString() });
});

export const POST = handle(async (req: Request) => {
  const admin = await requireAdmin();
  return json<AdminZoneResponse>({ zone: await createZone(admin, await readJson(req)) }, 201);
});
