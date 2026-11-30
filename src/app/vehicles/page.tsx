import type { Metadata } from 'next';
import { Page } from '@/components/layout/Page';
import { VehiclesClient } from '@/components/vehicles/VehiclesClient';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('vehicles.title') };
}

export default async function VehiclesPage() {
  const { t } = await getT();
  return (
    <Page title={t('vehicles.title')}>
      <VehiclesClient />
    </Page>
  );
}
