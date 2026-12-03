import { describe, expect, it } from 'vitest';
import { isPaidAt, type ScheduleTarget } from '@/lib/schedule';
import type { HolidayDTO, TimeRange, ZoneSchedule } from '@/types/schedule';

const range = (from: string, to: string) => [{ from, to }] as TimeRange[];

/** Синя зона: пон–пет 08:30–19:30, събота 10:00–18:00, неделя безплатно. */
const BLUE: ZoneSchedule = {
  timeZone: 'Europe/Sofia',
  weekly: {
    mon: range('08:30', '19:30'), tue: range('08:30', '19:30'), wed: range('08:30', '19:30'),
    thu: range('08:30', '19:30'), fri: range('08:30', '19:30'), sat: range('10:00', '18:00'), sun: [],
  },
  freeOnPublicHolidays: true,
  extraFreeDates: [],
};

/** Зелена зона: пон–пет 08:30–18:30, уикендът е безплатен. */
const GREEN: ZoneSchedule = {
  ...BLUE,
  weekly: {
    mon: range('08:30', '18:30'), tue: range('08:30', '18:30'), wed: range('08:30', '18:30'),
    thu: range('08:30', '18:30'), fri: range('08:30', '18:30'), sat: [], sun: [],
  },
};

/** Всеки ден (и неделя) 08:30–19:30 — за проверка на смяната на часа в недели. */
const EVERY_DAY: ZoneSchedule = {
  ...BLUE,
  weekly: {
    mon: range('08:30', '19:30'), tue: range('08:30', '19:30'), wed: range('08:30', '19:30'),
    thu: range('08:30', '19:30'), fri: range('08:30', '19:30'), sat: range('08:30', '19:30'), sun: range('08:30', '19:30'),
  },
};

const target = (schedule: ZoneSchedule, extra: Partial<ScheduleTarget> = {}): ScheduleTarget => ({
  schedule,
  isActive: true,
  municipalityId: 'sofia',
  ...extra,
});

const holiday = (date: string, municipalityId: string | null = null): HolidayDTO => ({
  date: date as HolidayDTO['date'],
  name: 'Празник',
  nameEn: 'Holiday',
  municipalityId,
});

const at = (iso: string) => new Date(iso);

describe('isPaidAt: работен ден (декември, UTC+2)', () => {
  const blue = target(BLUE);

  it('08:29 is free, 08:30 is paid', () => {
    const before = isPaidAt(blue, at('2026-12-02T06:29:00Z'), []);
    expect(before.paidNow).toBe(false);
    expect(before.reason).toBe('OUTSIDE_HOURS');
    expect(before.nextPaidFrom).toBe('2026-12-02T06:30:00.000Z');

    const start = isPaidAt(blue, at('2026-12-02T06:30:00Z'), []);
    expect(start.paidNow).toBe(true);
    expect(start.reason).toBe('PAID_HOURS');
  });

  it('19:29 is paid, 19:30 is free', () => {
    expect(isPaidAt(blue, at('2026-12-02T17:29:00Z'), []).paidNow).toBe(true);
    const end = isPaidAt(blue, at('2026-12-02T17:30:00Z'), []);
    expect(end.paidNow).toBe(false);
    expect(end.reason).toBe('OUTSIDE_HOURS');
  });

  it('paidUntil is 19:30 local time (ISO UTC)', () => {
    expect(isPaidAt(blue, at('2026-12-02T10:00:00Z'), []).paidUntil).toBe('2026-12-02T17:30:00.000Z');
  });

  it('paidUntil in summer is UTC+3', () => {
    const status = isPaidAt(blue, at('2026-07-01T10:00:00Z'), []);
    expect(status.paidNow).toBe(true);
    expect(status.paidUntil).toBe('2026-07-01T16:30:00.000Z');
  });
});

