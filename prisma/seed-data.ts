// Демо данни. Инсталацията е демо (isDemo = true, плащането с карта е mock), но 14-те зони на Бургас
// са с официални цена, часове и SMS номера (dataStatus = 'OFFICIAL'). София, Пловдив и Варна са примерни (DEMO).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Position } from '../src/types/geo';
import type { ZoneSchedule } from '../src/types/schedule';

export const DEMO_PASSWORD = 'demo1234';

/** Бургас е основният град и е първи в списъка. Центърът/мащабът е като HOME_CITY в src/lib/constants.ts. */
export const MUNICIPALITIES = [
  { slug: 'burgas', name: 'Бургас', nameEn: 'Burgas', centerLat: 42.4965, centerLng: 27.4765, zoom: 15 },
  { slug: 'sofia', name: 'София', nameEn: 'Sofia', centerLat: 42.6966, centerLng: 23.3215, zoom: 15 },
  { slug: 'plovdiv', name: 'Пловдив', nameEn: 'Plovdiv', centerLat: 42.144, centerLng: 24.749, zoom: 15 },
  { slug: 'varna', name: 'Варна', nameEn: 'Varna', centerLat: 43.205, centerLng: 27.91, zoom: 15 },
] as const;

const range = (from: string, to: string) => [{ from, to }] as ZoneSchedule['weekly']['mon'];

/** Сини зони: пон–пет 08:30–19:30, събота 10:00–18:00, неделя безплатно. */
const BLUE: ZoneSchedule = {
  timeZone: 'Europe/Sofia',
  weekly: {
    mon: range('08:30', '19:30'), tue: range('08:30', '19:30'), wed: range('08:30', '19:30'),
    thu: range('08:30', '19:30'), fri: range('08:30', '19:30'), sat: range('10:00', '18:00'), sun: [],
  },
  freeOnPublicHolidays: true,
  extraFreeDates: [],
};

/** Зелени и жълти зони: пон–пет 08:30–18:30, събота и неделя безплатно. */
const GREEN: ZoneSchedule = {
  timeZone: 'Europe/Sofia',
  weekly: {
    mon: range('08:30', '18:30'), tue: range('08:30', '18:30'), wed: range('08:30', '18:30'),
    thu: range('08:30', '18:30'), fri: range('08:30', '18:30'), sat: [], sun: [],
  },
  freeOnPublicHolidays: true,
  extraFreeDates: [],
};

/** Бургас — официално работно време (ОП „Транспорт“, ред „към 07.05.2024“). Само работни дни; празниците са безплатни. */
const BLUE_BURGAS: ZoneSchedule = {
  timeZone: 'Europe/Sofia',
  weekly: {
    mon: range('09:00', '19:00'), tue: range('09:00', '19:00'), wed: range('09:00', '19:00'),
    thu: range('09:00', '19:00'), fri: range('09:00', '19:00'), sat: [], sun: [],
  },
  freeOnPublicHolidays: true,
  extraFreeDates: [],
};

/** Зелена зона: зима (01.10–30.04) пон–пет 09:00–19:00 (основният график); лято (01.05–30.09) всеки ден 11:00–20:00. */
const GREEN_BURGAS: ZoneSchedule = {
  ...BLUE_BURGAS,
  seasons: [
    {
      from: '05-01',
      to: '09-30',
      weekly: {
        mon: range('11:00', '20:00'), tue: range('11:00', '20:00'), wed: range('11:00', '20:00'),
        thu: range('11:00', '20:00'), fri: range('11:00', '20:00'), sat: range('11:00', '20:00'), sun: range('11:00', '20:00'),
      },
    },
  ],
};

export interface SeedZone {
  municipality: (typeof MUNICIPALITIES)[number]['slug'];
  name: string;
  nameEn: string;
  color: 'blue' | 'green' | 'yellow';
  priceCentsPerHour: number;
  stepMinutes: number;
  maxMinutes: number;
  sms: string | null;
  direct: boolean;
  schedule: ZoneSchedule;
  ring: Position[];
  /** 'OFFICIAL' = сверено с официален източник; иначе примерни данни. */
  dataStatus: 'OFFICIAL' | 'DEMO';
  district?: string;
  districtEn?: string;
  shortName?: string;
  shortNameEn?: string;
}

const close = (pts: Position[]): Position[] => [...pts, pts[0]];

