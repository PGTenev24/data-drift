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

/**
 * Удължаване: добавя се и се таксува САМО платено време. Нито едно удължаване не минава края на
 * платения интервал (`paidUntil`) и не се верижи през безплатния период — нито с карта, нито с SMS.
 * - Не е останало платено време (`start >= paidUntil`) → всички опции са забранени с FREE_AFTER_PAID_HOURS.
 * - Опция, по-дълга от оставащото платено време → отрязва се: `paidMinutes`, `endAt` и сумата са само
 *   за платените минути.
 * `paidUntil = null` (няма край, напр. DEMO_IGNORE_SCHEDULE) → опциите остават както са.
 */
export function clipExtendToPaidHours(
  options: DurationOption[],
  priceCentsPerHour: number,
  start: Date,
  paidUntil: string | null,
): DurationOption[] {
  if (paidUntil === null) return options;
  const leftMinutes = Math.floor((new Date(paidUntil).getTime() - start.getTime()) / MINUTE);
  return options.map((o) => {
    if (leftMinutes <= 0) return { ...o, paidMinutes: undefined, allowed: false, reason: 'FREE_AFTER_PAID_HOURS' };
    if (o.minutes <= leftMinutes) return o;
    return {
      ...o,
      paidMinutes: leftMinutes,
      amountCents: priceFor(priceCentsPerHour, leftMinutes),
      endAt: new Date(start.getTime() + leftMinutes * MINUTE).toISOString(),
    };
  });
}

/** Минутите, които опцията реално добавя и таксува. */
export const addedMinutes = (o: DurationOption): number => o.paidMinutes ?? o.minutes;

/** Колко минути още може да се добавят към сесия (кратно на стъпката). */
export function maxExtendMinutes(zone: PricingZone, usedMinutes: number): number {
  const left = zone.maxMinutes - usedMinutes;
  return left <= 0 ? 0 : Math.floor(left / zone.stepMinutes) * zone.stepMinutes;
}
