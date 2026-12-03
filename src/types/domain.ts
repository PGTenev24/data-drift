/**
 * Домейн типове и DTO-та, споделени между сървъра и браузъра.
 * Само типове — без runtime код. Дати в DTO-тата са ISO 8601 низове (UTC, напр. "2026-12-02T08:30:00.000Z").
 * Суми — цели евроценти (EUR от 2026-01-01).
 */
import type { LatLng, ZoneGeometry, BBox } from './geo';
import type { HolidayDTO, ZoneSchedule, ZoneStatus } from './schedule';

/* ───────────── Обединения (в базата се пазят като String) ───────────── */

export type Role = 'user' | 'admin' | 'inspector';

export type PaymentMethod = 'SMS' | 'CARD';

/**
 * Статус на паркиране, както се връща в DTO (ефективен).
 * В базата може да стои ACTIVE с минал endAt — сървърът го връща като EXPIRED (изчислява се при четене).
 * PENDING = чака плащане с карта (Stripe/mock); PENDING по-стар от PENDING_TTL_MINUTES (35 мин) се третира като CANCELLED.
 */
export type SessionStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';

export type PaymentProvider = 'MOCK' | 'STRIPE' | 'SMS';

/** DECLARED = SMS плащане, потвърдено само от потребителя (непроверено). */
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'DECLARED' | 'CANCELLED';

/** START = първоначално плащане; EXTEND = удължаване. */
export type PaymentKind = 'START' | 'EXTEND';

export type Currency = 'EUR';

/** Цели евроценти. 200 = 2,00 €. */
export type Cents = number;

export type Locale = 'bg' | 'en';

export type ThemePreference = 'system' | 'light' | 'dark';

export type TextSize = 'normal' | 'large';

/** Предефинирани цветове на зони (админът избира от тях → гарантиран AA контраст). Hex стойностите са в src/lib/constants.ts. */
export type ZoneColorKey = 'blue' | 'green' | 'yellow' | 'red' | 'orange' | 'purple';

/** Латински кодове на областите след нормализация (виж src/lib/plate.ts). */
export type PlateRegionCode =
  | 'E' | 'A' | 'B' | 'BT' | 'BH' | 'BP' | 'EB' | 'TX' | 'K' | 'KH'
  | 'OB' | 'M' | 'PA' | 'PK' | 'EH' | 'PB' | 'PP' | 'P' | 'CC' | 'CH'
  | 'CM' | 'C' | 'CA' | 'CB' | 'CO' | 'CT' | 'T' | 'X' | 'H' | 'Y';

/* ───────────── Потребител ───────────── */

/** Това, което стои в JWT / Auth.js session.user. */
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** Само за admin (задължително) и inspector (по избор; null = всички общини). */
  municipalityId: string | null;
}

export interface UserDTO extends SessionUser {
  municipalityName: string | null;
  createdAt: string;
}

/* ───────────── Коли ───────────── */

export interface VehicleDTO {
  id: string;
  /** Нормализиран, латиница, без интервали: "CB1234AB". */
  plate: string;
  /** За показване: "CB 1234 AB" (BG) или същото като plate (чужд номер). */
  plateDisplay: string;
  nickname: string | null;
  /** true = чуждестранен номер (по-свободна валидация). */
  isForeign: boolean;
  createdAt: string;
}

/* ───────────── Общини и зони ───────────── */

export interface MunicipalityDTO {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  center: LatLng;
  zoom: number;
  zoneCount: number;
  isDemo: boolean;
}

export interface ZoneSmsInfo {
  /** Кратък номер, напр. "1302". ДЕМО данните ползват измислени номера. */
  number: string;
  /** Шаблон на текста. Поддържа {plate}. Напр. "{plate}". */
  format: string;
  /** Колко минути купува едно SMS (обикновено 60). */
  minutesPerMessage: number;
}

