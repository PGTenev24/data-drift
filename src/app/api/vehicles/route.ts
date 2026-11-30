import { vehicleCreateSchema } from '@/lib/schemas';
import type { VehicleResponse, VehiclesResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json, readJson, validate } from '@/server/http';
import { createVehicle, listVehicles } from '@/server/services/vehicles';

export const GET = handle(async () => {
  const user = await requireUser();
  return json<VehiclesResponse>({ vehicles: await listVehicles(user.id) });
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const input = validate(vehicleCreateSchema, await readJson(req));
  return json<VehicleResponse>({ vehicle: await createVehicle(user.id, input) }, 201);
});
