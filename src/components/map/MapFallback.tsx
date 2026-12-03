'use client';

// Запасен вариант без WebGL2 (или когато картата не успя да тръгне): ясно съобщение + списък със зони. БЕЗ картинка:
// OpenFreeMap няма растерни плочки, а публичните сървъри на OpenStreetMap не са за такова ползване.
// Не импортира maplibre-gl.

import { useMemo } from 'react';
import type { MapViewProps } from '@/components/map/MapView';
import { Alert } from '@/components/ui/Card';
import { municipalitiesFromZones, toZoneListItem } from '@/components/zone/list-items';
import { ZonesBrowser } from '@/components/zone/ZonesBrowser';
import { useI18n } from '@/i18n/client';

type Props = Omit<MapViewProps, 'onUnavailable'>;

/**
 * `fill` (по подразбиране) — запълва мястото на картата и се превърта вътре (админ, таблото).
 * `home` — началният екран: на телефон частите стават част от общата колона (display: contents) и се подреждат
 * съобщение → панелът на зоната → списък; на голям екран запълва мястото на картата.
 */
export default function MapFallback({ layout = 'fill', ...props }: Props & { layout?: 'fill' | 'home' }) {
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
          {list}
        </div>
      </div>
    </div>
  );
}
