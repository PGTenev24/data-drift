import { Page } from '@/components/layout/Page';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Card';
import { getT } from '@/i18n/server';

export default async function NotFound() {
  const { t } = await getT();
  return (
    <Page title="404">
      <EmptyState icon="map" title={t('common.notFound')}>
        <ButtonLink href="/" icon="map">
          {t('common.home')}
        </ButtonLink>
      </EmptyState>
    </Page>
  );
}
