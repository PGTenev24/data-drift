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
import { buildPrefsScript, DEFAULT_ACCENT, themeColor } from '@/lib/themes';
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
    // По-стари iPhone (преди iOS 16.4) четат само този таг за режим на цял екран; Next 16 слага само mobile-web-app-capable.
    other: { 'apple-mobile-web-app-capable': 'yes' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // theme-color е НАРОЧНО извън viewport: един таг <meta name="theme-color"> в <head> (по-долу), който
  // скриптът и настройките сменят според акцента и режима.
};

// Тема, акцент, размер на текста и дали началният екран вече е показан — преди първото рисуване, без премигване.
const prefsScript = buildPrefsScript({
  theme: STORAGE.theme,
  textSize: STORAGE.textSize,
  accent: STORAGE.accent,
  splashSeen: STORAGE.splashSeen,
});

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [{ locale }, user] = await Promise.all([getT(), getSessionUser()]);
  return (
    <html lang={locale} data-theme="light" data-accent={DEFAULT_ACCENT} suppressHydrationWarning>
      <head>
        {/* Без JavaScript: стандартният цвят. С JavaScript скриптът по-долу създава единствения <meta name="theme-color">. */}
        <noscript>
          <meta name="theme-color" content={themeColor(DEFAULT_ACCENT, 'light')} />
        </noscript>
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
