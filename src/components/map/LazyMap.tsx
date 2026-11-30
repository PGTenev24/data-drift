'use client';

import dynamic from 'next/dynamic';
import { Spinner } from '@/components/ui/Spinner';

/** Leaflet иска window → картата се зарежда само в браузъра. */
export const LazyMap = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-surface-2 text-muted">
      <Spinner size={32} />
    </div>
  ),
});
