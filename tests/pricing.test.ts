import { describe, expect, it } from 'vitest';
import { durationOptions, maxExtendMinutes, priceFor, smsOption } from '@/lib/pricing';
import type { ZoneStatus } from '@/types/schedule';

const zone = { priceCentsPerHour: 200, stepMinutes: 30, maxMinutes: 120 };

const paidUntil = (iso: string | null): ZoneStatus => ({
  paidNow: true,
  reason: iso ? 'PAID_HOURS' : 'DEMO_ALWAYS_PAID',
  paidUntil: iso,
  nextPaidFrom: null,
});

describe('priceFor', () => {
  it('calculates the price in cents', () => {
    expect(priceFor(200, 30)).toBe(100);
    expect(priceFor(90, 30)).toBe(45);
    expect(priceFor(100, 45)).toBe(75);
    expect(priceFor(200, 0)).toBe(0);
    expect(priceFor(0, 60)).toBe(0);
  });

  it('rounds .5 up', () => {
    expect(priceFor(50, 15)).toBe(13); // 12,5
    expect(priceFor(110, 15)).toBe(28); // 27,5
    expect(priceFor(100, 20)).toBe(33); // 33,33
  });
});

describe('durationOptions', () => {
  it('gives steps of 30 up to the maximum with prices and end times', () => {
    const start = new Date('2026-12-02T08:00:00Z');
    const opts = durationOptions(zone, paidUntil('2026-12-02T17:30:00.000Z'), start);
    expect(opts.map((o) => o.minutes)).toEqual([30, 60, 90, 120]);
    expect(opts.map((o) => o.amountCents)).toEqual([100, 200, 300, 400]);
    expect(opts[0].endAt).toBe('2026-12-02T08:30:00.000Z');
    expect(opts[3].endAt).toBe('2026-12-02T10:00:00.000Z');
    expect(opts.every((o) => o.allowed && o.reason === undefined)).toBe(true);
  });

  it('allows an overflowing last step but not a whole extra one', () => {
    // платеното време свършва 17:30; старт 17:10 → 30 мин прелива с 10 мин, 60 мин е цяла излишна стъпка
    const opts = durationOptions(zone, paidUntil('2026-12-02T17:30:00.000Z'), new Date('2026-12-02T17:10:00Z'));
    expect(opts.map((o) => o.allowed)).toEqual([true, false, false, false]);
    expect(opts[1].reason).toBe('EXCEEDS_PAID_HOURS');
  });

  it('blocks the step that starts exactly at the end of the paid time', () => {
    // старт 16:00, край 17:30: 90 мин свършва точно в 17:30, 120 мин е излишно
    const opts = durationOptions(zone, paidUntil('2026-12-02T17:30:00.000Z'), new Date('2026-12-02T16:00:00Z'));
    expect(opts.map((o) => o.allowed)).toEqual([true, true, true, false]);
    expect(opts[3].reason).toBe('EXCEEDS_PAID_HOURS');
  });

  it('allows the overflow of the last step (start 16:10, end 17:30)', () => {
    const opts = durationOptions(zone, paidUntil('2026-12-02T17:30:00.000Z'), new Date('2026-12-02T16:10:00Z'));
    expect(opts.map((o) => o.allowed)).toEqual([true, true, true, false]);
  });

  it('allows everything when paidUntil is null (demo)', () => {
    const opts = durationOptions(zone, paidUntil(null), new Date('2026-12-02T23:00:00Z'));
    expect(opts).toHaveLength(4);
    expect(opts.every((o) => o.allowed)).toBe(true);
  });

  it('gives fewer options when extending (usedMinutes)', () => {
    const start = new Date('2026-12-02T08:00:00Z');
    expect(durationOptions(zone, paidUntil(null), start, 60).map((o) => o.minutes)).toEqual([30, 60]);
    expect(durationOptions(zone, paidUntil(null), start, 90).map((o) => o.minutes)).toEqual([30]);
    expect(durationOptions(zone, paidUntil(null), start, 120)).toEqual([]);
  });

  it('respects another step', () => {
    const opts = durationOptions({ priceCentsPerHour: 100, stepMinutes: 60, maxMinutes: 240 }, paidUntil(null), new Date());
    expect(opts.map((o) => o.minutes)).toEqual([60, 120, 180, 240]);
    expect(opts.map((o) => o.amountCents)).toEqual([100, 200, 300, 400]);
  });
});

describe('smsOption', () => {
  const smsZone = { ...zone, smsMinutesPerMessage: 60 };
  const start = new Date('2026-12-02T08:00:00Z');

  it('is one message = fixed minutes', () => {
    expect(smsOption(smsZone, start)).toEqual({
      minutes: 60,
      amountCents: 200,
      endAt: '2026-12-02T09:00:00.000Z',
      allowed: true,
    });
  });

  it('EXCEEDS_MAX_STAY if it does not fit', () => {
    const opt = smsOption(smsZone, start, 90);
    expect(opt.allowed).toBe(false);
    expect(opt.reason).toBe('EXCEEDS_MAX_STAY');
    expect(smsOption(smsZone, start, 60).allowed).toBe(true);
  });
});

describe('maxExtendMinutes', () => {
  it('returns the remaining time, a multiple of the step', () => {
    expect(maxExtendMinutes(zone, 0)).toBe(120);
    expect(maxExtendMinutes(zone, 30)).toBe(90);
    expect(maxExtendMinutes(zone, 50)).toBe(60);
  });

  it('returns 0 when there is no room', () => {
    expect(maxExtendMinutes(zone, 120)).toBe(0);
    expect(maxExtendMinutes(zone, 130)).toBe(0);
    expect(maxExtendMinutes(zone, 100)).toBe(0);
  });
});
