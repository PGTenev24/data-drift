'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, newKey } from '@/client/api';
import { getPref, setPref } from '@/client/prefs';
import { useActiveSessions } from '@/components/session/ActiveSessions';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, Card, DemoChip } from '@/components/ui/Card';
import { ChoiceGroup } from '@/components/ui/Choice';
import { DataStatusChip } from '@/components/ui/DataStatus';
import { Loading } from '@/components/ui/Spinner';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { AddVehicleForm } from '@/components/vehicles/AddVehicleForm';
import { zoneStatusText } from '@/components/zone/format';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/client';
import { STORAGE } from '@/lib/constants';
import { formatMoney } from '@/lib/money';
import { formatMinutes } from '@/lib/session';
import { formatTime } from '@/lib/time';
import type { ClientError } from '@/client/api';
import type { DurationOption, PaymentMethod, VehicleDTO, ZoneDTO } from '@/types/domain';
import type { LocationSource } from '@/types/geo';

export function ParkClient({ zoneId }: { zoneId: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const { config } = useConfig();
  const { sessions, refresh } = useActiveSessions();

  const [zone, setZone] = useState<ZoneDTO | null>(null);
  const [vehicles, setVehicles] = useState<VehicleDTO[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [options, setOptions] = useState<DurationOption[] | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState<ClientError | null>(null);
  const [paying, setPaying] = useState(false);
  const idemKey = useRef<string>('');

  const location = useMemo(() => {
    const src = params.get('src') as LocationSource | null;
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    if (src === 'GPS' && Number.isFinite(lat) && Number.isFinite(lng) && params.get('lat')) {
      return { point: { lat, lng }, source: 'GPS' as const };
    }
    return src === 'DEMO' && config ? { point: config.demoLocation, source: 'DEMO' as const } : undefined;
  }, [params, config]);

  // Зона и коли.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [z, v] = await Promise.all([
        api('GET /api/zones/:id', { params: { id: zoneId } }),
        api('GET /api/vehicles'),
      ]);
      if (!alive) return;
      if (!z.ok) return setLoadError(t(z.error.messageKey));
      if (!v.ok) return setLoadError(t(v.error.messageKey));
      setZone(z.data.zone);
      setVehicles(v.data.vehicles);
      const last = getPref(STORAGE.lastVehicleId);
      setVehicleId(v.data.vehicles.find((x) => x.id === last)?.id ?? v.data.vehicles[0]?.id ?? null);
      const lastMethod = getPref(STORAGE.lastMethod) as PaymentMethod | null;
      const methods: PaymentMethod[] = [];
      if (z.data.zone.supportsDirect) methods.push('CARD');
      if (z.data.zone.sms) methods.push('SMS');
      setMethod(lastMethod && methods.includes(lastMethod) ? lastMethod : (methods[0] ?? null));
    })();
    return () => {
      alive = false;
    };
  }, [zoneId, t]);

  // Опции за време за избрания метод.
  const loadOptions = useCallback(
    async (m: PaymentMethod) => {
      const res = await api('POST /api/quote', { body: { zoneId, method: m } });
      if (!res.ok) {
        setError(res.error);
        setOptions([]);
        return;
      }
      const allowed = res.data.options.filter((o) => o.allowed);
      setOptions(res.data.options);
      const last = Number(getPref(STORAGE.lastMinutes));
      setMinutes(allowed.find((o) => o.minutes === last)?.minutes ?? allowed[0]?.minutes ?? null);
    },
    [zoneId],
  );

  useEffect(() => {
    if (!method || !zone) return;
    idemKey.current = newKey();
    const id = window.setTimeout(() => void loadOptions(method), 0);
    return () => window.clearTimeout(id);
  }, [method, zone, loadOptions]);

  const vehicle = vehicles?.find((v) => v.id === vehicleId) ?? null;
  const option = options?.find((o) => o.minutes === minutes) ?? null;
  // Докато тече плащането, собственото ново паркиране (след refresh() и преди пренасочването) не е „вече паркирана“.
  const existing =
    vehicle && !paying ? sessions?.find((s) => s.vehicle.id === vehicle.id && s.status === 'ACTIVE') : undefined;
  const hiddenByPaidHours = options?.some((o) => !o.allowed && o.reason === 'EXCEEDS_PAID_HOURS');

  async function pay() {
    if (!zone || !vehicle || !method || !option) return;
    setPaying(true);
    setError(null);
    setPref(STORAGE.lastVehicleId, vehicle.id);
    setPref(STORAGE.lastMinutes, String(option.minutes));
    setPref(STORAGE.lastMethod, method);
    const res = await api('POST /api/sessions', {
      body: {
        vehicleId: vehicle.id,
        zoneId: zone.id,
        minutes: option.minutes,
        method,
        location,
        idempotencyKey: idemKey.current,
      },
    });
    if (!res.ok) {
      setPaying(false);
      setError(res.error);
      if (res.error.code !== 'NETWORK') idemKey.current = newKey();
      return;
    }
    const { session, next } = res.data;
    if (next.type === 'REDIRECT') {
      window.location.assign(next.url);
      return;
    }
    if (next.type === 'MOCK_CONFIRM') {
      const confirm = await api('POST /api/payments/:id/mock-confirm', { params: { id: next.paymentId } });
      if (!confirm.ok) {
        setPaying(false);
        setError(confirm.error);
        return;
      }
    }
    await refresh();
    router.replace(`/session/${session.id}?${next.type === 'OPEN_SMS' ? 'sms=1' : 'paid=1'}`);
  }

  if (loadError) {
    return (
      <Alert tone="danger" action={<ButtonLink href="/" variant="secondary">{t('common.home')}</ButtonLink>}>
        {loadError}
      </Alert>
    );
  }
  if (!zone || !vehicles) return <Loading label={t('common.loading')} />;

  const name = locale === 'en' && zone.nameEn ? zone.nameEn : zone.name;
  const city = locale === 'en' ? zone.municipalityNameEn : zone.municipalityName;
  const methods: PaymentMethod[] = [
    ...(zone.supportsDirect ? (['CARD'] as const) : []),
    ...(zone.sms ? (['SMS'] as const) : []),
  ];
  const duration = option ? formatMinutes(option.minutes, locale) : '';
  const amount = option ? formatMoney(option.amountCents, locale) : '';

  // Колата е помнена от предишния път, затова е под времето: първо се вижда изборът на време.
  const vehicleCard = (
    <Card className="flex flex-col gap-4">
      {vehicles.length === 0 ? (
        <>
          <h2 className="text-xl font-bold">{t('park.addPlate')}</h2>
          <AddVehicleForm
            compact
            onAdded={(v) => {
              setVehicles([v]);
              setVehicleId(v.id);
            }}
          />
        </>
      ) : vehicles.length === 1 ? (
        <p className="flex items-center justify-between gap-3">
          <span className="font-semibold">{t('park.vehicle')}</span>
          <span className="text-xl font-bold tabular">
            {vehicles[0].plateDisplay}
            {vehicles[0].nickname ? <span className="ml-2 text-lg font-normal text-muted">{vehicles[0].nickname}</span> : null}
          </span>
        </p>
      ) : (
        <ChoiceGroup
          label={t('park.vehicle')}
          columns="stack2"
          value={vehicleId}
          onChange={setVehicleId}
          options={vehicles.map((v) => ({ value: v.id, label: v.plateDisplay, sub: v.nickname ?? undefined }))}
        />
      )}
    </Card>
  );

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <ZoneBadge color={zone.color} name={name} size="lg" />
        <span className="text-xl font-semibold">{city}</span>
        <DataStatusChip status={zone.dataStatus} demoLabel={t('zone.demoData')} officialLabel={t('zone.verified')} />
      </div>

      {params.get('payment') === 'failed' ? <Alert tone="danger">{t('park.failed')}</Alert> : null}

      {!zone.status.paidNow ? (
        <Alert tone="success" title={t('errors.ZONE_FREE_NOW')}>
          {zoneStatusText(zone.status, t, locale, new Date())}
        </Alert>
      ) : null}

      {vehicles.length === 0 ? vehicleCard : null}

      {existing ? (
        <Alert
          tone="warning"
          title={t('errors.ACTIVE_SESSION_EXISTS')}
          action={<ButtonLink href={`/session/${existing.id}`}>{t('park.goToSession')}</ButtonLink>}
        />
      ) : null}

      {zone.status.paidNow && vehicle && !existing ? (
        <>
          {/* 2. Метод (само ако са два) и време */}
          <Card className="flex flex-col gap-5">
            {options === null ? (
              <Loading label={t('common.loading')} />
            ) : method === 'SMS' ? (
              <p className="text-lg">
                <span className="font-semibold">{t('park.duration')}: </span>
                {duration} · {amount}
              </p>
            ) : options.filter((o) => o.allowed).length === 0 ? (
              <Alert tone="warning">{t('park.noOptions')}</Alert>
            ) : (
              <ChoiceGroup
                label={t('park.duration')}
                value={minutes}
                onChange={setMinutes}
                columns={[1, 2, 4].includes(options.filter((o) => o.allowed).length) ? 2 : 3}
                options={options
                  .filter((o) => o.allowed)
                  .map((o) => ({
                    value: o.minutes,
                    label: formatMinutes(o.minutes, locale),
                    sub: formatMoney(o.amountCents, locale),
                  }))}
              />
            )}
            {methods.length > 1 ? (
              <ChoiceGroup
                label={t('park.method')}
                value={method}
                onChange={(m) => {
                  setMethod(m);
                  setOptions(null);
                }}
                options={methods.map((m) => ({ value: m, label: m === 'CARD' ? t('zone.methodCard') : t('zone.methodSms') }))}
              />
            ) : null}

            {hiddenByPaidHours && zone.status.paidUntil ? (
              <p className="text-lg text-muted">
                {t('park.paidUntilHint', { time: formatTime(zone.status.paidUntil, locale) })}
              </p>
            ) : null}
          </Card>

          {vehicles.length > 0 ? vehicleCard : null}

          {/* 3. Обобщение + плащане */}
          {option && method ? (
            <section aria-live="polite" className="flex flex-col gap-4">
              <Card className="flex flex-col gap-1 border-2 border-primary">
                <p className="text-lg">
                  {method === 'SMS' && zone.sms
                    ? t('park.summarySms', { number: zone.sms.number, amount, duration })
                    : t('park.summary', { amount, duration, zone: name, city })}
                </p>
                <p className="text-lg font-semibold tabular">{t('park.summaryPlate', { plate: vehicle.plateDisplay })}</p>
                {method === 'CARD' && config?.demoMode ? (
                  <DemoChip label={t('park.demoPayment')} className="mt-2 self-start" />
                ) : null}
                {method === 'SMS' && zone.dataStatus === 'DEMO' ? (
                  <DemoChip label={t('sms.demoNumber')} className="mt-2 self-start" />
                ) : null}
                {method === 'SMS' && zone.dataStatus === 'OFFICIAL' ? (
                  <Alert tone="warning" title={t('sms.officialTitle')}>
                    {t('sms.officialWarning', { city, amount })}
                  </Alert>
                ) : null}
              </Card>

              {error ? (
                <Alert tone="danger" live>
                  {t(error.messageKey)}
                </Alert>
              ) : null}
            </section>
          ) : null}

          {/* Лентата с плащането залепва над долната навигация: „Плати“ се вижда без превъртане. */}
          {option && method ? (
            <div className="sticky bottom-[var(--nav-h)] z-20 -mx-4 flex gap-3 border-t border-border bg-surface px-4 py-3 shadow-[0_-6px_16px_rgb(0_0_0/0.1)] sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
              <ButtonLink href="/" variant="secondary" size="lg" className="shrink-0 !px-4 lg:w-48">
                {t('common.cancel')}
              </ButtonLink>
              <Button
                size="lg"
                variant="success"
                block
                className="min-w-0 flex-1"
                icon={method === 'SMS' ? 'sms' : 'card'}
                loading={paying}
                onClick={() => void pay()}
              >
                {paying ? t('park.paying') : method === 'SMS' ? t('park.sendSms') : t('park.pay', { amount })}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {vehicles.length > 0 && !(zone.status.paidNow && vehicle && !existing) ? vehicleCard : null}

      {!zone.status.paidNow ? (
        <Link href="/" className="self-start font-semibold text-primary underline underline-offset-4">
          {t('common.home')}
        </Link>
      ) : null}
    </div>
  );
}
