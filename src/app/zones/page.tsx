import type { Metadata } from 'next';
import { Page } from '@/components/layout/Page';
import { toZoneListItem } from '@/components/zone/list-items';
import { ZonesBrowser, type ZoneListItem } from '@/components/zone/ZonesBrowser';
import { getT } from '@/i18n/server';
import { HOME_CITY } from '@/lib/constants';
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

  // Бургас (основният град) е първи, останалите по азбучен ред.
  const sorted = [...municipalities].sort(
    (a, b) => Number(b.slug === HOME_CITY.slug) - Number(a.slug === HOME_CITY.slug) || a.name.localeCompare(b.name, 'bg'),
  );

  const items: ZoneListItem[] = zones.map((z) => toZoneListItem(z, t, locale, now));

  return (
    <Page title={t('zones.title')} subtitle={t('zones.subtitle')} wide>
      <ZonesBrowser
        municipalities={sorted.map((m) => ({ id: m.id, name: m.name, nameEn: m.nameEn, isDemo: m.isDemo }))}
        zones={items}
      />
    </Page>
  );
}
