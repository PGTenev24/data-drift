// `npm run tunnel` — публичен HTTPS линк към локалния сървър (Cloudflare Quick Tunnel, без акаунт).
// С него телефонът има GPS, известия и може да инсталира приложението (PWA).
//
// 1. В един прозорец:  npm run dev        (или npm start след npm run build)
// 2. В друг прозорец:  npm run tunnel     → отпечатва https://<нещо>.trycloudflare.com
// Опции: --port 3001 (или PORT в .env).

import { spawn } from 'node:child_process';
import { IS_WINDOWS, bold, cyan, devPort, fail, isPortOpen, green, loadEnv, log, stopWithParent } from './lib.mjs';

loadEnv();
const port = devPort();
const target = `http://localhost:${port}`;

if (!(await isPortOpen(port))) {
  fail(`На порт ${port} няма сървър. В друг прозорец пусни „npm run dev“ (или „npm run build“ и „npm start“), после пак „npm run tunnel“.`);
}

const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', target], {
  stdio: ['ignore', 'pipe', 'pipe'],
});

child.on('error', (err) => {
  if (err.code !== 'ENOENT') fail(`cloudflared не тръгна: ${err.message}`);
  const install = IS_WINDOWS
    ? '  Windows (PowerShell/CMD):  winget install --id Cloudflare.cloudflared\n  (после затвори и отвори терминала наново)'
    : process.platform === 'darwin'
      ? '  macOS:  brew install cloudflared'
      : '  Arch:   sudo pacman -S cloudflared\n  Debian/Ubuntu и други: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/';
  fail(`Не намирам cloudflared. Инсталирай го:\n${install}\nПосле пак: npm run tunnel`);
});

let shown = false;
const watch = (chunk) => {
  const text = chunk.toString();
  if (!shown) {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(text);
    if (m) {
      shown = true;
      console.log(`\n${green('✔')} ${bold('Отвори на телефона:')} ${cyan(bold(m[0]))}`);
      console.log('  (линкът е валиден, докато този прозорец е отворен; при ново пускане е различен)\n');
      return;
    }
  }
  // Показваме само грешките на cloudflared, не целия му лог.
  for (const line of text.split(/\r?\n/)) if (/\bERR\b|error/i.test(line)) process.stderr.write(`${line}\n`);
};
child.stdout.on('data', watch);
child.stderr.on('data', watch);

log.info(`Пускам HTTPS тунел към ${target} … (Ctrl+C спира)`);
log.info(`Сървърът на порт ${port} е намерен.`);

stopWithParent(child);
child.on('exit', (code) => process.exit(code ?? 0));
