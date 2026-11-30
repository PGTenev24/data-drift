import { DemoChip } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import type { TFunction } from '@/i18n';
import { formatTime } from '@/lib/time';
import type { InspectorCheckResult, Locale } from '@/types/domain';
import { VERDICT_STYLE } from './verdict';

/** Голяма карта с резултата: винаги икона + текст, не само цвят. */
export function ResultCard({ result, t, locale }: { result: InspectorCheckResult; t: TFunction; locale: Locale }) {
  const { verdict, session } = result;
  const style = VERDICT_STYLE[verdict];
  const endTime = session ? formatTime(session.endAt, locale) : '';
  const headline =
    verdict === 'PAID'
      ? t('inspector.paid', { time: endTime })
      : verdict === 'PAID_SMS_UNVERIFIED'
        ? t('inspector.paidSms', { time: endTime })
        : verdict === 'EXPIRED'
          ? t('inspector.expired', { time: endTime })
          : t('inspector.notPaid');
  const zone = session?.zone;
  const zoneName = zone ? (locale === 'en' && zone.nameEn ? zone.nameEn : zone.name) : '';
  const city = zone ? (locale === 'en' ? zone.municipalityNameEn : zone.municipalityName) : '';

  return (
    <section className={`flex flex-col items-center gap-4 rounded-3xl p-6 text-center shadow-sm ${style.cls}`}>
      <Icon name={style.icon} size={72} strokeWidth={2.5} />
      <h2 className="text-4xl font-extrabold leading-tight sm:text-5xl">{headline}</h2>
      {verdict === 'PAID_SMS_UNVERIFIED' ? <p className="text-xl font-medium">{t('inspector.paidSmsHint')}</p> : null}
      <p className="tabular text-3xl font-bold tracking-wider">{result.plateDisplay}</p>
      {zone ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <ZoneBadge color={zone.color} name={zoneName} size="lg" />
          <span className="text-xl font-semibold">{city}</span>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <p className="text-lg">{t('inspector.checkedAt', { time: formatTime(result.checkedAt, locale) })}</p>
        {session?.isDemo ? <DemoChip label={t('common.demo')} /> : null}
      </div>
    </section>
  );
}
