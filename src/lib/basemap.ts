// Единствен източник за подложката на картата (Esri ArcGIS „World Street Map“).
// Модулът е чист и безопасен за клиента — ключът се подава отвън, никога не е в кода.

/** Публични плочки — само за разработка и демо (условията на Esri изискват ключ за реална употреба). */
const PUBLIC_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
/** Официалната услуга с ArcGIS API ключ (безплатен ArcGIS Developer акаунт). */
const KEYED_TILES =
  'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

/** Източниците от официалния copyrightText на слоя. */
const ESRI_SOURCES =
  'Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, and the GIS User Community';

/** Задължителната атрибуция — еднаква и за двете карти. */
export const BASEMAP_ATTRIBUTION =
  '<a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Powered by Esri</a> | ' +
  `${ESRI_SOURCES} | ` +
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

export interface Basemap {
  url: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom: number;
  /** true — ползва се ключ; false — публичните плочки за демо. */
  keyed: boolean;
}

/** Подложката според ключа (null/празен → публичните плочки за демо). */
export function resolveBasemap(apiKey: string | null | undefined): Basemap {
  const key = apiKey?.trim();
  const base = { attribution: BASEMAP_ATTRIBUTION, maxZoom: 19, maxNativeZoom: 19 };
  if (!key) return { ...base, url: PUBLIC_TILES, keyed: false };
  return { ...base, url: `${KEYED_TILES}?token=${encodeURIComponent(key)}`, keyed: true };
}

/** Подложка по подразбиране (без ключ) — за тестове и резервен вариант. */
export const BASEMAP: Basemap = resolveBasemap(null);
