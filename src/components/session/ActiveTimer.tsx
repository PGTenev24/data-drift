'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useCountdown } from '@/hooks/useCountdown';
import { useI18n } from '@/i18n/client';
import { formatTime } from '@/lib/time';
import type { SessionDTO } from '@/types/domain';
import { useActiveSessions } from './ActiveSessions';

function TimerCard({ session }: { session: SessionDTO }) {
  const { t, locale } = useI18n();
  const { text, done } = useCountdown(session.endAt);
  const name = locale === 'en' && session.zone.nameEn ? session.zone.nameEn : session.zone.name;
  if (session.status === 'PENDING') return null;
  return (
    <Link
      href={`/session/${session.id}`}
      className="flex flex-col gap-2 rounded-2xl border-2 border-primary bg-surface p-4 shadow-sm hover:bg-surface-2"
      aria-label={`${t('session.activeTitle')}: ${session.vehicle.plateDisplay}, ${name}. ${t('session.timerLabel', { time: text })}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ZoneBadge color={session.zone.color} name={name} size="sm" />
        <span className="font-semibold tabular">{session.vehicle.plateDisplay}</span>
      </div>
      <p className="text-base text-muted">{t('session.remaining')}</p>
      <p className={`timer ${done ? 'text-danger' : ''}`} aria-hidden>
        {text}
      </p>
      <p className="flex items-center justify-between gap-2 font-semibold">
        <span>{t('session.paidUntil', { time: formatTime(session.endAt, locale) })}</span>
        <span className="flex items-center gap-1 text-primary">
          {t('session.open')} <Icon name="chevronRight" size={20} />
        </span>
      </p>
    </Link>
  );
}

/** Огромният таймер на началния екран, когато има активно паркиране. */
export function ActiveTimers() {
  const { sessions } = useActiveSessions();
  const active = (sessions ?? []).filter((s) => s.status === 'ACTIVE');
  if (active.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {active.map((s) => (
        <TimerCard key={s.id} session={s} />
      ))}
    </div>
  );
}
