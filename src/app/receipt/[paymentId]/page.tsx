import type { Metadata } from 'next';
import { ReceiptClient } from '@/components/receipt/ReceiptClient';
import { getT } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('receipt.title') };
}

export default async function ReceiptPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  return <ReceiptClient paymentId={paymentId} />;
}
