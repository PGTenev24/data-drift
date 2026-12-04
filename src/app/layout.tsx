import '@fontsource-variable/inter';
import './globals.css';
import './splash.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { SplashScreen } from '@/components/layout/SplashScreen';
import { PlatformClient } from '@/components/platform/PlatformClient';
import { ActiveSessionsProvider } from '@/components/session/ActiveSessions';
import { I18nProvider } from '@/i18n/client';
import { getT } from '@/i18n/server';
import { STORAGE } from '@/lib/constants';
import { getSessionUser } from '@/server/auth-guards';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: { default: t('app.name'), template: `%s · ${t('app.name')}` },
    description: t('app.tagline'),
    applicationName: t('app.name'),
    appleWebApp: { capable: true, title: t('app.name'), statusBarStyle: 'default' },
    icons: {
      icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192' }],
      apple: '/icons/apple-touch-icon.png',
    },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1749c9' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
};

// Тема, размер на текста и дали началният екран вече е показан — преди първото рисуване, без премигване.
const prefsScript = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('${STORAGE.theme}')||'system';var dark=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);d.dataset.theme=dark?'dark':'light';if(localStorage.getItem('${STORAGE.textSize}')==='large')d.dataset.text='large';if(sessionStorage.getItem('${STORAGE.splashSeen}'))d.dataset.splash='seen';}catch(e){document.documentElement.dataset.theme='light';}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [{ locale }, user] = await Promise.all([getT(), getSessionUser()]);
  return (
    <html lang={locale} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prefsScript }} />
      </head>
      <body>
        <I18nProvider locale={locale}>
          <SplashScreen />
          <ActiveSessionsProvider enabled={!!user}>
            {/* Към браузъра отиват само име и роля — без имейл и id (страниците се пазят офлайн). */}
            <AppShell user={user ? { name: user.name, role: user.role } : null}>{children}</AppShell>
          </ActiveSessionsProvider>
          <PlatformClient />
        </I18nProvider>
      </body>
    </html>
  );
}
