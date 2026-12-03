'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import type { ReactNode } from 'react';
import { clearPrivateCaches } from '@/client/offline';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';
import type { SessionUser } from '@/types/domain';

/** Само това, което шапката показва. Имейл и id не стигат до браузъра (и до офлайн кеша). */
export type ShellUser = Pick<SessionUser, 'name' | 'role'>;

interface NavItem {
  href: string;
  label: MessageKey;
  icon: IconName;
}

const MAIN: NavItem[] = [
  { href: '/', label: 'nav.map', icon: 'map' },
  { href: '/history', label: 'nav.history', icon: 'history' },
  { href: '/vehicles', label: 'nav.vehicles', icon: 'car' },
  { href: '/settings', label: 'nav.settings', icon: 'settings' },
];

function roleItems(user: ShellUser | null): NavItem[] {
  const items: NavItem[] = [];
  if (user?.role === 'admin') items.push({ href: '/admin', label: 'nav.admin', icon: 'chart' });
  if (user?.role === 'admin' || user?.role === 'inspector') {
    items.push({ href: '/inspector', label: 'nav.inspector', icon: 'shield' });
  }
  return items;
}

const isActive = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

function Logo() {
  return (
    <svg aria-hidden viewBox="0 0 512 512" className="h-11 w-11 shrink-0" focusable="false">
      <rect width="512" height="512" rx="112" fill="var(--color-primary, #1749c9)" />
      <path d="M256 456C256 456 128 318 128 226a128 128 0 0 1 256 0c0 92-128 230-128 230Z" fill="#fff" />
      <path
        d="M226 300V158h38a38 38 0 0 1 0 76h-38"
        fill="none"
        stroke="var(--color-primary, #1749c9)"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AppShell({ user, children }: { user: ShellUser | null; children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const extra = roleItems(user);
  // На телефона долу се събират 4 бутона с четим текст; за служебните роли — най-нужните.
  const [map, history, , settings] = MAIN;
  const bottom =
    user?.role === 'admin'
      ? [map, ...extra, settings]
      : user?.role === 'inspector'
        ? [map, history, ...extra, settings]
        : MAIN;
  // Разписката е за печат — без навигация около нея.
  const bare = pathname.startsWith('/receipt/');

  if (bare) return <main id="main">{children}</main>;

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-[2000] rounded-xl bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('nav.skip')}
      </a>
      <header className="no-print sticky top-0 z-[1000] border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-[calc(4rem-1px)] max-w-[90rem] items-center gap-2 px-4 sm:gap-4">
          <Link href="/" className="flex min-h-12 items-center gap-2 rounded-xl text-xl font-bold">
            <Logo />
            <span>{t('app.name')}</span>
          </Link>
          <nav aria-label={t('nav.main')} className="ml-6 hidden flex-1 lg:block">
            <ul className="flex items-center gap-1">
              {[...MAIN, ...extra].map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-14 items-center gap-2 rounded-xl px-3 font-medium ${
                        active ? 'bg-surface-2 text-primary' : 'text-text hover:bg-surface-2'
                      }`}
                    >
                      <Icon name={item.icon} size={20} />
                      {t(item.label)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden max-w-48 truncate text-lg text-muted md:inline">{user.name}</span>
                <button
                  type="button"
                  onClick={() => void clearPrivateCaches().finally(() => signOut({ redirectTo: '/' }))}
                  className="flex min-h-14 items-center gap-2 rounded-xl px-3 font-medium hover:bg-surface-2"
                >
                  <Icon name="logout" size={20} />
                  <span className="hidden sm:inline">{t('nav.logout')}</span>
                  <span className="sr-only sm:hidden">{t('nav.logout')}</span>
                </button>
              </>
            ) : (
              <Link
                href={`/login?next=${encodeURIComponent(pathname)}`}
                className="flex min-h-14 items-center gap-2 rounded-xl bg-surface-2 px-4 font-semibold text-primary"
              >
                <Icon name="login" size={20} />
                {t('nav.login')}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>

      {/* Обикновен долен колонтитул след <main> (не е фиксиран, затова не покрива авторството на картата).
          Отстъпът за долната навигация на телефона е тук, а не в <main>. */}
      <footer className="no-print border-t border-border bg-surface pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-x-6 px-4 py-2 text-lg text-muted">
          <span>{t('footer.copyright')}</span>
          <nav aria-label={t('footer.label')}>
            <ul className="flex flex-wrap gap-x-5">
              <li>
                <Link href="/legal" className="inline-flex min-h-12 items-center rounded-lg underline underline-offset-4">
                  {t('footer.legal')}
                </Link>
              </li>
              <li>
                <Link href="/sources" className="inline-flex min-h-12 items-center rounded-lg underline underline-offset-4">
                  {t('footer.sources')}
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>

      <nav
        aria-label={t('nav.main')}
        className="no-print safe-bottom fixed inset-x-0 bottom-0 z-[1000] border-t border-border bg-surface lg:hidden"
      >
        <ul className="flex">
          {bottom.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="min-w-0 flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-center text-lg font-semibold leading-tight [overflow-wrap:anywhere] hyphens-auto ${
                    active ? 'text-primary' : 'text-muted'
                  }`}
                >
                  <Icon name={item.icon} size={26} />
                  <span className="block max-w-full min-w-0">{t(item.label)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
