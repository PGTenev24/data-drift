import 'server-only';
import { INSPECTOR_EXPIRED_WINDOW_MINUTES } from '@/lib/constants';
import { formatPlate, isValidBgPlate, isValidForeignPlate, normalizePlate } from '@/lib/plate';
import type { InspectorCheckResult, InspectorVerdict, PaymentMethod, SessionUser } from '@/types/domain';
import { prisma } from '../db';
import { iso, sessionInclude, toZoneSummary, type SessionFull } from '../dto';
import { apiError } from '../http';

function toResultSession(s: SessionFull): NonNullable<InspectorCheckResult['session']> {
  return {
    zone: toZoneSummary(s.zone),
    method: s.method as PaymentMethod,
    startAt: iso(s.startAt),
    endAt: iso(s.endAt),
    verified: s.method === 'CARD',
    isDemo: s.zone.isDemo || s.payments.some((p) => p.provider === 'MOCK'),
  };
}

/** Проверка на номер: платено, платено по SMS (непроверено), изтекло или неплатено. */
export async function checkPlateForInspector(
  user: SessionUser,
  input: { plate: string; zoneId?: string },
): Promise<InspectorCheckResult> {
  const plate = normalizePlate(input.plate);
  if (!isValidBgPlate(plate) && !isValidForeignPlate(plate)) {
    throw apiError('INVALID_PLATE', { plate: 'fields.invalidPlate' });
  }

  const now = new Date();
  const scope = {
    plate,
    ...(user.municipalityId ? { zone: { municipalityId: user.municipalityId } } : {}),
    ...(input.zoneId ? { zoneId: input.zoneId } : {}),
  };
  const base = { plate, plateDisplay: formatPlate(plate), checkedAt: iso(now) };

  const active = await prisma.parkingSession.findFirst({
    where: { ...scope, status: 'ACTIVE', endAt: { gt: now } },
    orderBy: { endAt: 'desc' },
    include: sessionInclude,
  });
  if (active) {
    const verdict: InspectorVerdict = active.method === 'CARD' ? 'PAID' : 'PAID_SMS_UNVERIFIED';
    return { ...base, verdict, session: toResultSession(active) };
  }

  const windowStart = new Date(now.getTime() - INSPECTOR_EXPIRED_WINDOW_MINUTES * 60_000);
  const expired = await prisma.parkingSession.findFirst({
    where: { ...scope, status: { notIn: ['CANCELLED', 'PENDING'] }, endAt: { gte: windowStart, lte: now } },
    orderBy: { endAt: 'desc' },
    include: sessionInclude,
  });
  if (expired) return { ...base, verdict: 'EXPIRED', session: toResultSession(expired) };

  return { ...base, verdict: 'NOT_PAID', session: null };
}
