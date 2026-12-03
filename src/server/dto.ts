import 'server-only';
import type {
  Municipality,
  ParkingSession,
  Payment,
  User,
  Vehicle,
  Zone,
} from '@/generated/prisma/client';
import { PENDING_TTL_MINUTES } from '@/lib/constants';
import { formatPlate } from '@/lib/plate';
import { maxExtendMinutes } from '@/lib/pricing';
import { isPaidAt } from '@/lib/schedule';
import { parseGeometryJson, parseScheduleJson } from '@/lib/schemas';
import { effectiveStatus } from '@/lib/session';
import type {
  Currency,
  MunicipalityDTO,
  PaymentDTO,
  PaymentKind,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  Role,
  SessionDTO,
  UserDTO,
  VehicleDTO,
  ZoneColorKey,
  ZoneDTO,
  ZoneSummary,
} from '@/types/domain';
import type { HolidayDTO } from '@/types/schedule';
import { env } from './env';

export type ZoneWithMunicipality = Zone & { municipality: Municipality };
export type SessionFull = ParkingSession & {
  vehicle: Vehicle;
  zone: ZoneWithMunicipality;
  payments: Payment[];
};

export const iso = (d: Date) => d.toISOString();

export function toUserDTO(user: User & { municipality?: Municipality | null }): UserDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as Role,
    municipalityId: user.municipalityId,
    municipalityName: user.municipality?.name ?? null,
    createdAt: iso(user.createdAt),
  };
}

export function toVehicleDTO(v: Vehicle): VehicleDTO {
  return {
    id: v.id,
    plate: v.plate,
    plateDisplay: v.isForeign ? v.plate : formatPlate(v.plate),
    nickname: v.nickname,
    isForeign: v.isForeign,
    createdAt: iso(v.createdAt),
  };
}

export function toMunicipalityDTO(m: Municipality, zoneCount: number): MunicipalityDTO {
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    nameEn: m.nameEn,
    center: { lat: m.centerLat, lng: m.centerLng },
    zoom: m.zoom,
    zoneCount,
    isDemo: m.isDemo,
  };
}

export function toZoneSummary(z: ZoneWithMunicipality): ZoneSummary {
  return {
    id: z.id,
    name: z.name,
    nameEn: z.nameEn,
    color: z.color as ZoneColorKey,
    municipalityId: z.municipalityId,
    municipalityName: z.municipality.name,
    municipalityNameEn: z.municipality.nameEn,
  };
}

/** Зоната като DTO със статус „платено ли е сега“. */
export function toZoneDTO(z: ZoneWithMunicipality, holidays: readonly HolidayDTO[], now = new Date()): ZoneDTO {
  const schedule = parseScheduleJson(z.schedule);
  return {
    ...toZoneSummary(z),
    municipalitySlug: z.municipality.slug,
    polygon: parseGeometryJson(z.polygon),
    bbox: { minLat: z.minLat, minLng: z.minLng, maxLat: z.maxLat, maxLng: z.maxLng },
    priceCentsPerHour: z.priceCentsPerHour,
    currency: z.currency as Currency,
    maxMinutes: z.maxMinutes,
    stepMinutes: z.stepMinutes,
    schedule,
    supportsSms: z.supportsSms,
    supportsDirect: z.supportsDirect,
    sms:
      z.supportsSms && z.smsNumber
        ? { number: z.smsNumber, format: z.smsFormat ?? '{plate}', minutesPerMessage: z.smsMinutesPerMessage ?? 60 }
        : null,
    isActive: z.isActive,
    isDemo: z.isDemo,
    dataStatus: z.dataStatus === 'OFFICIAL' ? 'OFFICIAL' : 'DEMO',
    district: z.district,
    districtEn: z.districtEn,
    shortName: z.shortName,
    shortNameEn: z.shortNameEn,
    status: isPaidAt({ schedule, isActive: z.isActive, municipalityId: z.municipalityId }, now, holidays, {
      ignoreSchedule: env.ignoreSchedule,
    }),
  };
}

export function toPaymentDTO(p: Payment): PaymentDTO {
  return {
    id: p.id,
    kind: p.kind as PaymentKind,
    provider: p.provider as PaymentProvider,
    status: p.status as PaymentStatus,
    amountCents: p.amountCents,
    currency: p.currency as Currency,
    minutes: p.minutes,
    createdAt: iso(p.createdAt),
    paidAt: p.paidAt ? iso(p.paidAt) : null,
    isDemo: p.provider === 'MOCK',
  };
}

/** Колко минути още може да се добавят към сесията (0, ако не може). */
export function extendableMinutes(s: SessionFull, totalMinutes: number): number {
  if (s.method === 'SMS') {
    const per = s.zone.smsMinutesPerMessage ?? 60;
    return totalMinutes + per <= s.zone.maxMinutes ? per : 0;
  }
  return maxExtendMinutes(s.zone, totalMinutes);
}

export function toSessionDTO(s: SessionFull, now = new Date()): SessionDTO {
  const status = effectiveStatus(s.status, s.endAt, s.createdAt, now);
  const totalMinutes = Math.round((s.endAt.getTime() - s.startAt.getTime()) / 60_000);
  const payments = [...s.payments].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  // Същият срок като на сървъра при удължаване, иначе бутонът се показва, а заявката връща 409.
  const hasPending = payments.some(
    (p) => p.status === 'PENDING' && now.getTime() - p.createdAt.getTime() < PENDING_TTL_MINUTES * 60_000,
  );
  const extendable = status === 'ACTIVE' ? extendableMinutes(s, totalMinutes) : 0;
  return {
    id: s.id,
    status,
    method: s.method as PaymentMethod,
    vehicle: {
      id: s.vehicle.id,
      plate: s.plate,
      plateDisplay: s.vehicle.isForeign ? s.plate : formatPlate(s.plate),
      nickname: s.vehicle.nickname,
    },
    zone: toZoneSummary(s.zone),
    startAt: iso(s.startAt),
    endAt: iso(s.endAt),
    amountCents: s.amountCents,
    currency: s.currency as Currency,
    totalMinutes,
    maxMinutes: s.zone.maxMinutes,
    stepMinutes: s.method === 'SMS' ? (s.zone.smsMinutesPerMessage ?? 60) : s.zone.stepMinutes,
    maxExtendMinutes: extendable,
    canExtend: status === 'ACTIVE' && extendable > 0 && !hasPending,
    cancelledAt: s.cancelledAt ? iso(s.cancelledAt) : null,
    verified: s.method === 'CARD',
    isDemo: s.zone.isDemo || payments.some((p) => p.provider === 'MOCK'),
    payments: payments.map(toPaymentDTO),
    createdAt: iso(s.createdAt),
  };
}

export const sessionInclude = {
  vehicle: true,
  zone: { include: { municipality: true } },
  payments: true,
} as const;
