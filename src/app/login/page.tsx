import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/AuthForms';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';
import { env } from '@/server/env';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('auth.loginTitle') };
}

export default async function LoginPage() {
  const { t } = await getT();
  return (
    <Page title={t('auth.loginTitle')}>
      <Suspense>
        <LoginForm showDemo={env.demoMode} />
      </Suspense>
    </Page>
  );
}
