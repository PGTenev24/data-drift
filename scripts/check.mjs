// `npm run check` — всички проверки една след друга: typecheck → lint → unit тестове → build.
// `npm run check -- --no-build` пропуска build. Работи еднакво в PowerShell, CMD и bash.

import { ROOT, bold, green, log, red, runBin } from './lib.mjs';

const skipBuild = process.argv.includes('--no-build');

const steps = [
  ['typecheck', 'typescript', 'tsc', ['--noEmit']],
  ['lint', 'eslint', 'eslint', ['.']],
  ['test', 'vitest', 'vitest', ['run', '--passWithNoTests']],
  ...(skipBuild ? [] : [['build', 'next', 'next', ['build']]]),
];

const results = [];
for (const [name, pkg, bin, args] of steps) {
  log.step(name);
  const started = Date.now();
  const code = runBin(pkg, bin, args, { env: { NEXT_TELEMETRY_DISABLED: '1' } });
  results.push({ name, ok: code === 0, seconds: ((Date.now() - started) / 1000).toFixed(1) });
  if (code !== 0) break;
}

console.log(`\n${bold('Резултат')} (${ROOT})`);
for (const r of results) console.log(`  ${r.ok ? green('✔') : red('✖')} ${r.name} (${r.seconds} s)`);
const failed = results.some((r) => !r.ok);
if (failed) log.error('Има грешки — виж отгоре.');
else log.ok('Всички проверки минаха.');
process.exit(failed ? 1 : 0);
