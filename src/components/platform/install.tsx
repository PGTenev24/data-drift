'use client';

import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/client';
import { isIOS } from '@/lib/sms';
import { getInstallEvent, setInstallEvent, subscribeInstall } from './install-store';

const STANDALONE_QUERY = '(display-mode: standalone)';

function subscribeStandalone(cb: () => void) {
  const mq = window.matchMedia(STANDALONE_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

function readStandalone() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia(STANDALONE_QUERY).matches || nav.standalone === true;
}

const readIOS = () => isIOS(navigator.userAgent, navigator.maxTouchPoints);
const noopSubscribe = () => () => {};

/** Инсталиране на приложението: бутон, указание за iOS/Android или „вече е инсталирано“. */
export function InstallApp() {
  const { t } = useI18n();
  const event = useSyncExternalStore(subscribeInstall, getInstallEvent, () => null);
  const standalone = useSyncExternalStore(subscribeStandalone, readStandalone, () => false);
  const ios = useSyncExternalStore(noopSubscribe, readIOS, () => false);

  async function install() {
    const ev = getInstallEvent();
    if (!ev) return;
    await ev.prompt();
    // Събитието може да се ползва само веднъж.
    setInstallEvent(null);
  }

  if (standalone) return <p className="font-semibold">{t('install.installed')}</p>;

  return (
    <div className="flex flex-col gap-3">
      <p>{t('install.text')}</p>
      {event ? (
        <Button icon="download" onClick={install} block>
          {t('install.button')}
        </Button>
      ) : (
        <p className="rounded-2xl bg-surface-2 p-4">{ios ? t('install.ios') : t('install.android')}</p>
      )}
    </div>
  );
}
