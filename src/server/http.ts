import 'server-only';
import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import type { ApiErrorBody, ApiErrorCode, FieldErrorCode, FieldErrorKey } from '@/types/api';
import { env } from './env';

const STATUS: Record<ApiErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 400,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  EMAIL_TAKEN: 409,
  INVALID_CREDENTIALS: 401,
  INVALID_PLATE: 400,
  VEHICLE_EXISTS: 409,
  VEHICLE_LIMIT: 409,
  VEHICLE_HAS_ACTIVE_SESSION: 409,
  ZONE_INACTIVE: 409,
  ZONE_FREE_NOW: 409,
  METHOD_NOT_SUPPORTED: 409,
  INVALID_DURATION: 400,
  EXCEEDS_MAX_STAY: 409,
  EXCEEDS_PAID_HOURS: 409,
  FREE_AFTER_PAID_HOURS: 409,
  CONCURRENT_UPDATE: 409,
  LOCATION_OUTSIDE_ZONE: 409,
  INVALID_POLYGON: 400,
  INVALID_SCHEDULE: 400,
  ACTIVE_SESSION_EXISTS: 409,
  SESSION_NOT_ACTIVE: 409,
  PAYMENT_FAILED: 402,
  PAYMENT_PENDING: 409,
  AMOUNT_TOO_SMALL: 400,
  PAYMENT_PROVIDER_UNAVAILABLE: 503,
};

/** Очаквана грешка, която става на JSON отговор { error: { code, messageKey, fields } }. */
export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    public fields?: Record<string, FieldErrorKey>,
    public status = STATUS[code],
  ) {
    super(code);
  }
}

export const apiError = (code: ApiErrorCode, fields?: Record<string, FieldErrorKey>) => new ApiError(code, fields);

export function errorResponse(err: ApiError) {
  const body: ApiErrorBody = {
    error: { code: err.code, messageKey: `errors.${err.code}`, ...(err.fields ? { fields: err.fields } : {}) },
  };
  return NextResponse.json(body, { status: err.status, headers: { 'Cache-Control': 'no-store' } });
}

export const json = <T>(data: T, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

/** Обвивка за route handler: превръща ApiError в отговор, а всичко друго — в INTERNAL без подробности. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ApiError) return errorResponse(err);
      console.error('[api]', err);
      return errorResponse(new ApiError('INTERNAL'));
    }
  };
}

const FIELD_CODES = new Set<FieldErrorCode>([
  'required', 'invalidEmail', 'passwordTooShort', 'invalidPlate', 'tooLong', 'invalidNumber',
  'invalidChoice', 'invalidPolygon', 'invalidSchedule', 'smsRequired', 'noMethod',
]);

/** Проверява данни със zod схема; при грешка хвърля VALIDATION_FAILED с грешките по полета. */
export function validate<T>(schema: ZodType<T>, data: unknown, code: ApiErrorCode = 'VALIDATION_FAILED'): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields: Record<string, FieldErrorKey> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    if (fields[key]) continue;
    const msg = issue.message as FieldErrorCode;
    fields[key] = `fields.${FIELD_CODES.has(msg) ? msg : 'invalidChoice'}`;
  }
  throw new ApiError(code, fields);
}

/** Чете JSON тялото на заявката (празно или невалидно → VALIDATION_FAILED). */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError('VALIDATION_FAILED');
  }
}

/** Твърда граница: в паметта има най-много толкова брояча. */
export const MAX_BUCKETS = 10_000;
/** Изтеклите броячи се чистят най-много веднъж на минута, а не при всяка заявка. */
const PRUNE_EVERY_MS = 60_000;

/**
 * Проста защита от прекалено много заявки (в паметта на процеса — броячите са отделни за всеки
 * сървърен процес; за демо и един сървър това е достатъчно).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
let lastPrune = 0;

/**
 * Пази паметта ограничена, без да обхожда всички броячи при всяка заявка.
 * Веднъж на минута маха изтеклите. Ако и тогава няма място за нов ключ, изхвърля най-стария:
 * Map пази реда на добавяне, затова първият ключ е най-старият (O(1), без сортиране).
 * Цената: при наводнение с нови ключове най-старият брояч се губи и започва отначало —
 * обичайният компромис за ограничител в паметта.
 */
function makeRoom(key: string, now: number) {
  if (now - lastPrune >= PRUNE_EVERY_MS) {
    lastPrune = now;
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  }
  if (buckets.has(key) || buckets.size < MAX_BUCKETS) return;
  const oldest = buckets.keys().next().value;
  if (oldest !== undefined) buckets.delete(oldest);
}

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  makeRoom(key, now);
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit * env.rateLimitScale) throw new ApiError('RATE_LIMITED');
}

/**
 * IP на клиента за ограничаване на заявките (вход и регистрация по адрес).
 * Заглавните редове x-forwarded-for и x-real-ip може да ги изпрати и самият клиент — тогава всяка заявка
 * би идвала от „нов“ адрес и ограничението не би работило. Затова им вярваме само зад доверен прокси
 * (env.trustProxy) и четем само x-forwarded-for: Vercel го презаписва, за да не може IP да се подправи,
 * а прокси, който добавя адрес накрая, слага последния — видения от него, не от клиента.
 * Без доверен прокси всички заявки делят един брояч „local“ (както и досега на лаптоп без прокси).
 * @param req Заявката.
 * @param trusted Дали има доверен прокси (по подразбиране от настройките; параметър заради тестовете).
 */
export function clientIp(req: Request, trusted = env.trustProxy): string {
  if (!trusted) return 'local';
  return req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
}
