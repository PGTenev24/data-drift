import type { HolidayDTO, IsoDate } from '@/types/schedule';
import { weekdayOf } from './schedule';

/**
 * Официални празници на България, изчислени алгоритмично (без база данни), за всяка година 1900–2099.
 *
 * - Неподвижни празници (Кодекс на труда, чл. 154): 1.I, 3.III, 1.V, 6.V, 24.V, 6.IX, 22.IX, 24.XII, 25.XII, 26.XII.
 * - Православен Великден (юлиански алгоритъм на Meeus + 13 дни за 1900–2099): Велики петък, Велика събота,
 *   Великден, Великденски понеделник.
 * - Пренасяне (чл. 154, ал. 2): неподвижен празник в събота/неделя → първият следващ работен ден е почивен
 *   (не е събота/неделя, не е празник и не е вече пренесен почивен ден). Великденските дни не се пренасят.
 *
 * ВАЖНО: еднократните почивни дни, обявени с решение на Министерския съвет (напр. "мостове"), НЕ са алгоритмични.
 * Те идват от таблица Holiday в базата и/или от `extraFreeDates` на зоната.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` as IsoDate;
const shift = (date: IsoDate, days: number): IsoDate => {
  const [y, m, d] = date.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1, d + days)));
};

export const MIN_HOLIDAY_YEAR = 1900;
export const MAX_HOLIDAY_YEAR = 2099;

/** Православен Великден (неделя) като Григорианска дата "YYYY-MM-DD". */
export function orthodoxEaster(year: number): IsoDate {
  if (!Number.isInteger(year) || year < MIN_HOLIDAY_YEAR || year > MAX_HOLIDAY_YEAR) {
    throw new RangeError(`Easter is supported for ${MIN_HOLIDAY_YEAR}–${MAX_HOLIDAY_YEAR}, got ${year}`);
  }
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  // Юлиански → Григориански: +13 дни за 1900–2099.
  return iso(new Date(Date.UTC(year, month - 1, day + 13)));
}

interface Fixed {
  md: string;
  name: string;
  nameEn: string;
  /** Име в скоби за пренесения почивен ден. */
  offName?: string;
  offNameEn?: string;
}

const FIXED: Fixed[] = [
  { md: '01-01', name: 'Нова година', nameEn: "New Year's Day" },
  { md: '03-03', name: 'Ден на Освобождението', nameEn: 'Liberation Day' },
  { md: '05-01', name: 'Ден на труда', nameEn: 'Labour Day' },
  { md: '05-06', name: 'Гергьовден', nameEn: "St George's Day" },
  { md: '05-24', name: 'Ден на писмеността', nameEn: 'Day of Bulgarian Culture' },
  { md: '09-06', name: 'Ден на Съединението', nameEn: 'Unification Day' },
  { md: '09-22', name: 'Ден на Независимостта', nameEn: 'Independence Day' },
  { md: '12-24', name: 'Бъдни вечер', nameEn: 'Christmas Eve', offName: 'Коледа', offNameEn: 'Christmas' },
  { md: '12-25', name: 'Рождество Христово', nameEn: 'Christmas Day', offName: 'Коледа', offNameEn: 'Christmas' },
  { md: '12-26', name: 'Рождество Христово', nameEn: 'Christmas (2nd day)', offName: 'Коледа', offNameEn: 'Christmas' },
];

const h = (date: IsoDate, name: string, nameEn: string): HolidayDTO => ({ date, name, nameEn, municipalityId: null });

/** Официалните празници и почивни дни за една година, сортирани по дата, без повторения. */
export function holidaysForYear(year: number): HolidayDTO[] {
  const easter = orthodoxEaster(year);
  const easterDays: HolidayDTO[] = [
    h(shift(easter, -2), 'Велики петък', 'Good Friday'),
    h(shift(easter, -1), 'Велика събота', 'Holy Saturday'),
    h(easter, 'Великден', 'Easter Sunday'),
    h(shift(easter, 1), 'Великден', 'Easter Monday'),
  ];
  const fixed = FIXED.map((f) => ({ f, date: `${year}-${f.md}` as IsoDate })).sort((a, b) => (a.date < b.date ? -1 : 1));

  const byDate = new Map<string, HolidayDTO>();
  const add = (item: HolidayDTO) => {
    const prev = byDate.get(item.date);
    if (!prev) {
      byDate.set(item.date, item);
    } else if (!prev.name.split(' / ').includes(item.name)) {
      byDate.set(item.date, { ...prev, name: `${prev.name} / ${item.name}`, nameEn: `${prev.nameEn} / ${item.nameEn}` });
    }
  };
  easterDays.forEach(add);
  fixed.forEach(({ f, date }) => add(h(date, f.name, f.nameEn)));

  // Пренасяне: по ред на датите, за да се получат последователни почивни дни.
  for (const { f, date } of fixed) {
    const wd = weekdayOf(date);
    if (wd !== 'sat' && wd !== 'sun') continue;
    let off = shift(date, 1);
    while (byDate.has(off) || weekdayOf(off) === 'sat' || weekdayOf(off) === 'sun') off = shift(off, 1);
    add(h(off, `Почивен ден (${f.offName ?? f.name})`, `${f.offNameEn ?? f.nameEn} (day off)`));
  }

  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Празници за диапазон от години (включително). */
export function holidaysForYears(fromYear: number, toYear: number): HolidayDTO[] {
  const out: HolidayDTO[] = [];
  for (let y = Math.max(fromYear, MIN_HOLIDAY_YEAR); y <= Math.min(toYear, MAX_HOLIDAY_YEAR); y++) {
    out.push(...holidaysForYear(y));
  }
  return out;
}
