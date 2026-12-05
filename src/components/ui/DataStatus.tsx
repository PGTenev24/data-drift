import Link from 'next/link';
import { DemoChip } from '@/components/ui/Card';
import type { ZoneDTO } from '@/types/domain';

/**
 * Състояние на данните на зоната: „ДЕМО данни“ само за DEMO; за OFFICIAL — малка бележка „Сверено“
 * с връзка към /sources. Липсващо поле → нищо (старите кеширани зони).
 */
export function DataStatusChip({
  status,
  demoLabel,
  officialLabel,
  className = '',
  link = true,
}: {
  status: ZoneDTO['dataStatus'] | undefined;
  demoLabel: string;
  officialLabel: string;
  className?: string;
  /** false → обикновен текст. Нужно, когато чипът е вътре в друга връзка (<a> в <a> е невалиден HTML и чупи хидратацията). */
  link?: boolean;
}) {
  if (status === 'DEMO') return <DemoChip label={demoLabel} className={className} />;
  if (status === 'OFFICIAL') {
    const look = 'inline-flex min-h-8 items-center rounded-full border border-border px-2.5 text-lg text-muted';
    if (!link) return <span className={`${look} ${className}`}>{officialLabel}</span>;
    return (
      // Видимият чип е нисък, но зоната за докосване е 56 px (невидим слой).
      <Link href="/sources" className={`${look} relative underline underline-offset-4 before:absolute before:inset-x-0 before:-inset-y-3 before:content-[''] ${className}`}>
        {officialLabel}
      </Link>
    );
  }
  return null;
}
