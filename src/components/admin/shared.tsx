import { Icon } from '@/components/ui/Icon';
import type { TFunction } from '@/i18n';
import type { Locale, PaymentMethod } from '@/types/domain';

/** Името на зоната на избрания език (ако няма английско — българското). */
export const zoneName = (z: { name: string; nameEn: string | null }, locale: Locale) =>
  locale === 'en' && z.nameEn ? z.nameEn : z.name;

/** Начин на плащане: икона и текст. */
export function MethodLabel({ method, t }: { method: PaymentMethod; t: TFunction }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Icon name={method === 'CARD' ? 'card' : 'sms'} size={20} />
      {method === 'CARD' ? t('zone.methodCard') : t('zone.methodSms')}
    </span>
  );
}

export const thClass = 'whitespace-nowrap px-3 py-3 text-left text-lg font-semibold text-muted';
export const tdClass = 'px-3 py-3 align-middle';
