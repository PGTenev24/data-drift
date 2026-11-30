import type { MeResponse } from '@/types/api';
import { requireUser } from '@/server/auth-guards';
import { prisma } from '@/server/db';
import { toUserDTO } from '@/server/dto';
import { apiError, handle, json } from '@/server/http';

export const GET = handle(async () => {
  const { id } = await requireUser();
  const user = await prisma.user.findUnique({ where: { id }, include: { municipality: true } });
  if (!user) throw apiError('UNAUTHENTICATED');
  return json<MeResponse>({ user: toUserDTO(user) });
});
