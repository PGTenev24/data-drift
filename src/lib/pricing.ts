import type { Cents, DurationOption } from '@/types/domain';
import type { ZoneStatus } from '@/types/schedule';

/** Цена в центове: цена за час × минути / 60, закръглено (0,5 нагоре). */
export const priceFor = (priceCentsPerHour: number, minutes: number): Cents =>
  Math.round((priceCentsPerHour * minutes) / 60);

export interface PricingZone {
  priceCentsPerHour: number;
  stepMinutes: number;
  maxMinutes: number;
}

const MINUTE = 60_000;

/**
 * Опциите за продължителност при плащане с карта.
 * `usedMinutes` е вече платеното време (при удължаване), `start` е откъдето започва новото време.
 * Последната стъпка може да „прелее“ в безплатното време, но не и цяла излишна стъпка.
 */
export function durationOptions(
  zone: PricingZone,
  status: ZoneStatus,
  start: Date,
  usedMinutes = 0,
): DurationOption[] {
  const options: DurationOption[] = [];
  const paidUntil = status.paidUntil ? new Date(status.paidUntil).getTime() : null;
  for (let minutes = zone.stepMinutes; usedMinutes + minutes <= zone.maxMinutes; minutes += zone.stepMinutes) {
    const endAt = new Date(start.getTime() + minutes * MINUTE);
    const option: DurationOption = {
      minutes,
      amountCents: priceFor(zone.priceCentsPerHour, minutes),
      endAt: endAt.toISOString(),
      allowed: true,
    };
    if (paidUntil !== null && start.getTime() + (minutes - zone.stepMinutes) * MINUTE >= paidUntil) {
      option.allowed = false;
      option.reason = 'EXCEEDS_PAID_HOURS';
    }
    options.push(option);
  }
  return options;
}

/** Опцията при SMS: едно съобщение = фиксирани минути. */
export function smsOption(
  zone: PricingZone & { smsMinutesPerMessage: number },
  start: Date,
  usedMinutes = 0,
): DurationOption {
  const minutes = zone.smsMinutesPerMessage;
  const allowed = usedMinutes + minutes <= zone.maxMinutes;
  return {
    minutes,
    amountCents: priceFor(zone.priceCentsPerHour, minutes),
    endAt: new Date(start.getTime() + minutes * MINUTE).toISOString(),
    allowed,
    ...(allowed ? {} : { reason: 'EXCEEDS_MAX_STAY' as const }),
  };
}

/** Колко минути още може да се добавят към сесия (кратно на стъпката). */
export function maxExtendMinutes(zone: PricingZone, usedMinutes: number): number {
  const left = zone.maxMinutes - usedMinutes;
  return left <= 0 ? 0 : Math.floor(left / zone.stepMinutes) * zone.stepMinutes;
}
