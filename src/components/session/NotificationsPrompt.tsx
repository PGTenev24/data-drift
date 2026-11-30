'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';
import { isIOS } from '@/lib/sms';

type PermissionState = 'unsupported' | 'default' | 'granted' | 'denied';

const read = (): PermissionState =>
  typeof Notification === 'undefined' ? 'unsupported' : (Notification.permission as PermissionState);

/** Предлага включване на известията (10 и 5 мин преди края). */
export function NotificationsPrompt({ always = false }: { always?: boolean }) {
  const { t } = useI18n();
  const initial = useSyncExternalStore(
    () => () => {},
    read,
    () => 'granted' as PermissionState,
  );
  const [state, setState] = useState<PermissionState | null>(null);
  const permission = state ?? initial;
  const ios = typeof navigator !== 'undefined' && isIOS(navigator.userAgent, navigator.maxTouchPoints);
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;

  if (permission === 'granted') return always ? <Alert tone="success">{t('notify.enabled')}</Alert> : null;
  if (permission === 'denied') return always ? <Alert tone="warning">{t('notify.denied')}</Alert> : null;
  if (permission === 'unsupported') {
    return <Alert>{ios && !standalone ? t('notify.iosHint') : t('notify.unsupported')}</Alert>;
  }
  return (
    <Alert
      title={t('notify.explain')}
      action={
        <Button
          variant="secondary"
          icon="bell"
          onClick={() => {
            void Notification.requestPermission().then((p) => setState(p as PermissionState));
          }}
        >
          {t('notify.enable')}
        </Button>
      }
    />
  );
}
