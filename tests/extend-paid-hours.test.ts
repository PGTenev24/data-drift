import { describe, expect, it } from 'vitest';
import { addedMinutes, clipExtendToPaidHours, durationOptions, smsOption } from '@/lib/pricing';
import type { ZoneStatus } from '@/types/schedule';

// Бургас, синя зона: 1,00 €/ч, стъпка 60 мин, максимум 240 мин, платено до 19:00 (16:00 UTC през зимата).
const zone = { priceCentsPerHour: 100, stepMinutes: 60, maxMinutes: 240 };
const smsZone = { ...zone, smsMinutesPerMessage: 60 };
const PAID_UNTIL = '2026-12-04T17:00:00.000Z'; // петък 19:00 в София
const status: ZoneStatus = { paidNow: true, reason: 'PAID_HOURS', paidUntil: PAID_UNTIL, nextPaidFrom: null } as ZoneStatus;
const at = (hhmm: string) => new Date(`2026-12-04T${hhmm}:00.000+02:00`);

describe('clipExtendToPaidHours (удължаване само в платеното време)', () => {
  it('SMS удължаване в 18:30 за 1 ч → добавя и таксува само 30 мин до 19:00', () => {
    const start = at('18:30');
    const [o] = clipExtendToPaidHours([smsOption(smsZone, start, 60)], 100, start, PAID_UNTIL);
    expect(o.allowed).toBe(true);
    expect(o.minutes).toBe(60);
    expect(o.paidMinutes).toBe(30);
    expect(addedMinutes(o)).toBe(30);
    expect(o.amountCents).toBe(50);
    expect(o.endAt).toBe(PAID_UNTIL);
  });

  it('верижно SMS удължаване от 19:00 нататък е забранено (нула платени минути, без такса)', () => {
    for (const hhmm of ['19:00', '19:30', '20:58']) {
      const start = at(hhmm);
      const [o] = clipExtendToPaidHours([smsOption(smsZone, start, 60)], 100, start, PAID_UNTIL);
      expect(o.allowed, hhmm).toBe(false);
      expect(o.reason, hhmm).toBe('FREE_AFTER_PAID_HOURS');
      expect(o.paidMinutes, hhmm).toBeUndefined();
    }
  });

  it('удължаване с карта: опциите не минават 19:00 и не се дублират', () => {
    const start = at('18:20');
    const opts = clipExtendToPaidHours(durationOptions(zone, status, start, 60), 100, start, PAID_UNTIL);
    const allowed = opts.filter((o) => o.allowed);
    expect(allowed).toHaveLength(1);
    expect(addedMinutes(allowed[0])).toBe(40);
    expect(allowed[0].amountCents).toBe(67);
    expect(allowed[0].endAt).toBe(PAID_UNTIL);
    expect(opts.filter((o) => !o.allowed).every((o) => o.reason === 'EXCEEDS_PAID_HOURS')).toBe(true);
  });

  it('опция, която се побира в платеното време, остава непроменена', () => {
    const start = at('15:00');
    const opts = durationOptions(zone, status, start, 0);
    const clipped = clipExtendToPaidHours(opts, 100, start, PAID_UNTIL);
    expect(clipped.slice(0, 3)).toEqual(opts.slice(0, 3)); // 1, 2, 3 ч → до 18:00
    expect(clipped[3].paidMinutes).toBeUndefined(); // 4 ч → точно до 19:00
    expect(clipped[3].endAt).toBe(PAID_UNTIL);
  });

  it('без край на платеното време (paidUntil = null) нищо не се отрязва', () => {
    const start = at('18:30');
    const opts = [smsOption(smsZone, start, 0)];
    expect(clipExtendToPaidHours(opts, 100, start, null)).toEqual(opts);
  });

  it('отрязването не прави опция над максималния престой позволена', () => {
    const start = at('18:30');
    const [o] = clipExtendToPaidHours([smsOption(smsZone, start, 200)], 100, start, PAID_UNTIL);
    expect(o.allowed).toBe(false);
    expect(o.reason).toBe('EXCEEDS_MAX_STAY');
  });
});
