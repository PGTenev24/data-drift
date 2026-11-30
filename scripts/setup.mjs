// `npm run setup` — всичко от нулата с една команда (Windows PowerShell/CMD и Linux).
//   1. проверка на компютъра (Node, x64, папка)
//   2. .env от .env.example със случаен AUTH_SECRET (ако .env го няма)
//   3. npm install
//   4. база: prisma generate → db push → db seed
//
// Флагове: --skip-install (пропуска стъпка 3, напр. в CI след `npm ci`).

import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkEnvironment, printReport } from './doctor.mjs';
import { ROOT, bold, fail, green, loadEnv, log, runNpm } from './lib.mjs';

const flags = process.argv.slice(2);

log.step('1/4 Проверка на компютъра');
const report = checkEnvironment();
printReport(report);
if (report.errors.length) fail('Оправи грешките отгоре и пусни „npm run setup“ отново.');

log.step('2/4 Настройки (.env)');
const envFile = path.join(ROOT, '.env');
const exampleFile = path.join(ROOT, '.env.example');
if (!existsSync(envFile)) {
  if (!existsSync(exampleFile)) fail('Липсва .env.example.');
  copyFileSync(exampleFile, envFile);
  log.ok('Създадох .env от .env.example.');
} else {
  log.ok('.env вече съществува — не го пипам (освен празен AUTH_SECRET).');
}
// Случаен ключ за сесиите, ако е празен. UTF-8 изрично (PowerShell 5.1 иначе пише ANSI).
const envText = readFileSync(envFile, 'utf8');
const secretLine = /^AUTH_SECRET=(?:""|'')?\s*$/m;
if (secretLine.test(envText)) {
  writeFileSync(envFile, envText.replace(secretLine, `AUTH_SECRET="${randomBytes(32).toString('base64url')}"`), 'utf8');
  log.ok('Генерирах случаен AUTH_SECRET.');
}
loadEnv();

log.step('3/4 Инсталиране на пакетите (npm install)');
if (flags.includes('--skip-install')) {
  log.info('Пропускам (--skip-install).');
} else {
  const code = runNpm(['install']);
  if (code !== 0) {
    fail(
      'npm install не мина. Чести причини: няма интернет; антивирусът/OneDrive заключва файлове; ' +
        'отворен е „npm run dev“ в друг прозорец. Пусни „npm run clean:all“ и после „npm run setup“.',
      code,
    );
  }
}

log.step('4/4 База данни');
const { runDb } = await import('./db.mjs');
runDb('setup');

console.log(`\n${green(bold('Готово!'))} Следва:`);
log.info(`${bold('npm run dev')}         → http://localhost:3000 (на този компютър)`);
log.info(`${bold('npm run dev:phone')}   → отваря сървъра за телефон в същата Wi-Fi мрежа`);
log.info(`${bold('npm run tunnel')}      → HTTPS линк за телефона (GPS и известия искат HTTPS)`);
