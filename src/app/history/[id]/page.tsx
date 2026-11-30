import { redirect } from 'next/navigation';

/** Подробностите за паркирането са на страницата на сесията. */
export default async function HistoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/session/${encodeURIComponent(id)}`);
}
