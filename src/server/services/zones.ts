import 'server-only';
import type { HolidayDTO, IsoDate } from '@/types/schedule';
import { holidaysForYears } from '@/lib/holidays';
import { sofiaParts } from '@/lib/time';
import { prisma } from '../db';
import { toZoneDTO } from '../dto';
import { apiError } from '../http';

let holidayCache: { at: number; list: HolidayDTO[] } | null = null;

/**
 * Празниците: изчислени алгоритмично (src/lib/holidays.ts) за предходна, текуща и следващите 2 години,
 * слети с таблица Holiday (допълнителни почивни дни, напр. решения на МС). Дедупликация по дата и община.
 * Кеширани за минута.
 */
export async function getHolidays(): Promise<HolidayDTO[]> {
  if (holidayCache && Date.now() - holidayCache.at < 60_000) return holidayCache.list;
  const year = Number(sofiaParts(new Date()).date.slice(0, 4));
  const rows = await prisma.holiday.findMany({ orderBy: { date: 'asc' } });
  const merged = new Map<string, HolidayDTO>();
  for (const x of holidaysForYears(year - 1, year + 2)) merged.set(`${x.date}|`, x);
  for (const r of rows) {
    const key = `${r.date}|${r.municipalityId ?? ''}`;
    if (merged.has(key)) continue;
    // Национален празник от БД, съвпадащ по дата с изчисления, не се повтаря.
    if (r.municipalityId === null && merged.has(`${r.date}|`)) continue;
    merged.set(key, { date: r.date as IsoDate, name: r.name, nameEn: r.nameEn, municipalityId: r.municipalityId });
  }
  const list = [...merged.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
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
