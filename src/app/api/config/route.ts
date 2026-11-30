import { DEMO_LOCATION } from '@/lib/constants';
import type { ConfigResponse } from '@/types/api';
import { env } from '@/server/env';
import { handle, json } from '@/server/http';
import { getHolidays } from '@/server/services/zones';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  return json<ConfigResponse>({
    demoMode: env.demoMode,
    paymentProvider: env.paymentProvider,
    ignoreSchedule: env.ignoreSchedule,
    timeZone: 'Europe/Sofia',
    serverNow: new Date().toISOString(),
    holidays: await getHolidays(),
    demoLocation: DEMO_LOCATION,
  });
});
