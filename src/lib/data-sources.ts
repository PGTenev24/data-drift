/**
 * Откъде са данните на всяка зона. Ключ: slug на общината + име на зоната (както е в prisma/seed-data.ts
 * и prisma/zones/<град>.ts).
 * Бургас (kind 'official'): цена, часове и SMS са от официалния източник на общината, границата е приблизителна.
 * Останалите градове: границата е от публичен източник; цените, часовете и SMS номерата са по данни на общините
 * (източникът е в заглавието на prisma/zones/<град>.ts), но в приложението са DEMO — не са сверени ред по ред.
 */

export type ZoneSourceKind =
  /** Цена, часове и SMS са сверени с официалния източник на общината (границата е приблизителна). */
  | 'official'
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
  /** OFFICIAL = сверено с официален източник; DEMO = примерни данни. */
  dataStatus: 'OFFICIAL' | 'DEMO';
  /** Описание на границата (откъде е и колко е точна). */
  boundary: { bg: string; en: string } | null;
  /** Връзки към официалните страници за цена, часове и SMS. */
  links: { label: { bg: string; en: string }; url: string }[];
  /** Кога са сверени данните (ISO дата) и към коя дата е официалният ред. */
  verifiedAt: string | null;
  officialAsOf: string | null;
  /** Бележки (максимален престой, SMS правила…). */
  notes: { bg: string; en: string }[];
}

const SOFIA_BLUE: ZoneSource = {
  kind: 'public',
  name: 'Публична ArcGIS карта „Зони за платено паркиране в София“ (слой BlueZone), публикувана от акаунта SofiaTraffik',
  nameEn: 'Public ArcGIS web map "Paid parking zones in Sofia" (layer BlueZone), published by the account SofiaTraffik',
  url: 'https://www.arcgis.com/home/item.html?id=b9250350ba9044b3b0b376d01d620db2',
  takenAt: '2026-12-01',
  dataDate: '2014',
  dataStatus: 'DEMO',
  boundary: {
    bg: 'Границата е от публичната ArcGIS карта (данни от 2014 г.). Цената, часовете и SMS номерът са примерни.',
    en: 'The boundary is from the public ArcGIS map (data from 2014). Price, hours and SMS number are examples.',
  },
  links: [],
  verifiedAt: null,
  officialAsOf: null,
  notes: [],
};

const INVENTED: ZoneSource = {
  kind: 'invented',
  name: null,
  nameEn: null,
  url: null,
  takenAt: null,
  dataDate: null,
  dataStatus: 'DEMO',
  boundary: {
    bg: 'Измислена примерна граница — не е истинска.',
    en: 'Invented example boundary — not real.',
  },
  links: [],
  verifiedAt: null,
  officialAsOf: null,
  notes: [],
};

const ADMIN: ZoneSource = {
  ...INVENTED,
  kind: 'admin',
  boundary: { bg: 'Добавена от администратор — не е сверена с официален източник.', en: 'Added by an administrator — not checked against an official source.' },
};

const BURGAS_BOUNDARY = {
  bg: 'Приблизителна граница по улиците от официалния списък на подзоната, начертана по данни от OpenStreetMap (© OpenStreetMap contributors, ODbL). Не е официалният кадастрален контур.',
  en: 'Approximate boundary drawn along the streets of the official subzone list, using OpenStreetMap data (© OpenStreetMap contributors, ODbL). It is not the official cadastral outline.',
};

const BURGAS_COMMON: Omit<ZoneSource, 'links' | 'notes'> = {
  kind: 'official',
  name: 'Община Бургас – Общинско предприятие „Транспорт“ (transportburgas.bg)',
  nameEn: 'Burgas Municipality – Municipal Enterprise "Transport" (transportburgas.bg)',
  url: 'https://www.transportburgas.bg/bg/правила-в-платени-зони-град-бургас',
  takenAt: null,
  dataDate: '2024-05-07',
  dataStatus: 'OFFICIAL',
  boundary: BURGAS_BOUNDARY,
  verifiedAt: '2026-12-01',
  officialAsOf: '2024-05-07',
};

const BURGAS_MAX_STAY = {
  bg: 'Официалният източник не определя максимален престой (всяко SMS удължава с още 1 час). Ограничението от 4 часа е на приложението, не на общината.',
  en: 'The official source sets no maximum stay (each SMS extends by another hour). The 4-hour limit is an app limit, not the municipality’s.',
};

const BURGAS_BLUE: ZoneSource = {
  ...BURGAS_COMMON,
  links: [
    { label: { bg: 'Правила в платените зони – Бургас', en: 'Paid-zone rules – Burgas' }, url: 'https://www.transportburgas.bg/bg/правила-в-платени-зони-град-бургас' },
    { label: { bg: 'Паркиране чрез SMS (самотаксуване)', en: 'Parking by SMS (self-pricing)' }, url: 'https://www.transportburgas.bg/bg/паркиране-чрез-sms-самотаксуване' },
  ],
  notes: [
    {
      bg: 'Синя зона: работни дни 09:00–19:00, 1,00 € (1,96 лв) на час с ДДС. SMS на 1356 с регистрационния номер; 1 SMS = 1 час, SMS преди изтичане удължава с още час. Извън работно време „+“ пред номера натрупва време за следващия работен ден (приложението не го поддържа). Плащане и с паркомати Presto 600 и приложения (PayPark, Urbo, Mpark). Празниците са безплатни.',
      en: 'Blue zone: working days 09:00–19:00, €1.00 (BGN 1.96) per hour incl. VAT. SMS to 1356 with the plate; 1 SMS = 1 hour, an SMS before expiry extends by another hour. Outside working hours a "+" before the plate accrues time for the next working day (not supported by the app). Also payable at Presto 600 machines and apps (PayPark, Urbo, Mpark). Public holidays are free.',
    },
    BURGAS_MAX_STAY,
    {
      bg: 'Плащането с карта в приложението е демо (mock), не е реален канал на общината.',
      en: 'Card payment in the app is a demo (mock), not a real channel of the municipality.',
    },
  ],
};

