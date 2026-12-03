import { z } from 'zod';
import type { FieldErrorCode } from '@/types/api';
import type { Position, ZoneGeometry } from '@/types/geo';
import type { ZoneSchedule } from '@/types/schedule';
import { BG_BOUNDS, STEP_CHOICES, ZONE_COLOR_KEYS } from './constants';
import { validateRing } from './map-geometry';
import { parseHHMM } from './schedule';

// Съобщението на всяка грешка е код от FieldErrorCode → UI го превежда като fields.<код>.
const e = (code: FieldErrorCode) => ({ message: code });

/* ───────────── Работно време ───────────── */

const hhmm = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, e('invalidSchedule'));

const timeRange = z
  .object({ from: hhmm, to: hhmm })
  .refine((r) => r.from !== '24:00' && parseHHMM(r.from) < parseHHMM(r.to), e('invalidSchedule'));

const dayRanges = z
  .array(timeRange)
  .max(6, e('invalidSchedule'))
  .refine((ranges) => {
    const sorted = [...ranges].sort((a, b) => parseHHMM(a.from) - parseHHMM(b.from));
    return sorted.every((r, i) => i === 0 || parseHHMM(sorted[i - 1].to) <= parseHHMM(r.from));
  }, e('invalidSchedule'));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, e('invalidSchedule'));

const weeklySchema = z.object({
  mon: dayRanges, tue: dayRanges, wed: dayRanges, thu: dayRanges, fri: dayRanges, sat: dayRanges, sun: dayRanges,
});

const monthDay = z
  .string()
  .regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, e('invalidSchedule'));

const seasonSchema = z.object({ from: monthDay, to: monthDay, weekly: weeklySchema });

export const zoneScheduleSchema = z.object({
  timeZone: z.literal('Europe/Sofia'),
  weekly: weeklySchema,
  seasons: z.array(seasonSchema).max(4, e('invalidSchedule')).optional(),
  freeOnPublicHolidays: z.boolean(),
  extraFreeDates: z.array(isoDate).max(100),
}) as unknown as z.ZodType<ZoneSchedule>;

/* ───────────── Полигон ───────────── */

const position = z.tuple([z.number().finite(), z.number().finite()]);

const ring = z
  .array(position)
  .min(4, e('invalidPolygon'))
  .max(200, e('invalidPolygon'))
  .refine((r) => r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1], e('invalidPolygon'))
  // Поне 3 различни точки, с площ и без самопресичане (същата проверка като в редактора на картата).
  .refine((r) => validateRing(r as Position[]) === null, e('invalidPolygon'))
  .refine(
    (r) =>
      r.every(
        ([lng, lat]) =>
          lng >= BG_BOUNDS.minLng && lng <= BG_BOUNDS.maxLng && lat >= BG_BOUNDS.minLat && lat <= BG_BOUNDS.maxLat,
      ),
    e('invalidPolygon'),
  );

// Зоните на Бургас са ивици около улиците: един външен контур и до няколко десетки дупки (кварталите между улиците).
const MAX_RINGS = 100;
export const geometrySchema = z.union([
  z.object({ type: z.literal('Polygon'), coordinates: z.array(ring).min(1, e('invalidPolygon')).max(MAX_RINGS) }),
  z.object({
    type: z.literal('MultiPolygon'),
    coordinates: z.array(z.array(ring).min(1).max(MAX_RINGS)).min(1, e('invalidPolygon')).max(20),
  }),
]) as unknown as z.ZodType<ZoneGeometry>;

/* ───────────── Зона (админ) ───────────── */

