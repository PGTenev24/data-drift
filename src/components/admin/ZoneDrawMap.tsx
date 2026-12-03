'use client';

// Редактор на зона: чертане и редакция на полигон със SketchViewModel на ArcGIS Maps SDK for JavaScript.
// В базата остава GeoJSON Polygon ([lng, lat], WGS84) — превръщането е в src/lib/arcgis-geometry.ts.

import EsriMap from '@arcgis/core/Map.js';
import Graphic from '@arcgis/core/Graphic.js';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import * as webMercatorUtils from '@arcgis/core/geometry/support/webMercatorUtils.js';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer.js';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol.js';
import EsriMapView from '@arcgis/core/views/MapView.js';
import SketchViewModel from '@arcgis/core/widgets/Sketch/SketchViewModel.js';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useBasemap } from '@/components/map/BasemapProvider';
import { applyBasemapTheme, createBasemap, createOsmCredit, setArcgisLocale } from '@/components/map/arcgis';
import { arcgisToGeoJson, geoJsonToArcgis, type ArcgisPolygonJson } from '@/lib/arcgis-geometry';
import { ZONE_COLORS } from '@/lib/constants';
import type { ZoneColorKey, ZoneDTO } from '@/types/domain';
import type { GeoJsonPolygon, LatLng, ZoneGeometry } from '@/types/geo';

export interface ZoneDrawMapProps {
  polygon: ZoneGeometry | null;
  color: ZoneColorKey;
  /** Другите зони на общината — бледо, само за ориентир. */
  others: ZoneDTO[];
  center: LatLng;
  zoom: number;
  /** Увеличава се при „Начертай“ / „Начертай наново“. */
  drawKey: number;
  onChange: (polygon: GeoJsonPolygon) => void;
  ariaLabel: string;
  /** Картата не може да тръгне (SDK-то гръмна, view.when() отказа, загубен WebGL контекст) → текстово поле. */
  onUnavailable?: () => void;
}

const keyOf = (g: GeoJsonPolygon) => JSON.stringify(g.coordinates);

