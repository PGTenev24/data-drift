// Общи помощни функции за скриптовете в scripts/.
// Само вградени модули на Node — работят и преди `npm install`.
// Всичко е еднакво на Windows (PowerShell/CMD) и Linux: без shell, без bash-изми,
// пътищата са през path.join, инструментите се пускат като `node <bin.js>`.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const IS_WINDOWS = process.platform === 'win32';

// Windows: старата конзола (cmd/PowerShell 5.1) е в кодова таблица 866/1251 и чупи кирилицата.
// chcp 65001 сменя кодовата таблица на конзолата, която наследява и родителският терминал.
if (IS_WINDOWS && process.stdout.isTTY) {
  try {
    spawnSync('chcp', ['65001'], { stdio: 'ignore', shell: true });
  } catch {
    // няма значение — само козметика
  }
}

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

/**
 * Спира дъщерен процес при Ctrl+C / затваряне на прозореца.
 * На Windows Ctrl+C отива до всички процеси в конзолата, така че дъщерният процес го получава сам
 * и се затваря чисто; принудително го спираме само ако не излезе до 5 секунди.
 * На Linux сигналът се препраща към дъщерния процес.
 */
export function stopWithParent(child) {
  const stop = (signal) => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    if (IS_WINDOWS) {
      setTimeout(() => child.kill(), 5000).unref();
    } else {
      child.kill(signal);
    }
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    try {
      process.on(sig, () => stop(sig));
    } catch {
      // сигналът не се поддържа на тази система
    }
  }
}

/** Пуска дълго работещ процес (dev сървър) и препраща Ctrl+C към него. */
export function runForever(command, args, { env } = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  stopWithParent(child);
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

// Виртуални адаптери, които телефонът не вижда: [шаблон за името, описание].
const VIRTUAL_KINDS = [
  [/wsl/i, 'WSL'],
  [/hyper-v|vethernet|default switch/i, 'Hyper-V'],
  [/virtualbox|vbox|host-only/i, 'VirtualBox'],
  [/vmware|vmnet/i, 'VMware'],
  [/docker|br-|veth|virbr|podman|lxc|lxd/i, 'Docker/контейнери'],
  [/tailscale/i, 'Tailscale'],
  [/zerotier/i, 'ZeroTier'],
  [/vpn|wireguard|\bwg\d|\btun\d|\btap\d|utun|openvpn|nord|proton/i, 'VPN'],
];

/** Виртуален ли е адаптерът: по име, а за Tailscale/CGNAT (100.64.0.0/10) и по адрес. */
function virtualKind(name, address) {
  for (const [re, kind] of VIRTUAL_KINDS) if (re.test(name)) return kind;
  const [a, b] = address.split('.').map(Number);
  if (a === 100 && b >= 64 && b <= 127) return 'Tailscale/CGNAT';
  return null;
}

/**
 * IPv4 адресите на компютъра в локалната мрежа (Wi-Fi/Ethernet/хотспот).
 * Виртуалните адаптери (WSL, Hyper-V, VirtualBox, Docker, Tailscale, VPN) са накрая — телефонът не ги вижда.
 */
export function lanAddresses() {
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const kind = virtualKind(name, a.address);
      // Хотспотът на Windows е 192.168.137.1, на Linux (NetworkManager) 10.42.0.1.
      const hotspot = !kind && /^(192\.168\.137\.|10\.42\.)/.test(a.address);
      found.push({ name, address: a.address, virtual: Boolean(kind), kind, hotspot });
    }
  }
  const rank = (x) => (x.virtual ? 2 : x.hotspot ? 0 : 1);
  return found.sort((x, y) => rank(x) - rank(y));
}

/** Пристанището (port) за dev сървъра: --port N, после PORT, после 3000. */
export function devPort(argv = process.argv.slice(2)) {
  const i = argv.findIndex((a) => a === '--port' || a === '-p');
  const raw = i >= 0 ? argv[i + 1] : process.env.PORT;
  const port = Number(raw ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) fail(`Невалиден порт: ${raw}`);
  return port;
}

/** Дали нещо слуша на host:port (напр. вече пуснат `next dev`). Не пуска нищо, само опитва връзка. */
export function isPortOpen(port, host = '127.0.0.1', timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

// ---------------------------------------------------------------------------------------------
// Платформено-зависима логика като чисти функции (платформата и „exec“ се подават отвън → тестват се
// с подправени изходи за win32 и linux без Windows).

/** Реален exec: пуска програма без shell и връща stdout ('' при грешка). */
export function execText(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true });
  return r.stdout ?? '';
}

/** Командният ред на процес: Windows — PowerShell CIM (wmic е премахнат от Windows 11), Linux — /proc. */
export function commandLineOf(pid, { platform = process.platform, exec = execText, readFile = readFileSync } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) return '';
  if (platform === 'win32') {
    return exec('powershell.exe', [
      '-NoProfile',
      '-Command',
      `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`,
    ]).trim();
  }
  try {
    return readFile(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ').trim();
  } catch {
    return ''; // напр. macOS (няма /proc) → непознато
  }
}

/** PID-ът наистина ли е `next` сървър (а не друг процес със същия номер след рестарт). Ползват launch и stop. */
export function isNextServerPid(pid, opts = {}) {
  const platform = opts.platform ?? process.platform;
  const cmd = commandLineOf(pid, opts);
  if (platform === 'darwin' && !cmd) return true; // няма /proc: приемаме, че процесът е наш (alive вече е проверен)
  return /\bnext\b|[\\/]next[\\/]/i.test(cmd);
}

