import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { MeResponse, OkResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';
import { toUserDTO } from '@/server/dto';
import { apiError, handle, json, rateLimit, readJson, validate } from '@/server/http';

export const GET = handle(async () => {
  const { id } = await requireUser();
  const user = await prisma.user.findUnique({ where: { id }, include: { municipality: true } });
  if (!user) throw apiError('UNAUTHENTICATED');
  return json<MeResponse>({ user: toUserDTO(user) });
});

const deleteSchema = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().min(1).max(200),
});

/**
 * Изтрива профила и всичко негово (GDPR). Изисква повторно въвеждане на имейла и паролата.
 * Активно паркиране не блокира изтриването — данните за него също се изтриват.
 * Редът е явен (плащания → паркирания → коли → потребител), защото паркиранията
 * сочат към колите без каскада и не разчитаме на реда на каскадите в базата.
 */
export const DELETE = handle(async (req: Request) => {
  const user = await requireUser();
  // Най-много 5 опита на 10 минути: паролата не бива да може да се налучква с открадната сесия.
  rateLimit(`delete-me:${user.id}`, 5, 10 * 60_000);
  const { email, password } = validate(deleteSchema, await readJson(req));
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true, passwordHash: true } });
  if (!row) throw apiError('UNAUTHENTICATED');
  // Имейлът и паролата се проверяват заедно и грешката е една и съща (не издава кое не съвпада).
  const ok = email === row.email.toLowerCase() && (await bcrypt.compare(password, row.passwordHash));
  if (!ok) throw apiError('INVALID_CREDENTIALS');

  await prisma.$transaction([
    prisma.payment.deleteMany({ where: { session: { userId: user.id } } }),
    prisma.parkingSession.deleteMany({ where: { userId: user.id } }),
    prisma.vehicle.deleteMany({ where: { userId: user.id } }),
    prisma.user.delete({ where: { id: user.id } }),
  ]);
  return json<OkResponse>({ ok: true });
});
