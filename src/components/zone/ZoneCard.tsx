'use client';

import Link from 'next/link';
import { DemoChip } from '@/components/ui/Card';
import { DataStatusChip } from '@/components/ui/DataStatus';
import { Icon } from '@/components/ui/Icon';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useI18n } from '@/i18n/client';
import { ZONE_COLORS } from '@/lib/constants';
import { formatMoney } from '@/lib/money';
import type { ZoneDTO } from '@/types/domain';
import { durationLabel, scheduleLines, zoneStatusText } from './format';

/** Всичко за зоната: статус, цена, работно време, методи и голям бутон „Паркирай тук“. */
export function ZoneCard({ zone, now, parkHref }: { zone: ZoneDTO; now: Date; parkHref: string | null }) {
  const { t, locale } = useI18n();
  const name = locale === 'en' && zone.nameEn ? zone.nameEn : zone.name;
  const city = locale === 'en' ? zone.municipalityNameEn : zone.municipalityName;
  const paid = zone.status.paidNow;
  const c = ZONE_COLORS[zone.color];

  return (
    <section aria-labelledby={`zone-${zone.id}`} className="flex flex-col gap-3 lg:gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`zone-${zone.id}`} className="sr-only">
          {name}, {city}
        </h2>
        <ZoneBadge color={zone.color} name={name} />
        <span className="text-xl font-semibold">{city}</span>
        <DataStatusChip status={zone.dataStatus} demoLabel={t('zone.demoData')} officialLabel={t('zone.verified')} />
      </div>

      <p
        className={`flex items-start gap-2 text-lg font-semibold ${paid ? 'text-text' : 'text-success'}`}
        role="status"
      >
        <Icon name={paid ? 'clock' : 'check'} className="mt-0.5 shrink-0" />
        <span>{zoneStatusText(zone.status, t, locale, now)}</span>
      </p>
      {zone.status.reason === 'DEMO_ALWAYS_PAID' ? <DemoChip label={t('zone.demoAlwaysPaid')} className="self-start" /> : null}

      {/* На телефон цената и методите са в „Подробности“, за да остане „Паркирай тук“ над сгъвката. */}
      <dl className="grid grid-cols-2 gap-3 max-lg:hidden">
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-lg text-muted">{t('zone.methods')}</dt>
          <dd className="flex flex-wrap gap-x-3 font-semibold">
            {zone.supportsDirect ? (
              <span className="inline-flex items-center gap-1">
                <Icon name="card" size={20} /> {t('zone.methodCard')}
              </span>
            ) : null}
            {zone.sms ? (
              <span className="inline-flex items-center gap-1">
                <Icon name="sms" size={20} /> {t('zone.methodSms')}
              </span>
            ) : null}
          </dd>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <dt className="text-lg text-muted">{t('zone.price')}</dt>
          <dd className="font-semibold tabular">
            <span className="block">{t('zone.pricePerHour', { price: formatMoney(zone.priceCentsPerHour, locale) })}</span>
            <span className="block text-lg font-normal">
              {t('zone.maxStay', { duration: durationLabel(zone.maxMinutes, locale) })}
            </span>
          </dd>
        </div>
      </dl>

      {parkHref && paid ? (
        <Link
          href={parkHref}
          className="flex min-h-18 items-center justify-center gap-3 rounded-2xl px-6 text-xl font-bold shadow-md transition-[filter] hover:brightness-110"
          style={{ backgroundColor: c.bg, color: c.text }}
        >
          <Icon name="location" size={28} />
          <span>
            {t('zone.parkHere')} · {name}
          </span>
        </Link>
      ) : null}

      <details className="rounded-xl border border-border p-3">
        <summary className="flex min-h-14 cursor-pointer items-center font-semibold">{t('zone.details')}</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="font-semibold tabular lg:hidden">
            {t('zone.pricePerHour', { price: formatMoney(zone.priceCentsPerHour, locale) })} ·{' '}
            {t('zone.maxStay', { duration: durationLabel(zone.maxMinutes, locale) })}
          </p>
          <p className="flex flex-wrap gap-x-3 font-semibold lg:hidden">
            <span className="text-muted">{t('zone.methods')}:</span>
            {zone.supportsDirect ? <span>{t('zone.methodCard')}</span> : null}
            {zone.sms ? <span>{t('zone.methodSms')}</span> : null}
          </p>
          <div>
            <h3 className="font-semibold">{t('zone.hours')}</h3>
            <ul className="tabular">
              {scheduleLines(zone.schedule, t).map((l) => (
                <li key={l.days} className="flex justify-between gap-4 border-b border-border/60 py-1 last:border-0">
                  <span>{l.days}</span>
                  <span>{l.hours}</span>
                </li>
              ))}
            </ul>
            {zone.schedule.freeOnPublicHolidays ? <p className="mt-1 text-lg text-muted">{t('zone.holidaysFree')}</p> : null}
          </div>
          {zone.sms ? (
            <p className="text-lg">
              {t('zone.smsTo', { number: zone.sms.number })}
              {zone.dataStatus === 'DEMO' ? <span className="ml-2 text-muted">({t('sms.demoNumber')})</span> : null}
            </p>
          ) : null}
          {zone.sms && zone.dataStatus === 'OFFICIAL' ? (
            <p className="text-lg text-muted">
              {t('sms.officialWarning', { city, amount: formatMoney(zone.priceCentsPerHour, locale) })}
            </p>
          ) : null}
        </div>
      </details>
    </section>
  );
}
