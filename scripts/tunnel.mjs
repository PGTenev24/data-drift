// `npm run tunnel` — публичен HTTPS линк към локалния сървър (Cloudflare Quick Tunnel, без акаунт).
// С него телефонът има GPS, известия и може да инсталира приложението (PWA).
//
// 1. В един прозорец:  npm run dev        (или npm run demo)
// 2. В друг прозорец:  npm run tunnel     → отпечатва https://<нещо>.trycloudflare.com
// Опции: --port 3001 (или PORT в .env). cloudflared се търси в PATH и в обичайните места (виж lib.mjs).
// QR код за телефона: `npm run qr` (пуска тунела и показва QR кода).

import { bold, cyan, devPort, fail, green, isPortOpen, loadEnv, log, startTunnel } from './lib.mjs';

loadEnv();
const port = devPort();

if (!(await isPortOpen(port))) {
  fail(`На порт ${port} няма сървър. В друг прозорец пусни „npm run dev“ (или „npm run demo“), после пак „npm run tunnel“.`);
}

log.info(`Пускам HTTPS тунел към http://localhost:${port} … (Ctrl+C спира)`);
log.info(`Сървърът на порт ${port} е намерен.`);

startTunnel(port, (url) => {
  console.log(`\n${green('✔')} ${bold('Отвори на телефона:')} ${cyan(bold(url))}`);
  console.log('  (линкът е валиден, докато този прозорец е отворен; при ново пускане е различен)\n');
});