const DEMO_ZONES: Omit<SeedZone, 'dataStatus'>[] = [
  // Истинските подзони 1–5 на Синята зона в София. Контурите са от публичната ArcGIS карта
  // на Sofia Traffic (акаунт SofiaTraffik) „Зони за платено паркиране в София“ (слой BlueZone, данни от 2014 г.):
  // https://www.arcgis.com/home/item.html?id=b9250350ba9044b3b0b376d01d620db2
  // Цената, часовете и SMS номерът са примерни, както при останалите демо зони.
  {
    municipality: 'sofia', name: 'Синя зона – Подзона 1', nameEn: 'Blue zone – Subzone 1', color: 'blue',
    priceCentsPerHour: 200, stepMinutes: 30, maxMinutes: 120, sms: '1901', direct: true, schedule: BLUE,
    ring: [[23.315692, 42.698866], [23.321774, 42.697804], [23.323903, 42.697553], [23.324244, 42.697203], [23.325852, 42.696496], [23.323669, 42.694436], [23.323445, 42.694568], [23.319205, 42.695097], [23.315261, 42.694753], [23.315225, 42.697289], [23.315692, 42.698866]],
  },
  {
    municipality: 'sofia', name: 'Синя зона – Подзона 2', nameEn: 'Blue zone – Subzone 2', color: 'blue',
    priceCentsPerHour: 200, stepMinutes: 30, maxMinutes: 120, sms: '1901', direct: true, schedule: BLUE,
    ring: [[23.319205, 42.695097], [23.320813, 42.694918], [23.318028, 42.686255], [23.313986, 42.689491], [23.315261, 42.694753], [23.319205, 42.695097]],
  },
  {
    municipality: 'sofia', name: 'Синя зона – Подзона 3', nameEn: 'Blue zone – Subzone 3', color: 'blue',
    priceCentsPerHour: 200, stepMinutes: 30, maxMinutes: 120, sms: '1901', direct: true, schedule: BLUE,
    ring: [[23.322106, 42.694753], [23.322852, 42.693677], [23.324693, 42.691643], [23.328925, 42.688137], [23.328278, 42.687609], [23.321163, 42.685839], [23.318028, 42.686255], [23.320813, 42.694918], [23.322106, 42.694753]],
  },
  {
    municipality: 'sofia', name: 'Синя зона – Подзона 4', nameEn: 'Blue zone – Subzone 4', color: 'blue',
    priceCentsPerHour: 200, stepMinutes: 30, maxMinutes: 120, sms: '1901', direct: true, schedule: BLUE,
    ring: [[23.325879, 42.69649], [23.334332, 42.693175], [23.334009, 42.692304], [23.328925, 42.688137], [23.324693, 42.691643], [23.322852, 42.693677], [23.322106, 42.694753], [23.323445, 42.694568], [23.323669, 42.694436], [23.325879, 42.69649]],
  },
  {
    municipality: 'sofia', name: 'Синя зона – Подзона 5', nameEn: 'Blue zone – Subzone 5', color: 'blue',
    priceCentsPerHour: 200, stepMinutes: 30, maxMinutes: 120, sms: '1901', direct: true, schedule: BLUE,
    ring: [[23.334701, 42.698675], [23.335231, 42.696925], [23.335509, 42.696866], [23.335635, 42.696668], [23.335518, 42.69649], [23.335231, 42.696424], [23.334332, 42.693175], [23.325852, 42.696496], [23.324244, 42.697203], [23.323903, 42.697553], [23.334701, 42.698675]],
  },
  {
    municipality: 'sofia', name: 'Зелена зона – Оборище', nameEn: 'Green zone – Oborishte', color: 'green',
    priceCentsPerHour: 100, stepMinutes: 30, maxMinutes: 240, sms: '1902', direct: true, schedule: GREEN,
    ring: close([[23.333, 42.701], [23.347, 42.7], [23.354, 42.6935], [23.347, 42.687], [23.335, 42.688], [23.339, 42.695]]),
  },
  {
    municipality: 'sofia', name: 'Зелена зона – Лозенец', nameEn: 'Green zone – Lozenets', color: 'green',
    priceCentsPerHour: 100, stepMinutes: 30, maxMinutes: 240, sms: '1902', direct: true, schedule: GREEN,
    ring: close([[23.32, 42.6855], [23.335, 42.688], [23.3385, 42.68], [23.326, 42.6755], [23.315, 42.679]]),
  },
  {
    municipality: 'plovdiv', name: 'Синя зона', nameEn: 'Blue zone', color: 'blue', priceCentsPerHour: 120,
    stepMinutes: 30, maxMinutes: 120, sms: '1903', direct: true, schedule: BLUE,
    ring: close([[24.742, 42.15], [24.754, 42.1495], [24.758, 42.144], [24.754, 42.139], [24.744, 42.1385], [24.74, 42.144]]),
  },
  {
    municipality: 'plovdiv', name: 'Зелена зона', nameEn: 'Green zone', color: 'green', priceCentsPerHour: 100,
    stepMinutes: 30, maxMinutes: 240, sms: null, direct: true, schedule: GREEN,
    ring: close([[24.754, 42.1495], [24.765, 42.15], [24.769, 42.144], [24.764, 42.139], [24.754, 42.139], [24.758, 42.144]]),
  },
  {
    municipality: 'varna', name: 'Синя зона', nameEn: 'Blue zone', color: 'blue', priceCentsPerHour: 120,
    stepMinutes: 30, maxMinutes: 120, sms: '1905', direct: true, schedule: BLUE,
    ring: close([[27.904, 43.2085], [27.917, 43.209], [27.921, 43.204], [27.915, 43.1995], [27.904, 43.2], [27.901, 43.2045]]),
  },
  {
    municipality: 'varna', name: 'Зелена зона', nameEn: 'Green zone', color: 'green', priceCentsPerHour: 100,
    stepMinutes: 60, maxMinutes: 240, sms: '1906', direct: false, schedule: GREEN,
    ring: close([[27.892, 43.208], [27.904, 43.2085], [27.901, 43.2045], [27.904, 43.2], [27.893, 43.1995], [27.889, 43.204]]),
  },
];

