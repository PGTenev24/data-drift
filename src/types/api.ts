/**
 * API договори: заявки, отговори и грешки за всеки route handler в src/app/api/**.
 * Само типове.
 */
import type { LatLng, LocationSource, ZoneGeometry } from './geo';
import type { ZoneSchedule, ZoneStatus } from './schedule';
import type {
  Cents,
  DashboardStats,
  DurationOption,
  InspectorCheckResult,
  MunicipalityDTO,
  PaymentDTO,
  PaymentMethod,
  PublicConfig,
  Quote,
  ReceiptDTO,
  SessionDTO,
  UserDTO,
  VehicleDTO,
  ZoneColorKey,
  ZoneDTO,
} from './domain';

/* ═══════════════════════ Грешки ═══════════════════════ */

export type ApiErrorCode =
  // общи
  | 'UNAUTHENTICATED' // 401
  | 'FORBIDDEN' // 403 (грешна роля / чужда община)
  | 'NOT_FOUND' // 404 (вкл. чужд ресурс — не издаваме, че съществува)
  | 'VALIDATION_FAILED' // 400, виж fields
  | 'RATE_LIMITED' // 429
  | 'INTERNAL' // 500
  // auth
  | 'EMAIL_TAKEN' // 409
  | 'INVALID_CREDENTIALS' // 401 (само за UI на входа; Auth.js връща CredentialsSignin)
  // коли
  | 'INVALID_PLATE' // 400
  | 'VEHICLE_EXISTS' // 409
  | 'VEHICLE_LIMIT' // 409 (макс. 10)
  | 'VEHICLE_HAS_ACTIVE_SESSION' // 409
  // зони / цена
  | 'ZONE_INACTIVE' // 409
  | 'ZONE_FREE_NOW' // 409 — „В момента паркирането тук е безплатно“
  | 'METHOD_NOT_SUPPORTED' // 409
  | 'INVALID_DURATION' // 400 (не е кратно на стъпката / < стъпка)
  | 'EXCEEDS_MAX_STAY' // 409
  | 'EXCEEDS_PAID_HOURS' // 409 (свършва безплатното време по-рано)
  | 'FREE_AFTER_PAID_HOURS' // 409 (при удължаване: платеното време вече е свършило → безплатно)
  | 'CONCURRENT_UPDATE' // 409 (две едновременни промени на едно паркиране; втората да опита пак)
  | 'LOCATION_OUTSIDE_ZONE' // 409 (source=GPS, но точката не е в зоната)
  | 'INVALID_POLYGON' // 400 (админ)
  | 'INVALID_SCHEDULE' // 400 (админ)
  // сесии / плащания
  | 'ACTIVE_SESSION_EXISTS' // 409 (колата вече има активно паркиране → „Удължи“)
  | 'SESSION_NOT_ACTIVE' // 409
  | 'PAYMENT_FAILED' // 402
  | 'PAYMENT_PENDING' // 409
  | 'AMOUNT_TOO_SMALL' // 400 (Stripe минимум 0,50 €)
  | 'PAYMENT_PROVIDER_UNAVAILABLE'; // 503 (Stripe недостъпен → UI предлага SMS)

/** Ключ в i18n речника: errors.ZONE_FREE_NOW и т.н. (същото име като кода → няма ръчно мапване). */
export type ErrorMessageKey = `errors.${ApiErrorCode}`;

export type FieldErrorCode =
  | 'required'
  | 'invalidEmail'
  | 'passwordTooShort' // < 8 знака
  | 'invalidPlate'
  | 'tooLong'
  | 'invalidNumber'
  | 'invalidChoice'
  | 'invalidPolygon'
  | 'invalidSchedule'
  | 'smsRequired' // supportsSms, но няма номер/формат
  | 'noMethod'; // нито SMS, нито карта

/** Ключ в i18n речника: fields.required и т.н. */
export type FieldErrorKey = `fields.${FieldErrorCode}`;

/** Единственият формат на грешка от API. UI показва само преведения текст по messageKey. */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    messageKey: ErrorMessageKey;
    /** Грешки по полета (ключ = име на поле, точка за вложени: "sms.number"). */
    fields?: Record<string, FieldErrorKey>;
  };
}

