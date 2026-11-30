'use client';

import { useSyncExternalStore } from 'react';
import { api } from '@/client/api';
import { STORAGE } from '@/lib/constants';
import type { ZoneDTO } from '@/types/domain';

interface ZonesSnapshot {
  zones: ZoneDTO[] | null;
  error: boolean;
  /** Показваме запазени зони, защото няма връзка. */
  offline: boolean;
}

const SERVER: ZonesSnapshot = { zones: null, error: false, offline: false };
let snapshot: ZonesSnapshot = SERVER;
let started = false;
const listeners = new Set<() => void>();

function emit(next: Partial<ZonesSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const l of listeners) l();
}

function readCache(): ZoneDTO[] | null {
  try {
    const raw = localStorage.getItem(STORAGE.zonesCache);
    return raw ? (JSON.parse(raw) as ZoneDTO[]) : null;
  } catch {
    return null;
  }
}

/** Зарежда зоните наново (след промяна от админ или при „Опитай пак“). */
export async function reloadZones() {
  emit({ error: false });
  const res = await api('GET /api/zones');
  if (res.ok) {
    emit({ zones: res.data.zones, offline: false });
    try {
      localStorage.setItem(STORAGE.zonesCache, JSON.stringify(res.data.zones));
    } catch {
      // пълно хранилище — не е проблем
    }
    return;
  }
  const cached = readCache();
  if (cached) emit({ zones: cached, offline: true });
  else emit({ error: true });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!started) {
    started = true;
    queueMicrotask(() => {
      const cached = readCache();
      if (cached && !snapshot.zones) emit({ zones: cached });
      void reloadZones();
    });
  }
  return () => {
    listeners.delete(cb);
  };
}

/** Всички активни зони. Пазят се и локално, за да работи разпознаването без интернет. */
export function useZones() {
  const s = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER,
  );
  return { ...s, reload: reloadZones };
}
