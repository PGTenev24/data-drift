import { InspectorClient } from '@/components/inspector/InspectorClient';
import { Page } from '@/components/layout/Page';
import { getT } from '@/i18n/server';

export default async function InspectorPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto w-full max-w-xl">
      <Page title={t('inspector.title')}>
        <InspectorClient />
      </Page>
    </div>
  );
}