/** Удобен тип за fetch клиента. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiErrorBody['error'] };

/* ═══════════════════════ Общи ═══════════════════════ */

/** GET /api/config — публично. */
export type ConfigResponse = PublicConfig;

/** Отговор „ок“ без тяло (DELETE и др.). */
export interface OkResponse {
  ok: true;
}

/* ═══════════════════════ Auth ═══════════════════════ */

/** POST /api/auth/register — публично. После клиентът вика signIn('credentials'). */
export interface RegisterRequest {
  email: string;
  /** ≥ 8 знака. */
  password: string;
  name: string;
}
export interface RegisterResponse {
  user: UserDTO;
}

/** Входът е през Auth.js: signIn('credentials', { email, password, redirect: false }). */
export interface LoginCredentials {
  email: string;
  password: string;
}

/** GET /api/me — влязъл. */
export interface MeResponse {
  user: UserDTO;
}

/** DELETE /api/me — изтрива профила и всички негови данни (GDPR). Тялото потвърждава имейла. → OkResponse */
export interface DeleteAccountRequest {
  email: string;
  /** Паролата на профила — само откраднат токен за сесия не стига за необратимо изтриване. */
  password: string;
}

/* ═══════════════════════ Коли ═══════════════════════ */

/** GET /api/vehicles */
export interface VehiclesResponse {
  vehicles: VehicleDTO[];
}

/** POST /api/vehicles — plate се нормализира на сървъра. */
export interface CreateVehicleRequest {
  plate: string;
  nickname?: string | null;
  isForeign?: boolean;
}
export interface VehicleResponse {
  vehicle: VehicleDTO;
}

/** PATCH /api/vehicles/:id */
export interface UpdateVehicleRequest {
  plate?: string;
  nickname?: string | null;
  isForeign?: boolean;
}

/** DELETE /api/vehicles/:id → OkResponse (soft delete; историята остава). */

/* ═══════════════════════ Общини и зони ═══════════════════════ */

/** GET /api/municipalities — публично. */
export interface MunicipalitiesResponse {
  municipalities: MunicipalityDTO[];
}

/** GET /api/zones?municipality=<slug> — публично. Без параметър → всички активни зони (за предварително зареждане и офлайн). */
export interface ZonesQuery {
  municipality?: string;
}
export interface ZonesResponse {
  zones: ZoneDTO[];
  serverNow: string;
}

/** GET /api/zones/:id — публично. */
export interface ZoneResponse {
  zone: ZoneDTO;
}

/** GET /api/zones/detect?lat=&lng= — публично. Резервен вариант; основното разпознаване е на клиента (turf). */
export interface DetectZoneQuery {
  lat: number;
  lng: number;
}
export interface DetectZoneResponse {
  /** null → не е в платена зона. */
  zone: ZoneDTO | null;
  /** Най-близката община (по център), за да се покаже правилният град. */
  municipalityId: string | null;
}

/* ═══════════════════════ Цена ═══════════════════════ */

/**
 * POST /api/quote — публично.
 * Без minutes → връща само options. С sessionId → опции за удължаване на тази сесия (изисква вход; само своя сесия).
 */
export interface QuoteRequest {
  zoneId: string;
  method: PaymentMethod;
  minutes?: number;
  sessionId?: string;
}
export interface QuoteResponse {
  status: ZoneStatus;
  options: DurationOption[];
  /** null, ако minutes липсва. */
  quote: Quote | null;
}

/* ═══════════════════════ Паркиране ═══════════════════════ */

/** Какво трябва да направи клиентът след създаване/удължаване. */
export type PaymentNextStep =
  /** Нищо — сесията вече е активна (напр. повторна заявка). */
  | { type: 'NONE' }
  /** SMS режим: клиентът строи sms: линк (src/lib/sms.ts) и го отваря. Сесията вече е ACTIVE (оптимистично). */
  | { type: 'OPEN_SMS'; number: string; body: string; isDemoNumber: boolean }
  /** Mock карта: клиентът веднага (без докосване) вика POST /api/payments/:paymentId/mock-confirm. */
  | { type: 'MOCK_CONFIRM'; paymentId: string }
  /** Stripe Checkout: window.location.assign(url). */
  | { type: 'REDIRECT'; url: string };

