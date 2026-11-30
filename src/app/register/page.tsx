import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterForm } from '@/components/auth/AuthForms';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('auth.registerTitle') };
}

export default async function RegisterPage() {
  const { t } = await getT();
  return (
    <Page title={t('auth.registerTitle')}>
      <Suspense>
        <RegisterForm />
      </Suspense>
    </Page>
  );
}
