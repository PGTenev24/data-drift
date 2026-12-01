import { z } from 'zod';
import type { MeResponse, OkResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';
import { toUserDTO } from '@/server/dto';
import { apiError, handle, json, readJson, validate } from '@/server/http';

export const GET = handle(async () => {
  const { id } = await requireUser();
  const user = await prisma.user.findUnique({ where: { id }, include: { municipality: true } });
  if (!user) throw apiError('UNAUTHENTICATED');
  return json<MeResponse>({ user: toUserDTO(user) });
});

const deleteSchema = z.object({ email: z.string().trim().toLowerCase().max(200) });

/**
 * Изтрива профила и всичко негово (GDPR). Изисква повторно въвеждане на имейла.
 * Активно паркиране не блокира изтриването — данните за него също се изтриват.
 * Редът е явен (плащания → паркирания → коли → потребител), защото паркиранията
 * сочат към колите без каскада и не разчитаме на реда на каскадите в базата.
 */
export const DELETE = handle(async (req: Request) => {
  const user = await requireUser();
  const { email } = validate(deleteSchema, await readJson(req));
  if (email !== user.email.toLowerCase()) throw apiError('VALIDATION_FAILED', { email: 'fields.invalidEmail' });

  await prisma.$transaction([
    prisma.payment.deleteMany({ where: { session: { userId: user.id } } }),
    prisma.parkingSession.deleteMany({ where: { userId: user.id } }),
    prisma.vehicle.deleteMany({ where: { userId: user.id } }),
    prisma.user.delete({ where: { id: user.id } }),
  ]);
  return json<OkResponse>({ ok: true });
});
