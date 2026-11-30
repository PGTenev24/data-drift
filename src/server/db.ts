import 'server-only';
import path from 'node:path';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

/**
 * file:./prisma/dev.db е спрямо папката на проекта (както и при Prisma CLI).
 * Превръщаме го в абсолютен път, за да сочи към същия файл и на Windows, и на Linux.
 */
function sqliteUrl(url: string): string {
  const m = /^file:(.+?)(\?.*)?$/i.exec(url);
  if (!m || path.isAbsolute(m[1])) return url;
  const abs = path.join(/* turbopackIgnore: true */ process.cwd(), m[1]).split(path.sep).join('/');
  // Windows: C:/dev/... → file:///C:/dev/...
  return `file:${/^[A-Za-z]:/.test(abs) ? '///' : ''}${abs}${m[2] ?? ''}`;
}

function createClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const adapter = /^postgres(ql)?:\/\//i.test(url)
    ? new PrismaPg({ connectionString: url })
    : new PrismaLibSql({ url: sqliteUrl(url) });
  return new PrismaClient({ adapter });
}

// Един клиент за целия процес (и при презареждане в dev режим).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
