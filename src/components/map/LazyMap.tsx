'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { MapErrorBoundary } from '@/components/map/MapErrorBoundary';
import type { MapViewProps } from '@/components/map/MapView';
import MapFallback from '@/components/map/MapFallback';
import { Spinner } from '@/components/ui/Spinner';
import { useMapCapability, type MapCapability } from '@/components/map/useMapCapability';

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
  const [failed, setFailed] = useState(false);
  const mode: MapCapability = failed ? 'fallback' : capability;
  useEffect(() => {
    if (mode === 'fallback') onFallback?.();
  }, [mode, onFallback]);

  if (mode === 'checking') {
    return (
      <div className="grid h-full w-full place-items-center bg-surface-2 text-muted">
        <Spinner size={32} />
      </div>
    );
  }
  if (mode === 'fallback') return <MapFallback {...props} layout={fallbackLayout} />;
  return (
    <MapErrorBoundary fallback={<MapFallback {...props} layout={fallbackLayout} />} onError={() => setFailed(true)}>
      <InteractiveMap {...props} onUnavailable={() => setFailed(true)} />
    </MapErrorBoundary>
  );
}
