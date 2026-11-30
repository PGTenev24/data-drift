import type { DefaultSession } from 'next-auth';
import type { Role } from '@/types/domain';

declare module 'next-auth' {
  interface User {
    role?: Role;
    municipalityId?: string | null;
  }
  interface Session {
    user: {
      id: string;
      role: Role;
      municipalityId: string | null;
    } & DefaultSession['user'];
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    role?: Role;
    municipalityId?: string | null;
  }
}
