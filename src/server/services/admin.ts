import 'server-only';
import type { ZodType } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { bboxOf } from '@/lib/geo';
import { formatPlate } from '@/lib/plate';
import { parseGeometryJson, parseScheduleJson, zoneInputSchema, zoneUpdateSchema } from '@/lib/schemas';
import { addDays, sofiaParts, sofiaToUtc } from '@/lib/time';
import { statusAfterEdit } from '@/lib/zone-status';
import type { ZoneInput } from '@/types/api';
import type {
  AdminActiveSession,
  DashboardStats,
  PaymentMethod,
  RevenueByDay,
  RevenueByZone,
  SessionUser,
  ZoneDTO,
} from '@/types/domain';
import { prisma } from '../db';
import { iso, toZoneDTO, toZoneSummary } from '../dto';
import { ApiError, apiError, validate } from '../http';
import { getHolidays } from './zones';

type AdminUser = SessionUser & { municipalityId: string };

/** Проверка със схема; грешките по полигон и работно време получават свои кодове. */
function validateZone<T>(schema: ZodType<T>, data: unknown): T {
  try {
    return validate(schema, data);
  } catch (err) {
    if (err instanceof ApiError && err.code === 'VALIDATION_FAILED' && err.fields) {
      const keys = Object.keys(err.fields);
      if (keys.some((k) => k === 'polygon' || k.startsWith('polygon.'))) throw new ApiError('INVALID_POLYGON', err.fields);
      if (keys.some((k) => k === 'schedule' || k.startsWith('schedule.'))) throw new ApiError('INVALID_SCHEDULE', err.fields);
    }
    throw err;
  }
}

/** Полетата на зоната във вида, в който се пазят в базата. */
function zoneData(input: Omit<ZoneInput, 'color'> & { color: string }, dataStatus: 'OFFICIAL' | 'DEMO') {
  const bbox = bboxOf(input.polygon);
  const sms = input.supportsSms ? input.sms : null;
  return {
    name: input.name,
    nameEn: input.nameEn ?? null,
    color: input.color,
    polygon: JSON.stringify(input.polygon),
    minLat: bbox.minLat,
    minLng: bbox.minLng,
    maxLat: bbox.maxLat,
    maxLng: bbox.maxLng,
    priceCentsPerHour: input.priceCentsPerHour,
    maxMinutes: input.maxMinutes,
    stepMinutes: input.stepMinutes,
    schedule: JSON.stringify(input.schedule),
    supportsSms: input.supportsSms,
    supportsDirect: input.supportsDirect,
    smsNumber: sms?.number ?? null,
    smsFormat: sms?.format ?? null,
    smsMinutesPerMessage: sms?.minutesPerMessage ?? null,
    isActive: input.isActive,
    dataStatus,
  };
}

/** Зоната трябва да съществува и да е в общината на админа. */
async function ownedZone(admin: AdminUser, id: string) {
  const zone = await prisma.zone.findUnique({ where: { id }, include: { municipality: true } });
  if (!zone) throw apiError('NOT_FOUND');
  if (zone.municipalityId !== admin.municipalityId) throw apiError('FORBIDDEN');
  return zone;
}

export async function createZone(admin: AdminUser, body: unknown): Promise<ZoneDTO> {
  const input = validateZone(zoneInputSchema, body);
  const municipality = await prisma.municipality.findUnique({ where: { id: admin.municipalityId } });
  if (!municipality) throw apiError('FORBIDDEN');
  const zone = await prisma.zone.create({
    // Нова зона от админ не е сверена с официален източник.
    data: { ...zoneData(input, 'DEMO'), municipalityId: municipality.id, isDemo: municipality.isDemo },
    include: { municipality: true },
  });
  return toZoneDTO(zone, await getHolidays());
}

export async function updateZone(admin: AdminUser, id: string, body: unknown): Promise<ZoneDTO> {
  const current = await ownedZone(admin, id);
  const patch = validateZone(zoneUpdateSchema, body);
  const base = {
    name: current.name,
    nameEn: current.nameEn,
    color: current.color,
    polygon: parseGeometryJson(current.polygon),
    priceCentsPerHour: current.priceCentsPerHour,
    maxMinutes: current.maxMinutes,
    stepMinutes: current.stepMinutes,
    schedule: parseScheduleJson(current.schedule),
    supportsSms: current.supportsSms,
    supportsDirect: current.supportsDirect,
    sms:
      current.supportsSms && current.smsNumber
        ? { number: current.smsNumber, format: current.smsFormat ?? '{plate}', minutesPerMessage: current.smsMinutesPerMessage ?? 60 }
        : null,
    isActive: current.isActive,
  };
  const merged: unknown = { ...base, ...patch };
  const input = validateZone(zoneInputSchema, merged);
  // OFFICIAL → DEMO само при промяна на цена, работно време, SMS или граница.
  const dataStatus = statusAfterEdit(
    current.dataStatus === 'OFFICIAL' ? 'OFFICIAL' : 'DEMO',
    base,
    input,
  );
  const zone = await prisma.zone.update({ where: { id }, data: zoneData(input, dataStatus), include: { municipality: true } });
  return toZoneDTO(zone, await getHolidays());
}

