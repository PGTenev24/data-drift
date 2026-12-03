'use client';

// Запасен вариант на картата, когато устройството няма WebGL2 (или SDK-то не успя да тръгне):
// съобщение, статична картинка от публичния ArcGIS Export Map със зоните отгоре (влачи се и се приближава)
// и списък със зони.
// Не импортира нищо от ArcGIS SDK-то.

import { useMemo, useRef, type ReactNode } from 'react';
import type { MapViewProps } from '@/components/map/MapView';
import { useStaticMapView } from '@/components/map/useStaticMapView';
import { Alert } from '@/components/ui/Card';
import { municipalitiesFromZones, toZoneListItem } from '@/components/zone/list-items';
import { zoneShortLabel } from '@/components/zone/labels';
import { ZonesBrowser } from '@/components/zone/ZonesBrowser';
import { useI18n } from '@/i18n/client';
import { OSM_COPYRIGHT_URL } from '@/lib/basemap';
import { ZONE_COLORS } from '@/lib/constants';
import { labelPoint } from '@/lib/geo';
import { insideView, STREET_MAP_SOURCES, toPixel, zonePath } from '@/lib/static-map';

type Props = Omit<MapViewProps, 'onUnavailable'>;

/** Бутон за управление над картинката (≥ 3rem, не започва влачене на картата). */
function ControlButton({ label, onClick, className = '', children }: { label: string; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      data-map-control="true"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-surface/95 text-xl font-bold text-text shadow-sm hover:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

/** Статичната картинка със зоните; може да се влачи и приближава. Ако изобщо не се зареди, изчезва и остава списъкът. */
function StaticPicture({ zones, selectedId, userPoint, focus, ariaLabel, youAreHere, onSelectZone }: Props) {
  const { t, locale } = useI18n();
  const boxRef = useRef<HTMLDivElement>(null);
  const { layerRef, shown, loading, failed, zoomBy, panBy } = useStaticMapView(focus, boxRef);

  // Пътищата и етикетите се смятат веднъж за показаната картинка (не при всяко движение).
  const drawn = useMemo(() => {
    if (!shown) return null;
    const { view } = shown;
    const paths = zones.map((z) => ({ z, d: zonePath(view, z.polygon) }));
    const labels = zones.flatMap((z) => {
      const at = labelPoint(z.polygon);
      const p = toPixel(view, at.lng, at.lat);
      return insideView(view, p) ? [{ z, p, text: zoneShortLabel(z, locale) }] : [];
    });
    const user = userPoint ? toPixel(view, userPoint.lng, userPoint.lat) : null;
    return { view, paths, labels, user: user && insideView(view, user) ? user : null };
  }, [shown, zones, locale, userPoint]);

  // Картинката никога не се е заредила → само списъкът.
  if (failed && !shown) return null;

  return (
    <figure className="flex flex-col gap-1">
      <div
        ref={boxRef}
        tabIndex={0}
        role="group"
        aria-label={ariaLabel}
        className="relative h-64 w-full touch-none select-none overflow-hidden rounded-xl border border-border bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus lg:h-80"
      >
        {drawn ? (
          <div
            ref={layerRef}
            className="absolute left-0 top-0 origin-top-left will-change-transform"
            style={{ width: drawn.view.width, height: drawn.view.height }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- външна картинка с точен размер, без оптимизация на Next */}
            <img src={shown!.url} alt="" draggable={false} width={drawn.view.width} height={drawn.view.height} className="absolute inset-0 h-full w-full" />
            <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${drawn.view.width} ${drawn.view.height}`} role="group" aria-label={ariaLabel}>
              {drawn.paths.map(({ z, d }) => {
                const c = ZONE_COLORS[z.color];
                const selected = z.id === selectedId;
                return (
                  <path
                    key={z.id}
                    d={d}
                    fillRule="evenodd"
                    fill={c.bg}
                    fillOpacity={selected ? 0.45 : 0.26}
                    stroke={c.bg}
                    strokeWidth={selected ? 4 : 2}
                    className="cursor-pointer"
                    onClick={() => onSelectZone?.(z)}
                  >
                    <title>{zoneShortLabel(z, locale)}</title>
                  </path>
                );
              })}
              {drawn.labels.map(({ z, p, text }) => {
                const c = ZONE_COLORS[z.color];
                const w = text.length * 7.5 + 14;
                return (
                  <g key={`l-${z.id}`} transform={`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`} pointerEvents="none">
                    <rect x={-w / 2} y={-11} width={w} height={22} rx={4} fill={c.bg} stroke="#ffffff" strokeWidth={z.id === selectedId ? 2 : 1} />
                    <text textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} fill={c.text}>
                      {text}
                    </text>
                  </g>
                );
              })}
              {drawn.user ? (
                <circle cx={drawn.user[0]} cy={drawn.user[1]} r={8} fill="#1749c9" stroke="#ffffff" strokeWidth={3}>
                  <title>{youAreHere}</title>
                </circle>
              ) : null}
            </svg>
          </div>
        ) : null}

        <div role="group" aria-label={t('map.controls')} className="pointer-events-none absolute inset-0">
          <div className="pointer-events-auto absolute left-2 top-2 flex flex-col gap-1">
            <ControlButton label={t('map.zoomIn')} onClick={() => zoomBy(1)}>+</ControlButton>
            <ControlButton label={t('map.zoomOut')} onClick={() => zoomBy(-1)}>−</ControlButton>
          </div>
          <div className="pointer-events-auto absolute bottom-2 right-2 grid grid-cols-3 gap-1">
            <ControlButton label={t('map.panUp')} onClick={() => panBy(0, -1)} className="col-start-2">↑</ControlButton>
            <ControlButton label={t('map.panLeft')} onClick={() => panBy(-1, 0)} className="col-start-1 row-start-2">←</ControlButton>
            <ControlButton label={t('map.panDown')} onClick={() => panBy(0, 1)} className="col-start-2 row-start-2">↓</ControlButton>
            <ControlButton label={t('map.panRight')} onClick={() => panBy(1, 0)} className="col-start-3 row-start-2">→</ControlButton>
          </div>
        </div>

        {loading || failed ? (
          <div
            role="status"
            data-map-control="true"
            className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full border border-border bg-surface/95 px-3 py-1 text-sm text-text shadow-sm"
          >
            {failed ? t('map.staticFailed') : t('map.loading')}
          </div>
        ) : null}
      </div>
      {/* Пълна атрибуция, винаги видима (Esri и OpenStreetMap). */}
      <figcaption className="text-sm leading-snug text-muted">
        <a href="https://www.esri.com/" target="_blank" rel="noopener noreferrer" className="underline">
          Powered by Esri
        </a>
        {' · '}
        {STREET_MAP_SOURCES}
        {' · '}
        <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer" className="underline">
          © OpenStreetMap contributors
        </a>
      </figcaption>
    </figure>
  );
}

/**
 * `fill` (по подразбиране) — запълва мястото на картата и се превърта вътре (админ, таблото).
 * `home` — началният екран: на телефон частите стават част от общата колона (display: contents) и се подреждат
 * съобщение → картинка → панелът на зоната → списък; на голям екран запълва мястото на картата.
 */
export default function StaticMapFallback({ layout = 'fill', ...props }: Props & { layout?: 'fill' | 'home' }) {
  const { t, locale } = useI18n();
  const { zones, selectedId, onSelectZone } = props;
  const now = useMemo(() => new Date(), []);
  const items = useMemo(() => zones.map((z) => toZoneListItem(z, t, locale, now)), [zones, t, locale, now]);
  const municipalities = useMemo(() => municipalitiesFromZones(zones), [zones]);
  const home = layout === 'home';

  const message = (
    <div className={home ? 'max-lg:order-1 max-lg:mx-4' : ''}>
      <Alert tone="info">{t('map.noWebgl')}</Alert>
    </div>
  );
  const picture = (
    <div className={home ? 'max-lg:order-2 max-lg:mx-4' : ''}>
      <StaticPicture {...props} />
    </div>
  );
  const list = (
    <div className={home ? 'max-lg:order-4 max-lg:mx-4 max-lg:mb-4' : ''}>
      <ZonesBrowser
        municipalities={municipalities}
        zones={items}
        compact
        selectedId={selectedId}
        onPick={(id) => {
          const zone = zones.find((z) => z.id === id);
          if (zone) onSelectZone?.(zone);
        }}
      />
    </div>
  );

  if (home) {
    return (
      <div data-map-fallback="true" className="max-lg:contents lg:absolute lg:inset-0 lg:overflow-y-auto lg:bg-surface lg:p-4">
        <div className="max-lg:contents lg:mx-auto lg:flex lg:max-w-5xl lg:flex-col lg:gap-4">
          {message}
          {picture}
          {list}
        </div>
      </div>
    );
  }
  return (
    <div data-map-fallback="true" className="relative h-full w-full">
      <div className="absolute inset-0 overflow-y-auto bg-surface p-4">
        <div className="mx-auto flex max-w-5xl flex-col gap-4">
          {message}
          {picture}
          {list}
        </div>
      </div>
    </div>
  );
}
