// Общата част на двете карти (основната и редакторът на зони): MapLibre GL JS + OpenFreeMap.
// Модулът импортира библиотеката и нейния CSS, затова се зарежда само в браузъра и само на страниците с карта
// (през next/dynamic с ssr: false от LazyMap и ZoneEditor) — глобалният пакет остава без нея.

import 'maplibre-gl/dist/maplibre-gl.css';
import { Map as MapLibreMap, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import {
  basemapStyleUrl,
  buildStyle,
  emptyBaseStyle,
  localizeLabels,
  MAX_ZOOM,
  MIN_ZOOM,
  USER_SOURCE,
  splitZoneFeatures,
  ZONE_LABELS_SOURCE,
  ZONES_SOURCE,
  type BuildStyleOptions,
  type MapFeatureCollection,
} from '@/lib/map-style';
import type { Locale } from '@/types/domain';
import type { LatLng } from '@/types/geo';

// Работникът на MapLibre е самостоятелен файл. Библиотеката го търси до себе си (import.meta.url), което след
// пакетиране не съществува → „Worker failed to load“. new URL(…, import.meta.url) кара Next да го копира като
// статичен ресурс и дава верния адрес.
setWorkerUrl(new URL('../../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

export { MapLibreMap };
export { Popup } from 'maplibre-gl';

const baseStyles = new Map<string, Promise<StyleSpecification | null>>();

/** Стилът на OpenFreeMap — светъл или тъмен (по веднъж за страницата). null → не може да се свали (офлайн) → само зоните върху сив фон. */
export function loadBaseStyle(dark: boolean): Promise<StyleSpecification | null> {
  const url = basemapStyleUrl(dark);
  let p = baseStyles.get(url);
  if (!p) {
    p = fetch(url, { signal: AbortSignal.timeout(10_000) })
      .then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : null))
      .catch(() => null)
      .then((style) => {
        if (!style) baseStyles.delete(url); // следващото създаване на карта опитва пак
        return style;
      });
    baseStyles.set(url, p);
  }
  return p;
}

export interface CreateMapOptions extends Omit<BuildStyleOptions, 'locale'> {
  locale: Locale;
  container: HTMLElement;
  center: LatLng;
  zoom: number;
  ariaLabel: string;
}

/** Създава картата: само влачене, колелце, щипване и клавиатура — без завъртане и наклон. */
export async function createMap(
  o: CreateMapOptions,
  isCancelled: () => boolean,
): Promise<{ map: MapLibreMap; baseOk: boolean; styleReady: Promise<void> } | null> {
  const base = await loadBaseStyle(o.dark);
  if (isCancelled()) return null;
  const style = buildStyle(base ?? emptyBaseStyle(o.dark), o);
  const map = new MapLibreMap({
    container: o.container,
    style,
    center: [o.center.lng, o.center.lat],
    zoom: o.zoom,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    maxPitch: 0,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    renderWorldCopies: false,
    // Авторството е наше (MapAttribution) — винаги видимо и без „компактен“ режим.
    attributionControl: false,
    fadeDuration: 120,
  });
  // Готова за работа = стилът и нашите слоеве са заредени (style.load). Събитието load чака и всички плочки от мрежата:
  // на бавен интернет или слаб телефон това са секунди, през които зоните вече могат да се избират.
  // Чакаме и източника на зоните (GeoJSON, обработва се локално): без него кликът по зона още не намира нищо.
  const styleReady = new Promise<void>((resolve) => {
    const zonesReady = () => !map.getSource(ZONES_SOURCE) || map.isSourceLoaded(ZONES_SOURCE);
    map.once('style.load', () => {
      if (zonesReady()) return resolve();
      const onData = () => {
        if (!zonesReady()) return;
        map.off('sourcedata', onData);
        resolve();
      };
      map.on('sourcedata', onData);
    });
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.getCanvas().setAttribute('aria-label', o.ariaLabel);
  return { map, baseOk: !!base, styleReady };
}

/**
 * Смяна на подложката (светла ↔ тъмна) на живата карта: целият стил се прави наново с `buildStyle`
 * (зоните, български надписи, избраната зона), после се връща „Ти си тук“. false → стилът не се свали (офлайн) — картата остава както е.
 */
export async function swapBasemap(
  map: MapLibreMap,
  options: () => Omit<CreateMapOptions, 'container' | 'center' | 'zoom' | 'ariaLabel'>,
  isCancelled: () => boolean,
  onLoaded: () => void,
): Promise<boolean> {
  const dark = options().dark;
  const base = await loadBaseStyle(dark);
  if (isCancelled()) return false;
  // Опциите се четат СЛЕД свалянето на стила: избрана зона, език и зони, сменени междувременно, не се губят.
  // Офлайн → празната подложка в правилния цвят (както при създаването), вместо картата да остане в старата тема.
  map.once('style.load', onLoaded);
  try {
    map.setStyle(buildStyle(base ?? emptyBaseStyle(dark), options()), { diff: false });
  } catch {
    // Стилът не се прие → картата остава със стария; ефектите не бива да останат „на пауза“ завинаги.
    map.off('style.load', onLoaded);
    onLoaded();
    return false;
  }
  return !!base;
}

/** Слага данните за „Ти си тук“ (след смяна на стила източникът е нов и празен). */
export function setUserData(map: MapLibreMap, data: unknown) {
  (map.getSource(USER_SOURCE) as GeoJSONSource | undefined)?.setData(data as never);
}

/** Нови данни за зоните: полигоните и надписите отиват в двата им източника. */
export function setZonesData(map: MapLibreMap, fc: MapFeatureCollection) {
  const { zones, labels } = splitZoneFeatures(fc);
  (map.getSource(ZONES_SOURCE) as GeoJSONSource | undefined)?.setData(zones as never);
  (map.getSource(ZONE_LABELS_SOURCE) as GeoJSONSource | undefined)?.setData(labels as never);
}

/** Смяна на езика на надписите на живата карта (без да се пресъздава). */
export function applyLabelLocale(map: MapLibreMap, locale: Locale) {
  const layers = map.getStyle().layers;
  const next = localizeLabels(layers, locale);
  next.forEach((layer, i) => {
    if (layer !== layers[i] && layer.type === 'symbol' && layer.layout?.['text-field']) {
      map.setLayoutProperty(layer.id, 'text-field', layer.layout['text-field']);
    }
  });
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