const zoneFields = z.object({
  name: z.string().trim().min(1, e('required')).max(80, e('tooLong')),
  nameEn: z.string().trim().max(80, e('tooLong')).nullish(),
  color: z.enum(ZONE_COLOR_KEYS as [string, ...string[]], e('invalidChoice')),
  polygon: geometrySchema,
  priceCentsPerHour: z.number().int(e('invalidNumber')).min(0, e('invalidNumber')).max(10_000, e('invalidNumber')),
  maxMinutes: z.number().int(e('invalidNumber')).min(15, e('invalidNumber')).max(1440, e('invalidNumber')),
  stepMinutes: z.number().refine((v) => (STEP_CHOICES as readonly number[]).includes(v), e('invalidChoice')),
  schedule: zoneScheduleSchema,
  supportsSms: z.boolean(),
  supportsDirect: z.boolean(),
  sms: z
    .object({
      number: z.string().trim().regex(/^\d{3,6}$/, e('invalidNumber')),
      format: z.string().trim().min(1, e('required')).max(60, e('tooLong')).refine((f) => f.includes('{plate}'), e('smsRequired')),
      minutesPerMessage: z.number().int(e('invalidNumber')).min(15, e('invalidNumber')).max(1440, e('invalidNumber')),
    })
    .nullable(),
  isActive: z.boolean(),
});

type ZoneFieldsOut = z.infer<typeof zoneFields>;

function checkZone(v: Partial<ZoneFieldsOut>, ctx: z.RefinementCtx) {
  if (v.maxMinutes !== undefined && v.stepMinutes !== undefined && v.maxMinutes % v.stepMinutes !== 0) {
    ctx.addIssue({ code: 'custom', path: ['maxMinutes'], message: 'invalidNumber' });
  }
  if (v.supportsSms === false && v.supportsDirect === false) {
    ctx.addIssue({ code: 'custom', path: ['supportsDirect'], message: 'noMethod' });
  }
  if (v.supportsSms && !v.sms) {
    ctx.addIssue({ code: 'custom', path: ['sms'], message: 'smsRequired' });
  }
}

export const zoneInputSchema = zoneFields.superRefine(checkZone);
export const zoneUpdateSchema = zoneFields.partial().superRefine(checkZone);

/* ───────────── Потребител и коли ───────────── */

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().max(200, e('tooLong')).pipe(z.email(e('invalidEmail'))),
  password: z.string().min(8, e('passwordTooShort')).max(200, e('tooLong')),
  name: z.string().trim().min(1, e('required')).max(80, e('tooLong')),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email(e('invalidEmail'))),
  password: z.string().min(1, e('required')).max(200),
});

export const vehicleCreateSchema = z.object({
  plate: z.string().trim().min(1, e('required')).max(20, e('tooLong')),
  nickname: z.string().trim().max(40, e('tooLong')).nullish(),
  isForeign: z.boolean().optional(),
});

export const vehicleUpdateSchema = vehicleCreateSchema.partial();

/* ───────────── Паркиране ───────────── */

const method = z.enum(['SMS', 'CARD'], e('invalidChoice'));
// Ключът за повторна заявка: само букви, цифри и тирета (както crypto.randomUUID()).
// Без „:“ не може да съвпадне с ключовете, които сървърът сам прави („<ключ>:start“).
const idempotencyKey = z
  .string()
  .min(8, e('required'))
  .max(100, e('tooLong'))
  .regex(/^[A-Za-z0-9-]+$/, e('invalidChoice'));

export const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const quoteSchema = z.object({
  zoneId: z.string().min(1, e('required')),
  method,
  minutes: z.number().int().positive().optional(),
  sessionId: z.string().optional(),
});

export const createSessionSchema = z.object({
  vehicleId: z.string().min(1, e('required')),
  zoneId: z.string().min(1, e('required')),
  minutes: z.number().int(e('invalidNumber')).positive(e('invalidNumber')),
  method,
  location: z.object({ point: latLngSchema, source: z.enum(['GPS', 'DEMO', 'MANUAL']) }).optional(),
  idempotencyKey,
});

/** Удължаване: без избор на начин на плащане — винаги е този на самото паркиране. */
export const extendSessionSchema = z.object({
  minutes: z.number().int(e('invalidNumber')).positive(e('invalidNumber')),
  idempotencyKey,
});

export const inspectorCheckSchema = z.object({
  plate: z.string().trim().min(1, e('required')).max(20, e('tooLong')),
  zoneId: z.string().optional(),
});

/** Чете JSON от базата и го проверява. Хвърля при грешни данни. */
export const parseScheduleJson = (raw: string): ZoneSchedule => zoneScheduleSchema.parse(JSON.parse(raw));
export const parseGeometryJson = (raw: string): ZoneGeometry => geometrySchema.parse(JSON.parse(raw));
