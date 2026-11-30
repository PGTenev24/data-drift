import { quoteSchema } from '@/lib/schemas';
import type { QuoteResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';
import { apiError, handle, json, readJson, validate } from '@/server/http';
import { quoteFor } from '@/server/services/quote';
import { getZoneRow } from '@/server/services/zones';

export const POST = handle(async (req: Request) => {
  const input = validate(quoteSchema, await readJson(req));
  const zone = await getZoneRow(input.zoneId);

  let extend: { from: Date; usedMinutes: number } | undefined;
  if (input.sessionId) {
    const user = await requireUser();
    const session = await prisma.parkingSession.findFirst({ where: { id: input.sessionId, userId: user.id } });
    if (!session || session.zoneId !== zone.id) throw apiError('NOT_FOUND');
    extend = {
      from: session.endAt,
      usedMinutes: Math.round((session.endAt.getTime() - session.startAt.getTime()) / 60_000),
    };
  }

  const result = await quoteFor(zone, { method: input.method, minutes: input.minutes, extend });
  return json<QuoteResponse>(result);
});
