// Демо данни. Инсталацията е демо (isDemo = true, плащането с карта е mock).
// Бургас: 14-те платени подзони (ивици около улиците, dataStatus OFFICIAL/DEMO по зона) — от
// prisma/data/burgas-zones.json (генерира се от scripts/burgas-zones). Другите градове са в prisma/zones/<град>.ts
// (границите и тарифите са по данни на общините, но в приложението са DEMO — не са сверени ред по ред).
// Ако JSON файлът липсва, Бургас пада към prisma/zones/burgas.ts (11 зони, DEMO).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Position, ZoneGeometry } from '../src/types/geo';
import type { ZoneSchedule } from '../src/types/schedule';
import { BLAGOEVGRAD_ZONES } from './zones/blagoevgrad';
import { BURGAS_ZONES as BURGAS_FALLBACK_ZONES } from './zones/burgas';
import { MUNICIPALITIES as CITY_MUNICIPALITIES, type SeedZone as CitySeedZone } from './zones/common';
import { PLOVDIV_ZONES } from './zones/plovdiv';
import { RUSE_ZONES } from './zones/ruse';
import { SHUMEN_ZONES } from './zones/shumen';
import { SOFIA_ZONES } from './zones/sofia';
import { STARA_ZAGORA_ZONES } from './zones/stara-zagora';
import { VARNA_ZONES } from './zones/varna';

export const DEMO_PASSWORD = 'demo1234';

/**
 * Бургас е основният град и е първи в списъка; центърът/мащабът му е като HOME_CITY в src/lib/constants.ts.
 * Останалите общини са от prisma/zones/common.ts.
 */
export const MUNICIPALITIES = [
  { slug: 'burgas', name: 'Бургас', nameEn: 'Burgas', centerLat: 42.4965, centerLng: 27.4765, zoom: 15 },
  ...CITY_MUNICIPALITIES.filter((m) => m.slug !== 'burgas'),
] as const;

const range = (from: string, to: string) => [{ from, to }] as ZoneSchedule['weekly']['mon'];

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

export interface SeedZone extends CitySeedZone {
  /** 'OFFICIAL' = сверено с официален източник; иначе примерни данни. */
  dataStatus: 'OFFICIAL' | 'DEMO';
  district?: string;
  districtEn?: string;
  shortName?: string;
  shortNameEn?: string;
  /** Пълната геометрия (напр. ленти около улиците като MultiPolygon). Без нея се ползва ring. */
  geometry?: ZoneGeometry;
}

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
    /** Ивици около улиците (Polygon/MultiPolygon); по-старите файлове нямат това поле. */
    geometry?: ZoneGeometry;
    /** OFFICIAL само ако и правилата, и улиците са сверени с официален източник (виж scripts/burgas-zones). */
    dataStatus?: 'OFFICIAL' | 'DEMO';
    rules?: { priceCentsPerHour?: number; sms?: { number?: string } };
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
const BURGAS_OFFICIAL_ZONES: SeedZone[] = (burgasFile?.zones ?? []).map((z) => ({
  municipality: 'burgas',
  name: z.name,
  nameEn: z.nameEn,
  color: z.color,
  priceCentsPerHour: z.rules?.priceCentsPerHour ?? 100,
  // 1 SMS = 1 час. Официален максимум няма — 4 ч е ограничение на приложението (виж /sources).
  stepMinutes: 60,
  maxMinutes: 240,
  sms: z.rules?.sms?.number ?? (z.color === 'blue' ? '1356' : '1357'),
  direct: true,
  schedule: z.color === 'blue' ? BLUE_BURGAS : GREEN_BURGAS,
  ring: z.ring,
  geometry: z.geometry,
  // Статусът е от генератора: без него (стар файл) — DEMO, никога „официално“ по подразбиране.
  dataStatus: z.dataStatus ?? 'DEMO',
  district: z.district,
  districtEn: z.districtEn,
  shortName: z.shortName,
  shortNameEn: z.shortNameEn,
}));

/** Зоните на Бургас: официалните от JSON, а без него — резервните от prisma/zones/burgas.ts като DEMO. */
export const BURGAS_ZONES: SeedZone[] =
  BURGAS_OFFICIAL_ZONES.length > 0
    ? BURGAS_OFFICIAL_ZONES
    : BURGAS_FALLBACK_ZONES.map((z): SeedZone => ({ ...z, dataStatus: 'DEMO' }));

const demo = (zones: CitySeedZone[]) => zones.map((z): SeedZone => ({ ...z, dataStatus: 'DEMO' }));

/** Формата на prisma/data/sofia-zones.json (генерира се от .docs-build/sofia-strips.mjs). */
interface SofiaZonesFile {
  zones: { name: string; geometry: ZoneGeometry }[];
}

/**
 * Ивиците около улиците за подзоните на София (както в Бургас), по име на зона. Без файла остават
 * запълнените контури от prisma/zones/sofia.ts.
 */
function loadSofiaGeometry(): Map<string, ZoneGeometry> {
  const file = path.join(process.cwd(), 'prisma', 'data', 'sofia-zones.json');
  if (!existsSync(file)) return new Map();
  const data = JSON.parse(readFileSync(file, 'utf8')) as SofiaZonesFile;
  return new Map(data.zones.map((z) => [z.name, z.geometry]));
}

const sofiaGeometry = loadSofiaGeometry();

/** Зоните на София: контурът (ring) е от отворените данни, а геометрията — ивици около улиците вътре в него. */
const SOFIA_SEED_ZONES: SeedZone[] = demo(SOFIA_ZONES).map((z) => ({ ...z, geometry: sofiaGeometry.get(z.name) }));

/** Всички зони: първо Бургас (там са и демо паркиранията), после другите градове. */
export const ZONES: SeedZone[] = [
  ...BURGAS_ZONES,
  ...SOFIA_SEED_ZONES,
  ...demo(PLOVDIV_ZONES),
  ...demo(VARNA_ZONES),
  ...demo(STARA_ZAGORA_ZONES),
  ...demo(RUSE_ZONES),
  ...demo(SHUMEN_ZONES),
  ...demo(BLAGOEVGRAD_ZONES),
];

// Официалните празници не са тук: изчисляват се в src/lib/holidays.ts (вкл. православния Великден и
// отместените почивни дни). Таблицата Holiday в базата е само за допълнителни почивни дни.

/** Номера на други (измислени) шофьори — за таблото и контрольора. */
export const OTHER_PLATES = ['CA7777BB', 'CO2468KX', 'CB5512PT', 'C9031MH', 'CA4410EK', 'CB8080AX', 'PB1122CM', 'CT3456BA'];
