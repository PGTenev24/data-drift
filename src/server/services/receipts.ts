import 'server-only';
import { formatPlate } from '@/lib/plate';
import { sofiaParts } from '@/lib/time';
import type { Currency, PaymentKind, PaymentProvider, PaymentStatus, ReceiptDTO, SessionUser } from '@/types/domain';
import { prisma } from '../db';
import { iso, sessionInclude, toZoneSummary } from '../dto';
import { apiError } from '../http';

const PAID_STATUSES = ['SUCCEEDED', 'DECLARED'];

/** Разписка за плащане: само за шофьора на паркирането или админ на общината на зоната. */
export async function getReceipt(user: SessionUser, paymentId: string): Promise<ReceiptDTO> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { session: { include: { ...sessionInclude, user: true } } },
  });
  if (!payment || !PAID_STATUSES.includes(payment.status)) throw apiError('NOT_FOUND');

  const session = payment.session;
  const isOwner = session.userId === user.id;
  const isMunicipalAdmin =
    user.role === 'admin' && !!user.municipalityId && user.municipalityId === session.zone.municipalityId;
  if (!isOwner && !isMunicipalAdmin) throw apiError('NOT_FOUND');

  // Платените плащания на сесията по ред на плащане; всяко покрива период след предишното.
  const paid = session.payments
    .filter((p) => PAID_STATUSES.includes(p.status))
    .sort((a, b) => {
      const byPaid = (a.paidAt ?? a.createdAt).getTime() - (b.paidAt ?? b.createdAt).getTime();
      return byPaid !== 0 ? byPaid : a.createdAt.getTime() - b.createdAt.getTime();
    });

  let cursor = session.startAt.getTime();
  let periodStart = cursor;
  let periodEnd = cursor;
  for (const p of paid) {
    const start = p.kind === 'START' ? session.startAt.getTime() : cursor;
    const end = start + p.minutes * 60_000;
    cursor = end;
    if (p.id === payment.id) {
      periodStart = start;
      periodEnd = end;
      break;
    }
  }

  const issuedAt = payment.paidAt ?? payment.createdAt;
  const year = sofiaParts(issuedAt).date.slice(0, 4);
  const plate = session.plate;

  return {
    receiptNo: `PBG-${year}-${payment.id.slice(-6).toUpperCase()}`,
    paymentId: payment.id,
    sessionId: session.id,
    issuedAt: iso(issuedAt),
    kind: payment.kind as PaymentKind,
    provider: payment.provider as PaymentProvider,
    status: payment.status as PaymentStatus,
    isDemo: payment.provider === 'MOCK' || session.zone.isDemo,
    verified: payment.provider !== 'SMS',
    customer: { name: session.user.name, email: session.user.email },
    plate,
    plateDisplay: session.vehicle.isForeign ? plate : formatPlate(plate),
    zone: toZoneSummary(session.zone),
    periodStart: iso(new Date(periodStart)),
    periodEnd: iso(new Date(periodEnd)),
    minutes: payment.minutes,
    amountCents: payment.amountCents,
    currency: payment.currency as Currency,
    documentType: 'RECEIPT',
  };
}