describe('isPaidAt: събота и неделя', () => {
  const blue = target(BLUE);

  it('Saturday is paid 10:00–18:00', () => {
    expect(isPaidAt(blue, at('2026-12-05T07:59:00Z'), []).paidNow).toBe(false); // 09:59
    const open = isPaidAt(blue, at('2026-12-05T08:00:00Z'), []); // 10:00
    expect(open.paidNow).toBe(true);
    expect(open.paidUntil).toBe('2026-12-05T16:00:00.000Z');
    expect(isPaidAt(blue, at('2026-12-05T15:59:00Z'), []).paidNow).toBe(true); // 17:59
    expect(isPaidAt(blue, at('2026-12-05T16:00:00Z'), []).paidNow).toBe(false); // 18:00
  });

  it('Sunday is free all day and the next paid time is Monday 08:30', () => {
    const status = isPaidAt(blue, at('2026-12-06T10:00:00Z'), []);
    expect(status.paidNow).toBe(false);
    expect(status.reason).toBe('OUTSIDE_HOURS');
    expect(status.nextPaidFrom).toBe('2026-12-07T06:30:00.000Z');
  });
});

describe('isPaidAt: празници', () => {
  const blue = target(BLUE);
  // 2026-12-24 е четвъртък
  const noon = at('2026-12-24T10:00:00Z');

  it('a national holiday (municipalityId null) is free with reason HOLIDAY', () => {
    const status = isPaidAt(blue, noon, [holiday('2026-12-24')]);
    expect(status.paidNow).toBe(false);
    expect(status.reason).toBe('HOLIDAY');
    expect(status.paidUntil).toBeNull();
    expect(status.nextPaidFrom).toBe('2026-12-25T06:30:00.000Z');
  });

  it('a holiday of the same municipality applies', () => {
    expect(isPaidAt(blue, noon, [holiday('2026-12-24', 'sofia')]).reason).toBe('HOLIDAY');
  });

  it('a holiday of another municipality does not apply', () => {
    const status = isPaidAt(blue, noon, [holiday('2026-12-24', 'plovdiv')]);
    expect(status.paidNow).toBe(true);
    expect(status.reason).toBe('PAID_HOURS');
  });

  it('a holiday on another date does not apply', () => {
    expect(isPaidAt(blue, noon, [holiday('2026-12-25')]).paidNow).toBe(true);
  });

  it('extraFreeDates are free even without a holiday', () => {
    const t = target({ ...BLUE, extraFreeDates: ['2026-12-02'] });
    const status = isPaidAt(t, at('2026-12-02T10:00:00Z'), []);
    expect(status.paidNow).toBe(false);
    expect(status.reason).toBe('HOLIDAY');
  });

  it('extraFreeDates work even with freeOnPublicHolidays = false', () => {
    const t = target({ ...BLUE, freeOnPublicHolidays: false, extraFreeDates: ['2026-12-02'] });
    expect(isPaidAt(t, at('2026-12-02T10:00:00Z'), []).paidNow).toBe(false);
  });

  it('freeOnPublicHolidays = false makes the holiday paid', () => {
    const t = target({ ...BLUE, freeOnPublicHolidays: false });
    const status = isPaidAt(t, noon, [holiday('2026-12-24')]);
    expect(status.paidNow).toBe(true);
    expect(status.reason).toBe('PAID_HOURS');
  });
});

describe("'24:00' като край", () => {
  it('is paid until midnight and paidUntil is the next local midnight', () => {
    const night = target({ ...BLUE, weekly: { ...BLUE.weekly, wed: range('20:00', '24:00') } });
    const late = isPaidAt(night, at('2026-12-02T21:59:00Z'), []); // 23:59
    expect(late.paidNow).toBe(true);
    expect(late.paidUntil).toBe('2026-12-02T22:00:00.000Z');
    expect(isPaidAt(night, at('2026-12-02T22:00:00Z'), []).paidNow).toBe(false); // 00:00 четвъртък — 19:30 още не е
  });
});

