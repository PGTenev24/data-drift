import 'server-only';
import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';
import type { ApiErrorBody, ApiErrorCode, FieldErrorCode, FieldErrorKey } from '@/types/api';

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

/** Над толкова брояча чистим изтеклите, за да не расте паметта безкрай. */
const MAX_BUCKETS = 10_000;

/**
 * Проста защита от прекалено много заявки (в паметта на процеса — броячите са отделни за всеки
 * сървърен процес; за демо и един сървър това е достатъчно).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) throw new ApiError('RATE_LIMITED');
}

/**
 * IP на клиента за ограничаване на заявките. Първо x-real-ip (слага го платформата, напр. Vercel),
 * после последният адрес в x-forwarded-for (добавен от последния прокси, не от клиента).
 */
export const clientIp = (req: Request) =>
  req.headers.get('x-real-ip')?.trim() ||
  req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ||
  'local';
