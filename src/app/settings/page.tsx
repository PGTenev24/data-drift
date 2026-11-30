import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Page } from '@/components/layout/Page';
import { InstallApp } from '@/components/platform/install';
import { LanguageSetting, LargeTextSetting, ThemeSetting } from '@/components/settings/SettingsClient';
import { NotificationsPrompt } from '@/components/session/NotificationsPrompt';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getT } from '@/i18n/server';
import { getSessionUser } from '@/server/auth-guards';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('settings.title') };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-3 text-2xl font-bold">{title}</h2>
      <Card className="flex flex-col gap-4">{children}</Card>
    </section>
  );
}

export default async function SettingsPage() {
  const [{ t }, user] = await Promise.all([getT(), getSessionUser()]);
  const roleLabel = user
    ? user.role === 'admin'
      ? t('settings.roleAdmin')
      : user.role === 'inspector'
        ? t('settings.roleInspector')
        : t('settings.roleUser')
    : '';
  return (
    <Page title={t('settings.title')}>
      <Section title={t('settings.profile')}>
        {user ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dd className="col-span-2 text-xl font-semibold break-words">{user.name}</dd>
            <dd className="col-span-2 break-all">{user.email}</dd>
            <dt className="text-muted">{t('settings.role')}</dt>
            <dd className="font-semibold">{roleLabel}</dd>
          </dl>
        ) : (
          <ButtonLink href="/login" icon="login" block>
            {t('nav.login')}
          </ButtonLink>
        )}
      </Section>
      <Section title={t('settings.language')}>
        <LanguageSetting />
      </Section>
      <Section title={t('settings.theme')}>
        <ThemeSetting />
      </Section>
      <Section title={t('settings.largeText')}>
        <LargeTextSetting />
      </Section>
      <Section title={t('settings.notifications')}>
        <NotificationsPrompt always />
      </Section>
      <Section title={t('settings.app')}>
        <InstallApp />
      </Section>
    </Page>
  );
}
