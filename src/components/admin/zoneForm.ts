import { zoneInputSchema } from '@/lib/schemas';
import type { FieldErrorCode, FieldErrorKey, ZoneInput } from '@/types/api';
import type { ZoneColorKey, ZoneDTO } from '@/types/domain';
import type { ZoneGeometry } from '@/types/geo';
import type { IsoDate, TimeRange, Weekday, ZoneSchedule } from '@/types/schedule';

export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Състояние на един ден в графика: един интервал във формата + оригиналните интервали на зоната. */
export interface DayForm {
  paid: boolean;
  from: string;
  to: string;
  /** Интервалите, с които е заредена зоната; пазят се, докато денят не бъде променен. */
  original: TimeRange[];
  touched: boolean;
}

export interface ZoneForm {
  name: string;
  nameEn: string;
  color: ZoneColorKey;
  /** Цена на час като текст („2,00“). */
  price: string;
  step: number;
  max: string;
  card: boolean;
  sms: boolean;
  smsNumber: string;
  smsFormat: string;
  smsMinutes: string;
  active: boolean;
  days: Record<Weekday, DayForm>;
  holidaysFree: boolean;
  extraFreeDates: IsoDate[];
  /**
   * Сезонните графици на зоната (напр. лятото на Зелената зона в Бургас). Формата не ги редактира, но ги
   * пази: иначе всеки запис би изтрил лятното работно време и би свалил официална зона до ДЕМО.
   */
  seasons?: ZoneSchedule['seasons'];
  polygon: ZoneGeometry | null;
}

const DEFAULT_RANGE: TimeRange = { from: '08:30', to: '19:30' };

const toDay = (ranges: TimeRange[]): DayForm => ({
  paid: ranges.length > 0,
  from: ranges[0]?.from ?? DEFAULT_RANGE.from,
  to: ranges[0]?.to ?? DEFAULT_RANGE.to,
  original: ranges,
  touched: false,
});

const daysFrom = (weekly: ZoneSchedule['weekly']) =>
  Object.fromEntries(WEEKDAYS.map((d) => [d, toDay(weekly[d])])) as Record<Weekday, DayForm>;

export const formatPrice = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

export function emptyForm(): ZoneForm {
  const weekly = Object.fromEntries(
    WEEKDAYS.map((d) => [d, d === 'sat' || d === 'sun' ? [] : [{ ...DEFAULT_RANGE }]]),
  ) as ZoneSchedule['weekly'];
  return {
    name: '',
    nameEn: '',
    color: 'blue',
    price: '2,00',
    step: 30,
    max: '120',
    card: true,
    sms: false,
    smsNumber: '',
    smsFormat: '{plate}',
    smsMinutes: '60',
    active: true,
    days: daysFrom(weekly),
    holidaysFree: true,
    extraFreeDates: [],
    polygon: null,
  };
}

export function formFromZone(z: ZoneDTO): ZoneForm {
  return {
    name: z.name,
    nameEn: z.nameEn ?? '',
    color: z.color,
    price: formatPrice(z.priceCentsPerHour),
    step: z.stepMinutes,
    max: String(z.maxMinutes),
    card: z.supportsDirect,
    sms: z.supportsSms,
    smsNumber: z.sms?.number ?? '',
    smsFormat: z.sms?.format ?? '{plate}',
    smsMinutes: String(z.sms?.minutesPerMessage ?? 60),
    active: z.isActive,
    days: daysFrom(z.schedule.weekly),
    holidaysFree: z.schedule.freeOnPublicHolidays,
    extraFreeDates: z.schedule.extraFreeDates,
    ...(z.schedule.seasons?.length ? { seasons: z.schedule.seasons } : {}),
    polygon: z.polygon,
  };
}

/** „2,00“ или „2.00“ → цели центове; невалидно → NaN. */
export function parsePriceCents(text: string): number {
  const s = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(parseFloat(s) * 100);
}

const parseInteger = (text: string) => (/^\d+$/.test(text.trim()) ? parseInt(text.trim(), 10) : NaN);

function buildSchedule(f: ZoneForm): ZoneSchedule {
  const weekly = Object.fromEntries(
    WEEKDAYS.map((d) => {
      const day = f.days[d];
      const ranges: TimeRange[] = day.touched
        ? day.paid
          ? [{ from: day.from as TimeRange['from'], to: day.to as TimeRange['to'] }]
          : []
        : day.original;
      return [d, ranges];
    }),
  ) as ZoneSchedule['weekly'];
  return {
    timeZone: 'Europe/Sofia',
    weekly,
    freeOnPublicHolidays: f.holidaysFree,
    extraFreeDates: f.extraFreeDates,
    ...(f.seasons?.length ? { seasons: f.seasons } : {}),
  };
}

/** Данните за API-то. Без начертана зона полигонът е празен (проверката го отхвърля). */
export function buildInput(f: ZoneForm): ZoneInput {
  return {
    name: f.name.trim(),
    nameEn: f.nameEn.trim() || null,
    color: f.color,
    polygon: f.polygon ?? { type: 'Polygon', coordinates: [] },
    priceCentsPerHour: parsePriceCents(f.price),
    maxMinutes: parseInteger(f.max),
    stepMinutes: f.step,
    schedule: buildSchedule(f),
    supportsSms: f.sms,
    supportsDirect: f.card,
    sms: f.sms
      ? { number: f.smsNumber.trim(), format: f.smsFormat.trim(), minutesPerMessage: parseInteger(f.smsMinutes) }
      : null,
    isActive: f.active,
  };
}

const CODES: FieldErrorCode[] = [
  'required', 'invalidEmail', 'passwordTooShort', 'invalidPlate', 'tooLong', 'invalidNumber',
  'invalidChoice', 'invalidPolygon', 'invalidSchedule', 'smsRequired', 'noMethod',
];

/** Проверка в браузъра със същите правила като на сървъра. Ключ = име на поле. */
export function validateForm(f: ZoneForm): Record<string, FieldErrorKey> {
  const result = zoneInputSchema.safeParse(buildInput(f));
  const errors: Record<string, FieldErrorKey> = {};
  if (result.success) return errors;
  for (const issue of result.error.issues) {
    const path = issue.path.join('.');
    const key = path.startsWith('polygon') ? 'polygon' : path;
    const code = (CODES as string[]).includes(issue.message) ? (issue.message as FieldErrorCode) : 'invalidNumber';
    if (!errors[key]) errors[key] = `fields.${code}`;
  }
  return errors;
}

/** Броят точки в полигона (без повтарящата се последна). */
export function pointCount(g: ZoneGeometry | null): number {
  if (!g) return 0;
  const rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
  return rings.reduce((n, r) => n + Math.max(0, (r?.length ?? 0) - 1), 0);
}
