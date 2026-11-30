'use client';

import { useMemo } from 'react';
import { isPaidAt } from '@/lib/schedule';
import type { ZoneDTO } from '@/types/domain';
import { useConfig, useNow } from './useConfig';

/** Зоните с преизчислен статус (на всеки 30 с), за да не остарява „платено до“. */
export function useLiveZones(zones: ZoneDTO[] | null) {
  const { config } = useConfig();
  const now = useNow(30_000);
  const live = useMemo(() => {
    if (!zones || !config) return zones;
    return zones.map((z) => ({
      ...z,
      status: isPaidAt(z, now, config.holidays, { ignoreSchedule: config.ignoreSchedule }),
    }));
  }, [zones, config, now]);
  return { zones: live, now };
}
