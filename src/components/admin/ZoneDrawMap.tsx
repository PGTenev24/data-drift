'use client';

// Редактор на зона: чертане и редакция на полигон с terra-draw (+ адаптер за MapLibre GL JS) върху същата карта
// като основната (OpenFreeMap „Positron“). В базата остава GeoJSON Polygon ([lng, lat], WGS84): terra-draw също
// работи с GeoJSON, затова няма превръщане на проекции — src/lib/map-geometry.ts само затваря/ориентира пръстена.

import { useEffect, useRef, useState } from 'react';
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode, type GeoJSONStoreFeatures } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import type { GeoJSONSource } from 'maplibre-gl';
import { MapAttribution, MapControls } from '@/components/map/MapControls';
import { createMap, MapLibreMap } from '@/components/map/maplibre';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useI18n } from '@/i18n/client';
import { ZONE_COLORS } from '@/lib/constants';
import { bboxOf } from '@/lib/geo';
import { isEditableGeometry, toGeoJsonPolygon } from '@/lib/map-geometry';
import { borderColor, LAYER, ZONES_SOURCE, zonesFeatureCollection } from '@/lib/map-style';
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
  /** Картата не може да тръгне (грешка при създаването, загубен WebGL контекст) → текстово поле. */
  onUnavailable?: () => void;
}

const keyOf = (g: ZoneGeometry) => JSON.stringify(g.coordinates);

const CURRENT_SOURCE = 'current-zone';
const CURRENT_FILL = 'current-zone-fill';
const CURRENT_LINE = 'current-zone-line';
const EMPTY_FC = { type: 'FeatureCollection', features: [] };


const POLYGON = 'polygon';
const SELECT = 'select';

const drawStyles = (color: ZoneColorKey) => {
  const c = ZONE_COLORS[color].bg as `#${string}`;
  return {
    polygon: { fillColor: c, fillOpacity: 0.3, outlineColor: c, outlineWidth: 3, closingPointColor: c, closingPointWidth: 8 },
    select: {
      selectedPolygonColor: c,
      selectedPolygonFillOpacity: 0.3,
      selectedPolygonOutlineColor: c,
      selectedPolygonOutlineWidth: 3,
      selectionPointColor: '#ffffff' as const,
      selectionPointOutlineColor: c,
      selectionPointWidth: 8,
      selectionPointOutlineWidth: 3,
      midPointColor: c,
      midPointWidth: 6,
    },
  };
};

