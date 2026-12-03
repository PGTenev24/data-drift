'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, newKey, type ClientError } from '@/client/api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, Card, DemoChip } from '@/components/ui/Card';
import { ChoiceGroup } from '@/components/ui/Choice';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useConfig, useNow } from '@/hooks/useConfig';
import { useCountdown } from '@/hooks/useCountdown';
import { useI18n } from '@/i18n/client';
import type { MessageKey } from '@/i18n';
import { formatMoney } from '@/lib/money';
import { addedMinutes } from '@/lib/pricing';
import { formatMinutes, isSmsUndoWindow } from '@/lib/session';
import { buildSmsBody, buildSmsHref } from '@/lib/sms';
import { formatDateTime, formatTime } from '@/lib/time';
import type { DurationOption, PaymentDTO, SessionDTO } from '@/types/domain';
import { useActiveSessions } from './ActiveSessions';
import { NotificationsPrompt } from './NotificationsPrompt';

const STATUS_KEY: Record<SessionDTO['status'], MessageKey> = {
  ACTIVE: 'session.active',
  PENDING: 'session.pending',
  EXPIRED: 'session.expired',
  CANCELLED: 'session.cancelled',
};

function paymentLabel(p: PaymentDTO): MessageKey | null {
  if (p.status === 'PENDING') return 'session.paymentPending';
  if (p.status === 'FAILED') return 'session.paymentFailed';
  if (p.status === 'CANCELLED') return 'session.paymentCancelled';
  if (p.status === 'DECLARED') return 'session.paymentDeclared';
  return p.isDemo ? 'session.paymentDemo' : null;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      icon={done ? 'check' : 'copy'}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
      aria-label={`${t('common.copy')}: ${label}`}
    >
      {done ? t('common.copied') : t('common.copy')}
    </Button>
  );
}

