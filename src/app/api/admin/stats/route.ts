import { z } from 'zod';
import type { AdminStatsResponse } from '@/types/api';
import { requireAdmin } from '@/server/auth-guards';
import { handle, json, validate } from '@/server/http';
import { getDashboardStats } from '@/server/services/admin';

const querySchema = z.object({ days: z.coerce.number().int().min(1).max(90) });

export const GET = handle(async (req: Request) => {
  const admin = await requireAdmin();
  const raw = new URL(req.url).searchParams.get('days');
  const { days } = validate(querySchema, { days: raw ?? 14 });
  return json<AdminStatsResponse>(await getDashboardStats(admin, days));
});
