'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { BASEMAP, type Basemap } from '@/lib/basemap';

const BasemapContext = createContext<Basemap>(BASEMAP);

/** Подава подложката, решена на сървъра (с ArcGIS ключ, ако е зададен), към картите. */
export function BasemapProvider({ basemap, children }: { basemap: Basemap; children: ReactNode }) {
  return <BasemapContext.Provider value={basemap}>{children}</BasemapContext.Provider>;
}

export function useBasemap(): Basemap {
  return useContext(BasemapContext);
}