/** Пътищата, където се търси Chrome/Edge. На Windows: Program Files, Program Files (x86), LocalAppData. */
export function browserCandidates({ platform = process.platform, env = process.env, pathDirs } = {}) {
  if (platform === 'win32') {
    const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    const rel = [
      ['Google', 'Chrome', 'Application', 'chrome.exe'],
      ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
    ];
    return rel.flatMap((r) => roots.map((root) => path.win32.join(root, ...r)));
  }
  const names = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge-stable', 'brave'];
  const dirs = (pathDirs ?? (env.PATH ?? '').split(path.delimiter)).concat(['/usr/bin', '/usr/local/bin', '/snap/bin']);
  return names.flatMap((n) => dirs.map((d) => path.posix.join(d, n)));
}

export function findBrowserPath(opts = {}, exists = existsSync) {
  return browserCandidates(opts).find((p) => exists(p)) ?? null;
}

/** Команда за спиране на сървъра по PID: Windows — taskkill на цялото дърво, POSIX — групата процеси. */
export function stopPlan(pid, platform = process.platform) {
  if (platform === 'win32') return { kind: 'taskkill', cmd: 'taskkill', args: ['/PID', String(pid), '/T', '/F'] };
  return { kind: 'group', pid: -pid };
}

/**
 * Къде да се търси cloudflared. Първо CLOUDFLARED (пълен път), после PATH, после обичайните места за инсталиране.
 * Windows: winget/MSI слага cloudflared в Program Files (x86), но вече отворените терминали не виждат новия PATH
 * (трябва нов прозорец) — затова пътищата се проверяват и директно. Преносимото cloudflared.exe може да е в
 * %LOCALAPPDATA%\Programs\cloudflared (без администраторски права).
 */
export function cloudflaredCandidates({ platform = process.platform, env = process.env, pathDirs } = {}) {
  const exe = platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
  const join = platform === 'win32' ? path.win32.join : path.posix.join;
  const sep = platform === 'win32' ? ';' : ':';
  const out = [];
  if (env.CLOUDFLARED) out.push(env.CLOUDFLARED);
  for (const d of pathDirs ?? (env.PATH ?? env.Path ?? '').split(sep)) if (d) out.push(join(d.replace(/^"|"$/g, ''), exe));
  if (platform === 'win32') {
    for (const root of [env['ProgramFiles(x86)'], env.ProgramFiles].filter(Boolean)) out.push(join(root, 'cloudflared', exe));
    if (env.LOCALAPPDATA) {
      out.push(join(env.LOCALAPPDATA, 'Programs', 'cloudflared', exe));
      out.push(join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', exe));
    }
  } else {
    out.push('/usr/local/bin/cloudflared', '/opt/homebrew/bin/cloudflared', '/usr/bin/cloudflared');
  }
  return [...new Set(out)];
}

/** Съществува ли файлът (не папка — напр. CLOUDFLARED=C:\Tools по погрешка се прескача). */
function isFile(p) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

export function findCloudflared(opts = {}, exists = isFile) {
  return cloudflaredCandidates(opts).find((p) => exists(p)) ?? null;
}

/** Ред с инструкция за инсталиране на cloudflared според системата. */
export function cloudflaredInstallHint(platform = process.platform) {
  if (platform === 'win32') {
    return (
      '  Windows (PowerShell/CMD):  winget install --id Cloudflare.cloudflared\n' +
      '  (ако вече е инсталиран: затвори и отвори терминала, или задай пълния път:\n' +
      '   до cloudflared.exe — PowerShell: $env:CLOUDFLARED="C:\\path\\cloudflared.exe"   CMD: set CLOUDFLARED=C:\\path\\cloudflared.exe)'
    );
  }
  if (platform === 'darwin') return '  macOS:  brew install cloudflared';
  return '  Arch:   sudo pacman -S cloudflared\n  Debian/Ubuntu и други: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/';
}

/** Извлича адреса на Quick Tunnel от изхода на cloudflared (или null). */
export function parseTunnelUrl(text) {
  const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(String(text));
  return m ? m[0] : null;
}

/**
 * Пуска Cloudflare Quick Tunnel към http://localhost:<port> и вика onUrl(адрес) веднъж, щом адресът се появи.
 * Грешките на cloudflared се показват; при липсваща програма — ясна инструкция. Ctrl+C спира тунела.
 */
export function startTunnel(port, onUrl) {
  const bin = findCloudflared();
  if (!bin) fail(`Не намирам cloudflared. Инсталирай го:\n${cloudflaredInstallHint()}`);
  const child = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.on('error', (err) => fail(`cloudflared не тръгна (${bin}): ${err.message}`));
  let shown = false;
  const watch = (chunk) => {
    const text = chunk.toString();
    if (!shown) {
      const url = parseTunnelUrl(text);
      if (url) {
        shown = true;
        onUrl(url);
        return;
      }
    }
    // Показваме само грешките на cloudflared, не целия му лог.
    for (const line of text.split(/\r?\n/)) if (/\bERR\b|error/i.test(line)) process.stderr.write(`${line}\n`);
  };
  child.stdout.on('data', watch);
  child.stderr.on('data', watch);
  stopWithParent(child);
  child.on('exit', (code) => process.exit(code ?? 0));
  return child;
}
