import { extendSessionSchema } from '@/lib/schemas';
import type { ExtendSessionResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json, rateLimit, readJson, validate } from '@/server/http';
import { extendSession } from '@/server/services/sessions';
import { requestOrigin } from '@/server/services/stripe';

/** Удължава свое паркиране. До 30 опита на потребител за 10 минути. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  rateLimit(`extend:${user.id}`, 30, 10 * 60_000);
  const { id } = await ctx.params;
  const input = validate(extendSessionSchema, await readJson(req));
  return json<ExtendSessionResponse>(await extendSession(user.id, id, input, requestOrigin(req)));
});
