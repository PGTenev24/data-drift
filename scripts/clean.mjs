// `npm run clean`     — трие кеша на билда и генерираните файлове (.next, src/generated, ...).
// `npm run clean:all` — и node_modules (после: npm run setup).
// Вместо `rm -rf` — работи и в PowerShell/CMD.

import { rmSync } from 'node:fs';
import path from 'node:path';
import { ROOT, fail, log } from './lib.mjs';

const targets = [
  '.next',
  path.join('node_modules', '.cache'),
  path.join('src', 'generated'),
  path.join('prisma', 'generated'),
  'test-results',
  'playwright-report',
  'coverage',
  'tsconfig.tsbuildinfo',
];
if (process.argv.includes('--all')) targets.push('node_modules');

for (const t of targets) {
  try {
    rmSync(path.join(ROOT, t), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    log.ok(`Изтрих ${t}`);
  } catch (err) {
    if (['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes(err.code)) {
      fail(
        `Не мога да изтрия ${t} — файл е заключен. Спри „npm run dev“, затвори VS Code терминалите ` +
          'и (на Windows) изчакай антивируса/OneDrive. После опитай пак.',
      );
    }
    throw err;
  }
}
