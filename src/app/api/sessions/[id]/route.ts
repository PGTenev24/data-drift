import type { SessionResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { toSessionDTO } from '@/server/dto';
import { handle, json } from '@/server/http';
import { ownSession } from '@/server/services/sessions';

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  return json<SessionResponse>({ session: toSessionDTO(await ownSession(user.id, id)) });
});
