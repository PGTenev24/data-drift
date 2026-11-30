'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';

const ITEMS: { href: string; label: MessageKey; icon: IconName; exact: boolean }[] = [
  { href: '/admin', label: 'admin.title', icon: 'chart', exact: true },
  { href: '/admin/zones', label: 'admin.zones', icon: 'zone', exact: false },
];

/** Подменю на админ панела; текущата страница е отбелязана с aria-current. */
export function AdminNav() {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <nav aria-label={t('admin.title')}>
      <ul className="flex flex-wrap gap-1">
        {ITEMS.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 items-center gap-2 border-b-4 px-4 text-lg font-semibold ${
                  active ? 'border-primary text-primary' : 'border-transparent text-text hover:bg-surface-2'
                }`}
              >
                <Icon name={item.icon} size={22} />
                {t(item.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