describe('смяна на часа', () => {
  const everyDay = target(EVERY_DAY);

  it('2026-03-29 (Sunday, spring change): 08:30 local is paid and paidUntil is UTC+3', () => {
    expect(isPaidAt(everyDay, at('2026-03-29T05:29:00Z'), []).paidNow).toBe(false); // 08:29
    const status = isPaidAt(everyDay, at('2026-03-29T05:30:00Z'), []); // 08:30
    expect(status.paidNow).toBe(true);
    expect(status.paidUntil).toBe('2026-03-29T16:30:00.000Z');
  });

  it('2026-10-25 (Sunday, autumn change): 08:30 local is paid and paidUntil is UTC+2', () => {
    expect(isPaidAt(everyDay, at('2026-10-25T06:29:00Z'), []).paidNow).toBe(false); // 08:29
    const status = isPaidAt(everyDay, at('2026-10-25T06:30:00Z'), []); // 08:30
    expect(status.paidNow).toBe(true);
    expect(status.paidUntil).toBe('2026-10-25T17:30:00.000Z');
  });

  it('nextPaidFrom after the change uses the new offset', () => {
    // събота вечер (28.03, UTC+2) → следващото платено е неделя 08:30 по UTC+3
    const status = isPaidAt(everyDay, at('2026-03-28T18:00:00Z'), []); // 20:00 local
    expect(status.nextPaidFrom).toBe('2026-03-29T05:30:00.000Z');
  });
});

describe('nextPaidFrom', () => {
  it('Friday evening → Monday 08:30', () => {
    const status = isPaidAt(target(GREEN), at('2026-12-04T18:00:00Z'), []); // петък 20:00
    expect(status.paidNow).toBe(false);
    expect(status.nextPaidFrom).toBe('2026-12-07T06:30:00.000Z');
  });

  it('Friday evening with a Monday holiday → Tuesday 08:30', () => {
    const status = isPaidAt(target(GREEN), at('2026-12-04T18:00:00Z'), [holiday('2026-12-07')]);
    expect(status.nextPaidFrom).toBe('2026-12-08T06:30:00.000Z');
  });

  it('Saturday evening on the blue zone → Monday 08:30', () => {
    const status = isPaidAt(target(BLUE), at('2026-12-05T17:00:00Z'), []); // събота 19:00
    expect(status.nextPaidFrom).toBe('2026-12-07T06:30:00.000Z');
  });

  it('before opening → the same day', () => {
    const status = isPaidAt(target(GREEN), at('2026-12-02T05:00:00Z'), []); // 07:00
    expect(status.nextPaidFrom).toBe('2026-12-02T06:30:00.000Z');
  });

  it('is null when there are no paid intervals at all', () => {
    const empty: ZoneSchedule = {
      ...BLUE,
      weekly: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    };
    const status = isPaidAt(target(empty), at('2026-12-02T10:00:00Z'), []);
    expect(status.paidNow).toBe(false);
    expect(status.nextPaidFrom).toBeNull();
  });
});

describe('демо режим и изключена зона', () => {
  it('ignoreSchedule makes the zone always paid with paidUntil = null', () => {
    const status = isPaidAt(target(BLUE), at('2026-12-06T01:00:00Z'), [], { ignoreSchedule: true });
    expect(status).toEqual({ paidNow: true, reason: 'DEMO_ALWAYS_PAID', paidUntil: null, nextPaidFrom: null });
  });

  it('ignoreSchedule also beats a holiday', () => {
    const status = isPaidAt(target(BLUE), at('2026-12-24T10:00:00Z'), [holiday('2026-12-24')], { ignoreSchedule: true });
    expect(status.reason).toBe('DEMO_ALWAYS_PAID');
  });

  it('ignoreSchedule with an entirely empty schedule stays free', () => {
    const empty: ZoneSchedule = {
      ...BLUE,
      weekly: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    };
    const status = isPaidAt(target(empty), at('2026-12-02T10:00:00Z'), [], { ignoreSchedule: true });
    expect(status.paidNow).toBe(false);
    expect(status.reason).not.toBe('DEMO_ALWAYS_PAID');
  });

  it('isActive = false gives INACTIVE', () => {
    const status = isPaidAt(target(BLUE, { isActive: false }), at('2026-12-02T10:00:00Z'), []);
    expect(status).toEqual({ paidNow: false, reason: 'INACTIVE', paidUntil: null, nextPaidFrom: null });
  });

  it('isActive = false beats ignoreSchedule', () => {
    const status = isPaidAt(target(BLUE, { isActive: false }), at('2026-12-02T10:00:00Z'), [], { ignoreSchedule: true });
    expect(status.reason).toBe('INACTIVE');
  });
});

