/**
 * Откъде са данните на всяка зона. Ключ: slug на общината + име на зоната (както е в prisma/seed-data.ts).
 * Бургас (kind 'official'): цена, часове и SMS са от официалния източник на общината, границата е приблизителна.
 * Всички останали: само границите (ако изобщо) са от външен източник; цени, часове и SMS номера са демо стойности.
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
  ...burgasZones(),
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
