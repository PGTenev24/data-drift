import 'server-only';
import bcrypt from 'bcryptjs';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { loginSchema } from '@/lib/schemas';
import type { Role } from '@/types/domain';
import { authConfig } from './auth.config';
import { prisma } from './db';
import { rateLimit } from './http';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        // Най-много 30 опита за вход за един имейл на 10 минути (защита от налучкване на парола).
        try {
          rateLimit(`login:${parsed.data.email.toLowerCase()}`, 30, 10 * 60_000);
        } catch {
          return null;
        }
        const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
        if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as Role,
          municipalityId: user.municipalityId,
        };
      },
    }),
  ],
});
