// Единствен източник за подложката на картата (Esri, ArcGIS Maps SDK for JavaScript).
// Модулът е чист и безопасен за клиента: само данни, без импорт от SDK-то. Ключът се подава отвън
// (от .env на сървъра), никога не е в кода. Самите слоеве се правят в src/components/map/arcgis.ts.

import type { Locale } from '@/types/domain';

/**
 * Публичният слой „World Street Map“ — работи без ключ, само за разработка и демо.
 * Esri го води „In mature support; no longer updated“; за публично пускане е нужен акаунт и ключ.
 */
export const PUBLIC_TILE_SERVICE =
  'https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer';

/** Официалният Basemap Styles service (иска ArcGIS ключ — без него връща 499 „Token Required“). */
export const BASEMAP_STYLE_ID = 'arcgis/streets';

/** Връзка към авторските права на OpenStreetMap (слоят на Esri ползва OSM данни, зоните в Бургас също). */
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/** Най-голямото приближение на картите. */
export const MAX_ZOOM = 19;

export type Basemap =
  | {
      kind: 'tiles';
      /** false — публичните плочки за демо. */
      keyed: false;
      serviceUrl: string;
      maxZoom: number;
    }
  | {
      kind: 'style';
      /** true — официалният стил с ключ. */
      keyed: true;
      styleId: string;
      apiKey: string;
      maxZoom: number;
    };

/** Подложката според ключа (null/празен → публичните плочки за демо). */
export function resolveBasemap(apiKey: string | null | undefined): Basemap {
  const key = apiKey?.trim();
  if (!key) return { kind: 'tiles', keyed: false, serviceUrl: PUBLIC_TILE_SERVICE, maxZoom: MAX_ZOOM };
  return { kind: 'style', keyed: true, styleId: BASEMAP_STYLE_ID, apiKey: key, maxZoom: MAX_ZOOM };
}

/** Езикът на надписите в стила с ключ (Basemap Styles service поддържа bg и en). */
export const basemapLanguage = (locale: Locale): 'bg' | 'en' => (locale === 'en' ? 'en' : 'bg');

/** Подложка по подразбиране (без ключ) — за тестове и резервен вариант. */
export const BASEMAP: Basemap = resolveBasemap(null);
