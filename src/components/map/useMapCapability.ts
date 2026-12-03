'use client';

import { useSyncExternalStore } from 'react';
import { canShowInteractiveMap } from '@/lib/webgl';

export type MapCapability = 'checking' | 'map' | 'fallback';

const subscribe = () => () => undefined;

/** 'map' — има WebGL2 (и не е изключено с ?nowebgl=1); 'fallback' — няма; 'checking' — на сървъра. */
export function useMapCapability(): MapCapability {
  return useSyncExternalStore<MapCapability>(
    subscribe,
    () => (canShowInteractiveMap() ? 'map' : 'fallback'),
    () => 'checking',
  );
}
