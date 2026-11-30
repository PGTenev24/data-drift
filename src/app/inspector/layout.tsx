import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getT } from '@/i18n/server';
import { getSessionUser } from '@/server/auth-guards';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('inspector.title') };
}

export default async function InspectorLayout({ children }: { children: ReactNode }) {
  // Достъп само за контрольори и администратори.
  const user = await getSessionUser();
  if (!user || (user.role !== 'inspector' && user.role !== 'admin')) redirect('/');
  return children;
}
