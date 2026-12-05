'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type ClientError } from '@/client/api';
import { LazyMap } from '@/components/map/LazyMap';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, Card, EmptyState } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { formatMinutes } from '@/lib/session';
import type { ZoneDTO } from '@/types/domain';
import type { LatLng } from '@/types/geo';
import { MethodLabel, tdClass, thClass, zoneName } from './shared';

/** Съобщения след запис/изтриване (идват в адреса като ?msg=...). */
const FLASH: Record<string, MessageKey> = {
  saved: 'admin.form.saved',
  deleted: 'admin.form.deleted',
  deactivated: 'admin.form.deactivated',
};

interface State {
  zones: ZoneDTO[] | null;
  error: ClientError | null;
  loading: boolean;
}

export function AdminZones({ center, zoom }: { center: LatLng; zoom: number }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const flashKey = FLASH[useSearchParams().get('msg') ?? ''];
  const [state, setState] = useState<State>({ zones: null, error: null, loading: true });

  const load = useCallback(async () => {
    const res = await api('GET /api/admin/zones');
    setState(res.ok ? { zones: res.data.zones, error: null, loading: false } : { zones: null, error: res.error, loading: false });
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const retry = () => {
    setState({ zones: null, error: null, loading: true });
    void load();
  };

  const focus = useMemo(() => ({ center, zoom, key: 'admin-zones' }), [center, zoom]);
  const { zones, error, loading } = state;

  if (loading) return <Loading label={t('common.loading')} />;
  if (!zones) {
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

  return (
    <div className="flex flex-col gap-6">
      {flashKey ? (
        <Alert tone="success" live>
          {t(flashKey)}
        </Alert>
      ) : null}

      {zones.length === 0 ? (
        <EmptyState icon="zone" title={t('zones.empty')}>
          <ButtonLink href="/admin/zones/new" icon="plus">
            {t('admin.newZone')}
          </ButtonLink>
        </EmptyState>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {zones.length > 0 ? (
          <Card className="relative hidden min-w-0 overflow-x-auto p-2 sm:p-4 md:block">
            <table className="w-full text-lg">
              <caption className="sr-only">{t('admin.zones')}</caption>
              <thead>
                <tr className="border-b-2 border-border">
                  <th scope="col" className={thClass}>
                    {t('admin.colZone')}
                  </th>
                  <th scope="col" className={thClass}>
                    {t('admin.colPrice')}
                  </th>
                  <th scope="col" className={thClass}>
                    {t('admin.form.step')} / {t('admin.form.max')}
                  </th>
                  <th scope="col" className={thClass}>
                    {t('admin.form.methods')}
                  </th>
                  <th scope="col" className={thClass}>
                    {t('admin.colStatus')}
                  </th>
                  <th scope="col" className={thClass}>
                    <span className="sr-only">{t('common.edit')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id} className="border-b border-border last:border-0">
                    <th scope="row" className={`${tdClass} text-left`}>
                      <ZoneBadge color={z.color} name={zoneName(z, locale)} />
                    </th>
                    <td className={`${tdClass} tabular whitespace-nowrap font-semibold`}>
                      {formatMoney(z.priceCentsPerHour, locale)}
                    </td>
                    <td className={`${tdClass} tabular whitespace-nowrap`}>
                      {formatMinutes(z.stepMinutes, locale)}
                      <span className="block text-lg text-muted">
                        {t('zone.maxStay', { duration: formatMinutes(z.maxMinutes, locale) })}
                      </span>
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-col gap-1">
                        {z.supportsDirect ? <MethodLabel method="CARD" t={t} /> : null}
                        {z.supportsSms ? <MethodLabel method="SMS" t={t} /> : null}
                      </div>
                    </td>
                    <td className={`${tdClass} whitespace-nowrap`}>
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <span
                          aria-hidden
                          className={`inline-block h-3 w-3 rounded-full ${z.isActive ? 'bg-success' : 'bg-muted'}`}
                        />
                        {z.isActive ? t('admin.zoneActive') : t('admin.zoneInactive')}
                      </span>
                    </td>
                    <td className={tdClass}>
                      <ButtonLink
                        href={`/admin/zones/${z.id}`}
                        variant="secondary"
                        size="sm"
                        icon="pencil"
                        aria-label={`${t('common.edit')}: ${zoneName(z, locale)}`}
                      >
                        {t('common.edit')}
                      </ButtonLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : null}

        {zones.length > 0 ? (
          <ul className="flex min-w-0 flex-col gap-3 md:hidden">
            {zones.map((z) => (
              <li key={z.id}>
                <Card className="flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ZoneBadge color={z.color} name={zoneName(z, locale)} />
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <span aria-hidden className={`inline-block h-3 w-3 rounded-full ${z.isActive ? 'bg-success' : 'bg-muted'}`} />
                      {z.isActive ? t('admin.zoneActive') : t('admin.zoneInactive')}
                    </span>
                  </div>
                  <p className="tabular">
                    <span className="font-semibold">{formatMoney(z.priceCentsPerHour, locale)}</span> · {formatMinutes(z.stepMinutes, locale)} ·{' '}
                    {t('zone.maxStay', { duration: formatMinutes(z.maxMinutes, locale) })}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {z.supportsDirect ? <MethodLabel method="CARD" t={t} /> : null}
                    {z.supportsSms ? <MethodLabel method="SMS" t={t} /> : null}
                  </div>
                  <ButtonLink
                    href={`/admin/zones/${z.id}`}
                    variant="secondary"
                    icon="pencil"
                    aria-label={`${t('common.edit')}: ${zoneName(z, locale)}`}
                  >
                    {t('common.edit')}
                  </ButtonLink>
                </Card>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="h-[26rem] overflow-hidden rounded-2xl border border-border xl:sticky xl:top-24 xl:h-[40rem]">
          <LazyMap
            zones={zones}
            selectedId={null}
            userPoint={null}
            focus={focus}
            ariaLabel={t('map.label')}
            youAreHere={t('map.youAreHere')}
            onSelectZone={(z) => router.push(`/admin/zones/${z.id}`)}
          />
        </div>
      </div>
    </div>
  );
}
