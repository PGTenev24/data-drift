'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import '@geoman-io/leaflet-geoman-free';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import { useEffect, useRef, useState } from 'react';
import { MapContainer, Polygon, TileLayer, useMap, ZoomControl } from 'react-leaflet';
import { toLeaflet } from '@/components/map/MapView';
import { useI18n } from '@/i18n/client';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useBasemap } from '@/components/map/BasemapProvider';
import { ZONE_COLORS } from '@/lib/constants';
import { bboxOf } from '@/lib/geo';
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
}

/** Подсказките на Geoman по време на чертане. */
const TIPS = {
  bg: {
    tooltips: {
      firstVertex: 'Кликни, за да сложиш първата точка',
      continueLine: 'Кликни, за да добавиш следваща точка',
      finishPoly: 'Кликни първата точка, за да затвориш зоната',
    },
  },
  en: {
    tooltips: {
      firstVertex: 'Click to place the first point',
      continueLine: 'Click to add the next point',
      finishPoly: 'Click the first point to close the zone',
    },
  },
} as const;

/** Leaflet слой → GeoJSON Polygon с [lng, lat] и затворен пръстен. */
function layerToPolygon(layer: L.Polygon): GeoJsonPolygon {
  const latlngs = layer.getLatLngs() as L.LatLng[][] | L.LatLng[];
  const ring = (Array.isArray(latlngs[0]) ? latlngs[0] : latlngs) as L.LatLng[];
  const coords = ring.map((p) => [p.lng, p.lat] as [number, number]);
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (first && (first[0] !== last[0] || first[1] !== last[1])) coords.push([first[0], first[1]]);
  return { type: 'Polygon', coordinates: [coords] };
}

const keyOf = (g: GeoJsonPolygon) => JSON.stringify(g.coordinates);

/** Чертане и редакция на полигона на зоната. */
function PolygonEditor({
  polygon,
  color,
  drawKey,
  onChange,
}: Pick<ZoneDrawMapProps, 'polygon' | 'color' | 'drawKey' | 'onChange'>) {
  const map = useMap();
  const { locale } = useI18n();
  const layerRef = useRef<L.Polygon | null>(null);
  /** Последният полигон, изпратен от картата — за да не изграждаме слоя наново без нужда. */
  const emitted = useRef<string | null>(null);
  const latest = useRef({ onChange, color });
  useEffect(() => {
    latest.current = { onChange, color };
  });

  // Слой, който може да се редактира: местене на точките и събития за промяна.
  useEffect(() => {
    const adopt = (layer: L.Polygon) => {
      const c = ZONE_COLORS[latest.current.color];
      layer.setStyle({ color: c.bg, weight: 4, fillColor: c.bg, fillOpacity: 0.3 });
      const emit = () => {
        const g = layerToPolygon(layer);
        emitted.current = keyOf(g);
        latest.current.onChange(g);
      };
      layer.on('pm:edit', emit);
      layer.on('pm:markerdragend', emit);
      layer.on('pm:vertexremoved', emit);
      layer.pm.enable({ allowSelfIntersection: false, snappable: false });
      layerRef.current = layer;
      return emit;
    };

    const removeLayer = () => {
      const old = layerRef.current;
      if (old) {
        old.pm.disable();
        old.off();
        old.remove();
        layerRef.current = null;
      }
    };

    // Полигон, който идва отвън (зареден от сървъра), се рисува; собствените ни промени — не.
    if (polygon && polygon.type === 'Polygon' && keyOf(polygon) !== emitted.current) {
      removeLayer();
      const layer = L.polygon(toLeaflet(polygon) as L.LatLngExpression[][]).addTo(map);
      adopt(layer);
      emitted.current = keyOf(polygon);
    }

    const onCreate = (e: { layer: L.Layer }) => {
      removeLayer();
      adopt(e.layer as L.Polygon)();
    };
    map.on('pm:create', onCreate);
    return () => {
      map.off('pm:create', onCreate);
    };
  }, [map, polygon]);

  // Цветът на зоната.
  useEffect(() => {
    const c = ZONE_COLORS[color];
    layerRef.current?.setStyle({ color: c.bg, fillColor: c.bg });
  }, [color]);

  // Подсказки на езика на потребителя.
  useEffect(() => {
    map.pm.setLang('en', TIPS[locale] as never, 'en');
  }, [map, locale]);

  // Започва ново чертане.
  useEffect(() => {
    if (drawKey === 0) return;
    const c = ZONE_COLORS[latest.current.color];
    map.pm.enableDraw('Polygon', {
      allowSelfIntersection: false,
      snappable: false,
      pathOptions: { color: c.bg, fillColor: c.bg, fillOpacity: 0.3, weight: 4 },
    });
    return () => {
      map.pm.disableDraw();
    };
  }, [map, drawKey]);

  // Изчистване при излизане.
  useEffect(
    () => () => {
      const layer = layerRef.current;
      if (layer) {
        layer.pm.disable();
        layer.off();
      }
      layerRef.current = null;
    },
    [],
  );

  return null;
}

/** Картата се преоразмерява, когато контейнерът ѝ смени размера. */
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const obs = new ResizeObserver(() => map.invalidateSize());
    obs.observe(map.getContainer());
    return () => obs.disconnect();
  }, [map]);
  return null;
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
}: ZoneDrawMapProps) {
  const { t } = useI18n();
  const basemap = useBasemap();
  const theme = useResolvedTheme();
  // Първоначален изглед: около съществуващата зона или центърът на общината.
  const [initial] = useState(() => (polygon ? bboxOf(polygon) : null));

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      bounds={
        initial
          ? [
              [initial.minLat, initial.minLng],
              [initial.maxLat, initial.maxLng],
            ]
          : undefined
      }
      boundsOptions={{ padding: [30, 30] }}
      className="h-full w-full"
      zoomControl={false}
      aria-label={ariaLabel}
    >
      <ZoomControl zoomInTitle={t('map.zoomIn')} zoomOutTitle={t('map.zoomOut')} />
      <TileLayer
        url={basemap.url}
        attribution={basemap.attribution}
        maxZoom={basemap.maxZoom}
        maxNativeZoom={basemap.maxNativeZoom}
      />
      <ResizeWatcher />
      {others.map((z) => {
        const c = ZONE_COLORS[z.color];
        return (
          <Polygon
            key={z.id}
            positions={toLeaflet(z.polygon)}
            interactive={false}
            pathOptions={{
              color: theme === 'dark' ? c.darkBorder : c.bg,
              weight: 2,
              dashArray: '6 6',
              fillColor: c.bg,
              fillOpacity: 0.1,
              opacity: 0.6,
            }}
          />
        );
      })}
      <PolygonEditor polygon={polygon} color={color} drawKey={drawKey} onChange={onChange} />
    </MapContainer>
  );
}
