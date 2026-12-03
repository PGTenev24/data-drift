'use client';

// Основната карта: ArcGIS Maps SDK for JavaScript (MapView + GraphicsLayer).
// Зарежда се само в браузъра (LazyMap → next/dynamic с ssr: false).

import EsriMap from '@arcgis/core/Map.js';
import Graphic from '@arcgis/core/Graphic.js';
import Circle from '@arcgis/core/geometry/Circle.js';
import Point from '@arcgis/core/geometry/Point.js';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol.js';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol.js';
import TextSymbol from '@arcgis/core/symbols/TextSymbol.js';
import EsriMapView from '@arcgis/core/views/MapView.js';
import { useEffect, useRef, useState } from 'react';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useI18n } from '@/i18n/client';
import { useBasemap } from '@/components/map/BasemapProvider';
import { applyBasemapTheme, createBasemap, createOsmCredit, scaleForZoom, setArcgisLocale } from '@/components/map/arcgis';
import { zoneShortLabel } from '@/components/zone/labels';
import { geoJsonToArcgis } from '@/lib/arcgis-geometry';
import { ZONE_COLORS } from '@/lib/constants';
import { labelPoint } from '@/lib/geo';
import type { Locale, ZoneDTO } from '@/types/domain';
import type { LatLng, ZoneGeometry } from '@/types/geo';

export interface MapFocus {
  center: LatLng;
  zoom: number;
  /** Картата се мести само когато ключът се смени (не при всяко GPS обновление). */
  key: string;
}

export interface MapViewProps {
  zones: ZoneDTO[];
  selectedId: string | null;
  userPoint: LatLng | null;
  userAccuracy?: number | null;
  focus: MapFocus;
  ariaLabel: string;
  youAreHere: string;
  onSelectZone?: (zone: ZoneDTO) => void;
  onTilesFailed?: () => void;
  /** Картата не може да тръгне (SDK-то/MapView гръмна, view.when() отказа, загубен WebGL контекст) → запасен вариант. */
  onUnavailable?: () => void;
}

/** Текстовите етикети се показват от това приближение нагоре — по-надолу се слепват. */
export const LABEL_MIN_ZOOM = 14;

const USER_COLOR = '#1749c9';

/** Зоната като ArcGIS полигони (MultiPolygon → по един полигон за всяка част). */
function zonePolygons(g: ZoneGeometry): Polygon[] {
  const parts = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return parts.map((coordinates) => Polygon.fromJSON(geoJsonToArcgis({ type: 'Polygon', coordinates })));
}

function fillSymbol(zone: ZoneDTO, selected: boolean, dark: boolean) {
  const c = ZONE_COLORS[zone.color];
  return new SimpleFillSymbol({
    color: hexWithAlpha(c.bg, selected ? 0.45 : 0.26),
    outline: { color: dark ? c.darkBorder : c.bg, width: selected ? 3.75 : 1.9 },
  });
}

/** Етикет „Синя 3“ върху цвета на зоната; избраната е по-голяма и с контур. */
function labelSymbol(zone: ZoneDTO, locale: Locale, selected: boolean, dark: boolean) {
  const c = ZONE_COLORS[zone.color];
  return new TextSymbol({
    text: zoneShortLabel(zone, locale),
    color: c.text,
    backgroundColor: c.bg,
    borderLineColor: selected ? (dark ? '#ffffff' : '#111111') : '#ffffff',
    borderLineSize: selected ? 2 : 1,
    font: { size: selected ? 12.5 : 11, weight: 'bold' },
    horizontalAlignment: 'center',
    verticalAlignment: 'middle',
  });
}

