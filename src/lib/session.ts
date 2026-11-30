import type { SessionStatus } from '@/types/domain';
import { PENDING_TTL_MINUTES } from './constants';

/**
 * Статусът, който виждат потребителите. В базата ACTIVE остава и след края —
 * изтичането се изчислява при четене (няма нужда от cron).
 */
export function effectiveStatus(
  stored: string,
  endAt: Date | string,
  createdAt: Date | string,
  now: Date = new Date(),
): SessionStatus {
  const end = new Date(endAt).getTime();
  const created = new Date(createdAt).getTime();
  if (stored === 'ACTIVE' || stored === 'EXPIRED') return end <= now.getTime() ? 'EXPIRED' : 'ACTIVE';
  if (stored === 'PENDING') {
    return now.getTime() - created > PENDING_TTL_MINUTES * 60_000 ? 'CANCELLED' : 'PENDING';
  }
  return 'CANCELLED';
}

/** „1 ч 30 мин“ / „1 h 30 min“. */
export function formatMinutes(total: number, locale: 'bg' | 'en'): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  const hu = locale === 'bg' ? 'ч' : 'h';
  const mu = locale === 'bg' ? 'мин' : 'min';
  if (h && m) return `${h} ${hu} ${m} ${mu}`;
  if (h) return `${h} ${hu}`;
  return `${m} ${mu}`;
}