function hexWithAlpha(hex: string, alpha: number): [number, number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

const editSymbol = (color: ZoneColorKey) =>
  new SimpleFillSymbol({
    color: hexWithAlpha(ZONE_COLORS[color].bg, 0.3),
    outline: { color: ZONE_COLORS[color].bg, width: 3 },
  });

/** GeoJSON → полигон в проекцията на картата (Web Mercator), за да го редактира SketchViewModel. */
function toViewPolygon(g: GeoJsonPolygon): Polygon {
  return webMercatorUtils.geographicToWebMercator(Polygon.fromJSON(geoJsonToArcgis(g))) as Polygon;
}

export default function ZoneDrawMap({
  polygon,
  color,
  others,
  center,
  zoom,
  drawKey,
  onChange,
  ariaLabel,
  onUnavailable,
}: ZoneDrawMapProps) {
  const { locale } = useI18n();
  const basemapConfig = useBasemap();
  const dark = useResolvedTheme() === 'dark';
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const sdk = useRef<{ view: EsriMapView; othersLayer: GraphicsLayer; sketchLayer: GraphicsLayer; svm: SketchViewModel } | null>(
    null,
  );
  /** Последният полигон, изпратен от картата — за да не го рисуваме наново, когато се върне през props. */
  const emitted = useRef<string | null>(null);
  const latest = useRef({ onChange, onUnavailable, color, polygon, center, zoom });
  useEffect(() => {
    latest.current = { onChange, onUnavailable, color, polygon, center, zoom };
  });

  // Картата и SketchViewModel — веднъж за монтирането (и при смяна на подложката/езика).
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
        unavailable();
      }
    }, 0);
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
      const othersLayer = new GraphicsLayer({ id: 'others' });
      const sketchLayer = new GraphicsLayer({ id: 'sketch' });
      const map = new EsriMap({ basemap: createBasemap(basemapConfig, locale), layers: [othersLayer, sketchLayer] });
      const start = latest.current;
      const view = new EsriMapView({
        container,
        map,
        center: [start.center.lng, start.center.lat],
        zoom: start.zoom,
        constraints: { maxZoom: basemapConfig.maxZoom, minZoom: 5, rotationEnabled: false },
        popupEnabled: false,
      });
      view.ui.add(createOsmCredit(), 'bottom-right');

      const svm = new SketchViewModel({
        view,
        layer: sketchLayer,
        polygonSymbol: editSymbol(start.color),
        // Само местене на върховете (без въртене и мащабиране) — както преди.
        defaultUpdateOptions: { tool: 'reshape', enableRotation: false, enableScaling: false, toggleToolOnClick: false },
        updateOnGraphicClick: true,
      });

      const emit = (geometry: unknown) => {
        if (!(geometry instanceof Polygon)) return;
        const g = arcgisToGeoJson(geometry.toJSON() as ArcgisPolygonJson);
        emitted.current = keyOf(g);
        latest.current.onChange(g);
      };

      // Нов полигон: при завършване се изпраща и веднага става за редакция.
      const createHandle = svm.on('create', (event) => {
        if (event.state !== 'complete' || !event.graphic) return;
        for (const g of sketchLayer.graphics.toArray()) if (g !== event.graphic) sketchLayer.remove(g);
        emit(event.graphic.geometry);
        void svm.update(event.graphic);
      });
      // Редакция: след всяко пускане на връх, добавяне/махане на връх или край на редакцията.
      const updateHandle = svm.on('update', (event) => {
        const type = event.toolEventInfo?.type;
        const done = event.state === 'complete' || (type && /-stop$|^vertex-(add|remove)$/.test(type));
        if (done && event.graphics[0]) emit(event.graphics[0].geometry);
      });

      sdk.current = { view, othersLayer, sketchLayer, svm };
      let alive = true;
      void view.when(
        () => alive && setReady(true),
        () => alive && unavailable(),
      );
      return () => {
        alive = false;
        setReady(false);
        createHandle.remove();
        updateHandle.remove();
        sdk.current = null;
        svm.destroy();
        view.destroy();
      };
    }
  }, [basemapConfig, locale]);

  // Тъмна/светла тема на плочките.
  useEffect(() => {
    const view = sdk.current?.view;
    if (view?.map?.basemap) applyBasemapTheme(view.map.basemap, dark);
  }, [dark, ready]);

  // Другите зони — бледо, с пунктир, не се избират.
  useEffect(() => {
    const s = sdk.current;
    if (!s) return;
    s.othersLayer.removeAll();
    for (const z of others) {
      const c = ZONE_COLORS[z.color];
      const parts = z.polygon.type === 'Polygon' ? [z.polygon.coordinates] : z.polygon.coordinates;
      for (const coordinates of parts) {
        s.othersLayer.add(
          new Graphic({
            geometry: Polygon.fromJSON(geoJsonToArcgis({ type: 'Polygon', coordinates })),
            symbol: new SimpleFillSymbol({
              color: hexWithAlpha(c.bg, 0.1),
              outline: { color: hexWithAlpha(dark ? c.darkBorder : c.bg, 0.6), width: 1.5, style: 'dash' },
            }),
          }),
        );
      }
    }
  }, [others, dark, ready]);

  // Полигон, който идва отвън (зареден от сървъра) → рисува се и става за редакция; собствените ни промени — не.
  const firstPolygon = useRef(true);
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready || !polygon || polygon.type !== 'Polygon' || !polygon.coordinates.length) return;
    if (keyOf(polygon) === emitted.current) return;
    s.svm.cancel();
    s.sketchLayer.removeAll();
    const geometry = toViewPolygon(polygon);
    const graphic = new Graphic({ geometry, symbol: editSymbol(latest.current.color) });
    s.sketchLayer.add(graphic);
    emitted.current = keyOf(polygon);
    void s.svm.update(graphic);
    // Първият път картата се нагласява около зоната.
    if (firstPolygon.current && geometry.extent) {
      firstPolygon.current = false;
      void s.view.goTo(geometry.extent.clone().expand(1.4), { animate: false }).catch(() => undefined);
    }
  }, [polygon, ready]);

  // Цветът на зоната.
  useEffect(() => {
    const s = sdk.current;
    if (!s) return;
    s.svm.polygonSymbol = editSymbol(color);
    for (const g of s.sketchLayer.graphics.toArray()) g.symbol = editSymbol(color);
  }, [color, ready]);

  // Ново чертане („Начертай“ / „Начертай наново“).
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready || drawKey === 0) return;
    s.svm.cancel();
    s.sketchLayer.removeAll();
    s.svm.create('polygon', { mode: 'click' });
    return () => s.svm.cancel();
  }, [drawKey, ready]);

  return (
    <div
      ref={containerRef}
      className="arcgis-map h-full w-full"
      role="region"
      aria-label={ariaLabel}
      data-map-ready={ready ? 'true' : 'false'}
    />
  );
}
