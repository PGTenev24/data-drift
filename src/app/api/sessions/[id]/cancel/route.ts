import type { CancelSessionResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json } from '@/server/http';
import { cancelSession } from '@/server/services/sessions';

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  return json<CancelSessionResponse>({ session: await cancelSession(user.id, id) });
});