/** POST /api/sessions — влязъл. */
export interface CreateSessionRequest {
  vehicleId: string;
  zoneId: string;
  /** CARD: кратно на stepMinutes. SMS: игнорира се — едно SMS = zone.sms.minutesPerMessage. */
  minutes: number;
  method: PaymentMethod;
  /** Позиция и източник. При source='GPS' сървърът проверява point-in-polygon (толеранс 30 м). */
  location?: { point: LatLng; source: LocationSource };
  /** Ключ против двойно плащане (UUID от клиента). Повторна заявка със същия ключ връща същия резултат. */
  idempotencyKey: string;
}
export interface CreateSessionResponse {
  session: SessionDTO;
  payment: PaymentDTO;
  next: PaymentNextStep;
}

/** GET /api/sessions/active — влязъл. Всички ACTIVE (+ PENDING < PENDING_TTL_MINUTES) сесии на потребителя, сортирани по endAt. */
export interface ActiveSessionsResponse {
  sessions: SessionDTO[];
  serverNow: string;
}

/** GET /api/sessions?limit=20&cursor=<id> — влязъл. История (без PENDING), най-новите първо. */
export interface HistoryQuery {
  limit?: number;
  cursor?: string;
}
export interface HistoryResponse {
  items: SessionDTO[];
  nextCursor: string | null;
  summary: {
    /** Текущ месец (Europe/Sofia). */
    monthAmountCents: Cents;
    totalAmountCents: Cents;
    count: number;
  };
}

/** GET /api/sessions/:id — влязъл, само своя. */
export interface SessionResponse {
  session: SessionDTO;
}

/** POST /api/sessions/:id/extend — влязъл, само своя. Начинът на плащане е винаги този на паркирането. */
export interface ExtendSessionRequest {
  minutes: number;
  idempotencyKey: string;
}
export type ExtendSessionResponse = CreateSessionResponse;

/** POST /api/sessions/:id/cancel — влязъл, само своя. Без възстановяване на сума (MVP). */
export type CancelSessionResponse = SessionResponse;

/* ═══════════════════════ Плащания ═══════════════════════ */

/** POST /api/payments/:id/mock-confirm — влязъл, само своя; само в демо режим. Винаги успява. */
export interface MockConfirmResponse {
  session: SessionDTO;
  payment: PaymentDTO;
}

/**
 * GET /api/payments/stripe/return?cs=<checkout_session_id> — влязъл.
 * Проверява Checkout Session при Stripe, активира идемпотентно и пренасочва (302) към /session/:id?paid=1
 * (или /park/:zoneId?payment=failed). Без JSON отговор.
 */
export interface StripeReturnQuery {
  cs: string;
}

/** POST /api/payments/stripe/webhook — Stripe (подпис STRIPE_WEBHOOK_SECRET). Отговор 200 { received: true }. */
export interface StripeWebhookResponse {
  received: true;
}

/** GET /api/payments/:id/receipt — влязъл, само своя (или admin на общината). */
export interface ReceiptResponse {
  receipt: ReceiptDTO;
}

/* ═══════════════════════ Админ (община) ═══════════════════════ */

/** Вход за създаване/редакция на зона. municipalityId идва от сесията на админа, не от тялото. */
export interface ZoneInput {
  name: string;
  nameEn?: string | null;
  color: ZoneColorKey;
  polygon: ZoneGeometry;
  /** Цели центове за час, 0..10000. */
  priceCentsPerHour: Cents;
  /** Кратно на stepMinutes, 15..1440. */
  maxMinutes: number;
  /** 15 | 30 | 60 */
  stepMinutes: number;
  schedule: ZoneSchedule;
  supportsSms: boolean;
  supportsDirect: boolean;
  /** Задължително, ако supportsSms. format трябва да съдържа {plate}. */
  sms: { number: string; format: string; minutesPerMessage: number } | null;
  isActive: boolean;
}

/** GET /api/admin/zones — admin. Всички зони на неговата община (вкл. неактивни). */
export type AdminZonesResponse = ZonesResponse;

/** POST /api/admin/zones — admin. */
export type CreateZoneRequest = ZoneInput;
/** PATCH /api/admin/zones/:id — admin, зоната е в неговата община. */
export type UpdateZoneRequest = Partial<ZoneInput>;
export type AdminZoneResponse = ZoneResponse;

