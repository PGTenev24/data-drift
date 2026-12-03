// Елементите на списъка със зони — общи за страницата /zones (сървър) и за запасния вариант
// на началния екран без карта (клиент). Без React — само данни.

import { hoursToday, zoneStatusText } from '@/components/zone/format';
import type { MunicipalityItem, ZoneListItem } from '@/components/zone/ZonesBrowser';
import type { TFunction } from '@/i18n';
import { HOME_CITY } from '@/lib/constants';
import { formatMoney } from '@/lib/money';
import type { Locale, ZoneDTO } from '@/types/domain';

/** Зона → ред в списъка (без многоъгълника). */
export function toZoneListItem(z: ZoneDTO, t: TFunction, locale: Locale, now: Date): ZoneListItem {
  return {
    id: z.id,
    municipalityId: z.municipalityId,
    name: z.name,
    nameEn: z.nameEn,
    shortName: z.shortName ?? null,
    shortNameEn: z.shortNameEn ?? null,
    district: z.district ?? null,
    districtEn: z.districtEn ?? null,
    color: z.color,
    dataStatus: z.dataStatus,
    price: t('zone.pricePerHour', { price: formatMoney(z.priceCentsPerHour, locale) }),
    statusText: zoneStatusText(z.status, t, locale, now),
    paidNow: z.status.paidNow,
    hoursToday: hoursToday(z.schedule, t, now),
  };
}

/** Общините, които имат зони — Бургас (основният град) първи, после по азбучен ред. */
export function municipalitiesFromZones(zones: ZoneDTO[]): MunicipalityItem[] {
  const seen = new Map<string, MunicipalityItem & { slug: string }>();
  for (const z of zones) {
    if (!seen.has(z.municipalityId)) {
      seen.set(z.municipalityId, {
        id: z.municipalityId,
        slug: z.municipalitySlug,
        name: z.municipalityName,
        nameEn: z.municipalityNameEn,
        isDemo: z.isDemo,
      });
    }
  }
  return [...seen.values()]
    .sort((a, b) => Number(b.slug === HOME_CITY.slug) - Number(a.slug === HOME_CITY.slug) || a.name.localeCompare(b.name, 'bg'))
    .map((m) => ({ id: m.id, name: m.name, nameEn: m.nameEn, isDemo: m.isDemo }));
}
