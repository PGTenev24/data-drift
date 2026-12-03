'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { MapErrorBoundary } from '@/components/map/MapErrorBoundary';
import type { MapViewProps } from '@/components/map/MapView';
import MapFallback from '@/components/map/MapFallback';
import { Spinner } from '@/components/ui/Spinner';
import { useMapCapability, type MapCapability } from '@/components/map/useMapCapability';
import { mapUnavailableReason } from '@/lib/webgl';

/**
 * MapLibre GL JS иска window и WebGL2 → картата (и самата библиотека) се зарежда само в браузъра,
 * само на страниците с карта и само ако има WebGL2. Иначе — запасен вариант (съобщение + списък със зони) без библиотеката.
 */
const InteractiveMap = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-surface-2 text-muted">
      <Spinner size={32} />
    </div>
  ),
});

export function LazyMap({
  fallbackLayout = 'fill',
  onFallback,
  ...props
}: MapViewProps & {
  /** Как се подрежда запасният вариант (виж MapFallback). */
  fallbackLayout?: 'fill' | 'home';
  /** Извиква се, когато вместо картата се показва запасният вариант (родителят може да смени подредбата). */
  onFallback?: () => void;
}) {
  // Проверката е само в браузъра (на сървъра → 'checking', после се допълва при хидратацията).
  const capability = useMapCapability();
  // Картата тръгна, но после се провали (създаването се провали, загубен WebGL контекст) → запасен вариант.
  // failed: null — картата върви; иначе причината (за конзолата).
  const [failed, setFailed] = useState<string | null>(null);
  const mode: MapCapability = failed !== null ? 'fallback' : capability;
  useEffect(() => {
    if (mode !== 'fallback') return;
    // Истинската причина в конзолата — за да се види защо е съобщението вместо картата.
    console.warn(`[map] Показва се списък вместо карта. Причина: ${failed ?? mapUnavailableReason()}`);
    onFallback?.();
  }, [mode, failed, onFallback]);

  if (mode === 'checking') {
    return (
      <div className="grid h-full w-full place-items-center bg-surface-2 text-muted">
        <Spinner size={32} />
      </div>
    );
  }
  if (mode === 'fallback') return <MapFallback {...props} layout={fallbackLayout} />;
  return (
    <MapErrorBoundary
      fallback={<MapFallback {...props} layout={fallbackLayout} />}
      onError={(error) => setFailed(`грешка при зареждане на картата: ${describe(error)}`)}
    >
      <InteractiveMap {...props} onUnavailable={(reason) => setFailed(reason)} />
    </MapErrorBoundary>
  );
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
