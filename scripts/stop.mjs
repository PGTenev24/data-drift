// `npm run stop` — спира сървъра, пуснат от `npm run launch` (по PID-а в .next/launch.pid).
// Спира само него и неговите подпроцеси; друг `npm run dev`, Chrome и прочие не се пипат.
// Прозорецът на приложението остава отворен — затвори го като всеки друг прозорец.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readlinkSync, rmSync } from 'node:fs';
import { IS_WINDOWS, ROOT, isPortOpen, log } from './lib.mjs';
import path from 'node:path';

const PID_FILE = path.join(ROOT, '.next', 'launch.pid');

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

/** PID-ът наистина ли е нашият сървър (а не друг процес, получил същия номер след рестарт). */
function isOurServer(pid) {
  if (IS_WINDOWS) {
    const r = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`],
      { encoding: 'utf8', windowsHide: true },
    );
    return /next/i.test(r.stdout ?? '');
  }
  try {
    const cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    const cwd = readlinkSync(`/proc/${pid}/cwd`);
    return cmd.includes('next') && path.resolve(cwd) === ROOT;
  } catch {
    return false;
  }
}

if (!existsSync(PID_FILE)) {
  log.info('Няма сървър, пуснат с „npm run launch“ (липсва .next/launch.pid). Нищо не спирам.');
  process.exit(0);
}
const { pid, port } = JSON.parse(readFileSync(PID_FILE, 'utf8'));

if (!Number.isInteger(pid) || !alive(pid)) {
  rmSync(PID_FILE, { force: true });
  log.ok('Сървърът вече е спрян.');
  process.exit(0);
}
if (!isOurServer(pid)) {
  rmSync(PID_FILE, { force: true });
  log.warn(`PID ${pid} вече не е сървърът на ПаркирайБГ — не го пипам. Изтрих остарелия .next/launch.pid.`);
  process.exit(0);
}

if (IS_WINDOWS) {
  // /T — заедно с подпроцесите на next (работниците му).
  spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
} else {
  // Сървърът е пуснат в своя група процеси (detached) → -pid спира него и работниците му, нищо друго.
  const group = (sig) => {
    try {
      process.kill(-pid, sig);
    } catch {
      // вече е спрял
    }
  };
  group('SIGTERM');
  for (let i = 0; i < 50 && alive(pid); i++) await new Promise((r) => setTimeout(r, 100));
  if (alive(pid)) group('SIGKILL');
}

for (let i = 0; i < 30 && alive(pid); i++) await new Promise((r) => setTimeout(r, 100));
if (alive(pid)) {
  log.error(`Сървърът (PID ${pid}) не спря. Опитай пак или го спри ръчно.`);
  process.exit(1);
}
rmSync(PID_FILE, { force: true });
log.ok(`Сървърът е спрян (PID ${pid}).`);
if (port && (await isPortOpen(port))) log.warn(`На порт ${port} още слуша нещо — друг процес, не съм го пипал.`);
