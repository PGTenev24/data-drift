import { z } from 'zod';
import { createSessionSchema } from '@/lib/schemas';
import type { CreateSessionResponse, HistoryResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json, rateLimit, readJson, validate } from '@/server/http';
import { createSession, history } from '@/server/services/sessions';
import { requestOrigin } from '@/server/services/stripe';

const historyQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).optional(),
});

export const GET = handle(async (req: Request) => {
  const user = await requireUser();
  const sp = new URL(req.url).searchParams;
  const q = validate(historyQuery, { limit: sp.get('limit') ?? undefined, cursor: sp.get('cursor') ?? undefined });
  return json<HistoryResponse>(await history(user.id, q.limit, q.cursor));
});

/** Започва паркиране. До 30 опита на потребител за 10 минути (спира автоматизирани заявки). */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  rateLimit(`sessions:${user.id}`, 30, 10 * 60_000);
  const input = validate(createSessionSchema, await readJson(req));
  return json<CreateSessionResponse>(await createSession(user.id, input, requestOrigin(req)), 201);
});
