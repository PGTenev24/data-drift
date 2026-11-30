import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Page } from '@/components/layout/Page';
import { ParkClient } from '@/components/park/ParkClient';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('park.title') };
}

export default async function ParkPage({ params }: { params: Promise<{ zoneId: string }> }) {
  const [{ zoneId }, { t }] = await Promise.all([params, getT()]);
  return (
    <Page title={t('park.title')}>
      <Suspense>
        <ParkClient zoneId={zoneId} />
      </Suspense>
    </Page>
  );
}
