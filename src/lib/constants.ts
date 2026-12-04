import type { LatLng } from '@/types/geo';
import type { ZoneColorKey } from '@/types/domain';

export const TIME_ZONE = 'Europe/Sofia' as const;

/**
 * Точка за „Демо локация“ — в центъра на София, ул. „Граф Игнатиев“ при пл. „Славейков“, вътре в
 * „Синя зона – Подзона 4“ (82 m от ръба ѝ — повече от GPS_TOLERANCE_METERS, затова съседна подзона не я „хваща“).
 * tests/geo.test.ts проверява, че точката е точно в тази една зона.
 */
export const DEMO_LOCATION: LatLng = { lat: 42.693, lng: 23.3247 };

/** Основният град: началният изглед на картата — центърът на Бургас с брега и Морската градина. */
export const HOME_CITY = { slug: 'burgas', center: { lat: 42.4965, lng: 27.4765 } as LatLng, zoom: 15 } as const;

/** Център на България — за картата, когато няма избран град. */
export const BULGARIA_CENTER: LatLng = { lat: 42.7339, lng: 25.4858 };

/** Граници на България (за проверка на полигони). */
export const BG_BOUNDS = { minLng: 22.3, maxLng: 28.7, minLat: 41.2, maxLat: 44.3 } as const;

export const MAX_VEHICLES = 10;
/** PENDING плащане, по-старо от това, се смята за отказано. */
export const PENDING_TTL_MINUTES = 35;
/** Контрольорът вижда „изтекло“, ако е изтекло преди най-много толкова минути. */
export const INSPECTOR_EXPIRED_WINDOW_MINUTES = 60;
/** Толеранс при проверка дали GPS точката е в зоната. */
export const GPS_TOLERANCE_METERS = 30;
/** Минимална сума при Stripe. */
export const STRIPE_MIN_CENTS = 50;
/** Колко дълго стои банерът „Не изпрати SMS-а? Отмени“. */
export const SMS_UNDO_MS = 2 * 60 * 1000;
export const STEP_CHOICES = [15, 30, 60] as const;

export interface ZoneColor {
  /** Плътен фон (етикет, бутон). */
  bg: string;
  /** Текст върху фона (контраст ≥ 4.5). */
  text: string;
  /** Рамка на картата в тъмна тема. */
  darkBorder: string;
}

export const ZONE_COLORS: Record<ZoneColorKey, ZoneColor> = {
  blue: { bg: '#1D4ED8', text: '#FFFFFF', darkBorder: '#60A5FA' },
  green: { bg: '#15803D', text: '#FFFFFF', darkBorder: '#4ADE80' },
  yellow: { bg: '#FACC15', text: '#1A1A1A', darkBorder: '#FACC15' },
  red: { bg: '#B91C1C', text: '#FFFFFF', darkBorder: '#F87171' },
  orange: { bg: '#FB923C', text: '#1A1A1A', darkBorder: '#FB923C' },
  purple: { bg: '#7E22CE', text: '#FFFFFF', darkBorder: '#C084FC' },
};

export const ZONE_COLOR_KEYS = Object.keys(ZONE_COLORS) as ZoneColorKey[];

/** Ключове в localStorage. */
export const STORAGE = {
  lastVehicleId: 'pbg:lastVehicleId',
  lastMinutes: 'pbg:lastMinutes',
  lastMethod: 'pbg:lastMethod',
  theme: 'pbg:theme',
  textSize: 'pbg:text',
  accent: 'pbg:accent',
  zonesCache: 'pbg:zones',
  notified: (sessionId: string, minutes: number) => `pbg:notified:${sessionId}:${minutes}`,
  installDismissed: 'pbg:installDismissed',
  /** Началният екран е показан в тази сесия (sessionStorage). */
  splashSeen: 'pbg:splashSeen',
} as const;

export const LANG_COOKIE = 'pbg_lang';
