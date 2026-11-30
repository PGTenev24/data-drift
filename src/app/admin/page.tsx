import type { Metadata } from 'next';
import { AdminDashboard } from '@/components/admin/AdminDashboard';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('admin.title') };
}

export default async function AdminPage() {
  const { t } = await getT();
  return (
    <Page title={t('admin.title')} wide>
      <AdminDashboard />
    </Page>
  );
}
