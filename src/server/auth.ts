import 'server-only';
import bcrypt from 'bcryptjs';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { loginSchema } from '@/lib/schemas';
import type { Role } from '@/types/domain';
import { authConfig } from './auth.config';
import { prisma } from './db';
import { clientIp, rateLimit } from './http';

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        // Най-много 30 опита за вход за един имейл и 100 от един адрес на 10 минути
        // (налучкване на парола за един профил и пробване на една парола за много профили).
        // Адресът се проверява първи: блокиран клиент не създава нови броячи по имейл и не може
        // да напълни таблицата, за да изтласка собствения си брояч (виж makeRoom в http.ts).
        try {
          rateLimit(`login-ip:${clientIp(request)}`, 100, 10 * 60_000);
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