/** Кратка информация за зона — вгражда се в сесии, разписки и т.н. */
export interface ZoneSummary {
  id: string;
  name: string;
  nameEn: string | null;
  color: ZoneColorKey;
  municipalityId: string;
  municipalityName: string;
  municipalityNameEn: string;
}

export interface ZoneDTO extends ZoneSummary {
  municipalitySlug: string;
  polygon: ZoneGeometry;
  bbox: BBox;
  priceCentsPerHour: Cents;
  currency: Currency;
  /** Максимален престой за една сесия (вкл. удължавания), минути. */
  maxMinutes: number;
  /** Стъпка на продължителността при карта (15 | 30 | 60). Минимумът е една стъпка. */
  stepMinutes: number;
  schedule: ZoneSchedule;
  supportsSms: boolean;
  supportsDirect: boolean;
  /** null, ако !supportsSms. */
  sms: ZoneSmsInfo | null;
  isActive: boolean;
  /** Примерни данни → UI показва „ДЕМО“. */
  isDemo: boolean;
  /** OFFICIAL = цена, часове и SMS са сверени с официален източник; DEMO = примерни данни. */
  dataStatus: 'OFFICIAL' | 'DEMO';
  /** Район/квартал (напр. „Център“), ако е известен. */
  district: string | null;
  districtEn: string | null;
  /** Кратко име за етикет на картата (напр. „Синя 3“). */
  shortName: string | null;
  shortNameEn: string | null;
  /** Изчислено от сървъра в момента на заявката (клиентът го преизчислява на живо със src/lib). */
  status: ZoneStatus;
}

/* ───────────── Цена и продължителност ───────────── */

export interface DurationOption {
  minutes: number;
  amountCents: Cents;
  /** ISO — кога ще изтече, ако се избере сега. */
  endAt: string;
  /** false + reason, ако опцията не е позволена (показва се сива с обяснение или се скрива). */
  allowed: boolean;
  /** Защо не е позволена. FREE_AFTER_PAID_HOURS: удължаване, когато платено време не е останало. */
  reason?: 'EXCEEDS_MAX_STAY' | 'EXCEEDS_PAID_HOURS' | 'FREE_AFTER_PAID_HOURS';
  /**
   * Само при удължаване, отрязано до края на платеното време: колко минути реално се добавят и таксуват
   * (по-малко от `minutes`). Без него се добавят точно `minutes`.
   */
  paidMinutes?: number;
}

export interface Quote {
  zoneId: string;
  method: PaymentMethod;
  minutes: number;
  amountCents: Cents;
  currency: Currency;
  startAt: string;
  endAt: string;
  /** Всички суми в демото са ДЕМО (mock или примерни цени). */
  isDemo: boolean;
}

/* ───────────── Паркиране и плащания ───────────── */

export interface PaymentDTO {
  id: string;
  kind: PaymentKind;
  provider: PaymentProvider;
  status: PaymentStatus;
  amountCents: Cents;
  currency: Currency;
  minutes: number;
  createdAt: string;
  paidAt: string | null;
  /** provider === 'MOCK' → „ДЕМО плащане“. */
  isDemo: boolean;
}

export interface SessionDTO {
  id: string;
  /** Ефективен статус (EXPIRED се изчислява при четене). */
  status: SessionStatus;
  method: PaymentMethod;
  vehicle: { id: string; plate: string; plateDisplay: string; nickname: string | null };
  zone: ZoneSummary;
  startAt: string;
  /** Платено до (след удължавания). При CANCELLED = момента на прекратяване. */
  endAt: string;
  /** Сума на успешните/декларираните плащания. */
  amountCents: Cents;
  currency: Currency;
  /** endAt - startAt в минути. */
  totalMinutes: number;
  /** От зоната — за UI на удължаването. */
  maxMinutes: number;
  stepMinutes: number;
  /** Колко минути още може да се добавят (0 = не може). */
  maxExtendMinutes: number;
  canExtend: boolean;
  cancelledAt: string | null;
  /** SMS сесиите са декларирани от потребителя — контрольорът ги вижда като непроверени. */
  verified: boolean;
  isDemo: boolean;
  payments: PaymentDTO[];
  createdAt: string;
}

