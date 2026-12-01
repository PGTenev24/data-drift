'use client';

import Link from 'next/link';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, Card } from '@/components/ui/Card';
import { useI18n } from '@/i18n/client';

export type GpsIntroMode = 'prompt' | 'denied' | 'unavailable' | 'error';

/**
 * Обяснение ПРЕДИ браузърът да поиска местоположение + ръчна алтернатива (град и зона).
 * Бутонът „Демо локация“ е в HomeClient и е винаги наличен.
 */
export function GpsIntro({
  mode,
  errorText,
  onAllow,
  onRetry,
}: {
  mode: GpsIntroMode;
  errorText?: string | null;
  onAllow: () => void;
  onRetry: () => void;
}) {
  const { t } = useI18n();

  const manual = (
    <ButtonLink href="/zones" variant={mode === 'prompt' ? 'secondary' : 'primary'} icon="list">
      {t('gps.chooseManual')}
    </ButtonLink>
  );

  if (mode === 'prompt') {
    return (
      <Card className="flex flex-col gap-3" role="group" aria-labelledby="gps-intro-title">
        <h2 id="gps-intro-title" className="text-xl font-bold">
          {t('gps.title')}
        </h2>
        <p>{t('gps.why')}</p>
        <p>{t('gps.onDevice')}</p>
        <p>{t('gps.sentOnce')}</p>
        <Link href="/legal#privacy" className="self-start py-2 font-semibold text-primary underline underline-offset-2 focus-visible:outline-2">
          {t('gps.privacyLink')}
        </Link>
        <Button variant="primary" icon="crosshair" onClick={onAllow}>
          {t('gps.allow')}
        </Button>
        {manual}
        <p className="text-muted">{t('gps.manualNote')}</p>
      </Card>
    );
  }

  const title =
    mode === 'denied' ? t('gps.deniedTitle') : mode === 'unavailable' ? t('gps.unavailableTitle') : errorText;
  const hint = mode === 'denied' ? t('gps.deniedHint') : mode === 'unavailable' ? t('gps.unavailableHint') : t('gps.manualNote');

  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <Alert tone="warning" title={title}>
        {hint}
      </Alert>
      {mode === 'error' ? (
        <Button variant="secondary" icon="crosshair" onClick={onRetry}>
          {t('gps.retry')}
        </Button>
      ) : null}
      {manual}
    </div>
  );
}
