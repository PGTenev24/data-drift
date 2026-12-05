// Команди за базата — еднакви на Windows и Linux, без Docker.
//
//   node scripts/db.mjs generate   подготвя схемата (SQLite/PostgreSQL) + prisma generate
//   node scripts/db.mjs push       prisma db push (създава/обновява таблиците)
//   node scripts/db.mjs seed       prisma db seed (демо данните)
//   node scripts/db.mjs setup      generate → push → seed
//   node scripts/db.mjs reset      изтрива локалната SQLite база и прави setup наново
//                                  (за PostgreSQL иска --force, за да не се изтрие онлайн база по грешка)
//
// Ако prisma/schema.prisma липсва, всяка стъпка се пропуска с предупреждение.

import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, fail, loadEnv, log, runBin } from './lib.mjs';
import { isPostgresUrl, prepareSchema } from './prisma-schema.mjs';

const prisma = (...args) => {
  const code = runBin('prisma', 'prisma', args);
  if (code !== 0) fail(`prisma ${args.join(' ')} завърши с грешка (код ${code}).`, code);
};

/** Път до SQLite файла от DATABASE_URL (file:./prisma/dev.db → <проект>/prisma/dev.db). */
export function sqliteFile(url = process.env.DATABASE_URL ?? '') {
  const m = /^file:(.+?)(\?.*)?$/i.exec(url.trim());
  if (!m) return null;
  return path.resolve(ROOT, m[1]);
}

function schemaOrSkip(step) {
  const schema = prepareSchema();
  if (!schema) {
    log.warn(`prisma/schema.prisma още го няма — пропускам „${step}“.`);
    return null;
  }
  return schema;
}

function generate() {
  if (!schemaOrSkip('generate')) return false;
  if (process.env.npm_lifecycle_event === 'postinstall' && !existsSync(path.join(ROOT, 'node_modules', 'prisma'))) {
    log.warn('Prisma CLI не е инсталиран (npm install без devDependencies?) — пропускам generate.');
    return false;
  }
  log.step('Генериране на Prisma клиента');
  prisma('generate');
  return true;
}

function push(extra = []) {
  if (!schemaOrSkip('db push')) return false;
  log.step(`Създаване на таблиците (${isPostgresUrl() ? 'PostgreSQL' : 'SQLite'})`);
  prisma('db', 'push', ...extra);
  return true;
}

/** Код на изход 0xC0000005 (access violation) — сриване на нативен модул на Windows, а не грешка в данните. */
export const WINDOWS_ACCESS_VIOLATION = 3221225477;

/**
 * Да се повтори ли seed-ът. Рядко (при силно натоварена машина) нативният драйвер на SQLite на Windows се срива
 * с 0xC0000005. Seed-ът първо изчиства всичко и зарежда наново, затова едно повторение е безопасно.
 */
export function shouldRetrySeed(code, attempt, platform = process.platform) {
  return platform === 'win32' && attempt === 0 && (code === WINDOWS_ACCESS_VIOLATION || code === -1073741819);
}

function seed() {
  if (!schemaOrSkip('db seed')) return false;
  log.step('Зареждане на демо данните');
  // Същото като `prisma db seed` (prisma.config.ts → tsx prisma/seed.ts), но с истинския код на изход на процеса.
  for (let attempt = 0; ; attempt++) {
    const code = runBin('tsx', 'tsx', [path.join('prisma', 'seed.ts')]);
    if (code === 0) return true;
    if (shouldRetrySeed(code, attempt)) {
      log.warn('Зареждането на демо данните спря със срив на SQLite драйвера (0xC0000005) — опитвам още веднъж.');
      continue;
    }
    fail(`Зареждането на демо данните завърши с грешка (код ${code}).`, 1);
  }
}

function removeSqlite() {
  const file = sqliteFile();
  if (!file) fail('DATABASE_URL не е SQLite (file:...) и не е PostgreSQL. Провери .env.');
  for (const f of [file, `${file}-journal`, `${file}-wal`, `${file}-shm`]) {
    try {
      rmSync(f, { force: true, maxRetries: 3, retryDelay: 200 });
    } catch (err) {
      if (['EBUSY', 'EPERM', 'EACCES'].includes(err.code)) {
        fail(`Базата е заета (${path.basename(f)}). Спри „npm run dev“ / „npm start“ и опитай пак.`);
      }
      throw err;
    }
  }
  log.ok(`Изтрих ${path.relative(ROOT, file)}`);
}

export function runDb(command, flags = []) {
  if (!process.env.DATABASE_URL) {
    fail('Липсва DATABASE_URL. Пусни „npm run setup“ (създава .env) или копирай .env.example в .env.');
  }
  switch (command) {
    case 'generate':
      generate();
      break;
    case 'push':
      push();
      break;
    case 'seed':
      seed();
      break;
    case 'setup':
      if (generate()) {
        push();
        seed();
      }
      break;
    case 'reset':
      if (!existsSync(path.join(ROOT, 'prisma', 'schema.prisma'))) {
        log.warn('prisma/schema.prisma още го няма — няма какво да нулирам.');
        break;
      }
      if (isPostgresUrl()) {
        if (!flags.includes('--force')) {
          fail('DATABASE_URL сочи към PostgreSQL. За да изтриеш ВСИЧКИ данни там: npm run db:reset -- --force');
        }
        generate();
        push(['--force-reset']);
      } else {
        removeSqlite();
        generate();
        push();
      }
      seed();
      break;
    default:
      fail(`Непозната команда „${command ?? ''}“. Ползвай: generate | push | seed | setup | reset`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadEnv();
  const [command, ...flags] = process.argv.slice(2);
  // postinstall върви и преди да има .env (напр. на чист компютър) — тогава приемаме локалния SQLite.
  if (command === 'generate' && !process.env.DATABASE_URL) process.env.DATABASE_URL = 'file:./prisma/dev.db';
  runDb(command, flags);
}
