import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AdminZones } from '@/components/admin/AdminZones';
import { getAdminContext } from '@/components/admin/context';
import { Page } from '@/components/layout/Page';
import { ButtonLink } from '@/components/ui/Button';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('admin.zones') };
}

export default async function AdminZonesPage() {
  const ctx = await getAdminContext();
  if (!ctx) redirect('/');
  const { t } = await getT();
  return (
    <Page
      title={t('admin.zones')}
      wide
      actions={
        <ButtonLink href="/admin/zones/new" icon="plus">
          {t('admin.newZone')}
        </ButtonLink>
      }
    >
      <Suspense>
        <AdminZones center={ctx.municipality.center} zoom={ctx.municipality.zoom} />
      </Suspense>
    </Page>
  );
}
