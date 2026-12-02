import { PENDING_TTL_MINUTES } from '@/lib/constants';
import type { MockConfirmResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';
import { toPaymentDTO, toSessionDTO } from '@/server/dto';
import { env } from '@/server/env';
import { apiError, handle, json } from '@/server/http';
import { activatePayment } from '@/server/services/sessions';

/** Демо плащане: винаги минава, само в демо режим. */
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const payment = await prisma.payment.findFirst({ where: { id, session: { userId: user.id } } });
  if (!payment) throw apiError('NOT_FOUND');
  if (!env.demoMode || payment.provider !== 'MOCK') throw apiError('FORBIDDEN');
  if (payment.status !== 'PENDING' && payment.status !== 'SUCCEEDED') throw apiError('SESSION_NOT_ACTIVE');
  // Изтекло чакащо плащане не може да „оживи“ отказано паркиране (иначе един номер би имал две активни).
  const expired = Date.now() - payment.createdAt.getTime() > PENDING_TTL_MINUTES * 60_000;
  if (payment.status === 'PENDING' && expired) throw apiError('SESSION_NOT_ACTIVE');
  const session = await activatePayment(payment.id);
  const updated = session.payments.find((p) => p.id === payment.id)!;
  return json<MockConfirmResponse>({ session: toSessionDTO(session), payment: toPaymentDTO(updated) });
});
