/**
 * Откъде е границата на всяка зона. Ключ: slug на общината + име на зоната (както е в prisma/zones/<град>.ts).
 * Цените, часовете и SMS номерата също са от общините — източникът им е в заглавието на prisma/zones/<град>.ts.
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

const SOFIA_GREEN: ZoneSource = {
  ...SOFIA_BLUE,
  name: 'Публична ArcGIS карта „Зони за платено паркиране в София“ (слоеве GreenZone, ZPP_2017 и ZPP_2018), публикувана от акаунта SofiaTraffik',
  nameEn: 'Public ArcGIS web map "Paid parking zones in Sofia" (layers GreenZone, ZPP_2017 and ZPP_2018), published by the account SofiaTraffik',
  takenAt: '2026-12-03',
  dataDate: '2014–2018',
};

/** Зона, добавена от администратор — няма сверен източник. */
const ADMIN: ZoneSource = { kind: 'admin', name: null, nameEn: null, url: null, takenAt: null, dataDate: null };

/** Публичен източник, взет на 3 декември 2026 г. (всички градове без Синята зона на София). */
const taken = (name: string, nameEn: string, url: string, dataDate: string | null): ZoneSource => ({
  kind: 'public', name, nameEn, url, takenAt: '2026-12-03', dataDate,
});

const OSM_NOTE = 'улиците по OpenStreetMap (ODbL)';
const OSM_NOTE_EN = 'streets from OpenStreetMap (ODbL)';

const PLOVDIV = taken(
  `Официалната карта „Синя зона - Пловдив“ (Google My Maps, по една линия за всяка платена улица) — очертание около улиците`,
  'Official map "Blue zone - Plovdiv" (Google My Maps, one line per paid street) — outline around those streets',
  'https://www.google.com/maps/d/viewer?mid=16e4B9UhqSnH0MsJB3I5CJeWcPhY', null,
);
const VARNA = taken(
  'Картата на ОП „Общински паркинги и синя зона“ (Google My Maps)',
  'Map of the municipal enterprise "Municipal car parks and blue zone" (Google My Maps)',
  'https://www.google.com/maps/d/viewer?mid=15B2h73OOUJlnBFYwkCF53fGCKmtPQP0', null,
);
const BURGAS_BLUE = taken(
  `Описание на подзоните от ОП „Транспорт“ (към 07.05.2024 г.); ${OSM_NOTE}`,
  `Subzone descriptions by the municipal enterprise "Transport" (as of 07.05.2024); ${OSM_NOTE_EN}`,
  'https://www.transportburgas.bg/en/burgas-blue-zone-territory', '2024',
);
const BURGAS_GREEN = { ...BURGAS_BLUE, url: 'https://www.transportburgas.bg/bg/обхват-на-зелена-зона-в-град-бургас' };
const STARA_ZAGORA = taken(
  `Заповед № 10-00-1416/02.07.2014 на кмета (границите на „Зелена зона“); ${OSM_NOTE}`,
  `Mayor's order No 10-00-1416/02.07.2014 (borders of the "Green zone"); ${OSM_NOTE_EN}`,
  'https://www.starazagora.bg/uploads/posts/Zap_10-00-1416_2014.pdf', '2014',
);
const RUSE = taken(
  `Новина на Община Русе с платените отсечки (19.08.2025 г.; пълен списък не е публикуван); ${OSM_NOTE}`,
  `Ruse Municipality news item listing the paid street sections (19.08.2025; no full list is published); ${OSM_NOTE_EN}`,
  'https://obshtinaruse.bg/novi-parkomati-i-vazmozhnosti-za-plashtane-v-zonite-za-parkirane-v-ruse', '2025',
);
const SHUMEN = taken(
  `Решение на Общинския съвет от 26.06.2025 г., цитирано от shum.bg (официален текст не беше намерен); ${OSM_NOTE}`,
  `Municipal council decision of 26.06.2025 as quoted by shum.bg (no official text was found); ${OSM_NOTE_EN}`,
  'https://www.shum.bg/article/260883/', '2025',
);
const BLAGOEVGRAD = taken(
  '„Паркинги и Гаражи – Благоевград“ ЕООД — карта на платените улици (Google My Maps) — очертание около улиците',
  '"Parkings and Garages – Blagoevgrad" Ltd — map of paid streets (Google My Maps) — outline around those streets',
  'https://pgblg.com/zona-za-plateno-parkirane/', null,
);

/** Ключове „община::име“ за списък от имена на зони с общ източник. */
const keys = (slug: string, names: string[], source: ZoneSource) =>
  Object.fromEntries(names.map((n) => [`${slug}::${n}`, source]));

/** „Синя/Зелена зона – Подзона 1…N“ от from до to. */
const subzones = (color: 'Синя' | 'Зелена', from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${color} зона – Подзона ${from + i}`);

/**
 * Колко отделни контура има всяка подзона на Зелената зона в София (6–35) в източника.
 * Подзона с няколко контура се записва като „Подзона N (част K)“ — виж prisma/zones/sofia.ts.
 */
const SOFIA_GREEN_PARTS: Record<number, number> = {
  6: 1, 7: 1, 8: 1, 9: 2, 10: 1, 11: 3, 12: 2, 13: 2, 14: 1, 15: 1, 16: 1, 17: 2, 18: 1, 19: 1, 20: 2,
  21: 1, 22: 1, 23: 1, 24: 2, 25: 1, 26: 4, 27: 1, 28: 1, 29: 1, 30: 1, 31: 1, 32: 1, 33: 1, 34: 1, 35: 1,
};

/** Ключовете на всички подзони на София (сини 1–5 и зелени 6–35, с частите им) → източникът им. */
function sofiaSubzoneSources(): Record<string, ZoneSource> {
  const out: Record<string, ZoneSource> = {};
  for (let n = 1; n <= 5; n++) out[`sofia::Синя зона – Подзона ${n}`] = SOFIA_BLUE;
  for (const [n, parts] of Object.entries(SOFIA_GREEN_PARTS)) {
    if (parts === 1) out[`sofia::Зелена зона – Подзона ${n}`] = SOFIA_GREEN;
    for (let k = 1; parts > 1 && k <= parts; k++) out[`sofia::Зелена зона – Подзона ${n} (част ${k})`] = SOFIA_GREEN;
  }
  return out;
}

/** Източникът на всяка демо зона. Имената са същите като в prisma/zones/<град>.ts (проверява го тест). */
export const ZONE_SOURCES: Record<string, ZoneSource> = {
  ...sofiaSubzoneSources(),
  ...keys('plovdiv', ['Синя зона – Център', 'Синя зона – Кършияка'], PLOVDIV),
  ...keys('varna', [...subzones('Синя', 1, 10), ...subzones('Зелена', 1, 7)], VARNA),
  ...keys('burgas', ['Синя зона – Подзона 1', ...subzones('Синя', 3, 9)], BURGAS_BLUE),
  ...keys('burgas', subzones('Зелена', 2, 4), BURGAS_GREEN),
  ...keys('stara-zagora', ['Зелена зона'], STARA_ZAGORA),
  ...keys('ruse', ['Платена зона – ул. Отец Паисий', 'Платена зона – ул. Тома Кърджиев'], RUSE),
  ...keys('shumen', ['Синя зона (част 1)', 'Синя зона (част 2)'], SHUMEN),
  ...keys('blagoevgrad', ['Синя зона'], BLAGOEVGRAD),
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
