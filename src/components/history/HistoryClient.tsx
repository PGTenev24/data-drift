'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/client/api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, Card, DemoChip, EmptyState } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useI18n } from '@/i18n/client';
import { formatMoney } from '@/lib/money';
import { formatMinutes } from '@/lib/session';
import { formatDate, formatTime } from '@/lib/time';
import type { HistoryResponse } from '@/types/api';
import type { SessionDTO } from '@/types/domain';

const PAGE_SIZE = 20;

const STATUS_KEY = {
  ACTIVE: 'session.active',
  PENDING: 'session.pending',
  EXPIRED: 'session.expired',
  CANCELLED: 'session.cancelled',
} as const;

export function HistoryClient() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<SessionDTO[] | null>(null);
  const [summary, setSummary] = useState<HistoryResponse['summary'] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Зарежда страница; без курсор започва списъка отначало.
  const load = useCallback(
    async (from: string | null) => {
      const res = await api('GET /api/sessions', {
        query: { limit: PAGE_SIZE, ...(from ? { cursor: from } : {}) },
      });
      if (!res.ok) {
        setError(t(res.error.messageKey));
        return;
      }
      setError(null);
      setSummary(res.data.summary);
      setCursor(res.data.nextCursor);
      setItems((prev) => (from && prev ? [...prev, ...res.data.items] : res.data.items));
    },
    [t],
  );

  useEffect(() => {
    const id = window.setTimeout(() => void load(null), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  async function more() {
    setLoadingMore(true);
    await load(cursor);
    setLoadingMore(false);
  }

  function retry() {
    setError(null);
    setItems(null);
    void load(null);
  }

  if (items === null) {
    if (error) {
      return (
        <Alert
          tone="danger"
          live
          action={
            <Button variant="secondary" onClick={retry}>
              {t('common.retry')}
            </Button>
          }
        >
          {error}
        </Alert>
      );
    }
    return <Loading label={t('common.loading')} />;
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      {summary ? (
        <dl className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
          <Stat label={t('history.month')} value={formatMoney(summary.monthAmountCents, locale)} />
          <Stat label={t('history.total')} value={formatMoney(summary.totalAmountCents, locale)} />
          <Stat label={t('history.count')} value={String(summary.count)} />
        </dl>
      ) : null}

      {error ? (
        <Alert
          tone="danger"
          live
          action={
            <Button variant="secondary" onClick={() => void more()}>
              {t('common.retry')}
            </Button>
          }
        >
          {error}
        </Alert>
      ) : null}

      {items.length === 0 ? (
        <EmptyState icon="history" title={t('history.empty')}>
          <ButtonLink href="/" icon="map">
            {t('common.home')}
          </ButtonLink>
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((s) => {
            const zoneName = locale === 'en' && s.zone.nameEn ? s.zone.nameEn : s.zone.name;
            const city = locale === 'en' ? s.zone.municipalityNameEn : s.zone.municipalityName;
            const isSms = s.method === 'SMS';
            return (
              <li key={s.id}>
                <Link
                  href={`/session/${s.id}`}
                  className="block rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2 lg:p-5"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <ZoneBadge color={s.zone.color} name={zoneName} />
                    <span className="text-muted">{city}</span>
                    {s.isDemo ? <DemoChip label={t('common.demo')} /> : null}
                    <Icon name="chevronRight" className="ml-auto shrink-0 text-muted" />
                  </div>
                  <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                    <p className="text-xl font-bold tracking-wide tabular">{s.vehicle.plateDisplay}</p>
                    <p className="tabular">
                      <span className="text-muted">{formatDate(s.startAt, locale)}</span>
                      <br />
                      {formatTime(s.startAt, locale)} – {formatTime(s.endAt, locale)}
                      <span className="text-muted"> · {formatMinutes(s.totalMinutes, locale)}</span>
                    </p>
                    <p className="text-xl font-bold tabular lg:text-right">{formatMoney(s.amountCents, locale)}</p>
                    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 lg:justify-end">
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name={isSms ? 'sms' : 'card'} size={20} />
                        {isSms ? t('receipt.sms') : t('receipt.card')}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Icon name={s.status === 'ACTIVE' ? 'check' : s.status === 'CANCELLED' ? 'x' : 'clock'} size={20} />
                        {t(STATUS_KEY[s.status])}
                      </span>
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {cursor ? (
        <Button variant="secondary" block loading={loadingMore} onClick={() => void more()}>
          {t('common.showMore')}
        </Button>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="!p-3 text-center sm:!p-5">
      <dt className="text-lg text-muted ">{label}</dt>
      <dd className="mt-1 text-xl font-bold tabular sm:text-2xl">{value}</dd>
    </Card>
  );
}
