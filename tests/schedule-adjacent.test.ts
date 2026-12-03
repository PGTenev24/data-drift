import { describe, expect, it } from 'vitest';
import { isPaidAt, type ScheduleTarget } from '@/lib/schedule';
import type { HolidayDTO, TimeRange, ZoneSchedule } from '@/types/schedule';

const R = (...p: [string, string][]) => p.map(([from, to]) => ({ from, to })) as TimeRange[];
const week = (r: TimeRange[]): ZoneSchedule['weekly'] => ({
  mon: r, tue: r, wed: r, thu: r, fri: r, sat: r, sun: r,
});
const mk = (weekly: ZoneSchedule['weekly'], extra: Partial<ZoneSchedule> = {}): ScheduleTarget => ({
  schedule: { timeZone: 'Europe/Sofia', weekly, freeOnPublicHolidays: true, extraFreeDates: [], ...extra },
  isActive: true,
  municipalityId: null,
});
const hol = (date: string): HolidayDTO => ({ date: date as HolidayDTO['date'], name: 'x', nameEn: 'x', municipalityId: null });
const until = (t: ScheduleTarget, iso: string, h: HolidayDTO[] = []) => isPaidAt(t, new Date(iso), h).paidUntil;

// 2026-12-02 is Wednesday, UTC+2.
describe('paidUntil merges adjacent intervals', () => {
  it('touching 09-13 and 13-19', () => {
    expect(until(mk(week(R(['09:00', '13:00'], ['13:00', '19:00']))), '2026-12-02T08:00:00Z')).toBe('2026-12-02T17:00:00.000Z');
  });
  it('touching, queried in the second interval', () => {
    expect(until(mk(week(R(['09:00', '13:00'], ['13:00', '19:00']))), '2026-12-02T12:00:00Z')).toBe('2026-12-02T17:00:00.000Z');
  });
  it('overlapping intervals', () => {
    expect(until(mk(week(R(['09:00', '14:00'], ['13:00', '19:00']))), '2026-12-02T08:00:00Z')).toBe('2026-12-02T17:00:00.000Z');
  });
  it('three chained intervals', () => {
    expect(until(mk(week(R(['08:00', '10:00'], ['10:00', '12:00'], ['12:00', '15:00']))), '2026-12-02T07:00:00Z')).toBe('2026-12-02T13:00:00.000Z');
  });
  it('gap of one minute does not merge', () => {
    expect(until(mk(week(R(['09:00', '13:00'], ['13:01', '19:00']))), '2026-12-02T08:00:00Z')).toBe('2026-12-02T11:00:00.000Z');
  });
});

describe('paidUntil across midnight', () => {
  const t = mk(week(R(['00:00', '24:00'])));
  it('continues over consecutive 24h days up to the search limit', () => {
    const u = until(t, '2026-12-02T10:00:00Z')!;
    expect(new Date(u).getTime()).toBeGreaterThan(Date.parse('2026-12-03T00:00:00Z'));
  });
  it('ends 24:00 and next day starts 00:00 -> merged', () => {
    const tt = mk({ ...week([]), wed: R(['18:00', '24:00']), thu: R(['00:00', '06:00']) });
    expect(until(tt, '2026-12-02T17:00:00Z')).toBe('2026-12-03T04:00:00.000Z');
  });
  it('next day starting later than 00:00 -> not merged', () => {
    const tt = mk({ ...week([]), wed: R(['18:00', '24:00']), thu: R(['00:01', '06:00']) });
    expect(until(tt, '2026-12-02T17:00:00Z')).toBe('2026-12-02T22:00:00.000Z');
  });
  it('holiday next day stops at midnight', () => {
    const tt = mk({ ...week([]), wed: R(['18:00', '24:00']), thu: R(['00:00', '06:00']) });
    expect(until(tt, '2026-12-02T17:00:00Z', [hol('2026-12-03')])).toBe('2026-12-02T22:00:00.000Z');
  });
  it('extraFreeDates next day stops at midnight', () => {
    const tt = mk({ ...week([]), wed: R(['18:00', '24:00']), thu: R(['00:00', '06:00']) }, { extraFreeDates: ['2026-12-03'] });
    expect(until(tt, '2026-12-02T17:00:00Z')).toBe('2026-12-02T22:00:00.000Z');
  });
  it('DST: merge across midnight into the spring-forward Sunday (2026-03-29)', () => {
    const tt = mk({ ...week([]), sat: R(['20:00', '24:00']), sun: R(['00:00', '08:00']) });
    // Sunday 08:00 local is UTC+3 -> 05:00Z.
    expect(until(tt, '2026-03-28T19:00:00Z')).toBe('2026-03-29T05:00:00.000Z');
  });
});

describe('seasons', () => {
  const winter = week(R(['09:00', '13:00'], ['13:00', '17:00']));
  const summer = week(R(['09:00', '13:00'], ['13:00', '21:00']));
  const t = mk(winter, { seasons: [{ from: '06-01', to: '09-30', weekly: summer }] });
  it('winter uses winter intervals', () => {
    expect(until(t, '2026-12-02T08:00:00Z')).toBe('2026-12-02T15:00:00.000Z');
  });
  it('summer uses summer intervals (UTC+3)', () => {
    expect(until(t, '2026-07-01T08:00:00Z')).toBe('2026-07-01T18:00:00.000Z');
  });
  it('season change at midnight does not merge across different season schedules incorrectly', () => {
    const tt = mk(week(R(['00:00', '24:00'])), {
      seasons: [{ from: '06-01', to: '06-30', weekly: week(R(['10:00', '12:00'])) }],
    });
    // 31 May all-day paid; 1 June starts at 10:00 -> stops at midnight.
    expect(until(tt, '2026-05-31T10:00:00Z')).toBe('2026-05-31T21:00:00.000Z');
  });
});
