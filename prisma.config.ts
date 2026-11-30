import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// При PostgreSQL URL се ползва копието на схемата, направено от scripts/prisma-schema.mjs.
const isPostgres = /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL ?? '');

export default defineConfig({
  schema: isPostgres ? 'prisma/generated/schema.postgresql.prisma' : 'prisma/schema.prisma',
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