function hexWithAlpha(hex: string, alpha: number): [number, number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

export default function MapView({
  zones,
  selectedId,
  userPoint,
  userAccuracy,
  focus,
  ariaLabel,
  youAreHere,
  onSelectZone,
  onTilesFailed,
  onUnavailable,
}: MapViewProps) {
  const { t, locale } = useI18n();
  const basemapConfig = useBasemap();
  const dark = useResolvedTheme() === 'dark';
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  // Обектите на SDK-то живеят извън React — създават се веднъж за монтирането.
  const sdk = useRef<{
    view: EsriMapView;
    zonesLayer: GraphicsLayer;
    labelsLayer: GraphicsLayer;
    selectedLabelLayer: GraphicsLayer;
    userLayer: GraphicsLayer;
  } | null>(null);
  const latest = useRef({ onSelectZone, onTilesFailed, onUnavailable, zones, focus, youAreHere });
  useEffect(() => {
    latest.current = { onSelectZone, onTilesFailed, onUnavailable, zones, focus, youAreHere };
  });

  // Картата: създава се веднъж (и при смяна на подложката/езика, които са редки).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Картата се създава един такт по-късно: при двойното монтиране в React Strict Mode (при разработка)
    // първото монтиране се отменя веднага и SDK-то не започва да зарежда подложка, която после да прекъсне.
    let dispose: (() => void) | undefined;
    let stopped = false;
    const unavailable = () => {
      if (!stopped) latest.current.onUnavailable?.();
    };
    const timer = window.setTimeout(() => {
      try {
        dispose = createMap(container);
      } catch {
        unavailable(); // SDK-то не успя да създаде картата (напр. няма WebGL2) → запасен вариант
      }
    }, 0);
    // Загубен WebGL контекст (драйвер, много раздели) → запасен вариант. Събитието не „балонира“, затова capture.
    const onContextLost = () => unavailable();
    container.addEventListener('webglcontextlost', onContextLost, true);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      container.removeEventListener('webglcontextlost', onContextLost, true);
      try {
        dispose?.();
      } catch {
        /* унищожаването на развалена карта не бива да чупи страницата */
      }
    };

    function createMap(container: HTMLDivElement) {
      setArcgisLocale(locale);
      const basemap = createBasemap(basemapConfig, locale);
      const zonesLayer = new GraphicsLayer({ id: 'zones' });
      // Етикетите се виждат само от LABEL_MIN_ZOOM нагоре; етикетът на избраната зона — винаги.
      const labelsLayer = new GraphicsLayer({ id: 'labels', minScale: scaleForZoom(LABEL_MIN_ZOOM - 0.5) });
      const selectedLabelLayer = new GraphicsLayer({ id: 'selected-label' });
      const userLayer = new GraphicsLayer({ id: 'user' });
      const map = new EsriMap({ basemap, layers: [zonesLayer, labelsLayer, selectedLabelLayer, userLayer] });
      const { center, zoom } = latest.current.focus;
      const view = new EsriMapView({
        container,
        map,
        center: [center.lng, center.lat],
        zoom,
        constraints: { maxZoom: basemapConfig.maxZoom, minZoom: 5, rotationEnabled: false },
        popupEnabled: false,
      });
      view.ui.add(createOsmCredit(), 'bottom-right');
      sdk.current = { view, zonesLayer, labelsLayer, selectedLabelLayer, userLayer };

      // Подложката не се зарежда (офлайн, блокиран адрес) → съобщение над картата.
      // Грешка от вече унищожена карта (напр. двойното монтиране в React Strict Mode при разработка) не се брои.
      let alive = true;
      const failed = () => {
        if (alive && !view.destroyed) latest.current.onTilesFailed?.();
      };
      basemap.load().catch(failed);
      const errHandle = view.on('layerview-create-error', failed);

      // Клик/докосване по зона или етикет → избор; по точката „Ти си тук“ → надпис.
      const clickHandle = view.on('click', async (event) => {
        const res = await view.hitTest(event, { include: [userLayer, selectedLabelLayer, labelsLayer, zonesLayer] });
        for (const r of res.results) {
          if (r.type !== 'graphic') continue;
          const attrs = r.graphic.attributes as { zoneId?: string; user?: boolean } | null;
          if (attrs?.user) {
            void view.openPopup({ title: latest.current.youAreHere, location: r.graphic.geometry as Point });
            return;
          }
          const zone = attrs?.zoneId ? latest.current.zones.find((z) => z.id === attrs.zoneId) : null;
          if (zone) {
            latest.current.onSelectZone?.(zone);
            return;
          }
        }
      });

      // Атрибуцията на Esri на тесен екран се пренася на няколко реда → кредитът на OSM се вдига над нея, за да не се застъпват.
      let resizeObserver: ResizeObserver | null = null;
      const watchAttribution = () => {
        const attribution = container.querySelector<HTMLElement>('.esri-attribution');
        if (!attribution || typeof ResizeObserver === 'undefined') return;
        resizeObserver = new ResizeObserver(() =>
          container.style.setProperty('--attribution-height', `${Math.ceil(attribution.getBoundingClientRect().height)}px`),
        );
        resizeObserver.observe(attribution);
      };

      void view.when(
        () => {
          if (!alive) return;
          watchAttribution();
          setReady(true);
        },
        () => alive && unavailable(), // view.when() отказа (напр. WebGL2 липсва) → запасен вариант
      );
      return () => {
        alive = false;
        resizeObserver?.disconnect();
        setReady(false);
        errHandle.remove();
        clickHandle.remove();
        sdk.current = null;
        view.destroy();
      };
    }
    // Само подложката и езикът пресъздават картата; останалото се обновява отделно.
  }, [basemapConfig, locale]);

  // Тъмна/светла тема на плочките.
  useEffect(() => {
    const view = sdk.current?.view;
    if (view?.map?.basemap) applyBasemapTheme(view.map.basemap, dark);
  }, [dark, ready]);

  // Зоните и етикетите: прерисуват се само при смяна на зоните, избора, темата или езика.
  useEffect(() => {
    const s = sdk.current;
    if (!s) return;
    const fills: Graphic[] = [];
    const labels: Graphic[] = [];
    let selectedLabel: Graphic | null = null;
    for (const zone of zones) {
      const selected = zone.id === selectedId;
      const attributes = { zoneId: zone.id };
      for (const geometry of zonePolygons(zone.polygon)) {
        fills.push(new Graphic({ geometry, symbol: fillSymbol(zone, selected, dark), attributes }));
      }
      const at = labelPoint(zone.polygon);
      const label = new Graphic({
        geometry: new Point({ longitude: at.lng, latitude: at.lat }),
        symbol: labelSymbol(zone, locale, selected, dark),
        attributes,
      });
      if (selected) selectedLabel = label;
      else labels.push(label);
    }
    // Избраната зона се рисува последна → контурът ѝ е отгоре.
    fills.sort((a, b) => Number(a.attributes.zoneId === selectedId) - Number(b.attributes.zoneId === selectedId));
    s.zonesLayer.removeAll();
    s.zonesLayer.addMany(fills);
    s.labelsLayer.removeAll();
    s.labelsLayer.addMany(labels);
    s.selectedLabelLayer.removeAll();
    if (selectedLabel) s.selectedLabelLayer.add(selectedLabel);
  }, [zones, selectedId, dark, locale, ready]);

  // „Ти си тук“: точка и кръг на точността.
  useEffect(() => {
    const s = sdk.current;
    if (!s) return;
    s.userLayer.removeAll();
    if (!userPoint) return;
    const center = new Point({ longitude: userPoint.lng, latitude: userPoint.lat });
    if (userAccuracy && userAccuracy < 500) {
      s.userLayer.add(
        new Graphic({
          geometry: new Circle({ center, radius: Math.max(5, userAccuracy), radiusUnit: 'meters' }),
          symbol: new SimpleFillSymbol({ color: hexWithAlpha(USER_COLOR, 0.12), outline: { color: USER_COLOR, width: 0.75 } }),
        }),
      );
    }
    s.userLayer.add(
      new Graphic({
        geometry: center,
        symbol: new SimpleMarkerSymbol({ color: USER_COLOR, size: 15, outline: { color: '#ffffff', width: 2.25 } }),
        attributes: { user: true },
      }),
    );
  }, [userPoint, userAccuracy, ready]);

  // Преместване на картата само когато се смени ключът на фокуса.
  const firstFocus = useRef(true);
  useEffect(() => {
    const view = sdk.current?.view;
    if (!view || !ready) return;
    if (firstFocus.current) {
      firstFocus.current = false;
      return; // началният изглед вече е зададен при създаването
    }
    const { center, zoom } = latest.current.focus;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    view
      .goTo({ center: [center.lng, center.lat], zoom }, { animate: !reduce, duration: 600 })
      .catch(() => undefined); // прекъснато от потребителя — не е грешка
  }, [focus.key, ready]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="arcgis-map h-full w-full"
        role="region"
        aria-label={ariaLabel}
        data-map-ready={ready ? 'true' : 'false'}
      />
      {/* Зоните и като бутони — за клавиатура и екранни четци (виждат се при фокус). */}
      <nav aria-label={t('map.zonesOnMap')} className="map-zone-buttons">
        <ul>
          {zones.map((z) => (
            <li key={z.id}>
              <button type="button" aria-pressed={z.id === selectedId} onClick={() => onSelectZone?.(z)}>
                {zoneShortLabel(z, locale)}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