const BURGAS_GREEN: ZoneSource = {
  ...BURGAS_COMMON,
  url: 'https://www.transportburgas.bg/bg/правила-в-зелена-зона-град-бургас',
  links: [
    { label: { bg: 'Правила в зелена зона – Бургас', en: 'Green-zone rules – Burgas' }, url: 'https://www.transportburgas.bg/bg/правила-в-зелена-зона-град-бургас' },
    { label: { bg: 'Зелена зона – SMS таксуване', en: 'Green zone – SMS pricing' }, url: 'https://www.transportburgas.bg/bg/зелена-зона-смс-таксуване' },
  ],
  notes: [
    {
      bg: 'Зелена зона: лято (01.05–30.09) всеки ден 11:00–20:00; зима (01.10–30.04) работни дни 09:00–19:00; 1,00 € на час. SMS на 1357 с регистрационния номер; 1 SMS = 1 час. Празниците са безплатни.',
      en: 'Green zone: summer (1 May–30 Sep) every day 11:00–20:00; winter (1 Oct–30 Apr) working days 09:00–19:00; €1.00 per hour. SMS to 1357 with the plate; 1 SMS = 1 hour. Public holidays are free.',
    },
    BURGAS_MAX_STAY,
    {
      bg: 'Плащането с карта в приложението е демо (mock), не е реален канал на общината.',
      en: 'Card payment in the app is a demo (mock), not a real channel of the municipality.',
    },
  ],
};

const burgasZones = (): Record<string, ZoneSource> => {
  const out: Record<string, ZoneSource> = {};
  for (let i = 1; i <= 9; i++) out[`burgas::Синя зона – Подзона ${i}`] = BURGAS_BLUE;
  for (let i = 1; i <= 5; i++) out[`burgas::Зелена зона – Подзона ${i}`] = BURGAS_GREEN;
  return out;
};

const SOFIA_GREEN: ZoneSource = {
  ...SOFIA_BLUE,
  name: 'Публична ArcGIS карта „Зони за платено паркиране в София“ (слоеве GreenZone, ZPP_2017 и ZPP_2018), публикувана от акаунта SofiaTraffik',
  nameEn: 'Public ArcGIS web map "Paid parking zones in Sofia" (layers GreenZone, ZPP_2017 and ZPP_2018), published by the account SofiaTraffik',
  takenAt: '2026-12-03',
  dataDate: '2014–2018',
  boundary: {
    bg: 'Границата е от публичната ArcGIS карта (данни от 2014–2018 г.). Цената, часовете и SMS номерът са по данни на общината, но не са сверени.',
    en: 'The boundary is from the public ArcGIS map (data from 2014–2018). Price, hours and SMS number follow the municipality but are not verified.',
  },
};


/** Публичен източник, взет на 3 декември 2026 г. (всички градове без Синята зона на София). */
const taken = (name: string, nameEn: string, url: string, dataDate: string | null): ZoneSource => ({
  kind: 'public',
  name,
  nameEn,
  url,
  takenAt: '2026-12-03',
  dataDate,
  dataStatus: 'DEMO',
  boundary: null,
  links: [],
  verifiedAt: null,
  officialAsOf: null,
  notes: [],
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
  // Бургас: всичките 14 подзони (сини 1–9, зелени 1–5) са с официални цена, часове и SMS.
  ...burgasZones(),
  ...keys('stara-zagora', ['Зелена зона'], STARA_ZAGORA),
  ...keys('ruse', ['Платена зона – ул. Отец Паисий', 'Платена зона – ул. Тома Кърджиев'], RUSE),
  ...keys('shumen', ['Синя зона (част 1)', 'Синя зона (част 2)'], SHUMEN),
  ...keys('blagoevgrad', ['Синя зона'], BLAGOEVGRAD),
};

/** Източникът на зона; непозната (напр. добавена от администратор) зона → kind 'admin'. */
export function zoneSource(municipalitySlug: string, zoneName: string): ZoneSource {
  return ZONE_SOURCES[`${municipalitySlug}::${zoneName}`] ?? ADMIN;
}

/**
 * Източникът за показване на /sources. Статусът идва САМО от dataStatus в базата, не от името:
 * - OFFICIAL зона с известен източник → пълният запис (сверено, бележки, връзки);
 * - DEMO зона, чието име съвпада с официален запис → само публичната информация за границата,
 *   без „официално“, „сверено“, бележки и връзки към официалните правила;
 * - OFFICIAL зона без известен запис → общ „официален“ запис без бележки и връзки (статусът е от базата).
 */
export function sourceForZone(zone: { municipalitySlug: string; name: string; dataStatus: 'OFFICIAL' | 'DEMO' }): ZoneSource {
  const known = zoneSource(zone.municipalitySlug, zone.name);
  if (zone.dataStatus === 'OFFICIAL') {
    if (known.kind === 'official') return known;
    if (known.kind === 'public') return { ...known, dataStatus: 'OFFICIAL' };
    return { ...ADMIN, kind: 'official', boundary: null, dataStatus: 'OFFICIAL' };
  }
  if (known.kind === 'official') {
    return {
      ...ADMIN,
      boundary: known.boundary,
      dataStatus: 'DEMO',
    };
  }
  return { ...known, dataStatus: 'DEMO', verifiedAt: null, officialAsOf: null };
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
