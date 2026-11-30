'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, type ClientError } from '@/client/api';
import { Alert, Card, EmptyState } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Loading } from '@/components/ui/Spinner';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useI18n } from '@/i18n/client';
import { formatMoney } from '@/lib/money';
import { formatShortDay, formatTime } from '@/lib/time';
import type { DashboardStats, RevenueByDay } from '@/types/domain';
import { MethodLabel, tdClass, thClass, zoneName } from './shared';

const DAYS = 14;
const REFRESH_MS = 30_000;

interface State {
  data: DashboardStats | null;
  error: ClientError | null;
  loading: boolean;
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-lg font-semibold text-muted">{label}</p>
      <p className="tabular text-4xl font-bold leading-tight">{value}</p>
      {sub ? <p className="text-lg text-muted">{sub}</p> : null}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <h2 className="text-2xl font-bold">{title}</h2>
      {children}
    </Card>
  );
}

/** Стълбова графика с чист CSS; същите данни има и в скрита таблица за екранни четци. */
function RevenueChart({ days }: { days: RevenueByDay[] }) {
  const { t, locale } = useI18n();
  const max = Math.max(1, ...days.map((d) => d.amountCents));
  const dayLabel = (date: string) => formatShortDay(`${date}T12:00:00Z`, locale);
  const summary = days.map((d) => `${dayLabel(d.date)}: ${formatMoney(d.amountCents, locale)}`).join('; ');

  return (
    <>
      <div className="overflow-x-auto pb-2" tabIndex={0} aria-label={t('admin.byDay')}>
        <div role="img" aria-label={`${t('admin.byDay')}. ${summary}`} className="flex h-72 items-stretch gap-2">
          {days.map((d) => (
            <div key={d.date} className="flex min-w-[4.75rem] flex-1 flex-col" aria-hidden>
              <div className="relative flex-1">
                <div
                  className="absolute inset-x-1 bottom-0 rounded-t-lg bg-primary"
                  style={{ height: `${(d.amountCents / max) * 82}%`, minHeight: 4 }}
                >
                  <span className="tabular absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-lg font-semibold">
                    {formatMoney(d.amountCents, locale)}
                  </span>
                </div>
              </div>
              <span className="mt-2 border-t-2 border-border pt-1 text-center text-lg text-muted">
                {dayLabel(d.date)}
              </span>
            </div>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>{t('admin.byDay')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('admin.colDate')}</th>
            <th scope="col">{t('admin.colAmount')}</th>
            <th scope="col">{t('admin.colSessions')}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{dayLabel(d.date)}</th>
              <td>{formatMoney(d.amountCents, locale)}</td>
              <td>{d.sessions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function AdminDashboard() {
  const { t, locale } = useI18n();
  const [state, setState] = useState<State>({ data: null, error: null, loading: true });

  const load = useCallback(async () => {
    const res = await api('GET /api/admin/stats', { query: { days: DAYS } });
    setState((s) =>
      res.ok ? { data: res.data, error: null, loading: false } : { data: s.data, error: res.error, loading: false },
    );
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const id = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [load]);

  const retry = () => {
    setState((s) => ({ ...s, loading: true }));
    void load();
  };

  const { data, error, loading } = state;

  if (!data) {
    if (loading) return <Loading label={t('common.loading')} />;
    return (
      <Alert
        tone="danger"
        live
        title={error ? t(error.messageKey) : t('common.error')}
        action={
          <Button variant="secondary" size="sm" onClick={retry}>
            {t('common.retry')}
          </Button>
        }
      />
    );
  }

  const lastDays = t('admin.lastDays', { n: data.rangeDays });

  return (
    <div className="flex flex-col gap-6">
      {error ? (
        <Alert
          tone="danger"
          live
          title={t(error.messageKey)}
          action={
            <Button variant="secondary" size="sm" onClick={retry} loading={loading}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 xl:grid-cols-4">
        <Tile label={t('admin.activeNow')} value={String(data.activeNow)} />
        <Tile label={t('admin.revenue')} value={formatMoney(data.totals.amountCents, locale)} sub={lastDays} />
        <Tile label={t('admin.sessions')} value={String(data.totals.sessions)} sub={lastDays} />
        <Tile label={t('admin.smsSessions')} value={String(data.totals.smsDeclaredSessions)} sub={lastDays} />
      </div>

      {/* Графиката е на цялата ширина, за да се виждат всичките дни без превъртане на десктоп. */}
      <Section title={t('admin.byDay')}>
        <RevenueChart days={data.revenueByDay} />
      </Section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <Section title={t('admin.byZone')}>
            {data.revenueByZone.length === 0 ? (
              <EmptyState icon="zone" title={t('zones.empty')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-lg">
                  <thead>
                    <tr className="border-b-2 border-border">
                      <th scope="col" className={thClass}>
                        {t('admin.colZone')}
                      </th>
                      <th scope="col" className={`${thClass} text-right`}>
                        {t('admin.colSessions')}
                      </th>
                      <th scope="col" className={`${thClass} text-right`}>
                        {t('admin.colAmount')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.revenueByZone.map((r) => (
                      <tr key={r.zone.id} className="border-b border-border last:border-0">
                        <td className={tdClass}>
                          <ZoneBadge color={r.zone.color} name={zoneName(r.zone, locale)} />
                        </td>
                        <td className={`${tdClass} tabular text-right`}>{r.sessions}</td>
                        <td className={`${tdClass} tabular text-right font-semibold`}>
                          {formatMoney(r.amountCents, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>

        <Section title={t('admin.activeList')}>
          {data.activeSessions.length === 0 ? (
            <EmptyState icon="car" title={t('admin.noActive')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-lg">
                <thead>
                  <tr className="border-b-2 border-border">
                    <th scope="col" className={thClass}>
                      {t('admin.colPlate')}
                    </th>
                    <th scope="col" className={thClass}>
                      {t('admin.colZone')}
                    </th>
                    <th scope="col" className={thClass}>
                      {t('admin.colMethod')}
                    </th>
                    <th scope="col" className={`${thClass} text-right`}>
                      {t('admin.colUntil')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.activeSessions.map((s) => (
                    <tr key={s.sessionId} className="border-b border-border last:border-0">
                      <th scope="row" className={`${tdClass} tabular whitespace-nowrap text-left font-bold`}>
                        {s.plateDisplay}
                      </th>
                      <td className={tdClass}>
                        <ZoneBadge color={s.zone.color} name={zoneName(s.zone, locale)} />
                      </td>
                      <td className={tdClass}>
                        <MethodLabel method={s.method} t={t} />
                        {s.method === 'SMS' && !s.verified ? (
                          <span className="block text-lg text-muted">{t('sms.unverified')}</span>
                        ) : null}
                      </td>
                      <td className={`${tdClass} tabular text-right font-semibold`}>{formatTime(s.endAt, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