describe('isPaidAt: сезонен график (зелена зона Бургас)', () => {
  /** Зима (01.10–30.04) пон–пет 09:00–19:00; лято (01.05–30.09) пон–нед 11:00–20:00. */
  const GREEN_BURGAS: ZoneSchedule = {
    timeZone: 'Europe/Sofia',
    weekly: {
      mon: range('09:00', '19:00'), tue: range('09:00', '19:00'), wed: range('09:00', '19:00'),
      thu: range('09:00', '19:00'), fri: range('09:00', '19:00'), sat: [], sun: [],
    },
    seasons: [
      {
        from: '05-01',
        to: '09-30',
        weekly: {
          mon: range('11:00', '20:00'), tue: range('11:00', '20:00'), wed: range('11:00', '20:00'),
          thu: range('11:00', '20:00'), fri: range('11:00', '20:00'), sat: range('11:00', '20:00'), sun: range('11:00', '20:00'),
        },
      },
    ],
    freeOnPublicHolidays: true,
    extraFreeDates: [],
  };
  const green = target(GREEN_BURGAS, { municipalityId: 'burgas' });

  it('30.04 (зима): 10:00 платено, 19:30 безплатно', () => {
    // 30.04.2026 е четвъртък, UTC+3.
    expect(isPaidAt(green, at('2026-04-30T07:00:00Z'), []).paidNow).toBe(true);
    expect(isPaidAt(green, at('2026-04-30T07:00:00Z'), []).paidUntil).toBe('2026-04-30T16:00:00.000Z');
    expect(isPaidAt(green, at('2026-04-30T16:30:00Z'), []).paidNow).toBe(false);
  });

  it('01.05 (лято): 10:00 още безплатно, 11:00 платено до 20:00, 19:30 платено', () => {
    const early = isPaidAt(green, at('2026-05-01T07:00:00Z'), []);
    expect(early.paidNow).toBe(false);
    expect(early.nextPaidFrom).toBe('2026-05-01T08:00:00.000Z');
    const late = isPaidAt(green, at('2026-05-01T16:30:00Z'), []);
    expect(late.paidNow).toBe(true);
    expect(late.paidUntil).toBe('2026-05-01T17:00:00.000Z');
  });

  it('30.09 (лято) 19:30 платено; 01.10 (зима) 19:30 безплатно, 10:00 платено', () => {
    expect(isPaidAt(green, at('2026-09-30T16:30:00Z'), []).paidNow).toBe(true);
    expect(isPaidAt(green, at('2026-10-01T16:30:00Z'), []).paidNow).toBe(false);
    expect(isPaidAt(green, at('2026-10-01T07:00:00Z'), []).paidNow).toBe(true);
  });

  it('неделя: лятото е платена, зимата е безплатна (и следва понеделник 09:00)', () => {
    expect(isPaidAt(green, at('2026-07-05T09:00:00Z'), []).paidNow).toBe(true); // 12:00 местно
    const winter = isPaidAt(green, at('2026-12-06T10:00:00Z'), []);
    expect(winter.paidNow).toBe(false);
    expect(winter.nextPaidFrom).toBe('2026-12-07T07:00:00.000Z');
  });

  it('празник е безплатен и през лятото', () => {
    const status = isPaidAt(green, at('2026-07-05T09:00:00Z'), [holiday('2026-07-05')]);
    expect(status.paidNow).toBe(false);
    expect(status.reason).toBe('HOLIDAY');
  });

  it('сезон, който минава през Нова година', () => {
    const wrap: ZoneSchedule = {
      ...GREEN_BURGAS,
      weekly: { ...GREEN_BURGAS.weekly, mon: [] },
      seasons: [{ from: '12-15', to: '01-15', weekly: EVERY_DAY.weekly }],
    };
    expect(isPaidAt(target(wrap), at('2027-01-10T10:00:00Z'), []).paidNow).toBe(true); // неделя
    expect(isPaidAt(target(wrap), at('2026-12-20T10:00:00Z'), []).paidNow).toBe(true);
    expect(isPaidAt(target(wrap), at('2026-12-06T10:00:00Z'), []).paidNow).toBe(false);
  });
});
