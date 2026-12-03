import type { HolidayDTO, IsoDate, TimeRange, Weekday, ZoneSchedule, ZoneStatus } from '@/types/schedule';
import { addDays, sofiaParts, sofiaToUtc } from './time';

const SEARCH_DAYS = 14;
const ORDER: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** "08:30" → 510, "24:00" → 1440. */
export function parseHHMM(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function weekdayOf(date: string): Weekday {
  const [y, m, d] = date.split('-').map(Number);
  // getUTCDay: 0 = неделя.
  return ORDER[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
}

/** Съвпада ли "MM-DD" на датата със сезон [from, to] (включително; from > to = минава през Нова година). */
export function inSeason(date: string, season: { from: string; to: string }): boolean {
  const md = date.slice(5, 10);
  return season.from <= season.to
    ? md >= season.from && md <= season.to
    : md >= season.from || md <= season.to;
}

/** Седмичният график, който важи на дадената дата: първият съвпаднал сезон или основният `weekly`. */
export function weeklyFor(schedule: ZoneSchedule, date: string): ZoneSchedule['weekly'] {
  return schedule.seasons?.find((s) => inSeason(date, s))?.weekly ?? schedule.weekly;
}

export const hasAnyPaidInterval = (schedule: ZoneSchedule) =>
  [schedule.weekly, ...(schedule.seasons ?? []).map((s) => s.weekly)].some((weekly) =>
    ORDER.some((day) => (weekly[day] ?? []).length > 0),
  );

/** Безплатна ли е цялата дата (празник или допълнителна безплатна дата на зоната). */
export function isFreeDate(
  schedule: ZoneSchedule,
  date: IsoDate,
  holidays: readonly HolidayDTO[],
  municipalityId?: string | null,
): boolean {
  if (schedule.extraFreeDates.includes(date)) return true;
  if (!schedule.freeOnPublicHolidays) return false;
  return holidays.some(
    (h) => h.date === date && (h.municipalityId === null || h.municipalityId === (municipalityId ?? null)),
  );
}

const rangesOn = (schedule: ZoneSchedule, date: IsoDate, day: Weekday): TimeRange[] =>
  [...(weeklyFor(schedule, date)[day] ?? [])].sort((a, b) => parseHHMM(a.from) - parseHHMM(b.from));

export interface ScheduleTarget {
  schedule: ZoneSchedule;
  isActive: boolean;
  municipalityId?: string | null;
}

export interface ScheduleOptions {
  /** Демо режим: зона с поне един платен интервал е платена по всяко време. */
  ignoreSchedule?: boolean;
}

/** Първият платен момент от `fromMinutes` на `date` нататък (до 14 дни напред). */
function findNextPaid(
  target: ScheduleTarget,
  date: IsoDate,
  fromMinutes: number,
  holidays: readonly HolidayDTO[],
): string | null {
  for (let i = 0; i <= SEARCH_DAYS; i++) {
    const day = addDays(date, i);
    if (isFreeDate(target.schedule, day, holidays, target.municipalityId)) continue;
    for (const r of rangesOn(target.schedule, day, weekdayOf(day))) {
      const from = parseHHMM(r.from);
      if (i === 0 && from <= fromMinutes) continue;
      return sofiaToUtc(day, from).toISOString();
    }
  }
  return null;
}

/**
 * Краят на непрекъснатия платен период, който стига до `endMinutes` на `date`: слива интервали, които се допират
 * или припокриват в същия ден, и продължава през полунощ (24:00 → 00:00 на следващия ден), ако той е платен.
 */
function paidUntilFrom(
  target: ScheduleTarget,
  date: IsoDate,
  endMinutes: number,
  holidays: readonly HolidayDTO[],
): Date {
  let day = date;
  let end = endMinutes;
  for (let guard = 0; guard <= SEARCH_DAYS; guard++) {
    let extended = true;
    while (extended) {
      extended = false;
      for (const r of rangesOn(target.schedule, day, weekdayOf(day))) {
        const to = parseHHMM(r.to);
        if (parseHHMM(r.from) <= end && to > end) {
          end = to;
          extended = true;
        }
      }
    }
    if (end < 1440) break;
    const next = addDays(day, 1);
    if (isFreeDate(target.schedule, next, holidays, target.municipalityId)) break;
    if (!rangesOn(target.schedule, next, weekdayOf(next)).some((r) => parseHHMM(r.from) === 0)) break;
    day = next;
    end = 0;
  }
  return sofiaToUtc(day, end);
}

/** Платена ли е зоната в дадения момент и докога / от кога. */
export function isPaidAt(
  target: ScheduleTarget,
  instant: Date,
  holidays: readonly HolidayDTO[],
  options: ScheduleOptions = {},
): ZoneStatus {
  if (!target.isActive) {
    return { paidNow: false, reason: 'INACTIVE', paidUntil: null, nextPaidFrom: null };
  }
  if (options.ignoreSchedule && hasAnyPaidInterval(target.schedule)) {
    return { paidNow: true, reason: 'DEMO_ALWAYS_PAID', paidUntil: null, nextPaidFrom: null };
  }

  const { date, weekday, minutes } = sofiaParts(instant);
  if (isFreeDate(target.schedule, date, holidays, target.municipalityId)) {
    return { paidNow: false, reason: 'HOLIDAY', paidUntil: null, nextPaidFrom: findNextPaid(target, date, 1440, holidays) };
  }

  for (const r of rangesOn(target.schedule, date, weekday)) {
    const from = parseHHMM(r.from);
    const to = parseHHMM(r.to);
    if (from <= minutes && minutes < to) {
      return {
        paidNow: true,
        reason: 'PAID_HOURS',
        paidUntil: paidUntilFrom(target, date, to, holidays).toISOString(),
        nextPaidFrom: null,
      };
    }
  }

  return {
    paidNow: false,
    reason: 'OUTSIDE_HOURS',
    paidUntil: null,
    nextPaidFrom: findNextPaid(target, date, minutes, holidays),
  };
}
