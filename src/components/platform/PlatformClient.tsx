'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useI18n } from '@/i18n/client';
import { setInstallEvent, type InstallPromptEvent } from './install-store';
import { STORAGE } from '@/lib/constants';
import { applyStoredPrefs, applyTheme, DARK_QUERY, readThemePref } from './theme';

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

/** Свързва PWA (service worker), темата и офлайн съобщението с цялото приложение. */
export function PlatformClient() {
  const { t } = useI18n();
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

  // Service worker — само в production, за да не пречи на разработката.
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      // updateViaCache: 'none' — браузърът винаги проверява за нов sw.js (новата версия идва при следващо отваряне).
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }, []);

  // При тема „като устройството“ следи промяната на устройството на живо.
  useEffect(() => {
    const mq = window.matchMedia(DARK_QUERY);
    const onChange = () => {
      if (readThemePref() === 'system') applyTheme('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Промяна на тема/акцент/размер на текста в друг раздел → прилага се и тук.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE.theme || e.key === STORAGE.accent || e.key === STORAGE.textSize) applyStoredPrefs();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Пази събитието за инсталиране, за да го ползва бутонът в настройките.
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (online) return null;
  return (
    <div
      role="status"
      className="no-print fixed inset-x-3 bottom-[calc(var(--nav-h)+1rem)] z-[1100] mx-auto flex max-w-2xl items-center gap-3 rounded-2xl border-2 border-border bg-surface p-4 text-lg font-semibold text-text shadow-lg"
    >
      <Icon name="offline" className="shrink-0" />
      <span>{t('offline.banner')}</span>
    </div>
  );
}
