/**
 * Откъде е границата на всяка зона. Ключ: slug на общината + име на зоната (както е в prisma/seed-data.ts).
 * Само границите са от външен източник; цени, часове и SMS номера са демо стойности.
 */

export type ZoneSourceKind =
  /** Границата е взета от публичен източник. */
  | 'public'
  /** Измислена примерна граница от демото. */
  | 'invented'
  /** Добавена от администратор — не е сверена с официален източник. */
  | 'admin';

export interface ZoneSource {
  kind: ZoneSourceKind;
  /** Име на източника (обикновен текст, без лога). */
  name: string | null;
  nameEn: string | null;
  url: string | null;
  /** Кога са взети данните (ISO дата) — само за kind = 'public'. */
  takenAt: string | null;
  /** Година/дата на самите данни според публикувалия ги. */
  dataDate: string | null;
}

const SOFIA_BLUE: ZoneSource = {
  kind: 'public',
  name: 'Публична ArcGIS карта „Зони за платено паркиране в София“ (слой BlueZone), публикувана от акаунта SofiaTraffik',
  nameEn: 'Public ArcGIS web map "Paid parking zones in Sofia" (layer BlueZone), published by the account SofiaTraffik',
  url: 'https://www.arcgis.com/home/item.html?id=b9250350ba9044b3b0b376d01d620db2',
  takenAt: '2026-12-01',
  dataDate: '2014',
};

const INVENTED: ZoneSource = {
  kind: 'invented',
  name: null,
  nameEn: null,
  url: null,
  takenAt: null,
  dataDate: null,
};

const ADMIN: ZoneSource = { ...INVENTED, kind: 'admin' };

export const ZONE_SOURCES: Record<string, ZoneSource> = {
  'sofia::Синя зона – Подзона 1': SOFIA_BLUE,
  'sofia::Синя зона – Подзона 2': SOFIA_BLUE,
  'sofia::Синя зона – Подзона 3': SOFIA_BLUE,
  'sofia::Синя зона – Подзона 4': SOFIA_BLUE,
  'sofia::Синя зона – Подзона 5': SOFIA_BLUE,
  'sofia::Зелена зона – Оборище': INVENTED,
  'sofia::Зелена зона – Лозенец': INVENTED,
  'plovdiv::Синя зона': INVENTED,
  'plovdiv::Зелена зона': INVENTED,
  'varna::Синя зона': INVENTED,
  'varna::Зелена зона': INVENTED,
  'burgas::Синя зона': INVENTED,
  'burgas::Жълта зона': INVENTED,
};

/** Източникът на зона; непозната (напр. добавена от администратор) зона → kind 'admin'. */
export function zoneSource(municipalitySlug: string, zoneName: string): ZoneSource {
  return ZONE_SOURCES[`${municipalitySlug}::${zoneName}`] ?? ADMIN;
}

/** Основата на картата — показва се на /sources. */
export const BASEMAP_SOURCES = [
  {
    name: 'Esri World Street Map',
    url: 'https://www.arcgis.com/home/item.html?id=3b93337983e9436f8db950e38a8629af',
    terms: 'https://www.esri.com/en-us/legal/terms/full-master-agreement',
    attribution: 'https://developers.arcgis.com/documentation/esri-and-data-attribution/',
  },
  {
    name: 'OpenStreetMap contributors (ODbL)',
    url: 'https://www.openstreetmap.org/copyright',
    terms: 'https://opendatacommons.org/licenses/odbl/',
    attribution: 'https://www.openstreetmap.org/copyright',
  },
] as const;
