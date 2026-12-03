import { distanceMeters, distanceToEdgeMeters, pointInGeometry } from '@/lib/geo';
import type { Locale, ZoneDTO } from '@/types/domain';
import type { LatLng } from '@/types/geo';

/** Полетата, които този модул чете от зоната (подмножество на ZoneDTO — лесно за тестване). */
export type LabelZone = Pick<ZoneDTO, 'name' | 'nameEn'> &
  Partial<Pick<ZoneDTO, 'shortName' | 'shortNameEn' | 'district' | 'districtEn' | 'dataStatus'>>;

/** Пълното име на зоната на езика на интерфейса. */
export const zoneFullName = (z: LabelZone, locale: Locale) => (locale === 'en' && z.nameEn ? z.nameEn : z.name);

/** Кратък текстов етикет за картата и списъците („Синя 3“); без кратко име → пълното. */
export function zoneShortLabel(z: LabelZone, locale: Locale): string {
  const short = locale === 'en' ? z.shortNameEn || z.shortName : z.shortName;
  return short || zoneFullName(z, locale);
}

/** Кварталът на езика на интерфейса; null → „Други“ се решава от извикващия. */
export function zoneDistrict(z: LabelZone, locale: Locale): string | null {
  return (locale === 'en' ? z.districtEn || z.district : z.district) ?? null;
}

/** Дали са сверени с официален източник (null/undefined → не се твърди нищо). */
export const isOfficial = (z: Pick<ZoneDTO, 'dataStatus'>) => z.dataStatus === 'OFFICIAL';
export const isDemoData = (z: Pick<ZoneDTO, 'dataStatus'>) => z.dataStatus === 'DEMO';

const CYR_TO_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sht', ъ: 'a', ь: 'y', ю: 'yu', я: 'ya',
};

/** Търсене: малки букви, без диакритики, кирилицата → латиница (за да намира „zelena“ и „Зелена“). */
export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[а-я]/g, (c) => CYR_TO_LAT[c] ?? c)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Всички думи от заявката трябва да се срещат в текста на зоната. */
export function matchesQuery(haystack: string[], query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const text = normalizeSearch(haystack.filter(Boolean).join(' '));
  return q.split(' ').every((w) => text.includes(w));
}

export interface NearestZone<T> {
  zone: T;
  meters: number;
}

/** Най-близката активна зона по разстояние до ръба на многоъгълника (0, ако точката е вътре). */
export function nearestZone<T extends { polygon: ZoneDTO['polygon']; isActive?: boolean }>(
  zones: readonly T[],
  p: LatLng,
): NearestZone<T> | null {
  let best: NearestZone<T> | null = null;
  for (const z of zones) {
    if (z.isActive === false) continue;
    const meters = pointInGeometry(p, z.polygon) ? 0 : distanceToEdgeMeters(p, z.polygon);
    if (!best || meters < best.meters) best = { zone: z, meters };
  }
  return best;
}

/** Колко далеч от центъра на града (или от най-близката зона) още говорим за „същия град“. */
export const SAME_CITY_RADIUS_METERS = 15_000;

export const isNearCity = (p: LatLng, center: LatLng, nearest: NearestZone<unknown> | null) =>
  distanceMeters(p, center) <= SAME_CITY_RADIUS_METERS || (nearest !== null && nearest.meters <= SAME_CITY_RADIUS_METERS);

/** „85 м“ / „1,3 км“ (закръглено до 10 м под километър). */
export function formatDistance(meters: number, locale: Locale): string {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} ${locale === 'en' ? 'm' : 'м'}`;
  const km = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'bg-BG', { maximumFractionDigits: 1 }).format(meters / 1000);
  return `${km} ${locale === 'en' ? 'km' : 'км'}`;
}
