import { ZONE_COLORS } from '@/lib/constants';
import type { ZoneColorKey } from '@/types/domain';

/** Името на зоната върху цвета ѝ (цветът винаги идва с текст). */
export function ZoneBadge({
  color,
  name,
  size = 'md',
}: {
  color: ZoneColorKey;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const c = ZONE_COLORS[color];
  const sz = size === 'lg' ? 'px-4 py-1.5 text-xl' : size === 'sm' ? 'px-2.5 py-0.5 text-sm' : 'px-3 py-1 text-base';
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full font-semibold ${sz}`}
      style={{ backgroundColor: c.bg, color: c.text }}
    >
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.text }} />
      {name}
    </span>
  );
}

/** Цветна точка до текст (за списъци и таблици). */
export function ZoneDot({ color }: { color: ZoneColorKey }) {
  return (
    <span
      aria-hidden
      className="inline-block h-4 w-4 shrink-0 rounded-full ring-2 ring-surface"
      style={{ backgroundColor: ZONE_COLORS[color].bg }}
    />
  );
}
