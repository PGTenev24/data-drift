import type { ActiveSessionsResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { handle, json } from '@/server/http';
import { activeSessions } from '@/server/services/sessions';

export const GET = handle(async () => {
  const user = await requireUser();
  return json<ActiveSessionsResponse>({ sessions: await activeSessions(user.id), serverNow: new Date().toISOString() });
});
