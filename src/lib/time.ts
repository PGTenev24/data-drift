import type { Locale } from '@/types/domain';
import type { IsoDate, Weekday } from '@/types/schedule';
import { TIME_ZONE } from './constants';

const WEEKDAYS: Record<string, Weekday> = {
  Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat', Sun: 'sun',
};

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

export interface LocalParts {
  date: IsoDate;
  weekday: Weekday;
  /** Минути от местната полунощ (0..1439). */
  minutes: number;
}

function rawParts(instant: Date) {
  const map: Record<string, string> = {};
  for (const p of partsFormatter.formatToParts(instant)) map[p.type] = p.value;
  return map;
}

/** Местна дата, ден от седмицата и час в Europe/Sofia. */
export function sofiaParts(instant: Date): LocalParts {
  const p = rawParts(instant);
  return {
    date: `${p.year}-${p.month}-${p.day}` as IsoDate,
    weekday: WEEKDAYS[p.weekday],
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** Отместване на Europe/Sofia спрямо UTC в този момент (мс). */
function offsetMs(instant: Date): number {
  const p = rawParts(instant);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Местна дата + минути от полунощ в Europe/Sofia → UTC момент. Работи и около смяната на часа. */
export function sofiaToUtc(date: string, minutesOfDay: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0) + minutesOfDay * 60_000;
  let result = guess - offsetMs(new Date(guess));
  const corrected = guess - offsetMs(new Date(result));
  if (corrected !== result) result = corrected;
  return new Date(result);
}

export function addDays(date: string, days: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10) as IsoDate;
}

export const intlLocale = (locale: Locale) => (locale === 'bg' ? 'bg-BG' : 'en-GB');

const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(locale: Locale, opts: Intl.DateTimeFormatOptions) {
  const key = locale + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TIME_ZONE, hourCycle: 'h23', ...opts });
    cache.set(key, f);
  }
  return f;
}

const toDate = (v: string | Date) => (typeof v === 'string' ? new Date(v) : v);

/** „14:35“ */
export const formatTime = (v: string | Date, locale: Locale) =>
  fmt(locale, { hour: '2-digit', minute: '2-digit' }).format(toDate(v));

/** „30.11.2026 г.“ / „30/11/2026“ */
export const formatDate = (v: string | Date, locale: Locale) =>
  fmt(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(toDate(v));

/** „30.11.2026 г., 14:35“ */
export const formatDateTime = (v: string | Date, locale: Locale) =>
  fmt(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(
    toDate(v),
  );

/** „пн, 30 ноем.“ — за графиките и списъците. */
export const formatShortDay = (v: string | Date, locale: Locale) =>
  fmt(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(toDate(v));

/** Дали моментът е днес по местно време. */
export const isSameSofiaDay = (a: Date, b: Date) => sofiaParts(a).date === sofiaParts(b).date;
