import 'server-only';
import { addedMinutes, clipExtendToPaidHours, durationOptions, smsOption } from '@/lib/pricing';
import { isPaidAt } from '@/lib/schedule';
import { parseScheduleJson } from '@/lib/schemas';
import type { DurationOption, PaymentMethod, Quote } from '@/types/domain';
import type { ZoneStatus } from '@/types/schedule';
import type { Zone } from '@/generated/prisma/client';
import { env } from '../env';
import { apiError } from '../http';
import { getHolidays } from './zones';

export interface QuoteResult {
  status: ZoneStatus;
  options: DurationOption[];
  quote: Quote | null;
}

export interface QuoteInput {
  method: PaymentMethod;
  minutes?: number;
  /** При удължаване: откъде започва новото време и колко е платено досега. */
  extend?: { from: Date; usedMinutes: number };
  now?: Date;
}

export function assertMethod(zone: Zone, method: PaymentMethod) {
  if (method === 'SMS' && !(zone.supportsSms && zone.smsNumber)) throw apiError('METHOD_NOT_SUPPORTED');
  if (method === 'CARD' && !zone.supportsDirect) throw apiError('METHOD_NOT_SUPPORTED');
}

export async function zoneStatus(zone: Zone, at: Date): Promise<ZoneStatus> {
  return isPaidAt(
    { schedule: parseScheduleJson(zone.schedule), isActive: zone.isActive, municipalityId: zone.municipalityId },
    at,
    await getHolidays(),
    { ignoreSchedule: env.ignoreSchedule },
  );
}

/** Опции за време и (ако са дадени минути) точна оферта за зоната. */
export async function quoteFor(zone: Zone, input: QuoteInput): Promise<QuoteResult> {
  if (!zone.isActive) throw apiError('ZONE_INACTIVE');
  assertMethod(zone, input.method);
  const now = input.now ?? new Date();
  const status = await zoneStatus(zone, now);
  const start = input.extend && input.extend.from > now ? input.extend.from : now;
  const used = input.extend?.usedMinutes ?? 0;

  const base =
    input.method === 'SMS'
      ? [smsOption({ ...zone, smsMinutesPerMessage: zone.smsMinutesPerMessage ?? 60 }, start, used)]
      : durationOptions(zone, status, start, used);
  // Удължаване: само платено време — отрязва се в края на платения интервал (и за карта, и за SMS).
  const options = input.extend ? clipExtendToPaidHours(base, zone.priceCentsPerHour, start, status.paidUntil) : base;

  if (input.minutes === undefined) return { status, options, quote: null };

  const option = options.find((o) => o.minutes === input.minutes);
  if (!option) {
    if (used + input.minutes > zone.maxMinutes) throw apiError('EXCEEDS_MAX_STAY');
    throw apiError('INVALID_DURATION');
  }
  if (!option.allowed) throw apiError(option.reason ?? 'INVALID_DURATION');

  return {
    status,
    options,
    quote: {
      zoneId: zone.id,
      method: input.method,
      // Реално добавените и таксувани минути (при отрязано удължаване — по-малко от избраните).
      minutes: addedMinutes(option),
      amountCents: option.amountCents,
      currency: 'EUR',
      startAt: start.toISOString(),
      endAt: option.endAt,
      isDemo: zone.isDemo || env.demoMode,
    },
  };
}
