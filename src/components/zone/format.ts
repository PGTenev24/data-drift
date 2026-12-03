import type { TFunction } from '@/i18n';
import { formatMinutes } from '@/lib/session';
import { weekdayOf, weeklyFor } from '@/lib/schedule';
import { formatShortDay, formatTime, isSameSofiaDay, sofiaParts } from '@/lib/time';
import type { Locale } from '@/types/domain';
import type { Weekday, ZoneSchedule, ZoneStatus } from '@/types/schedule';

const DAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Кога: „08:30“ (днес) или „пн, 1 дек. 08:30“. */
export function formatWhen(iso: string, now: Date, locale: Locale) {
  const d = new Date(iso);
  return isSameSofiaDay(d, now) ? formatTime(d, locale) : `${formatShortDay(d, locale)}, ${formatTime(d, locale)}`;
}

/** Едно изречение за статуса на зоната. */
export function zoneStatusText(status: ZoneStatus, t: TFunction, locale: Locale, now: Date): string {
  switch (status.reason) {
    case 'INACTIVE':
      return t('zone.inactive');
    case 'DEMO_ALWAYS_PAID':
      return t('zone.paidNow');
    case 'PAID_HOURS':
      return status.paidUntil ? t('zone.paidUntil', { time: formatTime(status.paidUntil, locale) }) : t('zone.paidNow');
    case 'HOLIDAY':
      return t('zone.freeHoliday');
    case 'OUTSIDE_HOURS':
      return status.nextPaidFrom
        ? `${t('zone.freeNow')}. ${t('zone.freeUntil', { when: formatWhen(status.nextPaidFrom, now, locale) })}`
        : t('zone.freeNow');
  }
}

/** Работно време по групи дни: „Пн–Пт 08:30–19:30 · Сб 10:00–18:00 · Нд безплатно“. */
export function scheduleLines(schedule: ZoneSchedule, t: TFunction): { days: string; hours: string }[] {
  const key = (d: Weekday) => schedule.weekly[d].map((r) => `${r.from}–${r.to}`).join(', ');
  const out: { days: string; hours: string }[] = [];
  let i = 0;
  while (i < DAYS.length) {
    let j = i;
    while (j + 1 < DAYS.length && key(DAYS[j + 1]) === key(DAYS[i])) j++;
    const label = t(`zone.weekdays.${DAYS[i]}`) + (j > i ? `–${t(`zone.weekdays.${DAYS[j]}`)}` : '');
    out.push({ days: label, hours: key(DAYS[i]) || t('zone.freeDay') });
    i = j + 1;
  }
  return out;
}

export const durationLabel = (minutes: number, locale: Locale) => formatMinutes(minutes, locale);

/** Работното време за днес (по София): „08:30–19:30“ или „безплатно“. */
export function hoursToday(schedule: ZoneSchedule, t: TFunction, now: Date): string {
  const date = sofiaParts(now).date;
  const day = weeklyFor(schedule, date)[weekdayOf(date)];
  return day.length ? day.map((r) => `${r.from}–${r.to}`).join(', ') : t('zone.freeDay');
}
