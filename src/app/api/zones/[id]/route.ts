import type { ZoneResponse } from '@/types/api';
import { handle, json } from '@/server/http';
import { getZone } from '@/server/services/zones';

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return json<ZoneResponse>({ zone: await getZone(id) });
});
