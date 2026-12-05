'use client';

// Основната карта: MapLibre GL JS + векторни плочки на OpenFreeMap (стил „Positron“).
// Зарежда се само в браузъра (LazyMap → next/dynamic с ssr: false). Картата се създава веднъж за монтирането;
// зоните са ЕДИН GeoJSON източник, а избор/тема/език само сменят филтри, бои и данни — без прескачане на слоеве.

import { memo, useEffect, useRef, useState } from 'react';
import { MapAttribution, MapControls } from '@/components/map/MapControls';
import { applyLabelLocale, createMap, MapLibreMap, Popup, prefersReducedMotion, setUserData, setZonesData, swapBasemap } from '@/components/map/maplibre';
import { useResolvedTheme } from '@/hooks/useTheme';
import { useI18n } from '@/i18n/client';
import { zoneShortLabel } from '@/components/zone/labels';
import { LABEL_MIN_ZOOM, LAYER, selectionFilters, userFeatureCollection, ZONE_HIT_LAYERS, zonesFeatureCollection } from '@/lib/map-style';
import { projectZonePoints } from '@/lib/map-points';
import type { ZoneDTO } from '@/types/domain';
import type { LatLng } from '@/types/geo';

export { LABEL_MIN_ZOOM };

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
  /** „Моето място“: показва се бутон над картата (заедно с приближи/отдалечи). */
  onLocate?: () => void;
  locating?: boolean;
  onTilesFailed?: () => void;
  /** Картата не тръгна (MapLibre не я създаде, загубен WebGL контекст); reason е за конзолата. */
  onUnavailable?: (reason: string) => void;
}

