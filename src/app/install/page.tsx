import type { Metadata } from 'next';
import { headers } from 'next/headers';
import QRCode from 'qrcode';
import { QrCode } from '@/components/install/QrCode';
import { InstallGuide } from '@/components/install/InstallGuide';
import { Page } from '@/components/layout/Page';
import { InstallButton } from '@/components/platform/install';
import { Alert, Card } from '@/components/ui/Card';
import { getT } from '@/i18n/server';
import { env } from '@/server/env';
import { originFrom } from '@/server/services/stripe';
import { pickQrTarget, readFreshRecord, recordRoot } from '../../../scripts/qr-lib.mjs';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('install.pageTitle') };
}

/** Страницата се строи при всяка заявка: адресът на тунела се чете от диска в момента на заявката. */
export default async function InstallPage() {
  const [{ t }, h] = await Promise.all([getT(), headers()]);

  // Произходът на самата заявка (зад тунел — HTTPS адресът на тунела). APP_URL се подава отделно:
  // pickQrTarget го предпочита, ако е публичен HTTPS (тогава заглавките на заявката не могат да подменят QR кода).
  const requestOrigin = originFrom(new Request('http://localhost/install', { headers: new Headers(h) }), {
    appUrl: null,
    trustProxy: env.trustProxy,
  });
  const recorded = readFreshRecord(recordRoot());
  const target = pickQrTarget({ requestOrigin, recordedUrl: recorded?.url ?? null, appUrl: env.appUrl });

  const svg = await QRCode.toString(target.url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });

  return (
    <Page title={t('install.pageTitle')} subtitle={t('install.pageIntro')}>
      <Card className="mb-6 flex flex-col items-center gap-4 text-center">
        <h2 className="text-2xl font-bold">{t('install.scanTitle')}</h2>
        <p>{t('install.scanText')}</p>
        <QrCode svg={svg} label={t('install.qrLabel', { url: target.url })} />
        <p className="text-muted">{t('install.addressLabel')}</p>
        <a
          href={target.url}
          data-testid="install-url"
          className="max-w-full select-all break-all text-xl font-semibold text-primary underline underline-offset-4"
        >
          {target.url}
        </a>
        {target.needsHttps ? (
          <div className="w-full text-left">
            <Alert tone="warning" live>
              {t('install.needsHttps')}
            </Alert>
          </div>
        ) : null}
        <InstallButton block />
      </Card>

      <section id="android" className="mb-6 scroll-mt-20">
        <h2 className="mb-3 text-2xl font-bold">{t('install.androidTitle')}</h2>
        <Card>
          <InstallGuide platform="android" t={t} />
        </Card>
      </section>

      <section id="ios" className="mb-6 scroll-mt-20">
        <h2 className="mb-3 text-2xl font-bold">{t('install.iosTitle')}</h2>
        <Card>
          <InstallGuide platform="ios" t={t} />
        </Card>
      </section>
    </Page>
  );
}
