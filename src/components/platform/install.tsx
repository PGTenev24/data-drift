'use client';

import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { InstallGuide } from '@/components/install/InstallGuide';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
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

/** Състоянието на инсталирането. `ready` е false на сървъра и при хидратиране — тогава нищо не се показва. */
function useInstallState() {
  const event = useSyncExternalStore(subscribeInstall, getInstallEvent, () => null);
  const standalone = useSyncExternalStore(subscribeStandalone, readStandalone, () => false);
  const ios = useSyncExternalStore(noopSubscribe, readIOS, () => false);
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return { event, standalone, ios, ready };
}

async function promptInstall() {
  const ev = getInstallEvent();
  if (!ev) return;
  await ev.prompt();
  // Събитието може да се ползва само веднъж.
  setInstallEvent(null);
}

/**
 * Бутон „Инсталирай“.
 * - Chrome/Edge с готово събитие → диалогът на браузъра;
 * - iPhone/iPad → диалог с указания (Safari няма програмно инсталиране);
 * - иначе → връзка към /install (QR код и указания).
 * Вече инсталирано (отворено като приложение) → не се показва.
 * `compact` е по-кратък текст и по-малък бутон, за заглавната лента.
 */
export function InstallButton({ compact = false, block = false }: { compact?: boolean; block?: boolean }) {
  const { t } = useI18n();
  const { event, standalone, ios, ready } = useInstallState();
  const [help, setHelp] = useState(false);
  const onInstallPage = usePathname() === '/install';

  if (!ready || standalone) return null;

  // В шапката на телефона има място само за иконата; надписът остава за екранните четци (от 640 px се вижда).
  const label = compact ? <span className="max-sm:sr-only">{t('install.short')}</span> : t('install.button');
  const variant = compact ? 'secondary' : 'primary';
  const size = compact ? 'sm' : 'md';
  // По-тясно на телефон, за да се събере шапката на 360 px и с голям текст.
  const extra = compact ? 'max-sm:px-3' : '';

  if (event) {
    return (
      <Button icon="download" variant={variant} size={size} block={block} className={extra} onClick={promptInstall}>
        {label}
      </Button>
    );
  }
  if (ios) {
    return (
      <>
        <Button icon="download" variant={variant} size={size} block={block} className={extra} onClick={() => setHelp(true)}>
          {label}
        </Button>
        <Dialog
          open={help}
          onClose={() => setHelp(false)}
          title={t('install.iosTitle')}
          actions={
            <Button block onClick={() => setHelp(false)}>
              {t('install.close')}
            </Button>
          }
        >
          <InstallGuide platform="ios" t={t} compact />
        </Dialog>
      </>
    );
  }
  // Вече сме на /install (напр. на компютър без подкана за инсталиране) → към указанията, не към същата страница.
  return (
    <ButtonLink href={onInstallPage ? '#android' : '/install'} icon="download" variant={variant} size={size} block={block} className={extra}>
      {label}
    </ButtonLink>
  );
}

/** Секция „Приложение“ в настройките: пояснение + бутон, или „вече е инсталирано“. */
export function InstallApp() {
  const { t } = useI18n();
  const { event, standalone, ios } = useInstallState();

  if (standalone) return <p className="font-semibold">{t('install.installed')}</p>;

  return (
    <div className="flex flex-col gap-3">
      <p>{t('install.text')}</p>
      {event ? null : <p className="rounded-2xl bg-surface-2 p-4">{ios ? t('install.ios') : t('install.android')}</p>}
      <InstallButton block />
    </div>
  );
}
