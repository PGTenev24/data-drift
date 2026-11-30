import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/AdminNav';
import { getAdminContext } from '@/components/admin/context';
import { getT } from '@/i18n/server';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await getAdminContext();
  if (!ctx) redirect('/');
  const { t, locale } = await getT();
  const name = locale === 'en' ? ctx.municipality.nameEn : ctx.municipality.name;
  return (
    <>
      <div className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-x-6 px-4 sm:px-6">
          <AdminNav />
          <p className="py-2 text-lg font-semibold">{t('admin.municipality', { name })}</p>
        </div>
      </div>
      {children}
    </>
  );
}
