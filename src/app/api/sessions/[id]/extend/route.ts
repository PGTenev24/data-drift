import { extendSessionSchema } from '@/lib/schemas';
import type { ExtendSessionResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json, readJson, validate } from '@/server/http';
import { extendSession } from '@/server/services/sessions';
import { requestOrigin } from '@/server/services/stripe';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const input = validate(extendSessionSchema, await readJson(req));
  return json<ExtendSessionResponse>(await extendSession(user.id, id, input, requestOrigin(req)));
});
