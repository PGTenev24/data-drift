import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdminContext } from '@/components/admin/context';
import { ZoneEditor } from '@/components/admin/ZoneEditor';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('admin.newZone') };
}

export default async function NewZonePage() {
  const ctx = await getAdminContext();
  if (!ctx) redirect('/');
  const { t } = await getT();
  return (
    <Page title={t('admin.newZone')} wide>
      <ZoneEditor zoneId={null} center={ctx.municipality.center} zoom={ctx.municipality.zoom} />
    </Page>
  );
}
