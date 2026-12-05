'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/client/api';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Alert, DemoChip } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Spinner';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useI18n } from '@/i18n/client';
import { formatMoney } from '@/lib/money';
import { formatMinutes } from '@/lib/session';
import { formatDateTime, formatTime } from '@/lib/time';
import type { ReceiptDTO } from '@/types/domain';

const STATUS_KEY = {
  SUCCEEDED: 'receipt.statusPaid',
  DECLARED: 'receipt.statusDeclared',
  PENDING: 'receipt.statusPending',
  FAILED: 'receipt.statusFailed',
  CANCELLED: 'receipt.statusCancelled',
} as const;

export function ReceiptClient({ paymentId }: { paymentId: string }) {
  const { t } = useI18n();
  const [receipt, setReceipt] = useState<ReceiptDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const id = window.setTimeout(async () => {
      const res = await api('GET /api/payments/:id/receipt', { params: { id: paymentId } });
      if (!alive) return;
      if (res.ok) setReceipt(res.data.receipt);
      else setError(t(res.error.messageKey));
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [paymentId, t]);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 lg:py-10">
      {error ? (
        <Alert
          tone="danger"
          live
          action={
            <ButtonLink href="/history" variant="secondary" icon="history">
              {t('history.title')}
            </ButtonLink>
          }
        >
          {error}
        </Alert>
      ) : receipt ? (
        <ReceiptDocument r={receipt} />
      ) : (
        <Loading label={t('common.loading')} />
      )}
    </div>
  );
}

function ReceiptDocument({ r }: { r: ReceiptDTO }) {
  const { t, locale } = useI18n();
  const zoneName = locale === 'en' && r.zone.nameEn ? r.zone.nameEn : r.zone.name;
  const city = locale === 'en' ? r.zone.municipalityNameEn : r.zone.municipalityName;
  const isSms = r.provider === 'SMS';

  return (
    <div className="flex flex-col gap-6">
      <article className="rounded-2xl border border-border bg-surface p-6 text-text shadow-sm print:bg-white print:text-black sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-text pb-4 print:border-black">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('receipt.title')}</h1>
            <p className="mt-1 text-lg font-semibold">{t('app.name')}</p>
          </div>
          {r.isDemo ? <DemoChip label={t('common.demo')} /> : null}
        </header>

        <dl className="mt-4 divide-y divide-border text-lg print:divide-neutral-300">
          <Row label={t('receipt.number')} value={<span className="font-bold tabular">{r.receiptNo}</span>} />
          <Row label={t('receipt.issued')} value={<span className="tabular">{formatDateTime(r.issuedAt, locale)}</span>} />
          <Row
            label={t('receipt.customer')}
            value={
              <>
                {r.customer.name}
                <br />
                <span className="break-all">{r.customer.email}</span>
              </>
            }
          />
          <Row
            label={t('receipt.plate')}
            value={<span className="text-xl font-bold tracking-wide tabular">{r.plateDisplay}</span>}
          />
          <Row
            label={t('receipt.zone')}
            value={
              <span className="inline-flex flex-wrap items-center gap-2">
                <ZoneBadge color={r.zone.color} name={zoneName} />
                {city}
              </span>
            }
          />
          <Row
            label={t('receipt.period')}
            value={
              <span className="tabular">
                {formatDateTime(r.periodStart, locale)} – {formatTime(r.periodEnd, locale)}
              </span>
            }
          />
          <Row label={t('receipt.duration')} value={<span className="tabular">{formatMinutes(r.minutes, locale)}</span>} />
          <Row
            label={t('receipt.method')}
            value={
              <span className="inline-flex items-center gap-2">
                <Icon name={isSms ? 'sms' : 'card'} size={22} />
                {isSms ? t('receipt.sms') : t('receipt.card')}
              </span>
            }
          />
          <Row label={t('receipt.status')} value={<span className="font-semibold">{t(STATUS_KEY[r.status])}</span>} />
          <Row
            label={t('receipt.amount')}
            value={<span className="text-3xl font-bold tabular">{formatMoney(r.amountCents, locale, r.currency)}</span>}
          />
        </dl>

        <footer className="mt-6 space-y-1 border-t-2 border-text pt-4 text-lg print:border-black">
          <p className="font-semibold">{t('receipt.notInvoice')}</p>
          {!r.verified ? <p>{t('receipt.smsNote')}</p> : null}
          {r.isDemo ? <p>{t('receipt.demoNote')}</p> : null}
        </footer>
      </article>

      <div className="no-print flex flex-wrap gap-3">
        <Button icon="print" onClick={() => window.print()}>
          {t('receipt.print')}
        </Button>
        <ButtonLink href={`/session/${r.sessionId}`} variant="secondary" icon="chevronLeft">
          {t('common.back')}
        </ButtonLink>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-muted print:text-neutral-600">{label}</dt>
      <dd className="min-w-0">{value}</dd>
    </div>
  );
}
