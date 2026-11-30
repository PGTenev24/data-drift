import type { Metadata } from 'next';
import { HistoryClient } from '@/components/history/HistoryClient';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('history.title') };
}

export default async function HistoryPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto w-full max-w-4xl">
      <Page title={t('history.title')} wide>
        <HistoryClient />
      </Page>
    </div>
  );
}
