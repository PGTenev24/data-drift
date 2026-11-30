import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAdminContext } from '@/components/admin/context';
import { ZoneEditor } from '@/components/admin/ZoneEditor';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('admin.editZone') };
}

export default async function EditZonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getAdminContext();
  if (!ctx) redirect('/');
  const { t } = await getT();
  return (
    <Page title={t('admin.editZone')} wide>
      <ZoneEditor zoneId={id} center={ctx.municipality.center} zoom={ctx.municipality.zoom} />
    </Page>
  );
}