/** Формата на prisma/data/burgas-zones.json (генерира се от scripts/burgas-zones). */
interface BurgasZonesFile {
  demoPoint: [number, number];
  zones: {
    key: string;
    color: 'blue' | 'green';
    name: string;
    nameEn: string;
    shortName: string;
    shortNameEn: string;
    district: string;
    districtEn: string;
    ring: Position[];
  }[];
}

/** Файлът се чете при изпълнение (не с import), за да не пречи на typecheck, докато не е генериран. */
function loadBurgasFile(): BurgasZonesFile | null {
  const file = path.join(process.cwd(), 'prisma', 'data', 'burgas-zones.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as BurgasZonesFile) : null;
}

const burgasFile = loadBurgasFile();

/** Точката за „Демо локация“ в Бургас (вътре в точно една синя зона), [lng, lat]. */
export const BURGAS_DEMO_POINT: Position | null = burgasFile?.demoPoint ?? null;

/** 14-те платени зони на Бургас: официални цена (1,00 €/ч), часове и SMS (1356 синя, 1357 зелена). */
export const BURGAS_ZONES: SeedZone[] = (burgasFile?.zones ?? []).map((z) => ({
  municipality: 'burgas',
  name: z.name,
  nameEn: z.nameEn,
  color: z.color,
  priceCentsPerHour: 100,
  // 1 SMS = 1 час. Официален максимум няма — 4 ч е ограничение на приложението (виж /sources).
  stepMinutes: 60,
  maxMinutes: 240,
  sms: z.color === 'blue' ? '1356' : '1357',
  direct: true,
  schedule: z.color === 'blue' ? BLUE_BURGAS : GREEN_BURGAS,
  ring: z.ring,
  dataStatus: 'OFFICIAL',
  district: z.district,
  districtEn: z.districtEn,
  shortName: z.shortName,
  shortNameEn: z.shortNameEn,
}));

export const ZONES: SeedZone[] = [
  ...BURGAS_ZONES,
  ...DEMO_ZONES.map((z): SeedZone => ({ ...z, dataStatus: 'DEMO' })),
];

/** Официални празници по Кодекса на труда (вкл. отместените, когато се падат в почивен ден). */
export const HOLIDAYS: { date: string; name: string; nameEn: string }[] = [
  { date: '2026-12-24', name: 'Бъдни вечер', nameEn: 'Christmas Eve' },
  { date: '2026-12-25', name: 'Рождество Христово', nameEn: 'Christmas Day' },
  { date: '2026-12-26', name: 'Рождество Христово', nameEn: 'Christmas (2nd day)' },
  { date: '2026-12-28', name: 'Почивен ден (Коледа)', nameEn: 'Christmas (day off)' },
  { date: '2027-01-01', name: 'Нова година', nameEn: "New Year's Day" },
  { date: '2027-03-03', name: 'Ден на Освобождението', nameEn: 'Liberation Day' },
  { date: '2027-04-30', name: 'Велики петък', nameEn: 'Good Friday' },
  { date: '2027-05-01', name: 'Велика събота / Ден на труда', nameEn: 'Holy Saturday / Labour Day' },
  { date: '2027-05-02', name: 'Великден', nameEn: 'Easter Sunday' },
  { date: '2027-05-03', name: 'Великден', nameEn: 'Easter Monday' },
  { date: '2027-05-04', name: 'Почивен ден (Ден на труда)', nameEn: 'Labour Day (day off)' },
  { date: '2027-05-06', name: 'Гергьовден', nameEn: "St George's Day" },
  { date: '2027-05-24', name: 'Ден на писмеността', nameEn: 'Day of Bulgarian Culture' },
  { date: '2027-09-06', name: 'Ден на Съединението', nameEn: 'Unification Day' },
  { date: '2027-09-22', name: 'Ден на Независимостта', nameEn: 'Independence Day' },
  { date: '2027-12-24', name: 'Бъдни вечер', nameEn: 'Christmas Eve' },
  { date: '2027-12-25', name: 'Рождество Христово', nameEn: 'Christmas Day' },
  { date: '2027-12-26', name: 'Рождество Христово', nameEn: 'Christmas (2nd day)' },
  { date: '2027-12-27', name: 'Почивен ден (Коледа)', nameEn: 'Christmas (day off)' },
  { date: '2027-12-28', name: 'Почивен ден (Коледа)', nameEn: 'Christmas (day off)' },
];

/** Номера на други (измислени) шофьори — за таблото и контрольора. */
export const OTHER_PLATES = ['CA7777BB', 'CO2468KX', 'CB5512PT', 'C9031MH', 'CA4410EK', 'CB8080AX', 'PB1122CM', 'CT3456BA'];
