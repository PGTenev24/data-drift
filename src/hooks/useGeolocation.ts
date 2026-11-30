'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LatLng } from '@/types/geo';

export type GeoError = 'denied' | 'unavailable' | 'timeout';

export interface GeoState {
  point: LatLng | null;
  accuracy: number | null;
  loading: boolean;
  error: GeoError | null;
}

/** GPS позиция с таймаут 8 с. На телефон по HTTP браузърът не дава позиция → error 'unavailable'. */
export function useGeolocation(auto = true) {
  const [state, setState] = useState<GeoState>({ point: null, accuracy: null, loading: false, error: null });
  const watchId = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }, []);

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation || !window.isSecureContext) {
      setState((s) => ({ ...s, loading: false, error: 'unavailable' }));
      return;
    }
    stop();
    setState((s) => ({ ...s, loading: true, error: null }));
    watchId.current = navigator.geolocation.watchPosition(
      (pos) =>
        setState({
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          accuracy: pos.coords.accuracy,
          loading: false,
          error: null,
        }),
      (err) => {
        stop();
        setState((s) => ({
          ...s,
          loading: false,
          error: err.code === err.PERMISSION_DENIED ? 'denied' : err.code === err.TIMEOUT ? 'timeout' : 'unavailable',
        }));
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    );
  }, [stop]);

  useEffect(() => {
    if (auto) {
      // Започва след първото рисуване, за да не блокира зареждането.
      const id = window.setTimeout(locate, 0);
      return () => {
        window.clearTimeout(id);
        stop();
      };
    }
    return stop;
  }, [auto, locate, stop]);

  return { ...state, locate, stop };
}
