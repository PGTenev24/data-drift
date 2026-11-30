'use client';

import { useEffect, useState } from 'react';
import { api } from '@/client/api';
import type { PublicConfig } from '@/types/domain';

interface ConfigState {
  config: PublicConfig | null;
  /** Сървърно време − часовника на устройството (мс). */
  offsetMs: number;
}

let cached: ConfigState | null = null;
let pending: Promise<ConfigState> | null = null;

function load(): Promise<ConfigState> {
  if (cached) return Promise.resolve(cached);
  pending ??= api('GET /api/config').then((res) => {
    pending = null;
    if (!res.ok) return { config: null, offsetMs: 0 };
    cached = { config: res.data, offsetMs: new Date(res.data.serverNow).getTime() - Date.now() };
    return cached;
  });
  return pending;
}

/** Публичната конфигурация (демо режим, празници) и отместването на часовника. */
export function useConfig(): ConfigState {
  const [state, setState] = useState<ConfigState>(cached ?? { config: null, offsetMs: 0 });
  useEffect(() => {
    let alive = true;
    void load().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Текущото време по сървъра, обновявано на всеки `intervalMs`. */
export function useNow(intervalMs = 1000): Date {
  const { offsetMs } = useConfig();
  const [now, setNow] = useState(() => new Date(Date.now() + offsetMs));
  useEffect(() => {
    const tick = () => setNow(new Date(Date.now() + offsetMs));
    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, offsetMs]);
  return now;
}
