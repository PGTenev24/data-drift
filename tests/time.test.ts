import { describe, expect, it } from 'vitest';
import { addDays, sofiaParts, sofiaToUtc } from '@/lib/time';

describe('sofiaParts', () => {
  it('gives date, weekday and minutes in winter (UTC+2)', () => {
    expect(sofiaParts(new Date('2026-12-02T06:30:00Z'))).toEqual({ date: '2026-12-02', weekday: 'wed', minutes: 510 });
  });

  it('gives date, weekday and minutes in summer (UTC+3)', () => {
    expect(sofiaParts(new Date('2026-07-01T05:30:00Z'))).toEqual({ date: '2026-07-01', weekday: 'wed', minutes: 510 });
  });

  it('moves to the next local day after 22:00 UTC in winter', () => {
    expect(sofiaParts(new Date('2026-12-02T22:00:00Z'))).toEqual({ date: '2026-12-03', weekday: 'thu', minutes: 0 });
    expect(sofiaParts(new Date('2026-12-02T21:59:00Z'))).toEqual({ date: '2026-12-02', weekday: 'wed', minutes: 1439 });
  });

  it('recognizes Sunday and Saturday', () => {
    expect(sofiaParts(new Date('2026-12-06T10:00:00Z')).weekday).toBe('sun');
    expect(sofiaParts(new Date('2026-12-05T10:00:00Z')).weekday).toBe('sat');
  });
});

describe('sofiaToUtc', () => {
  it('uses the right offset in winter and summer', () => {
    expect(sofiaToUtc('2026-12-02', 510).toISOString()).toBe('2026-12-02T06:30:00.000Z');
    expect(sofiaToUtc('2026-07-01', 510).toISOString()).toBe('2026-07-01T05:30:00.000Z');
  });

  it('works around the spring change (2026-03-29)', () => {
    expect(sofiaToUtc('2026-03-29', 2 * 60).toISOString()).toBe('2026-03-29T00:00:00.000Z');
    expect(sofiaToUtc('2026-03-29', 4 * 60).toISOString()).toBe('2026-03-29T01:00:00.000Z');
    expect(sofiaToUtc('2026-03-29', 510).toISOString()).toBe('2026-03-29T05:30:00.000Z');
    expect(sofiaToUtc('2026-03-28', 510).toISOString()).toBe('2026-03-28T06:30:00.000Z');
  });

  it('works around the autumn change (2026-10-25)', () => {
    expect(sofiaToUtc('2026-10-25', 2 * 60).toISOString()).toBe('2026-10-24T23:00:00.000Z');
    expect(sofiaToUtc('2026-10-25', 5 * 60).toISOString()).toBe('2026-10-25T03:00:00.000Z');
    expect(sofiaToUtc('2026-10-25', 510).toISOString()).toBe('2026-10-25T06:30:00.000Z');
  });

  it('turns 24:00 into the start of the next local day', () => {
    expect(sofiaToUtc('2026-12-02', 1440).toISOString()).toBe('2026-12-02T22:00:00.000Z');
    expect(sofiaToUtc('2026-12-02', 1440).getTime()).toBe(sofiaToUtc('2026-12-03', 0).getTime());
  });

  it('is the inverse of sofiaParts outside the missing hour', () => {
    for (const date of ['2026-03-28', '2026-03-29', '2026-10-24', '2026-10-25', '2026-12-31']) {
      for (const minutes of [0, 90, 300, 510, 1170, 1439]) {
        const back = sofiaParts(sofiaToUtc(date, minutes));
        expect({ date: back.date, minutes: back.minutes }).toEqual({ date, minutes });
      }
    }
  });
});

describe('addDays', () => {
  it('crosses the end of a month', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('crosses the end of a year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('adds 0 and a large number of days', () => {
    expect(addDays('2026-12-02', 0)).toBe('2026-12-02');
    expect(addDays('2026-12-02', 30)).toBe('2027-01-01');
  });
});
