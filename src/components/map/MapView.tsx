'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap, useMapEvents, ZoomControl } from 'react-leaflet';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useI18n } from '@/i18n/client';
import { useBasemap } from '@/components/map/BasemapProvider';
import { ZONE_COLORS } from '@/lib/constants';
import { labelPoint } from '@/lib/geo';
import type { ZoneDTO } from '@/types/domain';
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
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** GeoJSON [lng, lat] → Leaflet [lat, lng]. */
export function toLeaflet(g: ZoneGeometry): L.LatLngExpression[][] | L.LatLngExpression[][][] {
  if (g.type === 'Polygon') return g.coordinates.map((ring) => ring.map(([lng, lat]) => [lat, lng] as [number, number]));
  return g.coordinates.map((poly) => poly.map((ring) => ring.map(([lng, lat]) => [lat, lng] as [number, number])));
}

function FocusController({ focus }: { focus: MapFocus }) {
  const map = useMap();
  const first = useRef(true);
  const latest = useRef(focus);
  useEffect(() => {
    latest.current = focus;
  });
  useEffect(() => {
    const { center, zoom } = latest.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (first.current || reduce) map.setView([center.lat, center.lng], zoom);
    else map.flyTo([center.lat, center.lng], zoom, { duration: 0.6 });
    first.current = false;
  }, [focus.key, map]);
  return null;
}

/** Картата се преоразмерява, когато контейнерът ѝ смени размера (панел, завъртане на телефона). */
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const obs = new ResizeObserver(() => map.invalidateSize());
    obs.observe(el);
    return () => obs.disconnect();
  }, [map]);
  return null;
}

/** От този мащаб нагоре (ниво на улица) се показват имената на зоните; по-далеч се виждат само цветовете. */
export const LABEL_MIN_ZOOM = 15;

/** Текущият мащаб на картата; обновява се след всяко приближаване или отдалечаване. */
function useZoom() {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return zoom;
}

/** Имената на зоните — само когато картата е достатъчно приближена, за да не закриват града. */
function ZoneLabels({ labels, onSelectZone }: { labels: { zone: ZoneDTO; at: LatLng; icon: L.DivIcon }[]; onSelectZone?: (zone: ZoneDTO) => void }) {
  const zoom = useZoom();
  if (zoom < LABEL_MIN_ZOOM) return null;
  return (
    <>
      {labels.map(({ zone, at, icon }) => (
        <Marker
          key={`label-${zone.id}`}
          position={[at.lat, at.lng]}
          icon={icon}
          interactive
          keyboard={false}
          eventHandlers={{ click: () => onSelectZone?.(zone) }}
        />
      ))}
    </>
  );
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
}: MapViewProps) {
  const { t } = useI18n();
  const basemap = useBasemap();
  const theme = useResolvedTheme();
  const failures = useRef(0);

  const labels = useMemo(
    () =>
      zones.map((z) => {
        const c = ZONE_COLORS[z.color];
        return {
          zone: z,
          at: labelPoint(z.polygon),
          icon: L.divIcon({
            className: 'zone-label',
            html: `<span style="background:${c.bg};color:${c.text}">${escapeHtml(z.name)}</span>`,
            iconSize: [0, 0],
          }),
        };
      }),
    [zones],
  );

  return (
    <MapContainer
      center={[focus.center.lat, focus.center.lng]}
      zoom={focus.zoom}
      className="h-full w-full"
      zoomControl={false}
      attributionControl
      aria-label={ariaLabel}
    >
      <ZoomControl zoomInTitle={t('map.zoomIn')} zoomOutTitle={t('map.zoomOut')} />
      <TileLayer
        url={basemap.url}
        attribution={basemap.attribution}
        maxZoom={basemap.maxZoom}
        maxNativeZoom={basemap.maxNativeZoom}
        eventHandlers={{
          tileerror: () => {
            failures.current += 1;
            if (failures.current === 3) onTilesFailed?.();
          },
        }}
      />
      <FocusController focus={focus} />
      <ResizeWatcher />
      {zones.map((z) => {
        const c = ZONE_COLORS[z.color];
        const selected = z.id === selectedId;
        return (
          <Polygon
            key={z.id}
            positions={toLeaflet(z.polygon)}
            pathOptions={{
              color: theme === 'dark' ? c.darkBorder : c.bg,
              weight: selected ? 5 : 3,
              fillColor: c.bg,
              fillOpacity: selected ? 0.4 : 0.28,
            }}
            eventHandlers={{ click: () => onSelectZone?.(z) }}
          />
        );
      })}
      <ZoneLabels labels={labels} onSelectZone={onSelectZone} />
      {userPoint ? (
        <>
          {userAccuracy && userAccuracy < 500 ? (
            <CircleMarker
              center={[userPoint.lat, userPoint.lng]}
              radius={Math.max(12, Math.min(60, userAccuracy / 2))}
              pathOptions={{ color: '#1749c9', weight: 1, fillOpacity: 0.12 }}
            />
          ) : null}
          <CircleMarker
            center={[userPoint.lat, userPoint.lng]}
            radius={10}
            pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#1749c9', fillOpacity: 1 }}
          >
            <Tooltip>{youAreHere}</Tooltip>
          </CircleMarker>
        </>
      ) : null}
    </MapContainer>
  );
}
