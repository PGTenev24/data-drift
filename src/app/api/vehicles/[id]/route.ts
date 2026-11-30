import { vehicleUpdateSchema } from '@/lib/schemas';
import type { OkResponse, VehicleResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json, readJson, validate } from '@/server/http';
import { deleteVehicle, updateVehicle } from '@/server/services/vehicles';

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const input = validate(vehicleUpdateSchema, await readJson(req));
  return json<VehicleResponse>({ vehicle: await updateVehicle(user.id, id, input) });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await deleteVehicle(user.id, id);
  return json<OkResponse>({ ok: true });
});