/** DELETE /api/admin/zones/:id — admin. Ако има сесии → isActive=false (soft), иначе изтрива. */
export interface DeleteZoneResponse {
  ok: true;
  mode: 'deleted' | 'deactivated';
}

/** GET /api/admin/stats?days=14 — admin. days 1..90. */
export interface AdminStatsQuery {
  days?: number;
}
export type AdminStatsResponse = DashboardStats;

/* ═══════════════════════ Контрольор ═══════════════════════ */

/** POST /api/inspector/check — inspector или admin. Ограничено до общината на потребителя, ако има такава. */
export interface InspectorCheckRequest {
  plate: string;
  /** По избор — проверка само в тази зона. */
  zoneId?: string;
}
export type InspectorCheckResponse = InspectorCheckResult;

/* ═══════════════════════ Карта на всички маршрути ═══════════════════════ */

type NoBody = undefined;

/** Типизирана карта "МЕТОД /път" → { body, query, response }. За типизиран fetch клиент в браузъра. */
export interface ApiContract {
  'GET /api/config': { body: NoBody; query: NoBody; response: ConfigResponse };
  'POST /api/auth/register': { body: RegisterRequest; query: NoBody; response: RegisterResponse };
  'GET /api/me': { body: NoBody; query: NoBody; response: MeResponse };
  'DELETE /api/me': { body: DeleteAccountRequest; query: NoBody; response: OkResponse };

  'GET /api/vehicles': { body: NoBody; query: NoBody; response: VehiclesResponse };
  'POST /api/vehicles': { body: CreateVehicleRequest; query: NoBody; response: VehicleResponse };
  'PATCH /api/vehicles/:id': { body: UpdateVehicleRequest; query: NoBody; response: VehicleResponse };
  'DELETE /api/vehicles/:id': { body: NoBody; query: NoBody; response: OkResponse };

  'GET /api/municipalities': { body: NoBody; query: NoBody; response: MunicipalitiesResponse };
  'GET /api/zones': { body: NoBody; query: ZonesQuery; response: ZonesResponse };
  'GET /api/zones/:id': { body: NoBody; query: NoBody; response: ZoneResponse };
  'GET /api/zones/detect': { body: NoBody; query: DetectZoneQuery; response: DetectZoneResponse };
  'POST /api/quote': { body: QuoteRequest; query: NoBody; response: QuoteResponse };

  'POST /api/sessions': { body: CreateSessionRequest; query: NoBody; response: CreateSessionResponse };
  'GET /api/sessions/active': { body: NoBody; query: NoBody; response: ActiveSessionsResponse };
  'GET /api/sessions': { body: NoBody; query: HistoryQuery; response: HistoryResponse };
  'GET /api/sessions/:id': { body: NoBody; query: NoBody; response: SessionResponse };
  'POST /api/sessions/:id/extend': { body: ExtendSessionRequest; query: NoBody; response: ExtendSessionResponse };
  'POST /api/sessions/:id/cancel': { body: NoBody; query: NoBody; response: CancelSessionResponse };

  'POST /api/payments/:id/mock-confirm': { body: NoBody; query: NoBody; response: MockConfirmResponse };
  'GET /api/payments/:id/receipt': { body: NoBody; query: NoBody; response: ReceiptResponse };
  'POST /api/payments/stripe/webhook': { body: NoBody; query: NoBody; response: StripeWebhookResponse };

  'GET /api/admin/zones': { body: NoBody; query: NoBody; response: AdminZonesResponse };
  'POST /api/admin/zones': { body: CreateZoneRequest; query: NoBody; response: AdminZoneResponse };
  'PATCH /api/admin/zones/:id': { body: UpdateZoneRequest; query: NoBody; response: AdminZoneResponse };
  'DELETE /api/admin/zones/:id': { body: NoBody; query: NoBody; response: DeleteZoneResponse };
  'GET /api/admin/stats': { body: NoBody; query: AdminStatsQuery; response: AdminStatsResponse };

  'POST /api/inspector/check': { body: InspectorCheckRequest; query: NoBody; response: InspectorCheckResponse };
}

export type ApiRouteKey = keyof ApiContract;
