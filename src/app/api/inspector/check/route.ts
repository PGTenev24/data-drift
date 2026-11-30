import { inspectorCheckSchema } from '@/lib/schemas';
import type { InspectorCheckResponse } from '@/types/api';
import { requireRole } from '@/server/auth-guards';
import { handle, json, rateLimit, readJson, validate } from '@/server/http';
import { checkPlateForInspector } from '@/server/services/inspector';

export const POST = handle(async (req: Request) => {
  const user = await requireRole('inspector', 'admin');
  rateLimit(`inspector:${user.id}`, 60, 60_000);
  const input = validate(inspectorCheckSchema, await readJson(req));
  return json<InspectorCheckResponse>(await checkPlateForInspector(user, input));
});