export function SessionClient({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const { config } = useConfig();
  const { refresh: refreshActive } = useActiveSessions();
  const now = useNow(1000);

  const [session, setSession] = useState<SessionDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [options, setOptions] = useState<DurationOption[] | null>(null);
  /** Час, след който паркирането тук е безплатно, когато за удължаване не остава платено време. */
  const [freeAfter, setFreeAfter] = useState<string | null>(null);
  const [extendMinutes, setExtendMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState<'extend' | 'cancel' | null>(null);
  const [error, setError] = useState<ClientError | null>(null);
  const [notice, setNotice] = useState<string | null>(params.get('paid') ? t('session.paidOk') : null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [sms, setSms] = useState<{ number: string; body: string; demo: boolean } | null>(null);
  const extendKey = useRef(newKey());

  const load = useCallback(async () => {
    const res = await api('GET /api/sessions/:id', { params: { id } });
    if (res.ok) setSession(res.data.session);
    else setLoadError(t(res.error.messageKey));
  }, [id, t]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const pending = session?.status === 'PENDING';
    const iv = window.setInterval(() => void load(), pending ? 2000 : 15000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(iv);
    };
  }, [load, session?.status]);

  // Опции за удължаване.
  const canExtend = session?.canExtend ?? false;
  const zoneId = session?.zone.id;
  const method = session?.method;
  const endAt = session?.endAt;
  useEffect(() => {
    if (!canExtend || !zoneId || !method) return;
    let alive = true;
    void api('POST /api/quote', { body: { zoneId, method, sessionId: id } }).then((res) => {
      if (!alive) return;
      const allowed = res.ok ? res.data.options.filter((o) => o.allowed) : [];
      const noPaidTime = res.ok && res.data.options.some((o) => o.reason === 'FREE_AFTER_PAID_HOURS');
      setFreeAfter(noPaidTime && res.ok ? res.data.status.paidUntil : null);
      setOptions(allowed);
      setExtendMinutes((m) => (m && allowed.some((o) => o.minutes === m) ? m : (allowed[0]?.minutes ?? null)));
    });
    return () => {
      alive = false;
    };
  }, [canExtend, zoneId, method, id, endAt]);

  // SMS сесия: данни за SMS-а (от сесията, ако страницата е отворена наново).
  const smsInfo = sms;

  useEffect(() => {
    if (!session || session.method !== 'SMS' || sms) return;
    let alive = true;
    void api('GET /api/zones/:id', { params: { id: session.zone.id } }).then((res) => {
      if (!alive || !res.ok || !res.data.zone.sms) return;
      setSms({
        number: res.data.zone.sms.number,
        body: buildSmsBody(res.data.zone.sms.format, session.vehicle.plate),
        demo: res.data.zone.dataStatus !== 'OFFICIAL',
      });
    });
    return () => {
      alive = false;
    };
  }, [session, sms]);

  const smsHref = useMemo(() => {
    if (!smsInfo) return null;
    return buildSmsHref(smsInfo.number, smsInfo.body);
  }, [smsInfo]);

  // SMS приложението се отваря само с докосване на бутона „Отвори SMS приложението“ — без автоматично отваряне.

  const countdown = useCountdown(session?.status === 'ACTIVE' ? session.endAt : null);

  async function extend() {
    if (!session || !extendMinutes) return;
    setBusy('extend');
    setError(null);
    setNotice(null);
    const res = await api('POST /api/sessions/:id/extend', {
      params: { id: session.id },
      body: { minutes: extendMinutes, idempotencyKey: extendKey.current },
    });
    if (!res.ok) {
      setBusy(null);
      setError(res.error);
      if (res.error.code !== 'NETWORK') extendKey.current = newKey();
      return;
    }
    const { next } = res.data;
    if (next.type === 'REDIRECT') {
      window.location.assign(next.url);
      return;
    }
    let updated = res.data.session;
    if (next.type === 'MOCK_CONFIRM') {
      const c = await api('POST /api/payments/:id/mock-confirm', { params: { id: next.paymentId } });
      if (!c.ok) {
        setBusy(null);
        setError(c.error);
        return;
      }
      updated = c.data.session;
    }
    if (next.type === 'OPEN_SMS') {
      setSms({ number: next.number, body: next.body, demo: next.isDemoNumber });
    }
    extendKey.current = newKey();
    setSession(updated);
    setBusy(null);
    setNotice(t('session.extended', { time: formatTime(updated.endAt, locale) }));
    void refreshActive();
  }

  async function cancel() {
    if (!session) return;
    setBusy('cancel');
    // Старото „Удължено до …“ / „Плащането мина!“ не бива да стои над „Прекратено“.
    setNotice(null);
    setError(null);
    const res = await api('POST /api/sessions/:id/cancel', { params: { id: session.id } });
    setBusy(null);
    setConfirmCancel(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSession(res.data.session);
    void refreshActive();
    router.replace(`/session/${session.id}`);
  }

  if (loadError) {
    return (
      <Alert tone="danger" action={<ButtonLink href="/" variant="secondary">{t('common.home')}</ButtonLink>}>
        {loadError}
      </Alert>
    );
  }
  if (!session) return <Loading label={t('common.loading')} />;

  const name = locale === 'en' && session.zone.nameEn ? session.zone.nameEn : session.zone.name;
  const city = locale === 'en' ? session.zone.municipalityNameEn : session.zone.municipalityName;
  const active = session.status === 'ACTIVE';
  const smsUndo = active && isSmsUndoWindow(session.method, session.startAt, now);
  const extendOption = options?.find((o) => o.minutes === extendMinutes) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <ZoneBadge color={session.zone.color} name={name} size="lg" />
        <span className="text-xl font-semibold">{city}</span>
        {session.isDemo ? <DemoChip label={t('common.demo')} /> : null}
      </div>

      {notice ? (
        <Alert tone="success" live>
          {notice}
        </Alert>
      ) : null}

      <Card className={`flex flex-col items-center gap-2 text-center ${active ? 'border-2 border-primary' : ''}`}>
        <p className="text-xl font-bold tracking-wide tabular">{session.vehicle.plateDisplay}</p>
        <p className="inline-flex items-center gap-2 font-semibold">
          <Icon name={active ? 'clock' : session.status === 'PENDING' ? 'card' : 'check'} size={20} />
          {t(STATUS_KEY[session.status])}
        </p>
        {active ? (
          <>
            <p className="text-muted">{t('session.remaining')}</p>
            <p
              className={`timer ${countdown.minutesLeft <= 5 ? 'text-danger' : ''}`}
              role="timer"
              aria-label={t('session.timerLabel', { time: countdown.text })}
            >
              {countdown.text}
            </p>
            <p className="text-xl font-semibold">{t('session.paidUntil', { time: formatTime(session.endAt, locale) })}</p>
            {!session.verified ? <p className="text-lg text-muted">{t('sms.unverified')}</p> : null}
          </>
        ) : session.status === 'EXPIRED' ? (
          <p className="text-xl">{t('session.expiredAt', { time: formatTime(session.endAt, locale) })}</p>
        ) : session.status === 'PENDING' ? (
          <Loading label={t('park.paying')} />
        ) : null}
      </Card>

      {smsInfo && active ? (
        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">{t('sms.title')}</h2>
          <p>{t('sms.instructions')}</p>
          <dl className="grid gap-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 p-3">
              <div>
                <dt className="text-lg text-muted">{t('sms.number')}</dt>
                <dd className="text-2xl font-bold tabular">{smsInfo.number}</dd>
              </div>
              <CopyButton text={smsInfo.number} label={t('sms.number')} />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 p-3">
              <div>
                <dt className="text-lg text-muted">{t('sms.text')}</dt>
                <dd className="text-2xl font-bold tabular">{smsInfo.body}</dd>
              </div>
              <CopyButton text={smsInfo.body} label={t('sms.text')} />
            </div>
          </dl>
          {smsInfo.demo ? <DemoChip label={t('sms.demoNumber')} className="self-start" /> : null}
          {!smsInfo.demo ? (
            <Alert tone="warning" title={t('sms.officialTitle')}>
              {t('sms.officialWarningShort', { city: locale === 'en' ? session.zone.municipalityNameEn : session.zone.municipalityName })}
            </Alert>
          ) : null}
          {smsHref ? (
            <a href={smsHref} className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-lg font-semibold text-on-primary">
              <Icon name="sms" /> {t('sms.open')}
            </a>
          ) : null}
          <p className="text-lg text-muted">{t('sms.openTap')}</p>
          {smsUndo ? (
            <Alert
              tone="warning"
              title={t('sms.undo')}
              action={
                <Button variant="secondary" loading={busy === 'cancel'} onClick={() => void cancel()}>
                  {t('sms.undoButton')}
                </Button>
              }
            />
          ) : null}
        </Card>
      ) : null}

      {error ? (
        <Alert tone="danger" live>
          {t(error.messageKey)}
        </Alert>
      ) : null}

      {active ? (
        <section className="flex flex-col gap-4" aria-label={t('session.extendSection')}>
          {session.canExtend && options && options.length > 0 && extendOption ? (
            <>
              {session.method === 'CARD' && options.length > 1 ? (
                <ChoiceGroup
                  label={t('park.duration')}
                  value={extendMinutes}
                  onChange={setExtendMinutes}
                  columns={options.length > 2 ? 3 : 2}
                  options={options.map((o) => ({
                    value: o.minutes,
                    label: `+${formatMinutes(addedMinutes(o), locale)}`,
                    sub: formatMoney(o.amountCents, locale),
                  }))}
                />
              ) : null}
              <Button size="lg" variant="primary" block icon="plus" loading={busy === 'extend'} onClick={() => void extend()}>
                {busy === 'extend'
                  ? t('session.extending')
                  : t('session.extendFor', {
                      duration: formatMinutes(addedMinutes(extendOption), locale),
                      amount: formatMoney(extendOption.amountCents, locale),
                    })}
              </Button>
              {extendOption.paidMinutes !== undefined ? (
                <p className="text-lg text-muted">{t('session.extendClipped', { time: formatTime(extendOption.endAt, locale) })}</p>
              ) : null}
              {session.method === 'CARD' && config?.demoMode ? <DemoChip label={t('park.demoPayment')} className="self-center" /> : null}
            </>
          ) : freeAfter ? (
            <Alert>{t('session.freeAfter', { time: formatTime(freeAfter, locale) })}</Alert>
          ) : !session.canExtend ? (
            <Alert>{t('session.maxReached')}</Alert>
          ) : null}
          <NotificationsPrompt />
          <Button variant="secondary" block icon="x" onClick={() => setConfirmCancel(true)}>
            {t('session.cancel')}
          </Button>
        </section>
      ) : session.status !== 'PENDING' ? (
        <ButtonLink href={`/park/${session.zone.id}`} size="lg" icon="location" block>
          {t('session.newParking')}
        </ButtonLink>
      ) : null}

      <Card>
        <h2 className="mb-3 text-xl font-bold">{t('session.payments')}</h2>
        <dl className="mb-4 grid grid-cols-2 gap-2 text-lg">
          <dt className="text-muted">{t('session.started')}</dt>
          <dd className="text-right tabular">{formatDateTime(session.startAt, locale)}</dd>
          <dt className="text-muted">{t('session.ended')}</dt>
          <dd className="text-right tabular">{formatDateTime(session.endAt, locale)}</dd>
          <dt className="font-semibold">{t('session.total')}</dt>
          <dd className="text-right font-semibold tabular">{formatMoney(session.amountCents, locale)}</dd>
        </dl>
        <ul className="flex flex-col divide-y divide-border">
          {session.payments.map((p) => {
            const label = paymentLabel(p);
            const ok = p.status === 'SUCCEEDED' || p.status === 'DECLARED';
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  {t(p.kind === 'START' ? 'session.kindStart' : 'session.kindExtend')} · {formatMinutes(p.minutes, locale)}
                  {label ? <span className="ml-2 text-lg text-muted">({t(label)})</span> : null}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold tabular">{formatMoney(p.amountCents, locale)}</span>
                  {ok ? (
                    <Link href={`/receipt/${p.id}`} className="inline-flex min-h-14 items-center gap-1 font-semibold text-primary">
                      <Icon name="receipt" size={20} /> {t('session.receipt')}
                    </Link>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Dialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={t('session.cancelTitle')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
              {t('session.keep')}
            </Button>
            <Button variant="danger" loading={busy === 'cancel'} onClick={() => void cancel()}>
              {t('session.cancelConfirm')}
            </Button>
          </>
        }
      >
        {t('session.cancelText')}
      </Dialog>
    </div>
  );
}
