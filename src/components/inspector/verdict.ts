import type { IconName } from '@/components/ui/Icon';
import type { InspectorVerdict } from '@/types/domain';

/** Икона и цветове на картата за всеки резултат от проверката. */
export const VERDICT_STYLE: Record<InspectorVerdict, { icon: IconName; cls: string }> = {
  PAID: { icon: 'check', cls: 'bg-success text-on-success' },
  PAID_SMS_UNVERIFIED: { icon: 'sms', cls: 'bg-warning-bg text-warning-text' },
  EXPIRED: { icon: 'alert', cls: 'bg-danger text-on-danger' },
  NOT_PAID: { icon: 'x', cls: 'bg-danger text-on-danger' },
};

/** Примерни номера за журито (само в демо режим). */
export const DEMO_PLATES = ['CA 7777 BB', 'CO 2468 KX', 'CB 9999 XX'] as const;
