import 'server-only';
import type { HolidayDTO, IsoDate } from '@/types/schedule';
import { prisma } from '../db';
import { toZoneDTO } from '../dto';
import { apiError } from '../http';

let holidayCache: { at: number; list: HolidayDTO[] } | null = null;

/** Празниците (кеширани за минута — рядко се променят). */
export async function getHolidays(): Promise<HolidayDTO[]> {
  if (holidayCache && Date.now() - holidayCache.at < 60_000) return holidayCache.list;
  const rows = await prisma.holiday.findMany({ orderBy: { date: 'asc' } });
  const list = rows.map((h) => ({
    date: h.date as IsoDate,
    name: h.name,
    nameEn: h.nameEn,
    municipalityId: h.municipalityId,
  }));
  holidayCache = { at: Date.now(), list };
  return list;
}

export async function listZones(opts: { municipalitySlug?: string; includeInactive?: boolean; municipalityId?: string } = {}) {
  const [rows, holidays] = await Promise.all([
    prisma.zone.findMany({
      where: {
        ...(opts.includeInactive ? {} : { isActive: true }),
        ...(opts.municipalityId ? { municipalityId: opts.municipalityId } : {}),
        ...(opts.municipalitySlug ? { municipality: { slug: opts.municipalitySlug } } : {}),
      },
      include: { municipality: true },
      orderBy: [{ municipality: { name: 'asc' } }, { name: 'asc' }],
    }),
    getHolidays(),
  ]);
  const now = new Date();
  return rows.map((z) => toZoneDTO(z, holidays, now));
}

export async function getZoneRow(id: string) {
  const zone = await prisma.zone.findUnique({ where: { id }, include: { municipality: true } });
  if (!zone) throw apiError('NOT_FOUND');
  return zone;
}

export async function getZone(id: string) {
  const [zone, holidays] = await Promise.all([getZoneRow(id), getHolidays()]);
  return toZoneDTO(zone, holidays);
}
