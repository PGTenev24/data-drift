// Демо данни. Зоните са истински (граници, цени, часове и SMS номера от общините — източниците са в
// prisma/zones/<град>.ts), но в базата са маркирани isDemo = true: плащанията и паркиранията са измислени.
import { BLAGOEVGRAD_ZONES } from './zones/blagoevgrad';
import { BURGAS_ZONES } from './zones/burgas';
import type { SeedZone } from './zones/common';
import { PLOVDIV_ZONES } from './zones/plovdiv';
import { RUSE_ZONES } from './zones/ruse';
import { SHUMEN_ZONES } from './zones/shumen';
import { SOFIA_ZONES } from './zones/sofia';
import { STARA_ZAGORA_ZONES } from './zones/stara-zagora';
import { VARNA_ZONES } from './zones/varna';

export { MUNICIPALITIES, type SeedZone } from './zones/common';

export const DEMO_PASSWORD = 'demo1234';

/** Всички зони от всички градове; София е първа, защото демо паркиранията се правят там. */
export const ZONES: SeedZone[] = [
  ...SOFIA_ZONES,
  ...PLOVDIV_ZONES,
  ...VARNA_ZONES,
  ...BURGAS_ZONES,
  ...STARA_ZAGORA_ZONES,
  ...RUSE_ZONES,
  ...SHUMEN_ZONES,
  ...BLAGOEVGRAD_ZONES,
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
