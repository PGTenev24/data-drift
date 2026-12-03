// `npm run demo [-- --port 3000] [--no-build]` — бързата (production) версия за представяне.
// Строи приложението (next build) и го пуска с next start. Работи еднакво в PowerShell, CMD, bash и zsh,
// защото всичко е в Node — без && и без променливи на обвивката.
//   - Базата трябва да е готова: ако липсва, първо `npm run setup`.
//   - `--no-build` пропуска строенето (когато вече е строено и кодът не е пипан).
// Dev режимът (`npm run dev`) е много по-бавен — строи всяка страница при първо отваряне.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, bold, devPort, fail, isPortOpen, loadEnv, log, runBin, runForever, binPath } from './lib.mjs';

loadEnv();
const argv = process.argv.slice(2);
const port = devPort(argv);
const dbUrl = process.env.DATABASE_URL ?? '';
if (!dbUrl) fail('Няма DATABASE_URL (файлът .env липсва?). Пусни първо: npm run setup');
if (dbUrl.startsWith('file:') && !existsSync(path.resolve(ROOT, dbUrl.slice(5)))) fail('Няма база данни. Пусни първо: npm run setup');
if (await isPortOpen(port)) fail(`Порт ${port} е зает (вече пуснат сървър?). Спри го с: npm run stop  — или ползвай --port 3001`);

if (!argv.includes('--no-build')) {
  log.info('Строя production версията (next build)… това отнема около минута.');
  const code = runBin('next', 'next', ['build']);
  if (code !== 0) fail('Строенето не мина — виж грешките по-горе.', code);
}

log.ok('Готово.');
console.log(`\n  ${bold(`http://localhost:${port}`)}  (Ctrl+C спира сървъра)\n`);
runForever(process.execPath, [binPath('next', 'next'), 'start', '-p', String(port)]);
