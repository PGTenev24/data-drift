import type { HTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function Card({ className = '', children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`rounded-2xl border border-border bg-surface p-5 ${className}`} {...rest}>
      {children}
    </div>
  );
}

type Tone = 'info' | 'warning' | 'danger' | 'success';

const TONES: Record<Tone, { cls: string; icon: IconName }> = {
  info: { cls: 'bg-surface-2 text-text border-border', icon: 'info' },
  warning: { cls: 'bg-warning-bg text-warning-text border-transparent', icon: 'alert' },
  danger: { cls: 'bg-surface text-danger border-danger', icon: 'alert' },
  success: { cls: 'bg-surface text-success border-success', icon: 'check' },
};

/** Съобщение с икона и текст (никога само цвят). */
export function Alert({
  tone = 'info',
  title,
  children,
  action,
  live,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  live?: boolean;
}) {
  const t = TONES[tone];
  return (
    <div
      className={`flex gap-3 rounded-2xl border-2 p-4 ${t.cls}`}
      role={live ? (tone === 'danger' ? 'alert' : 'status') : undefined}
    >
      <Icon name={t.icon} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? 'mt-1' : ''}>{children}</div> : null}
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon = 'info', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border px-6 py-10 text-center">
      <Icon name={icon} size={36} className="text-muted" />
      <p className="text-lg font-semibold">{title}</p>
      {children}
    </div>
  );
}

/** Малък етикет „ДЕМО“. */
export function DemoChip({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-warning-bg px-2.5 py-0.5 text-sm font-bold tracking-wide text-warning-text ${className}`}
    >
      {label}
    </span>
  );
}
