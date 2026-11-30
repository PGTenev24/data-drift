// Избор на Prisma схема според DATABASE_URL.
//
// - prisma/schema.prisma е изходната схема (provider = "sqlite").
// - Ако DATABASE_URL започва с postgres:// или postgresql://, този скрипт прави копие
//   prisma/generated/schema.postgresql.prisma с provider = "postgresql".
//   Относителните пътища (напр. generator output) се преизчисляват спрямо новата папка,
//   иначе клиентът би се генерирал на грешно място.
// - Иначе не прави нищо.
//
// prisma.config.ts трябва да ползва същата логика: schemaPath() отдолу.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadEnv, log } from './lib.mjs';

export const SOURCE_SCHEMA = path.join(ROOT, 'prisma', 'schema.prisma');
export const PG_SCHEMA = path.join(ROOT, 'prisma', 'generated', 'schema.postgresql.prisma');

export const isPostgresUrl = (url = process.env.DATABASE_URL ?? '') => /^postgres(ql)?:\/\//i.test(url);

/** Схемата, която Prisma CLI трябва да ползва за текущия DATABASE_URL. */
export const schemaPath = () => (isPostgresUrl() ? PG_SCHEMA : SOURCE_SCHEMA);

const toPosix = (p) => p.split(path.sep).join('/');

/** Пренаписва схемата за PostgreSQL. Чиста функция — тества се без файлове. */
export function toPostgresSchema(source, fromDir = path.dirname(SOURCE_SCHEMA), toDir = path.dirname(PG_SCHEMA)) {
  let providerSwaps = 0;
  const out = source
    .replace(/(datasource\s+\w+\s*\{[^}]*?provider\s*=\s*)"sqlite"/, (_m, head) => {
      providerSwaps += 1;
      return `${head}"postgresql"`;
    })
    .replace(/(\boutput\s*=\s*)"([^"]+)"/g, (m, head, p) => {
      if (path.isAbsolute(p) || /^[a-z]+:/i.test(p)) return m;
      let rel = toPosix(path.relative(toDir, path.resolve(fromDir, p)));
      if (!rel.startsWith('.')) rel = `./${rel}`;
      return `${head}"${rel}"`;
    });
  if (providerSwaps !== 1) {
    throw new Error('В prisma/schema.prisma не намерих datasource с provider = "sqlite".');
  }
  const banner = '// ГЕНЕРИРАН ФАЙЛ от scripts/prisma-schema.mjs — не го редактирай. Изходът е prisma/schema.prisma.\n';
  return banner + out;
}

/** Подготвя схемата. Връща пътя ѝ или null, ако prisma/schema.prisma още я няма. */
export function prepareSchema() {
  if (!existsSync(SOURCE_SCHEMA)) return null;
  if (!isPostgresUrl()) return SOURCE_SCHEMA;
  mkdirSync(path.dirname(PG_SCHEMA), { recursive: true });
  writeFileSync(PG_SCHEMA, toPostgresSchema(readFileSync(SOURCE_SCHEMA, 'utf8')), 'utf8');
  return PG_SCHEMA;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadEnv();
  const schema = prepareSchema();
  if (!schema) log.warn('prisma/schema.prisma още го няма — няма какво да подготвя.');
  else log.ok(`Prisma схема: ${toPosix(path.relative(ROOT, schema))} (${isPostgresUrl() ? 'PostgreSQL' : 'SQLite'})`);
}