/** Със паркирания → само деактивира; иначе изтрива. */
export async function deleteZone(admin: AdminUser, id: string): Promise<'deleted' | 'deactivated'> {
  await ownedZone(admin, id);
  const used = await prisma.parkingSession.count({ where: { zoneId: id } });
  if (used > 0) {
    await prisma.zone.update({ where: { id }, data: { isActive: false } });
    return 'deactivated';
  }
  await prisma.zone.delete({ where: { id } });
  return 'deleted';
}

const CARD_PROVIDERS = ['MOCK', 'STRIPE'];

export async function getDashboardStats(admin: AdminUser, days: number): Promise<DashboardStats> {
  const now = new Date();
  const municipality = await prisma.municipality.findUnique({ where: { id: admin.municipalityId } });
  if (!municipality) throw apiError('FORBIDDEN');

  const today = sofiaParts(now).date;
  const firstDay = addDays(today, -(days - 1));
  const rangeStart = sofiaToUtc(firstDay, 0);
  const rangeEnd = sofiaToUtc(addDays(today, 1), 0);

  const zoneRows = await prisma.zone.findMany({
    where: { municipalityId: admin.municipalityId },
    include: { municipality: true },
    orderBy: { name: 'asc' },
  });

  const inMunicipality: Prisma.ParkingSessionWhereInput = { zone: { municipalityId: admin.municipalityId } };

  const [activeRows, cardPayments, periodSessions] = await Promise.all([
    prisma.parkingSession.findMany({
      where: { ...inMunicipality, status: 'ACTIVE', endAt: { gt: now } },
      orderBy: { endAt: 'asc' },
      include: { zone: { include: { municipality: true } } },
    }),
    prisma.payment.findMany({
      where: {
        status: 'SUCCEEDED',
        provider: { in: CARD_PROVIDERS },
        paidAt: { gte: rangeStart, lt: rangeEnd },
        session: inMunicipality,
      },
      select: { amountCents: true, paidAt: true, session: { select: { zoneId: true } } },
    }),
    prisma.parkingSession.findMany({
      where: {
        ...inMunicipality,
        startAt: { gte: rangeStart, lt: rangeEnd },
        payments: { some: { status: { in: ['SUCCEEDED', 'DECLARED'] } } },
      },
      select: { zoneId: true, startAt: true, method: true },
    }),
  ]);

  const activeSessions: AdminActiveSession[] = activeRows.map((s) => ({
    sessionId: s.id,
    plate: s.plate,
    plateDisplay: formatPlate(s.plate),
    zone: toZoneSummary(s.zone),
    method: s.method as PaymentMethod,
    startAt: iso(s.startAt),
    endAt: iso(s.endAt),
    verified: s.method === 'CARD',
  }));

  const byDay = new Map<string, RevenueByDay>();
  for (let i = 0; i < days; i++) {
    const date = addDays(firstDay, i);
    byDay.set(date, { date, amountCents: 0, sessions: 0 });
  }
  const byZone = new Map<string, RevenueByZone>(
    zoneRows.map((z) => [z.id, { zone: toZoneSummary(z), amountCents: 0, sessions: 0 }]),
  );

  let totalAmount = 0;
  for (const p of cardPayments) {
    if (!p.paidAt) continue;
    const day = byDay.get(sofiaParts(p.paidAt).date);
    if (day) day.amountCents += p.amountCents;
    const zone = byZone.get(p.session.zoneId);
    if (zone) zone.amountCents += p.amountCents;
    totalAmount += p.amountCents;
  }

  let smsDeclared = 0;
  for (const s of periodSessions) {
    const day = byDay.get(sofiaParts(s.startAt).date);
    if (day) day.sessions += 1;
    const zone = byZone.get(s.zoneId);
    if (zone) zone.sessions += 1;
    if (s.method === 'SMS') smsDeclared += 1;
  }

  return {
    municipality: { id: municipality.id, name: municipality.name, nameEn: municipality.nameEn },
    generatedAt: iso(now),
    rangeDays: days,
    activeNow: activeSessions.length,
    activeSessions,
    revenueByDay: [...byDay.values()],
    revenueByZone: [...byZone.values()].sort((a, b) => b.amountCents - a.amountCents),
    totals: { amountCents: totalAmount, sessions: periodSessions.length, smsDeclaredSessions: smsDeclared },
  };
}
