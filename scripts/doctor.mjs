// `npm run doctor` — проверява дали компютърът може да пусне проекта.
// Ползва се и като първа стъпка на `npm run setup`. Само вградени модули.

import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { IS_WINDOWS, ROOT, bold, log } from './lib.mjs';

const MIN_NODE = [22, 12];

function npmVersion() {
  const npmCli = process.env.npm_execpath;
  const r =
    npmCli && /\.c?js$/.test(npmCli)
      ? spawnSync(process.execPath, [npmCli, '--version'], { encoding: 'utf8' })
      : spawnSync(IS_WINDOWS ? 'npm.cmd' : 'npm', ['--version'], { encoding: 'utf8', shell: IS_WINDOWS });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Връща { errors, warnings } — грешките спират setup, предупрежденията не. */
export function checkEnvironment() {
  const errors = [];
  const warnings = [];

  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1])) {
    errors.push(
      `Node ${process.versions.node} е твърде стар. Нужен е Node ${MIN_NODE.join('.')}+ ` +
        `(препоръка: 24 LTS или 26 LTS, x64) от https://nodejs.org`,
    );
  } else if (major % 2 === 1) {
    warnings.push(`Node ${process.versions.node} не е LTS версия. За демото е по-сигурно с 24 или 26 LTS.`);
  }

  if (process.arch === 'ia32') {
    errors.push(
      'Инсталиран е 32-битов Node. Махни го и инсталирай версията „Windows Installer (.msi) x64“ от nodejs.org.',
    );
  } else if (IS_WINDOWS && process.arch === 'arm64') {
    errors.push(
      'Windows на ARM не се поддържа: базата (libSQL) няма готов файл за Windows ARM. Ползвай x64 лаптоп.',
    );
  } else if (!['x64', 'arm64'].includes(process.arch)) {
    errors.push(`Архитектурата ${process.arch} не се поддържа (нужно е x64).`);
  }

  const npm = npmVersion();
  if (!npm) {
    errors.push('Не намирам npm. Той идва с Node — преинсталирай Node от nodejs.org.');
  } else if (Number(npm.split('.')[0]) < 10) {
    warnings.push(`npm ${npm} е стар. Обнови с: npm install -g npm@latest`);
  }

  // Кирилица/други не-ASCII символи в пътя (напр. C:\Users\Иван\...) чупят някои инструменти.
  if (/[^\x20-\x7e]/.test(ROOT)) {
    warnings.push(
      `Пътят до проекта съдържа символи извън латиницата:\n    ${ROOT}\n` +
        '  Ако нещо се счупи при инсталиране — премести проекта в C:\\dev\\parkiraibg (или ~/dev на Linux).',
    );
  }
  if (/onedrive/i.test(ROOT)) {
    warnings.push(
      'Проектът е в папка на OneDrive. Синхронизацията заключва файлове в node_modules и .next ' +
        'и билдът се чупи на случаен принцип. Премести го в C:\\dev\\parkiraibg.',
    );
  }
  if (IS_WINDOWS && ROOT.length > 120) {
    warnings.push('Пътят до проекта е много дълъг. Ако има грешки „path too long“ — премести го в C:\\dev\\parkiraibg.');
  }

  return { errors, warnings, npm };
}

export function printReport({ errors, warnings, npm }) {
  log.info(
    `Система: ${os.type()} ${process.arch} · Node ${process.versions.node} · npm ${npm ?? '—'} · папка ${ROOT}`,
  );
  for (const w of warnings) log.warn(w);
  for (const e of errors) log.error(e);
  if (errors.length === 0) log.ok('Компютърът е готов.');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  log.step(bold('Проверка на компютъра'));
  const report = checkEnvironment();
  printReport(report);
  process.exit(report.errors.length ? 1 : 0);
}
