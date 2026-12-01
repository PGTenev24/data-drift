import { describe, expect, it } from 'vitest';
import { PENDING_TTL_MINUTES, SMS_UNDO_MS } from '@/lib/constants';
import { effectiveStatus, formatMinutes, isSmsUndoWindow } from '@/lib/session';

const now = new Date('2026-12-02T10:00:00Z');
const at = (minutesFromNow: number) => new Date(now.getTime() + minutesFromNow * 60_000);

describe('effectiveStatus', () => {
  it('ACTIVE with a future end stays ACTIVE', () => {
    expect(effectiveStatus('ACTIVE', at(10), at(-50), now)).toBe('ACTIVE');
  });

  it('ACTIVE with a past end becomes EXPIRED', () => {
    expect(effectiveStatus('ACTIVE', at(-1), at(-61), now)).toBe('EXPIRED');
    expect(effectiveStatus('ACTIVE', now, at(-60), now)).toBe('EXPIRED');
  });

  it('accepts ISO strings', () => {
    expect(effectiveStatus('ACTIVE', at(5).toISOString(), at(-5).toISOString(), now)).toBe('ACTIVE');
  });

  it('PENDING within the TTL stays PENDING', () => {
    expect(effectiveStatus('PENDING', at(30), at(-5), now)).toBe('PENDING');
    expect(effectiveStatus('PENDING', at(30), at(-PENDING_TTL_MINUTES), now)).toBe('PENDING');
  });

  it('PENDING longer than the TTL (and the Stripe checkout lifetime) becomes CANCELLED', () => {
    expect(PENDING_TTL_MINUTES).toBeGreaterThan(31);
    expect(effectiveStatus('PENDING', at(30), at(-(PENDING_TTL_MINUTES + 1)), now)).toBe('CANCELLED');
  });

  it('CANCELLED stays CANCELLED', () => {
    expect(effectiveStatus('CANCELLED', at(30), at(-5), now)).toBe('CANCELLED');
  });
});

describe('formatMinutes', () => {
  it('formats bulgarian', () => {
    expect(formatMinutes(30, 'bg')).toBe('30 мин');
    expect(formatMinutes(60, 'bg')).toBe('1 ч');
    expect(formatMinutes(90, 'bg')).toBe('1 ч 30 мин');
    expect(formatMinutes(120, 'bg')).toBe('2 ч');
  });

  it('formats english', () => {
    expect(formatMinutes(30, 'en')).toBe('30 min');
    expect(formatMinutes(60, 'en')).toBe('1 h');
    expect(formatMinutes(90, 'en')).toBe('1 h 30 min');
  });
});

// Прозорецът за „не изпратих SMS-а“ — общото правило за екрана и сървъра.
describe('isSmsUndoWindow', () => {
  it('is open right after an SMS parking starts', () => {
    expect(isSmsUndoWindow('SMS', at(-1), now)).toBe(true);
    expect(isSmsUndoWindow('SMS', now, now)).toBe(true);
  });

  it('closes when the undo time is over', () => {
    expect(isSmsUndoWindow('SMS', new Date(now.getTime() - SMS_UNDO_MS), now)).toBe(false);
    expect(isSmsUndoWindow('SMS', at(-10), now)).toBe(false);
  });

  it('never applies to card payments', () => {
    expect(isSmsUndoWindow('CARD', at(-1), now)).toBe(false);
  });

  it('accepts ISO strings', () => {
    expect(isSmsUndoWindow('SMS', at(-1).toISOString(), now)).toBe(true);
  });
});
