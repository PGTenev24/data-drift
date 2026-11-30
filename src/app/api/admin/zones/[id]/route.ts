import type { AdminZoneResponse, DeleteZoneResponse } from '@/types/api';
import { requireAdmin } from '@/server/auth-guards';
import { handle, json, readJson } from '@/server/http';
import { deleteZone, updateZone } from '@/server/services/admin';

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const admin = await requireAdmin();
  const { id } = await ctx.params;
  return json<AdminZoneResponse>({ zone: await updateZone(admin, id, await readJson(req)) });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const admin = await requireAdmin();
  const { id } = await ctx.params;
  return json<DeleteZoneResponse>({ ok: true, mode: await deleteZone(admin, id) });
});
