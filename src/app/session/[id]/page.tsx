import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Page } from '@/components/layout/Page';
import { SessionClient } from '@/components/session/SessionClient';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('session.title') };
}

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { t }] = await Promise.all([params, getT()]);
  return (
    <Page title={t('session.title')}>
      <Suspense>
        <SessionClient id={id} />
      </Suspense>
    </Page>
  );
}