export default function ZoneDrawMap({ polygon, color, others, center, zoom, drawKey, onChange, ariaLabel, onUnavailable }: ZoneDrawMapProps) {
  const { locale } = useI18n();
  const dark = useResolvedTheme() === 'dark';
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const sdk = useRef<{ map: MapLibreMap; draw: TerraDraw } | null>(null);
  /** Последният полигон, изпратен от картата — за да не го рисуваме наново, когато се върне през props. */
  const emitted = useRef<string | null>(null);
  const latest = useRef({ onChange, onUnavailable, color, polygon, center, zoom, others, dark, locale });
  useEffect(() => {
    latest.current = { onChange, onUnavailable, color, polygon, center, zoom, others, dark, locale };
  });

  // Картата и terra-draw — веднъж за монтирането.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    const unavailable = () => {
      if (!cancelled) latest.current.onUnavailable?.();
    };
    const onContextLost = () => unavailable();
    container.addEventListener('webglcontextlost', onContextLost, true);

    const l = latest.current;
    createMap(
      {
        container,
        locale: l.locale,
        mode: 'others',
        selectedId: null,
        dark: l.dark,
        zones: zonesFeatureCollection(l.others, l.locale, false),
        center: l.center,
        zoom: l.zoom,
        ariaLabel,
      },
      () => cancelled,
    )
      .then((created) => {
        if (!created) return;
        const { map } = created;
        const start = () => {
          if (cancelled) return map.remove();
          // Граница, която terra-draw не може да редактира (ивици около улиците с дупки, MultiPolygon) — плътно,
          // само за гледане; „Начертай наново“ я заменя. Слоевете са под тези на terra-draw.
          const c = ZONE_COLORS[latest.current.color].bg;
          map.addSource(CURRENT_SOURCE, { type: 'geojson', data: EMPTY_FC as never });
          map.addLayer({ id: CURRENT_FILL, type: 'fill', source: CURRENT_SOURCE, paint: { 'fill-color': c, 'fill-opacity': 0.35 } });
          map.addLayer({ id: CURRENT_LINE, type: 'line', source: CURRENT_SOURCE, paint: { 'line-color': c, 'line-width': 2 } });
          const styles = drawStyles(latest.current.color);
          const draw = new TerraDraw({
            adapter: new TerraDrawMapLibreGLAdapter({ map }),
            modes: [
              new TerraDrawPolygonMode({ styles: styles.polygon, pointerDistance: 24, keyEvents: { cancel: 'Escape', finish: 'Enter' } }),
              new TerraDrawSelectMode({
                styles: styles.select,
                pointerDistance: 24,
                allowManualDeselection: false,
                // Само местене на върховете (без цял полигон, въртене и мащабиране); без клавиши за триене на целия полигон.
                keyEvents: { deselect: null, delete: null, rotate: null, scale: null },
                flags: {
                  polygon: {
                    feature: {
                      draggable: false,
                      rotateable: false,
                      scaleable: false,
                      coordinates: { midpoints: true, draggable: true, deletable: true },
                    },
                  },
                },
              }),
            ],
          });
          draw.start();
          sdk.current = { map, draw };

          const emitFrom = (id: string | number) => {
            const f = draw.getSnapshot().find((s) => s.id === id);
            if (!f || f.geometry.type !== 'Polygon') return;
            const g = toGeoJsonPolygon(f.geometry.coordinates);
            emitted.current = keyOf(g);
            latest.current.onChange(g);
          };
          // Завършен нов полигон → изпраща се и веднага става за редакция; всяка следваща редакция (връх, среда) — също.
          draw.on('finish', (id, ctx) => {
            if (ctx.action === 'draw') {
              for (const f of draw.getSnapshot()) if (f.id !== id) draw.removeFeatures([f.id as string]);
              emitFrom(id);
              draw.setMode(SELECT);
              draw.selectFeature(id);
            } else {
              emitFrom(id);
            }
          });

          dispose = () => {
            sdk.current = null;
            try {
              draw.stop();
            } catch {
              /* вече е спрян */
            }
            map.remove();
          };
          setReady(true);
        };
        if (map.loaded()) start();
        else map.once('load', start);
      })
      .catch(unavailable);

    return () => {
      cancelled = true;
      container.removeEventListener('webglcontextlost', onContextLost, true);
      setReady(false);
      try {
        dispose?.();
      } catch {
        /* унищожаването на развалена карта не бива да чупи страницата */
      }
    };
    // Само при монтиране; останалото се обновява от ефектите по-долу.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Другите зони — бледо, с пунктир, не се избират.
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready) return;
    (s.map.getSource(ZONES_SOURCE) as GeoJSONSource | undefined)?.setData(zonesFeatureCollection(others, locale, false) as never);
  }, [others, locale, ready]);
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready) return;
    s.map.setPaintProperty(LAYER.line, 'line-color', borderColor(dark) as never);
  }, [dark, ready]);

  // Полигон, който идва отвън (зареден от сървъра) → рисува се и става за редакция; собствените ни промени — не.
  // Ивична зона (с дупки) или MultiPolygon → показва се плътно, само за гледане.
  const firstPolygon = useRef(true);
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready || !polygon || !polygon.coordinates.length) return;
    if (keyOf(polygon) === emitted.current) return;
    s.draw.clear();
    s.draw.setMode(SELECT);
    emitted.current = keyOf(polygon);
    const current = s.map.getSource(CURRENT_SOURCE) as GeoJSONSource | undefined;
    let shown = false;
    if (isEditableGeometry(polygon)) {
      const feature: GeoJSONStoreFeatures = { type: 'Feature', geometry: polygon, properties: { mode: POLYGON } };
      const [result] = s.draw.addFeatures([feature]);
      if (result?.valid) {
        s.draw.selectFeature(s.draw.getSnapshot()[0].id as string);
        shown = true;
      }
    }
    current?.setData((shown ? EMPTY_FC : { type: 'Feature', properties: {}, geometry: polygon }) as never);
    // Първият път картата се нагласява около зоната.
    if (firstPolygon.current) {
      firstPolygon.current = false;
      const b = bboxOf(polygon);
      s.map.fitBounds([[b.minLng, b.minLat], [b.maxLng, b.maxLat]], { padding: 48, duration: 0, maxZoom: 18 });
    }
  }, [polygon, ready]);

  // Цветът на зоната.
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready) return;
    const styles = drawStyles(color);
    s.draw.updateModeOptions<typeof TerraDrawPolygonMode>(POLYGON, { styles: styles.polygon });
    s.draw.updateModeOptions<typeof TerraDrawSelectMode>(SELECT, { styles: styles.select });
    s.map.setPaintProperty(CURRENT_FILL, 'fill-color', ZONE_COLORS[color].bg);
    s.map.setPaintProperty(CURRENT_LINE, 'line-color', ZONE_COLORS[color].bg);
  }, [color, ready]);

  // Ново чертане („Начертай“ / „Начертай наново“).
  useEffect(() => {
    const s = sdk.current;
    if (!s || !ready || drawKey === 0) return;
    s.draw.clear();
    (s.map.getSource(CURRENT_SOURCE) as GeoJSONSource | undefined)?.setData(EMPTY_FC as never);
    s.draw.setMode(POLYGON);
  }, [drawKey, ready]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="pbg-map h-full w-full" role="region" aria-label={ariaLabel} data-map-ready={ready ? 'true' : 'false'} />
      <MapControls onZoomIn={() => sdk.current?.map.zoomIn()} onZoomOut={() => sdk.current?.map.zoomOut()} />
      <MapAttribution />
    </div>
  );
}