function MapViewImpl({
  zones,
  selectedId,
  userPoint,
  userAccuracy,
  focus,
  ariaLabel,
  youAreHere,
  onSelectZone,
  onLocate,
  locating,
  onTilesFailed,
  onUnavailable,
}: MapViewProps) {
  const { t, locale } = useI18n();
  const dark = useResolvedTheme() === 'dark';
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const mapRef = useRef<MapLibreMap | null>(null);
  // true, докато се сменя подложката (виж ефекта за темата по-долу).
  const swapping = useRef(false);
  // Последните стойности — за обработчиците на картата, без да се пресъздава.
  const latest = useRef({ onSelectZone, onTilesFailed, onUnavailable, zones, focus, youAreHere, selectedId, dark, locale, userPoint, userAccuracy });
  useEffect(() => {
    latest.current = { onSelectZone, onTilesFailed, onUnavailable, zones, focus, youAreHere, selectedId, dark, locale, userPoint, userAccuracy };
  });

  // Картата: веднъж за монтирането.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    const unavailable = (reason: string) => {
      if (!cancelled) latest.current.onUnavailable?.(reason);
    };
    const onContextLost = () => unavailable('WebGL контекстът е загубен (драйвер/GPU процесът е рестартиран)'); // загубен WebGL контекст → запасен вариант (не „балонира“ → capture)
    container.addEventListener('webglcontextlost', onContextLost, true);

    const l = latest.current;
    createMap(
      {
        container,
        locale: l.locale,
        mode: 'main',
        selectedId: l.selectedId,
        dark: l.dark,
        zones: zonesFeatureCollection(l.zones, l.locale),
        center: l.focus.center,
        zoom: l.focus.zoom,
        ariaLabel,
      },
      () => cancelled,
    )
      .then((created) => {
        if (!created) return;
        const { map, baseOk } = created;
        mapRef.current = map;
        if (!baseOk) latest.current.onTilesFailed?.(); // стилът не се свали (офлайн) → съобщение; зоните пак се виждат
        let failed = false;
        map.on('error', (e) => {
          const err = e.error as { status?: number } | undefined;
          const sourceId = (e as { sourceId?: string }).sourceId;
          // Плочките на подложката не идват (мрежа, блокиран адрес) → съобщение над картата, веднъж.
          if (!failed && (sourceId === 'openmaptiles' || (err && typeof err.status === 'number'))) {
            failed = true;
            latest.current.onTilesFailed?.();
          }
        });

        // Клик/докосване по зона или етикет → избор; по точката „Ти си тук“ → надпис.
        const popup = new Popup({ closeButton: false, offset: 14, className: 'map-popup' });
        map.on('click', (e) => {
          if (swapping.current) return; // новият стил още няма слоеве
          const hits = map.queryRenderedFeatures(e.point, { layers: [LAYER.userPoint, ...ZONE_HIT_LAYERS] });
          const first = hits[0];
          if (!first) return;
          if (first.layer.id === LAYER.userPoint) {
            popup.setLngLat(e.lngLat).setText(latest.current.youAreHere).addTo(map);
            return;
          }
          const id = (first.properties as { id?: string }).id;
          const zone = id ? latest.current.zones.find((z) => z.id === id) : null;
          if (zone) latest.current.onSelectZone?.(zone);
        });
        map.on('mousemove', (e) => {
          if (swapping.current) return;
          const over = map.queryRenderedFeatures(e.point, { layers: [LAYER.userPoint, ...ZONE_HIT_LAYERS] }).length > 0;
          map.getCanvas().style.cursor = over ? 'pointer' : '';
        });

        // Къде на екрана са зоните (data-zone-points) — за проверка на клика в e2e; обновява се след всяко движение.
        const publish = () => {
          const c = containerRef.current;
          if (c) c.dataset.zonePoints = JSON.stringify(projectZonePoints(map, latest.current.zones));
        };
        map.on('moveend', publish);

        const markReady = () => {
          if (cancelled) return;
          publish();
          // Коя подложка е заредена (за e2e и за отстраняване на грешки).
          if (containerRef.current) containerRef.current.dataset.basemap = l.dark ? 'dark' : 'light';
          setReady(true);
        };
        void created.styleReady.then(markReady);
        dispose = () => {
          popup.remove();
          mapRef.current = null;
          map.remove();
        };
        if (cancelled) dispose();
      })
      .catch((e: unknown) => unavailable(`MapLibre не успя да създаде картата: ${e instanceof Error ? e.message : String(e)}`)); // MapLibre не успя да създаде картата (напр. няма WebGL2) → запасен вариант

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
    // Само при монтиране: всичко останало се обновява от отделните ефекти по-долу.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Докато се сменя подложката (светла ↔ тъмна), стилът не е зареден: setFilter/getStyle биха гръмнали.
  // Тогава ефектите по-долу чакат; след „style.load“ styleRev се увеличава и те се изпълняват наново с текущите стойности.
  const [styleRev, setStyleRev] = useState(0);

  // Зоните и етикетите — данните се сменят само когато се сменят зоните или езикът.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || swapping.current) return;
    setZonesData(map, zonesFeatureCollection(zones, locale));
    applyLabelLocale(map, locale);
    const c = containerRef.current;
    if (c) c.dataset.zonePoints = JSON.stringify(projectZonePoints(map, zones));
  }, [zones, locale, ready, styleRev]);

  // Избраната зона: само филтри.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || swapping.current) return;
    for (const [id, filter] of Object.entries(selectionFilters(selectedId))) map.setFilter(id, filter as never);
  }, [selectedId, ready, styleRev]);

  // Тема: светла или тъмна подложка (OpenFreeMap „positron“ / „dark“) + светъл/тъмен вариант на контурите.
  // Стилът се прави наново с buildStyle от най-новите стойности (зоните, езикът и избраната зона остават).
  const styleDark = useRef(dark);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || styleDark.current === dark) return;
    let stale = false;
    styleDark.current = dark;
    swapping.current = true;
    void swapBasemap(
      map,
      () => {
        const l = latest.current;
        return { locale: l.locale, mode: 'main', selectedId: l.selectedId, dark, zones: zonesFeatureCollection(l.zones, l.locale) };
      },
      () => stale,
      () => {
        swapping.current = false;
        if (containerRef.current) containerRef.current.dataset.basemap = dark ? 'dark' : 'light';
        setStyleRev((n) => n + 1);
      },
    );
    return () => {
      stale = true;
    };
  }, [dark, ready]);

  // „Ти си тук“: точка и кръг на точността.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || swapping.current) return;
    setUserData(map, userFeatureCollection(userPoint, userAccuracy));
  }, [userPoint, userAccuracy, ready, styleRev]);

  // Преместване на картата само когато се смени ключът на фокуса.
  const firstFocus = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (firstFocus.current) {
      firstFocus.current = false;
      return; // началният изглед вече е зададен при създаването
    }
    const { center, zoom } = latest.current.focus;
    map.easeTo({ center: [center.lng, center.lat], zoom, duration: prefersReducedMotion() ? 0 : 600 });
  }, [focus.key, ready]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="pbg-map h-full w-full" role="region" aria-label={ariaLabel} data-map-ready={ready ? 'true' : 'false'} />
      <MapControls
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onLocate={onLocate}
        locating={locating}
      />
      <MapAttribution />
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

export default memo(MapViewImpl);
