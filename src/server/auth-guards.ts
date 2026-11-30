import 'server-only';
import type { Role, SessionUser } from '@/types/domain';
import { auth } from './auth';
import { prisma } from './db';
import { apiError } from './http';

/**
 * Текущият потребител или null. Проверява и в базата — след нулиране на базата
 * старата бисквитка вече не важи.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as Role,
    municipalityId: user.municipalityId,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw apiError('UNAUTHENTICATED');
  return user;
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) throw apiError('FORBIDDEN');
  return user;
}

/** Админ с община (без община не може да управлява зони). */
export async function requireAdmin(): Promise<SessionUser & { municipalityId: string }> {
  const user = await requireRole('admin');
  if (!user.municipalityId) throw apiError('FORBIDDEN');
  return user as SessionUser & { municipalityId: string };
}
