import type { NextAuthConfig } from 'next-auth';
import type { Role } from '@/types/domain';

// Настройки без база данни — ползват се и от proxy.ts.
export const authConfig = {
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: '/login' },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user.role ?? 'user') as Role;
        token.municipalityId = user.municipalityId ?? null;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role ?? 'user') as Role;
        session.user.municipalityId = (token.municipalityId as string | null | undefined) ?? null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
