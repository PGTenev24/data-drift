// Общи помощни функции за скриптовете в scripts/.
// Само вградени модули на Node — работят и преди `npm install`.
// Всичко е еднакво на Windows (PowerShell/CMD) и Linux: без shell, без bash-изми,
// пътищата са през path.join, инструментите се пускат като `node <bin.js>`.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const IS_WINDOWS = process.platform === 'win32';

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
export const bold = paint('1');
export const green = paint('32');
export const yellow = paint('33');
export const red = paint('31');
export const cyan = paint('36');

export const log = {
  step: (msg) => console.log(`\n${cyan('▶')} ${bold(msg)}`),
  ok: (msg) => console.log(`${green('✔')} ${msg}`),
  info: (msg) => console.log(`  ${msg}`),
  warn: (msg) => console.warn(`${yellow('⚠')} ${msg}`),
  error: (msg) => console.error(`${red('✖')} ${msg}`),
};

/** Спира скрипта с ясно съобщение (без stack trace). */
export function fail(msg, code = 1) {
  log.error(msg);
  process.exit(code);
}

/** Зарежда .env от корена на проекта (ако го има). Вече зададени променливи не се презаписват. */
export function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Пълният път до изпълнимия JS файл на инструмент от node_modules (напр. prisma, next). */
export function binPath(pkg, bin = pkg) {
  const pkgJson = path.join(ROOT, 'node_modules', ...pkg.split('/'), 'package.json');
  if (!existsSync(pkgJson)) {
    fail(`Липсва пакетът „${pkg}“. Пусни първо: npm install`);
  }
  const meta = JSON.parse(readFileSync(pkgJson, 'utf8'));
  const rel = typeof meta.bin === 'string' ? meta.bin : meta.bin?.[bin];
  if (!rel) fail(`Пакетът „${pkg}“ няма команда „${bin}“.`);
  return path.join(path.dirname(pkgJson), rel);
}

/** Пуска инструмент синхронно (`node <bin.js> ...args`) и връща кода на изход. */
export function runBin(pkg, bin, args, { env } = {}) {
  const result = spawnSync(process.execPath, [binPath(pkg, bin), ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

/** Пуска дълго работещ процес (dev сървър) и препраща Ctrl+C към него. */
export function runForever(command, args, { env } = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  const forward = (signal) => {
    if (!child.killed) child.kill(signal);
  };
  process.on('SIGINT', forward);
  process.on('SIGTERM', forward);
  child.on('error', (err) => fail(`Не успях да стартирам „${command}“: ${err.message}`));
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 0 : 1)));
  return child;
}

/** Пуска npm (същия, с който е стартиран скриптът, ако е през `npm run`). */
export function runNpm(args) {
  const npmCli = process.env.npm_execpath;
  const result =
    npmCli && /\.c?js$/.test(npmCli)
      ? spawnSync(process.execPath, [npmCli, ...args], { cwd: ROOT, stdio: 'inherit' })
      : // Извън `npm run`: на Windows npm е npm.cmd и иска shell. Аргументите са фиксирани.
        spawnSync(IS_WINDOWS ? 'npm.cmd' : 'npm', args, { cwd: ROOT, stdio: 'inherit', shell: IS_WINDOWS });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const VIRTUAL_ADAPTER = /vethernet|wsl|hyper-v|virtualbox|vmware|vbox|docker|br-|veth|virbr|tailscale|zerotier|loopback|tun|tap/i;

/**
 * IPv4 адресите на компютъра в локалната мрежа (Wi-Fi/Ethernet/хотспот).
 * Виртуалните адаптери (WSL, Docker, VirtualBox, VPN) са накрая — телефонът не ги вижда.
 */
export function lanAddresses() {
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      found.push({ name, address: a.address, virtual: VIRTUAL_ADAPTER.test(name) });
    }
  }
  return found.sort((a, b) => Number(a.virtual) - Number(b.virtual));
}

/** Пристанището (port) за dev сървъра: --port N, после PORT, после 3000. */
export function devPort(argv = process.argv.slice(2)) {
  const i = argv.findIndex((a) => a === '--port' || a === '-p');
  const raw = i >= 0 ? argv[i + 1] : process.env.PORT;
  const port = Number(raw ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) fail(`Невалиден порт: ${raw}`);
  return port;
}
