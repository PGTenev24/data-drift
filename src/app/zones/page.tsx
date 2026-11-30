import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/layout/Page';
import { Card, DemoChip, EmptyState } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ZoneBadge } from '@/components/ui/ZoneBadge';
import { zoneStatusText } from '@/components/zone/format';
import { getT } from '@/i18n/server';
import { formatMoney } from '@/lib/money';
import { prisma } from '@/server/db';
import { listZones } from '@/server/services/zones';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('zones.title') };
}

export default async function ZonesPage() {
  const { t, locale } = await getT();
  const [municipalities, zones] = await Promise.all([
    prisma.municipality.findMany({ orderBy: { name: 'asc' } }),
    listZones(),
  ]);
  const now = new Date();

  return (
    <Page title={t('zones.title')} subtitle={t('zones.subtitle')} wide>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {municipalities.map((m) => {
          const list = zones.filter((z) => z.municipalityId === m.id);
          const city = locale === 'en' ? m.nameEn : m.name;
          return (
            <section key={m.id} aria-labelledby={`city-${m.id}`}>
              <Card className="flex h-full flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 id={`city-${m.id}`} className="text-2xl font-bold">
                    {city}
                  </h2>
                  {m.isDemo ? <DemoChip label={t('common.demo')} /> : null}
                </div>
                <p className="text-muted">{t('zones.count', { n: list.length })}</p>
                {list.length === 0 ? (
                  <EmptyState title={t('zones.empty')} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {list.map((z) => (
                      <li key={z.id}>
                        <Link
                          href={`/?zone=${z.id}`}
                          className="flex min-h-16 items-center gap-3 rounded-xl border-2 border-border p-3 hover:bg-surface-2"
                        >
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="self-start">
                              <ZoneBadge color={z.color} name={locale === 'en' && z.nameEn ? z.nameEn : z.name} size="sm" />
                            </span>
                            <span className="text-base tabular">
                              {t('zone.pricePerHour', { price: formatMoney(z.priceCentsPerHour, locale) })}
                            </span>
                            <span className={`text-base ${z.status.paidNow ? 'text-muted' : 'text-success'}`}>
                              {zoneStatusText(z.status, t, locale, now)}
                            </span>
                          </div>
                          <span className="flex items-center gap-1 font-semibold text-primary">
                            {t('zones.choose')}
                            <Icon name="chevronRight" size={20} />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </section>
          );
        })}
      </div>
    </Page>
  );
}
