// `npm run launch` (или `node scripts/launch.mjs`, или иконата/клавишът) — ПаркирайБГ като самостоятелно приложение:
//   1. ако сървърът вече отговаря на http://localhost:3000 — ползва него;
//   2. иначе пуска `next dev` (същото като `npm run dev`) на заден план — процесът оживява затварянето на
//      терминала/прозореца; логът е в .next/launch.log, PID-ът в .next/launch.pid (за `npm run stop`);
//   3. отваря прозорец без адресна лента и табове (Chrome/Edge с --app) в отделен профил;
//   4. ако прозорецът вече е отворен — не отваря втори (на Hyprland го фокусира).
// Без sudo/администратор. Опции: --port 3001 (или PORT в .env), --no-browser (само сървъра).

import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IS_WINDOWS, ROOT, binPath, devPort, loadEnv, log } from './lib.mjs';

export const PID_FILE = path.join(ROOT, '.next', 'launch.pid');
export const LOG_FILE = path.join(ROOT, '.next', 'launch.log');
const WAIT_MS = 60_000;
// Отделен профил на браузъра — не пречи на обикновения Chrome (отметки, разширения, сесии).
const PROFILE_DIR = IS_WINDOWS
  ? path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'parkiraibg-profile')
  : path.join(process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), '.cache'), 'parkiraibg-profile');

// Пуснато от иконата/клавиша няма терминал — тогава грешките излизат и като известие.
const interactive = process.stdout.isTTY;
function notify(msg) {
  if (interactive || IS_WINDOWS) return;
  spawnSync('notify-send', ['-a', 'ПаркирайБГ', '-i', path.join(ROOT, 'public', 'icons', 'icon-192.png'), 'ПаркирайБГ', msg], {
    stdio: 'ignore',
  });
}
function die(msg) {
  log.error(msg);
  notify(msg);
  process.exit(1);
}

/** Отговаря ли сървърът по HTTP (какъвто и да е статус — важното е, че е жив). */
async function responds(url, timeoutMs = 3000) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' });
    return true;
  } catch {
    return false;
  }
}

function tail(file, lines = 15) {
  try {
    return readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');
  } catch {
    return '';
  }
}

async function startServer(port, url) {
  mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  const out = openSync(LOG_FILE, 'a');
  writeFileSync(out, `\n=== ${new Date().toISOString()} — next dev --port ${port} ===\n`);
  // `node <next>/dist/bin/next dev` е точно това, което прави `npm run dev`, но без междинни npm/shell
  // процеси — така записаният PID е самият сървър и `npm run stop` спира точно него.
  const child = spawn(process.execPath, [binPath('next'), 'dev', '--port', String(port)], {
    cwd: ROOT,
    detached: true, // своя група процеси / сесия: не умира със затварянето на терминала или прозореца
    stdio: ['ignore', out, out],
    windowsHide: true,
    env: { ...process.env, PORT: String(port) },
  });
  closeSync(out);
  if (!child.pid) die(`Не успях да пусна сървъра. Лог: ${LOG_FILE}`);
  writeFileSync(PID_FILE, JSON.stringify({ pid: child.pid, port, startedAt: new Date().toISOString() }) + '\n');

  let exited = null;
  child.on('exit', (code, signal) => (exited = signal ?? `код ${code}`));
  child.unref();

  log.step(`Пускам сървъра (PID ${child.pid}), чакам до ${WAIT_MS / 1000} с…`);
  await waitFor(url, child.pid, () => exited);
}

