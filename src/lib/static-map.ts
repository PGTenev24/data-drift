// Статична карта за устройства без WebGL2: една картинка от публичния ArcGIS Export Map
// (World_Street_Map MapServer /export) + зоните, нарисувани отгоре като SVG в същата проекция.
// Чист модул — сметките се тестват във Node.

import { lngLatToWebMercator, webMercatorToLngLat } from '@/lib/arcgis-geometry';
import { PUBLIC_TILE_SERVICE } from '@/lib/basemap';
import type { LatLng, ZoneGeometry } from '@/types/geo';

/** Метри на пиксел при приближение 0 (Web Mercator, плочки 256 px). */
const RESOLUTION_Z0 = 156543.03392804097;
/** Export Map приема картинки до 4096 px; държим се по-скромно. */
const MAX_IMAGE_PX = 2048;

/** Източниците на слоя World Street Map (copyrightText от услугата) — показват се под картинката. */
export const STREET_MAP_SOURCES =
  'Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, (c) OpenStreetMap contributors, and the GIS User Community';

export interface StaticView {
  /** [xmin, ymin, xmax, ymax] в Web Mercator (метри). */
  bbox: [number, number, number, number];
  width: number;
  height: number;
}

/** Изгледът: център и приближение, както при интерактивната карта, за дадения размер в CSS пиксели. */
export function staticView(center: LatLng, zoom: number, width: number, height: number): StaticView {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const res = RESOLUTION_Z0 / 2 ** zoom;
  const [x, y] = lngLatToWebMercator(center.lng, center.lat);
  return { bbox: [x - (w / 2) * res, y - (h / 2) * res, x + (w / 2) * res, y + (h / 2) * res], width: w, height: h };
}

/**
 * Адресът на картинката. `pixelRatio` (devicePixelRatio) дава остра картинка на телефони;
 * картинката се смалява пропорционално, ако надхвърли MAX_IMAGE_PX.
 */
export function exportMapUrl(view: StaticView, pixelRatio = 1, service = PUBLIC_TILE_SERVICE): string {
  const ratio = Math.max(1, Math.min(pixelRatio, 2, MAX_IMAGE_PX / view.width, MAX_IMAGE_PX / view.height));
  const params = new URLSearchParams({
    bbox: view.bbox.map((n) => n.toFixed(2)).join(','),
    bboxSR: '3857',
    imageSR: '3857',
    size: `${Math.round(view.width * ratio)},${Math.round(view.height * ratio)}`,
    dpi: String(Math.round(96 * ratio)),
    format: 'png',
    transparent: 'false',
    f: 'image',
  });
  return `${service}/export?${params.toString()}`;
}

/** [lng, lat] → пиксел в картинката (x надясно, y надолу), в CSS пиксели. */
export function toPixel(view: StaticView, lng: number, lat: number): [number, number] {
  const [x, y] = lngLatToWebMercator(lng, lat);
  const [xmin, ymin, xmax, ymax] = view.bbox;
  return [((x - xmin) / (xmax - xmin)) * view.width, ((ymax - y) / (ymax - ymin)) * view.height];
}

/** SVG path за зоната (всички пръстени; дупките се изрязват с fill-rule="evenodd"). */
export function zonePath(view: StaticView, geometry: ZoneGeometry): string {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons
    .flatMap((rings) =>
      rings.map(
        (ring) =>
          ring
            .map(([lng, lat], i) => {
              const [px, py] = toPixel(view, lng, lat);
              return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`;
            })
            .join(' ') + ' Z',
      ),
    )
    .join(' ');
}

/** Дали точката (в пиксели) е в картинката. */
export const insideView = (view: StaticView, [px, py]: [number, number]) =>
  px >= 0 && py >= 0 && px <= view.width && py <= view.height;

// ---- Навигация по статичната карта (чисти сметки; пикселите са CSS пиксели на изгледа) ----

export const MIN_ZOOM = 5;
export const MAX_ZOOM = 19;
/** Крачка на стрелките: част от размера на изгледа. */
export const PAN_STEP_FRACTION = 0.4;

export interface MapPosition {
  center: LatLng;
  zoom: number;
}

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Метри на пиксел при дробно приближение. */
const resolution = (zoom: number) => RESOLUTION_Z0 / 2 ** zoom;
/** Web Mercator не стига до полюсите. */
const MAX_Y = 20037508.34;

function centerFromMeters(x: number, y: number): LatLng {
  const [lng, lat] = webMercatorToLngLat(x, Math.max(-MAX_Y, Math.min(MAX_Y, y)));
  return { lat, lng };
}

/**
 * Мести центъра с (dx, dy) пиксела: положително dx — центърът отива на изток (надясно),
 * положително dy — на юг (надолу по екрана). Влаченето на картата с пръст с (px, py) е panByPixels(…, -px, -py).
 */
export function panByPixels(center: LatLng, zoom: number, dx: number, dy: number): LatLng {
  const res = resolution(zoom);
  const [x, y] = lngLatToWebMercator(center.lng, center.lat);
  return centerFromMeters(x + dx * res, y - dy * res);
}

/** Приближава/отдалечава така, че точката под пиксела `anchor` (спрямо горния ляв ъгъл) да остане на място. */
export function zoomAround(
  center: LatLng,
  zoom: number,
  newZoom: number,
  anchor: { x: number; y: number },
  width: number,
  height: number,
): MapPosition {
  const target = clampZoom(newZoom);
  const oldRes = resolution(zoom);
  const newRes = resolution(target);
  const ox = anchor.x - width / 2;
  const oy = anchor.y - height / 2;
  const [cx, cy] = lngLatToWebMercator(center.lng, center.lat);
  // Точката под котвата (метри): център + отместване × старата резолюция (y на екрана е надолу).
  const px = cx + ox * oldRes;
  const py = cy - oy * oldRes;
  return { center: centerFromMeters(px - ox * newRes, py + oy * newRes), zoom: target };
}

/** Стрелките: мести центъра с част от размера на изгледа; dirX/dirY са -1, 0 или 1 (надясно/надолу = 1). */
export function panByFraction(
  center: LatLng,
  zoom: number,
  width: number,
  height: number,
  dirX: number,
  dirY: number,
  fraction = PAN_STEP_FRACTION,
): LatLng {
  return panByPixels(center, zoom, dirX * width * fraction, dirY * height * fraction);
}

/** CSS трансформация на показаната картинка: translate(tx, ty) scale(s), начало горе вляво. */
export interface ViewTransform {
  tx: number;
  ty: number;
  s: number;
}

/** Новият център и приближение, към които води трансформацията на картинка, нарисувана за (center, zoom). */
export function positionFromTransform(
  center: LatLng,
  zoom: number,
  width: number,
  height: number,
  t: ViewTransform,
): MapPosition {
  // Точката от картинката, която е в средата на екрана.
  const qx = (width / 2 - t.tx) / t.s;
  const qy = (height / 2 - t.ty) / t.s;
  return {
    center: panByPixels(center, zoom, qx - width / 2, qy - height / 2),
    zoom: clampZoom(zoom + Math.log2(t.s)),
  };
}
