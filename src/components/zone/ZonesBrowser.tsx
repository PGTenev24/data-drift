'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Card, EmptyState } from '@/components/ui/Card';
import { DataStatusChip } from '@/components/ui/DataStatus';
import { Icon } from '@/components/ui/Icon';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { useI18n } from '@/i18n/client';
import type { ZoneColorKey } from '@/types/domain';
import { matchesQuery } from './labels';

/** Само това, което списъкът показва (без многоъгълници — страницата остава лека). */
export interface ZoneListItem {
  id: string;
  municipalityId: string;
  name: string;
  nameEn: string | null;
  shortName: string | null;
  shortNameEn: string | null;
  district: string | null;
  districtEn: string | null;
  color: ZoneColorKey;
  dataStatus: 'OFFICIAL' | 'DEMO' | undefined;
  price: string;
  statusText: string;
  paidNow: boolean;
  hoursToday: string;
}

export interface MunicipalityItem {
  id: string;
  name: string;
  nameEn: string;
  isDemo: boolean;
}

/**
 * Зони по общини (първата е отворена), в общината — по квартали; с търсене.
 * Без `onPick` всеки ред е връзка към картата (/?zone=…). С `onPick` (началният екран без карта) редът е бутон,
 * който избира зоната на място; `selectedId` я отбелязва.
 */
export function ZonesBrowser({
  municipalities,
  zones,
  onPick,
  selectedId = null,
  compact = false,
}: {
  municipalities: MunicipalityItem[];
  zones: ZoneListItem[];
  onPick?: (zoneId: string) => void;
  selectedId?: string | null;
  /** По-тясна подредба (един стълб) — за страничния панел. */
  compact?: boolean;
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const en = locale === 'en';
  const searching = query.trim().length > 0;

  const groups = useMemo(
    () =>
      municipalities.map((m) => {
        const city = en ? m.nameEn : m.name;
        const list = zones.filter(
          (z) =>
            z.municipalityId === m.id &&
            matchesQuery(
              [z.name, z.nameEn ?? '', z.shortName ?? '', z.shortNameEn ?? '', z.district ?? '', z.districtEn ?? '', m.name, m.nameEn],
              query,
            ),
        );
        // По квартали: „Други“ най-накрая.
        const other = t('zone.otherDistrict');
        const byDistrict = new Map<string, ZoneListItem[]>();
        for (const z of list) {
          const d = (en ? z.districtEn || z.district : z.district) || other;
          byDistrict.set(d, [...(byDistrict.get(d) ?? []), z]);
        }
        const districts = [...byDistrict.entries()].sort(([a], [b]) =>
          a === other ? 1 : b === other ? -1 : a.localeCompare(b, en ? 'en' : 'bg'),
        );
        return { m, city, total: list.length, districts };
      }),
    [municipalities, zones, query, en, t],
  );
  const anyResult = groups.some((g) => g.total > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-xl">
        <label htmlFor="zone-search" className="mb-1 block text-lg font-semibold">
          {t('zones.search')}
        </label>
        <input
          id="zone-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('zones.searchPlaceholder')}
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
          className="min-h-14 w-full rounded-xl border-2 border-border bg-surface px-4 text-lg"
        />
      </div>

      {searching && !anyResult ? <EmptyState icon="info" title={t('zones.noResults', { q: query.trim() })} /> : null}

      <div className="flex flex-col gap-4">
        {groups.map(({ m, city, total, districts }, idx) => {
          // Търсене → отварят се общините със съвпадения; иначе само първата (Бургас).
          const expanded = searching ? total > 0 : (open[m.id] ?? idx === 0);
          if (searching && total === 0) return null;
          return (
            <section key={m.id} aria-labelledby={`city-${m.id}`}>
              <Card className="flex flex-col gap-3">
                <h2 id={`city-${m.id}`} className="text-2xl font-bold">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={`zones-${m.id}`}
                    onClick={() => setOpen((o) => ({ ...o, [m.id]: !expanded }))}
                    className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
                  >
                    <span>
                      {city} <span className="text-lg font-normal text-muted">· {t('zones.count', { n: total })}</span>
                    </span>
                    <span aria-hidden className={expanded ? 'rotate-90' : ''}>
                      <Icon name="chevronRight" size={24} />
                    </span>
                  </button>
                </h2>
                {expanded ? (
                  <div id={`zones-${m.id}`} className="flex flex-col gap-4">
                    {total === 0 ? <EmptyState title={t('zones.empty')} /> : null}
                    {districts.map(([district, list]) => (
                      <div key={district} className="flex flex-col gap-2">
                        <h3 className="text-xl font-semibold text-muted">{district}</h3>
                        <ul className={compact ? 'grid gap-2' : 'grid gap-2 md:grid-cols-2 xl:grid-cols-3'}>
                          {list.map((z) => (
                            <li key={z.id}>
                              {onPick ? (
                                <button
                                  type="button"
                                  aria-pressed={z.id === selectedId}
                                  onClick={() => onPick(z.id)}
                                  className={`flex min-h-16 w-full items-center gap-3 rounded-xl border-2 p-3 text-left hover:bg-surface-2 ${z.id === selectedId ? 'border-primary' : 'border-border'}`}
                                >

                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                  <span className="flex flex-wrap items-center gap-2">
                                    <ZoneBadge
                                      color={z.color}
                                      name={(en ? z.shortNameEn || z.shortName : z.shortName) || (en && z.nameEn ? z.nameEn : z.name)}
                                      size="sm"
                                    />
                                    <DataStatusChip status={z.dataStatus} demoLabel={t('zone.demoData')} officialLabel={t('zone.verified')} link={false} />
                                  </span>
                                  {(en ? z.shortNameEn || z.shortName : z.shortName) ? (
                                    <span className="text-lg text-muted">{en && z.nameEn ? z.nameEn : z.name}</span>
                                  ) : null}
                                  <span className="text-lg tabular">
                                    {z.price} · {z.hoursToday}
                                  </span>
                                  <span className={`text-lg ${z.paidNow ? 'text-muted' : 'text-success'}`}>{z.statusText}</span>
                                </div>
                                <span className="flex items-center gap-1 font-semibold text-primary">
                                  {t('zones.choose')}
                                  <Icon name="chevronRight" size={20} />
                                </span>
                                </button>
                              ) : (
                                <Link href={`/?zone=${z.id}`} className="flex min-h-16 w-full items-center gap-3 rounded-xl border-2 p-3 text-left hover:bg-surface-2 border-border">

                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                  <span className="flex flex-wrap items-center gap-2">
                                    <ZoneBadge
                                      color={z.color}
                                      name={(en ? z.shortNameEn || z.shortName : z.shortName) || (en && z.nameEn ? z.nameEn : z.name)}
                                      size="sm"
                                    />
                                    <DataStatusChip status={z.dataStatus} demoLabel={t('zone.demoData')} officialLabel={t('zone.verified')} link={false} />
                                  </span>
                                  {(en ? z.shortNameEn || z.shortName : z.shortName) ? (
                                    <span className="text-lg text-muted">{en && z.nameEn ? z.nameEn : z.name}</span>
                                  ) : null}
                                  <span className="text-lg tabular">
                                    {z.price} · {z.hoursToday}
                                  </span>
                                  <span className={`text-lg ${z.paidNow ? 'text-muted' : 'text-success'}`}>{z.statusText}</span>
                                </div>
                                <span className="flex items-center gap-1 font-semibold text-primary">
                                  {t('zones.choose')}
                                  <Icon name="chevronRight" size={20} />
                                </span>
                                </Link>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
              </Card>
            </section>
          );
        })}
      </div>
    </div>
  );
}
