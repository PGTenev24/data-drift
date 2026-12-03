import { describe, expect, it } from 'vitest';
import { holidaysForYear, holidaysForYears, orthodoxEaster } from '@/lib/holidays';

const EASTER: Record<number, string> = {
  2026: '2026-04-12', 2027: '2027-05-02', 2028: '2028-04-16', 2029: '2029-04-08', 2030: '2030-04-28',
  2031: '2031-04-13', 2032: '2032-05-02', 2033: '2033-04-24', 2034: '2034-04-09', 2035: '2035-04-29',
  2036: '2036-04-20', 2037: '2037-04-05', 2038: '2038-04-25', 2039: '2039-04-17', 2040: '2040-05-06',
};
const dates = (y: number) => holidaysForYear(y).map((x) => x.date);

// Старата таблица от prisma/seed-data.ts (2026-12 и 2027), с която алгоритъмът трябва да съвпада.
const HOLIDAYS: { date: string; name: string; nameEn: string }[] = [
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

describe('orthodoxEaster', () => {
  for (const [y, d] of Object.entries(EASTER)) {
    it(`${y} -> ${d}`, () => expect(orthodoxEaster(Number(y))).toBe(d));
  }
  it('is always a Sunday-offset consistent set', () => {
    expect(dates(2027)).toEqual(expect.arrayContaining(['2027-04-30', '2027-05-01', '2027-05-02', '2027-05-03']));
    expect(dates(2026)).toEqual(expect.arrayContaining(['2026-04-10', '2026-04-11', '2026-04-12', '2026-04-13']));
  });
  it('rejects unsupported years', () => expect(() => orthodoxEaster(1899)).toThrow());
});

describe('holidaysForYear', () => {
  it('2027 equals the seed table (dates and names)', () => {
    expect(holidaysForYear(2027).map(({ date, name, nameEn }) => ({ date, name, nameEn }))).toEqual(
      HOLIDAYS.filter((x) => x.date.startsWith('2027')),
    );
  });
  it('2026-12 matches the seed table', () => {
    expect(dates(2026).filter((d) => d >= '2026-12')).toEqual(
      HOLIDAYS.filter((x) => x.date.startsWith('2026')).map((x) => x.date),
    );
  });
  it('Christmas on a weekend gives consecutive days off', () => {
    expect(dates(2026)).toContain('2026-12-28'); // 26 Sat -> Mon 28
    expect(dates(2027)).toEqual(expect.arrayContaining(['2027-12-27', '2027-12-28']));
  });
  it('transfers 3 March (2024: Sunday -> Mon 4 March)', () => {
    expect(dates(2024)).toContain('2024-03-04');
  });
  it('transfers 6 September (2025: Saturday -> Mon 8? no, Sun 7 -> Mon 8 Sep)', () => {
    expect(dates(2025)).toContain('2025-09-08');
  });
  it('transfers 1 Jan on Saturday (2022) to Monday 3 Jan', () => {
    expect(dates(2022)).toContain('2022-01-03');
  });
  it('does not transfer Easter days', () => {
    // 2026-04-12 Easter on Sunday: no extra day off on 2026-04-14.
    expect(dates(2026)).not.toContain('2026-04-14');
  });
  it('skips already-holiday days when transferring (25 Dec 2022 Sun, 26 Mon -> 27)', () => {
    expect(dates(2022)).toEqual(expect.arrayContaining(['2022-12-26', '2022-12-27']));
  });
  it('weekday holidays are not transferred (3 Mar 2026 Tuesday)', () => {
    expect(dates(2026)).not.toContain('2026-03-04');
  });
  it('is sorted and duplicate-free for 1900-2099', () => {
    const all = holidaysForYears(1900, 2099).map((x) => x.date);
    expect(all).toEqual([...new Set(all)]);
    expect(all).toEqual([...all].sort());
    expect(holidaysForYear(2099).length).toBeGreaterThan(10);
  });
  it('all national (municipalityId null)', () => {
    expect(holidaysForYear(2030).every((x) => x.municipalityId === null)).toBe(true);
  });
});
