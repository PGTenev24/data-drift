/**
 * Работно време на зона. Пази се в Zone.schedule като JSON низ и се валидира със zod (src/lib/schemas.ts).
 * Всички часове са местно време Europe/Sofia.
 */

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** "HH:MM", 24-часов формат, "00:00".."24:00". */
export type TimeHHMM = `${number}:${number}`;

/** Платен интервал в рамките на един ден. `from` включително, `to` изключително. from < to; "24:00" е разрешено само за `to`. Не минава през полунощ — разделя се на два. */
export interface TimeRange {
  from: TimeHHMM;
  to: TimeHHMM;
}

/** Дата във формат "YYYY-MM-DD" (местна дата в Europe/Sofia). */
export type IsoDate = `${number}-${number}-${number}`;

/** Сезон: дати "MM-DD" (местни, Europe/Sofia). */
export interface ZoneSeason {
  from: string;
  to: string;
  weekly: Record<Weekday, TimeRange[]>;
}

export interface ZoneSchedule {
  timeZone: 'Europe/Sofia';
  /** Платени интервали по дни. Празен масив = целият ден е безплатен. Интервалите не се припокриват и са сортирани. */
  weekly: Record<Weekday, TimeRange[]>;
  /** true → в официалните празници (таблица Holiday) зоната е безплатна. */
  freeOnPublicHolidays: boolean;
  /**
   * Сезонни графици. Ако местната дата е в [from, to] (включително; може да минава през Нова година,
   * напр. 11-01..03-31), седмичният график на сезона заменя основния `weekly`. Първият съвпаднал сезон печели.
   */
  seasons?: ZoneSeason[];
  /** Допълнителни безплатни дати само за тази зона. */
  extraFreeDates: IsoDate[];
}

/** Официален празник (национален, ако municipalityId е null). */
export interface HolidayDTO {
  date: IsoDate;
  name: string;
  nameEn: string;
  municipalityId: string | null;
}

/** Защо зоната е платена/безплатна в даден момент. */
export type ZoneStatusReason =
  | 'PAID_HOURS' // в платен интервал
  | 'OUTSIDE_HOURS' // извън работно време
  | 'HOLIDAY' // официален празник или extraFreeDates
  | 'DEMO_ALWAYS_PAID' // DEMO_IGNORE_SCHEDULE=true и зоната има поне един платен интервал в седмицата
  | 'INACTIVE'; // зоната е изключена от админ

/** Резултат от isPaidAt(schedule, instant, holidays). */
export interface ZoneStatus {
  paidNow: boolean;
  reason: ZoneStatusReason;
  /** ISO инстант, когато текущият платен интервал свършва (само ако paidNow; null при DEMO_ALWAYS_PAID → без ограничение). */
  paidUntil: string | null;
  /** ISO инстант, когато започва следващият платен интервал (търси до 14 дни напред), ако !paidNow. */
  nextPaidFrom: string | null;
}
