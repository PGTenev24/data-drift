'use client';

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/client';
import { OSM_COPYRIGHT_URL } from '@/lib/map-constants';

const BUTTON =
  'pointer-events-auto flex h-[56px] w-[56px] items-center justify-center rounded-xl border-2 border-border bg-surface text-text shadow-md hover:bg-surface-2 active:bg-surface-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus';

function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" data-map-control="true" aria-label={label} title={label} onClick={onClick} className={BUTTON}>
      {children}
    </button>
  );
}

/**
 * Единствените бутони над картата: приближи, отдалечи и (по желание) „Моето място“.
 * Без стрелки за местене (картата се влачи), без компас, цял екран, мащаб и завъртане.
 */
export function MapControls({
  onZoomIn,
  onZoomOut,
  onLocate,
  locating = false,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onLocate?: () => void;
  locating?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('map.controls')} className="pointer-events-none absolute right-3 top-3 z-10 flex flex-row gap-2 lg:flex-col">
      <MapButton label={t('map.zoomIn')} onClick={onZoomIn}>
        <Icon name="plus" size={28} />
      </MapButton>
      <MapButton label={t('map.zoomOut')} onClick={onZoomOut}>
        <svg viewBox="0 0 24 24" width={28} height={28} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </MapButton>
      {onLocate ? (
        <MapButton label={t('map.myLocation')} onClick={onLocate}>
          {locating ? <Spinner size={26} /> : <Icon name="crosshair" size={28} />}
        </MapButton>
      ) : null}
    </div>
  );
}

/**
 * Авторство, винаги видимо в долния ляв ъгъл (на тесен екран се пренася на втори ред, не се реже).
 * OpenFreeMap изисква: „OpenFreeMap © OpenMapTiles Data from OpenStreetMap“ (https://openfreemap.org/);
 * ODbL изисква „© OpenStreetMap contributors“ с връзка към авторските права.
 */
export function MapAttribution() {
  const { t } = useI18n();
  return (
    <div data-map-attribution="true" className="map-attribution">
      <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">
        OpenFreeMap
      </a>{' '}
      <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">
        © OpenMapTiles
      </a>{' '}
      {t('map.dataFrom')}{' '}
      <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer">
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