/** Чака сървъра да отговори; спира с ясно съобщение, ако процесът умре или минат 60 секунди. */
async function waitFor(url, pid, exitedReason) {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const exited = exitedReason();
    if (exited) {
      die(`Сървърът спря веднага (${exited}). Последните редове от ${LOG_FILE}:\n${tail(LOG_FILE)}`);
    }
    if (await responds(url)) {
      log.ok(`Сървърът работи: ${url} (лог: ${path.relative(ROOT, LOG_FILE)})`);
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  die(
    `Сървърът не отговори за ${WAIT_MS / 1000} секунди. Процесът (PID ${pid}) е оставен да върви — ` +
      `виж ${LOG_FILE} или го спри с „npm run stop“.\n${tail(LOG_FILE)}`,
  );
}

/** PID на сървър, пуснат от предишно `launch`, който още тръгва (напр. клавишът е натиснат два пъти). */
function startingServerPid() {
  try {
    const { pid } = JSON.parse(readFileSync(PID_FILE, 'utf8'));
    process.kill(pid, 0);
    if (!IS_WINDOWS && !readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('next')) return null;
    return pid;
  } catch {
    return null;
  }
}

/** Първият наличен Chrome/Chromium/Edge. */
function findBrowser() {
  if (IS_WINDOWS) {
    const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
    const rel = [
      ['Google', 'Chrome', 'Application', 'chrome.exe'],
      ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
    ];
    for (const r of rel) for (const root of roots) {
      const p = path.join(root, ...r);
      if (existsSync(p)) return p;
    }
    return null;
  }
  const names = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge-stable', 'brave'];
  const dirs = (process.env.PATH ?? '').split(path.delimiter).concat(['/usr/bin', '/usr/local/bin', '/snap/bin']);
  for (const n of names) for (const d of dirs) {
    const p = path.join(d, n);
    if (existsSync(p)) return p;
  }
  return null;
}

/** Отворен ли е вече прозорецът — т.е. върви ли браузър с нашия отделен профил. */
function appAlreadyOpen() {
  if (IS_WINDOWS) {
    // Chrome държи <профил>\lockfile отворен само за себе си, докато върви.
    const lock = path.join(PROFILE_DIR, 'lockfile');
    if (!existsSync(lock)) return false;
    try {
      closeSync(openSync(lock, 'r+'));
      return false;
    } catch {
      return true;
    }
  }
  // Linux: <профил>/SingletonLock е връзка към „хост-PID“ на работещия браузър.
  try {
    const target = readlinkSync(path.join(PROFILE_DIR, 'SingletonLock'));
    const pid = Number(target.slice(target.lastIndexOf('-') + 1));
    if (!pid) return false;
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Hyprland: показва вече отворения прозорец (ако не стане — нищо страшно). */
function focusExisting() {
  if (!process.env.HYPRLAND_INSTANCE_SIGNATURE) return;
  // Chrome на Wayland слага клас по адреса на --app: chrome-localhost__-Default.
  const match = 'class:^(chrome-localhost__-Default)$';
  // Lua конфиг (Hyprland 0.55+) приема израз; ако не мине — старият синтаксис на hyprland.conf.
  const r = spawnSync('hyprctl', ['dispatch', `hl.dsp.focus({ window = "${match}" })`], { encoding: 'utf8' });
  if (r.status !== 0 || !/^ok/.test(r.stdout ?? '')) spawnSync('hyprctl', ['dispatch', 'focuswindow', match], { stdio: 'ignore' });
}

function openApp(url) {
  if (appAlreadyOpen()) {
    log.ok('Прозорецът на ПаркирайБГ вече е отворен — не отварям втори.');
    focusExisting();
    return;
  }
  const browser = findBrowser();
  if (!browser) {
    die(`Не намирам Google Chrome, Chromium или Microsoft Edge. Отвори ${url} в браузъра ръчно.`);
  }
  const args = [
    `--app=${url}`,
    `--user-data-dir=${PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--ignore-gpu-blocklist',
    '--enable-gpu-rasterization',
    '--use-gl=angle',
  ];
  const child = spawn(browser, args, { detached: true, stdio: 'ignore', windowsHide: false });
  child.on('error', (err) => die(`Не успях да отворя ${browser}: ${err.message}`));
  child.unref();
  log.ok(`Отварям прозореца (${path.basename(browser)}, профил ${PROFILE_DIR}).`);
}

loadEnv();
const args = process.argv.slice(2);
const port = devPort(args);
const url = `http://localhost:${port}`;

if (await responds(url)) {
  log.ok(`Сървърът вече работи на ${url} — не пускам втори.`);
} else if (startingServerPid()) {
  const pid = startingServerPid();
  log.step(`Сървърът вече тръгва (PID ${pid}) — изчаквам го, не пускам втори…`);
  await waitFor(url, pid, () => (startingServerPid() ? null : 'процесът спря'));
} else {
  await startServer(port, url);
}
if (!args.includes('--no-browser')) openApp(url);
