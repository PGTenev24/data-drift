'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '@/client/api';
import { getPref, setPref } from '@/client/prefs';
import { Icon } from '@/components/ui/Icon';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/client';
import { STORAGE } from '@/lib/constants';
import type { SessionDTO } from '@/types/domain';

interface ActiveValue {
  /** null = още се зарежда; [] = няма активни. */
  sessions: SessionDTO[] | null;
  refresh: () => Promise<void>;
}

const ActiveContext = createContext<ActiveValue>({ sessions: [], refresh: async () => {} });

export const useActiveSessions = () => useContext(ActiveContext);

/** Активните паркирания на влезлия потребител (обновяват се на 30 с) + напомнянията. */
export function ActiveSessionsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [sessions, setSessions] = useState<SessionDTO[] | null>(enabled ? null : []);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const res = await api('GET /api/sessions/active');
    if (res.ok) setSessions(res.data.sessions);
    else if (res.status === 401) setSessions([]);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const first = window.setTimeout(() => void refresh(), 0);
    const id = window.setInterval(() => void refresh(), 30_000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, refresh]);

  return (
    <ActiveContext.Provider value={{ sessions: enabled ? sessions : [], refresh }}>
      {children}
      {enabled ? <Reminders sessions={sessions ?? []} /> : null}
    </ActiveContext.Provider>
  );
}

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // без звук
  }
}

async function systemNotify(title: string, body: string, tag: string, url: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url } });
    else new Notification(title, { body, tag, icon: '/icons/icon-192.png' });
  } catch {
    // известието не е критично — банерът в приложението е достатъчен
  }
}

/** Напомняния 10 и 5 минути преди края: системно известие (ако е разрешено) + банер, вибрация и звук. */
function Reminders({ sessions }: { sessions: SessionDTO[] }) {
  const { t, locale } = useI18n();
  const { offsetMs } = useConfig();
  const [banner, setBanner] = useState<{ text: string; url: string } | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
    for (const s of sessions) {
      if (s.status !== 'ACTIVE') continue;
      const zone = locale === 'en' && s.zone.nameEn ? s.zone.nameEn : s.zone.name;
      for (const minutes of [10, 5] as const) {
        const key = `${STORAGE.notified(s.id, minutes)}:${s.endAt}`;
        const delay = new Date(s.endAt).getTime() - minutes * 60_000 - (Date.now() + offsetMs);
        if (delay < -60_000 || getPref(key)) continue;
        timers.current.push(
          window.setTimeout(() => {
            setPref(key, '1');
            const text = t(minutes === 10 ? 'notify.tenMinutes' : 'notify.fiveMinutes', {
              plate: s.vehicle.plateDisplay,
              zone,
            });
            const url = `/session/${s.id}`;
            setBanner({ text, url });
            navigator.vibrate?.([200, 100, 200]);
            beep();
            void systemNotify(t('app.name'), text, `pbg-${s.id}-${minutes}`, url);
          }, Math.max(0, delay)),
        );
      }
    }
    return () => {
      for (const id of timers.current) window.clearTimeout(id);
    };
  }, [sessions, offsetMs, t, locale]);

  if (!banner) return null;
  return (
    <div className="no-print fixed inset-x-3 top-20 z-[1500] mx-auto max-w-lg" role="alert">
      <div className="flex items-start gap-3 rounded-2xl bg-warning-bg p-4 text-warning-text shadow-xl">
        <Icon name="bell" className="mt-0.5 shrink-0" />
        <a href={banner.url} className="flex-1 font-semibold underline-offset-4 hover:underline">
          {banner.text}
        </a>
        <button
          type="button"
          onClick={() => setBanner(null)}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-xl hover:bg-surface-2"
          aria-label={t('common.close')}
        >
          <Icon name="x" />
        </button>
      </div>
    </div>
  );
}
