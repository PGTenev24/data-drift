import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/layout/Page';
import { Alert, Card, DemoChip, EmptyState } from '@/components/ui/Card';
import { getT } from '@/i18n/server';
import { BASEMAP_SOURCES, zoneSource } from '@/lib/data-sources';
import { listZones } from '@/server/services/zones';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('sources.title') };
}

const LINK = 'text-primary underline underline-offset-4 break-all';

export default async function SourcesPage() {
  const { t, locale } = await getT();
  const zones = await listZones();
  const en = locale === 'en';

  return (
    <Page title={t('sources.title')} subtitle={t('sources.subtitle')} wide>
      <div className="mb-6">
        <Alert tone="warning">{t('sources.priceNote')}</Alert>
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-2xl font-bold">{t('sources.zonesTitle')}</h2>
        {zones.length === 0 ? (
          <EmptyState title={t('sources.empty')} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {zones.map((z) => {
              const src = zoneSource(z.municipalitySlug, z.name);
              const official = src.dataStatus === 'OFFICIAL';
              const kind =
                src.kind === 'official'
                  ? t('sources.kindOfficial')
                  : src.kind === 'public'
                    ? t('sources.kindPublic')
                    : src.kind === 'invented'
                      ? t('sources.kindInvented')
                      : t('sources.kindAdmin');
              return (
                <li key={z.id}>
                  <Card className="flex h-full flex-col gap-2">
                    <p className="text-muted">{en ? z.municipalityNameEn : z.municipalityName}</p>
                    <h3 className="text-xl font-bold">{en ? (z.nameEn ?? z.name) : z.name}</h3>
                    <p>
                      {official ? (
                        <strong>{t('sources.statusOfficial')}</strong>
                      ) : (
                        <DemoChip label={t('sources.statusDemo')} className="!whitespace-normal" />
                      )}
                    </p>
                    <p className="text-muted">{kind}</p>
                    {src.boundary ? (
                      <p>
                        <strong>{t('sources.boundaryTitle')}: </strong>
                        {en ? src.boundary.en : src.boundary.bg}
                      </p>
                    ) : null}
                    {src.kind === 'public' && src.takenAt && src.url ? (
                      <>
                        <p>{en ? src.nameEn : src.name}</p>
                        <p className="text-muted">
                          {src.dataDate
                            ? t('sources.takenOn', { date: src.takenAt, year: src.dataDate })
                            : t('sources.takenOnUndated', { date: src.takenAt })}
                        </p>
                        <a href={src.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                          {t('sources.openSource')}
                        </a>
                      </>
                    ) : null}
                    {src.notes.length > 0 ? (
                      <div>
                        <p className="font-semibold">{t('sources.notesTitle')}</p>
                        <ul className="list-disc pl-5">
                          {src.notes.map((n) => (
                            <li key={n.bg}>{en ? n.en : n.bg}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {src.links.length > 0 ? (
                      <div>
                        <p className="font-semibold">{t('sources.linksTitle')}</p>
                        <ul className="flex flex-col">
                          {src.links.map((l) => (
                            <li key={l.url}>
                              <a href={l.url} target="_blank" rel="noopener noreferrer" className={`${LINK} inline-flex min-h-12 items-center`}>
                                {en ? l.label.en : l.label.bg}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {src.verifiedAt && src.officialAsOf ? (
                      <p className="text-muted">{t('sources.verifiedOn', { date: src.verifiedAt, asOf: src.officialAsOf })}</p>
                    ) : null}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="mb-8 text-muted">{t('sources.osmNote')}</p>

      <section className="mb-8">
        <h2 className="mb-3 text-2xl font-bold">{t('sources.basemapTitle')}</h2>
        <Card className="flex flex-col gap-3">
          <p>{t('sources.basemapText')}</p>
          <ul className="flex flex-col gap-3">
            {BASEMAP_SOURCES.map((b) => (
              <li key={b.name}>
                <p className="font-semibold">{b.name}</p>
                <a href={b.terms} target="_blank" rel="noopener noreferrer" className={`${LINK} mr-4 inline-flex min-h-12 items-center`}>
                  {t('sources.terms')}
                </a>
                <a href={b.attribution} target="_blank" rel="noopener noreferrer" className={`${LINK} inline-flex min-h-12 items-center`}>
                  {t('sources.attribution')}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <Link href="/legal" className={`${LINK} inline-flex min-h-12 items-center`}>
        {t('sources.legalLink')}
      </Link>
    </Page>
  );
}