export interface ReceiptDTO {
  /** Напр. "PBG-2026-7F3K9Q" (от id на плащането). */
  receiptNo: string;
  paymentId: string;
  sessionId: string;
  issuedAt: string;
  kind: PaymentKind;
  provider: PaymentProvider;
  status: PaymentStatus;
  isDemo: boolean;
  /** false за SMS (таксува се от мобилния оператор, ние само записваме). */
  verified: boolean;
  customer: { name: string; email: string };
  plate: string;
  plateDisplay: string;
  zone: ZoneSummary;
  /** Периодът, който покрива това конкретно плащане. */
  periodStart: string;
  periodEnd: string;
  minutes: number;
  amountCents: Cents;
  currency: Currency;
  /** Тип на документа — в MVP винаги „разписка“, не фактура. */
  documentType: 'RECEIPT';
}

/* ───────────── Админ ───────────── */

export interface AdminActiveSession {
  sessionId: string;
  plate: string;
  plateDisplay: string;
  zone: ZoneSummary;
  method: PaymentMethod;
  startAt: string;
  endAt: string;
  verified: boolean;
}

export interface RevenueByDay {
  /** Местна дата в Europe/Sofia. */
  date: string;
  amountCents: Cents;
  sessions: number;
}

export interface RevenueByZone {
  zone: ZoneSummary;
  amountCents: Cents;
  sessions: number;
}

export interface DashboardStats {
  municipality: { id: string; name: string; nameEn: string };
  generatedAt: string;
  rangeDays: number;
  activeNow: number;
  activeSessions: AdminActiveSession[];
  /** Само CARD плащания SUCCEEDED (реално минали през нас). */
  revenueByDay: RevenueByDay[];
  revenueByZone: RevenueByZone[];
  totals: {
    amountCents: Cents;
    sessions: number;
    /** SMS сесиите се броят отделно — парите отиват при оператора/общината. */
    smsDeclaredSessions: number;
  };
}

/* ───────────── Контрольор ───────────── */

/**
 * PAID               — активна сесия с карта (проверено плащане)
 * PAID_SMS_UNVERIFIED — активна SMS сесия, декларирана от потребителя (провери в системата на общината)
 * EXPIRED            — имало е плащане, изтекло преди ≤ 60 мин
 * NOT_PAID           — няма плащане
 */
export type InspectorVerdict = 'PAID' | 'PAID_SMS_UNVERIFIED' | 'EXPIRED' | 'NOT_PAID';

export interface InspectorCheckResult {
  /** Нормализиран номер, който е проверен. */
  plate: string;
  plateDisplay: string;
  checkedAt: string;
  verdict: InspectorVerdict;
  /** Най-релевантната сесия (активна или последната изтекла). null при NOT_PAID. */
  session: {
    zone: ZoneSummary;
    method: PaymentMethod;
    startAt: string;
    endAt: string;
    verified: boolean;
    isDemo: boolean;
  } | null;
}

/* ───────────── Публична конфигурация ───────────── */

export interface PublicConfig {
  /** DEMO_MODE=true или няма Stripe ключ. */
  demoMode: boolean;
  paymentProvider: 'MOCK' | 'STRIPE';
  /** DEMO_IGNORE_SCHEDULE=true → всички активни зони се смятат за платени. */
  ignoreSchedule: boolean;
  timeZone: 'Europe/Sofia';
  /** Сървърно време (ISO) — клиентът смята отместване спрямо часовника на телефона. */
  serverNow: string;
  /** Празници за текущата и следващата година (за изчисление офлайн). */
  holidays: HolidayDTO[];
  /** Точка за „Демо локация“ (център на София, вътре в Синя зона). */
  demoLocation: LatLng;
}
