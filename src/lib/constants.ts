import type { LatLng } from '@/types/geo';
import type { ZoneColorKey } from '@/types/domain';

export const TIME_ZONE = 'Europe/Sofia' as const;

/** Точка за „Демо локация“ — пл. „Света Неделя“, вътре в Синя зона, София. */
export const DEMO_LOCATION: LatLng = { lat: 42.6966, lng: 23.321 };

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
  zonesCache: 'pbg:zones',
  notified: (sessionId: string, minutes: number) => `pbg:notified:${sessionId}:${minutes}`,
  installDismissed: 'pbg:installDismissed',
} as const;

export const LANG_COOKIE = 'pbg_lang';

/** Основата на картата: публичната ArcGIS карта на Esri „World Street Map“ (без API ключ). */
export const BASEMAP = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  attribution:
    'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors, GIS User Community',
  maxZoom: 19,
} as const;
