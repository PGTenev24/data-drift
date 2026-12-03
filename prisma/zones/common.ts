// Общото за всички градове в демо данните: списък с общини, типът на зона и помощник за графици.
// Отделено от seed-data.ts, за да могат файловете на отделните градове (prisma/zones/*.ts)
// да го ползват, без да се получава кръгов импорт.
import type { Position } from '../../src/types/geo';
import type { TimeHHMM, ZoneSchedule } from '../../src/types/schedule';

/** Общините в демото; центърът (средата на платените зони) е мястото, където картата се отваря за града. */
export const MUNICIPALITIES = [
  { slug: 'sofia', name: 'София', nameEn: 'Sofia', centerLat: 42.6966, centerLng: 23.3215, zoom: 15 },
  { slug: 'plovdiv', name: 'Пловдив', nameEn: 'Plovdiv', centerLat: 42.1474, centerLng: 24.7486, zoom: 15 },
  { slug: 'varna', name: 'Варна', nameEn: 'Varna', centerLat: 43.2093, centerLng: 27.9219, zoom: 15 },
  { slug: 'burgas', name: 'Бургас', nameEn: 'Burgas', centerLat: 42.5018, centerLng: 27.4701, zoom: 15 },
  { slug: 'stara-zagora', name: 'Стара Загора', nameEn: 'Stara Zagora', centerLat: 42.4257, centerLng: 25.6245, zoom: 15 },
  { slug: 'ruse', name: 'Русе', nameEn: 'Ruse', centerLat: 43.8463, centerLng: 25.9475, zoom: 17 },
  { slug: 'shumen', name: 'Шумен', nameEn: 'Shumen', centerLat: 43.271, centerLng: 26.9301, zoom: 15 },
  { slug: 'blagoevgrad', name: 'Благоевград', nameEn: 'Blagoevgrad', centerLat: 42.0203, centerLng: 23.0956, zoom: 15 },
] as const;

/** Часовете за един ден: [от, до] или null, когато денят е безплатен. */
type Hours = readonly [from: TimeHHMM, to: TimeHHMM] | null;

/** Един интервал за деня (или празен списък за безплатен ден). */
const day = (h: Hours | undefined): ZoneSchedule['weekly']['mon'] => (h ? [{ from: h[0], to: h[1] }] : []);

/**
 * Седмичен график: еднакви часове пон–пет, отделно събота и неделя (липсва = безплатно).
 * Официалните празници са безплатни във всички градове в демото.
 */
export function weekSchedule(hours: { weekdays: Hours; sat?: Hours; sun?: Hours }): ZoneSchedule {
  const wd = day(hours.weekdays);
  return {
    timeZone: 'Europe/Sofia',
    weekly: { mon: wd, tue: wd, wed: wd, thu: wd, fri: wd, sat: day(hours.sat), sun: day(hours.sun) },
    freeOnPublicHolidays: true,
    extraFreeDates: [],
  };
}

/** Една зона в демо данните; ring е затворен контур в [lng, lat]. */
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
}
