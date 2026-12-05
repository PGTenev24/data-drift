// `npm run qr` — QR код за инсталиране на ParkIt на телефон.
//
// 1. В един прозорец:  npm run demo   (или npm run dev)
// 2. В друг прозорец:  npm run qr     → HTTPS тунел (Cloudflare, без акаунт) + QR код в терминала.
// Телефонът сканира кода и отваря приложението; на лаптопа http://localhost:<порт>/install показва същия
// QR код на цял екран. Опции: --port 3001 (или PORT в .env).
//
// Записва (всичко е в .gitignore):
//   .parkit/tunnel.json     адрес на тунела + pid + време; /install го чете при всяка заявка
//   public/install-qr.png   същият QR като картинка (за печат/изпращане)
//   docs/slides/qr.png + qr.js  QR и адресът за презентацията (index.html ги показва при отваряне)
// При Ctrl+C (или край на тунела) и двата файла се изтриват. Ако процесът е убит грубо, записът
// се обновява на 30 секунди и /install го игнорира, щом е по-стар от 2 минути или pid-ът не е жив.

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { bold, cyan, devPort, fail, green, isPortOpen, loadEnv, log, ROOT, startTunnel, yellow } from './lib.mjs';
import {
  clearRecord,
  HEARTBEAT_MS,
  makeRecord,
  qrPngPath,
  SLIDES_QR_JS,
  SLIDES_QR_PNG,
  slidesQrScript,
  writeRecord,
} from './qr-lib.mjs';

loadEnv();
const port = devPort();

if (!(await isPortOpen(port))) {
  fail(
    `На порт ${port} няма сървър. В друг прозорец пусни „npm run demo“ (или „npm run dev“), после пак „npm run qr“.` +
      (port === 3000 ? '' : ` (Порт: --port ${port}.)`),
  );
}

log.info(`Сървърът на порт ${port} е намерен. Пускам HTTPS тунел към http://localhost:${port} … (Ctrl+C спира)`);

let record = null;
const cleanup = () => clearRecord(ROOT, process.pid);
process.on('exit', cleanup);

startTunnel(port, async (url) => {
  record = makeRecord({ url, port, pid: process.pid });
  try {
    writeRecord(ROOT, record);
  } catch (err) {
    log.warn(`Не успях да запиша адреса за /install: ${err.message}`);
  }
  setInterval(() => {
    try {
      record = { ...record, updatedAt: Date.now() };
      writeRecord(ROOT, record);
    } catch {
      // следващият удар пак опитва
    }
  }, HEARTBEAT_MS);

  const terminalQr = await QRCode.toString(url, { type: 'terminal', small: true });
  console.log(`\n${terminalQr}`);
  console.log(`${green('✔')} ${bold('Отвори на телефона:')} ${cyan(bold(url))}`);
  try {
    await QRCode.toFile(qrPngPath(ROOT), url, { type: 'png', width: 1024, margin: 2, errorCorrectionLevel: 'M' });
    log.info(`QR като картинка: public/install-qr.png`);
  } catch (err) {
    log.warn(`Не успях да запиша PNG: ${err.message}`);
  }
  // За презентацията (docs/slides): QR + адресът; index.html ги чете при отваряне (F5 след ново пускане).
  try {
    await QRCode.toFile(path.join(ROOT, SLIDES_QR_PNG), url, { type: 'png', width: 1024, margin: 2, errorCorrectionLevel: 'M' });
    writeFileSync(path.join(ROOT, SLIDES_QR_JS), slidesQrScript(url));
    log.info(`QR за презентацията: docs/slides/qr.png (отвори docs/slides/index.html или натисни F5)`);
  } catch (err) {
    log.warn(`Не успях да запиша QR за презентацията: ${err.message}`);
  }
  console.log(`  На лаптопа отвори ${bold(`http://localhost:${port}/install`)} — QR кодът е там на цял екран.`);
  console.log(`  ${yellow('Линкът важи, докато този прозорец е отворен; при ново пускане е различен.')}\n`);
});
