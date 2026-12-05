// Чиста логика за `npm run qr` и страницата /install (без мрежа и без Next — тества се с vitest).
// Записът за тунела е в `.parkit/tunnel.json` (в git-игнорирана папка в корена на проекта):
//   { url, port, pid, startedAt, updatedAt }
// `npm run qr` го пише при старт, обновява `updatedAt` на всеки HEARTBEAT_MS и го трие при изход.
// /install го чете при всяка заявка и го игнорира, ако е остарял (процесът е умрял без да почисти).

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const RECORD_DIR = '.parkit';
export const RECORD_FILE = 'tunnel.json';
export const QR_PNG_FILE = path.join('public', 'install-qr.png');
export const HEARTBEAT_MS = 30_000;
/** Записът е свеж, ако е обновен през последните 2 минути (4 пропуснати удара) и процесът още е жив. */
export const MAX_AGE_MS = 120_000;

/** Пътят до записа за даден корен на проекта. */
export const recordPath = (root) => path.join(root, RECORD_DIR, RECORD_FILE);
/** Пътят до PNG файла с QR кода. */
export const qrPngPath = (root) => path.join(root, QR_PNG_FILE);

/**
 * QR кодът и адресът за презентацията (docs/slides). Презентацията се отваря като файл (file://), където fetch()
 * не работи — затова адресът е в малък скрипт, който index.html зарежда с <script src="qr.js">.
 */
export const SLIDES_QR_PNG = path.join('docs', 'slides', 'qr.png');
export const SLIDES_QR_JS = path.join('docs', 'slides', 'qr.js');

/** Съдържанието на docs/slides/qr.js: само проверен адрес на тунел, сериализиран безопасно. */
export function slidesQrScript(url, now = Date.now()) {
  if (!isTunnelUrl(url) && !isPublicHttpsOrigin(url)) throw new Error(`Невалиден адрес за QR: ${url}`);
  const data = JSON.stringify({ url, updatedAt: new Date(now).toISOString() }).replace(/</g, '\\u003c');
  return `// Записано от \`npm run qr\` — изтрива се, когато тунелът спре.\nwindow.PARKIT_QR = ${data};\n`;
}

/** Адрес на Cloudflare Quick Tunnel: само https://<име>.trycloudflare.com, без път. */
export function isTunnelUrl(value) {
  return typeof value === 'string' && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(value);
}

/** Публичен ли е произходът за телефон: https и не е localhost / IP от локалната мрежа / .local. */
export function isPublicHttpsOrigin(origin) {
  let u;
  try {
    u = new URL(origin);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return false;
  if (h.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return false; // IP адрес
  return h.includes('.');
}

/** Нов запис за тунел. */
export function makeRecord({ url, port, pid, now = Date.now() }) {
  return { url, port, pid, startedAt: now, updatedAt: now };
}

/** Валидира сурово прочетен JSON; връща записа или null. */
export function parseRecord(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object') return null;
  const { url, port, pid, startedAt, updatedAt } = data;
  if (!isTunnelUrl(url)) return null;
  if (![port, pid, startedAt, updatedAt].every((n) => Number.isFinite(n))) return null;
  return { url, port, pid, startedAt, updatedAt };
}

/** Свеж ли е записът: обновен е наскоро, не е от бъдещето и процесът още е жив. */
export function isRecordFresh(record, now = Date.now(), isAlive = pidAlive) {
  if (!record) return false;
  const age = now - record.updatedAt;
  if (age < -5_000 || age > MAX_AGE_MS) return false;
  return isAlive(record.pid);
}

/** Жив ли е процесът с този pid (сигнал 0 само проверява). */
export function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

/** Чете записа от диска и го връща само ако е свеж, иначе null. Никога не хвърля. */
export function readFreshRecord(root, now = Date.now(), isAlive = pidAlive) {
  try {
    const record = parseRecord(readFileSync(recordPath(root), 'utf8'));
    return isRecordFresh(record, now, isAlive) ? record : null;
  } catch {
    return null;
  }
}

/** Записва атомарно: временен файл + преименуване, за да не прочете /install наполовина записан JSON. */
export function writeRecord(root, record) {
  const file = recordPath(root);
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(record, null, 2) + '\n');
  renameSync(tmp, file);
}

/** Трие записа (и PNG-то), само ако са на този pid — друг `npm run qr` не се засяга. */
export function clearRecord(root, pid) {
  try {
    const current = parseRecord(readFileSync(recordPath(root), 'utf8'));
    if (current && current.pid !== pid) return;
    rmSync(recordPath(root), { force: true });
  } catch {
    // няма файл — нищо за триене
  }
  for (const file of [qrPngPath(root), path.join(root, SLIDES_QR_PNG), path.join(root, SLIDES_QR_JS)]) {
    if (existsSync(file)) rmSync(file, { force: true });
  }
}

/**
 * Само чист произход (схема://хост[:порт]) — без път, потребител и други „добавки“ от подправен Host.
 * Връща null, ако стойността не е точно такъв произход.
 */
export function cleanOrigin(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin === String(value).replace(/\/+$/, '') ? u.origin : null;
  } catch {
    return null;
  }
}

/**
 * Накъде да сочи QR кодът.
 *  1. настроен е публичен HTTPS APP_URL (истинско публикуване) → той, независимо от заглавките на заявката:
 *     иначе подправен Host зад кеширащ прокси би могъл да подмени QR кода (както при Stripe, APP_URL е меродавен);
 *  2. заявката е по HTTPS на публичен адрес (отворена през тунела) → този произход;
 *  3. `npm run qr` е записал свеж адрес на тунел → той;
 *  4. настроен е APP_URL, но не е публичен HTTPS → той, с предупреждение;
 *  5. иначе произходът на заявката; `needsHttps` казва, че телефонът няма да инсталира от него.
 * @param {{ requestOrigin: string, recordedUrl?: string | null, appUrl?: string | null }} input
 * @returns {{ url: string, source: 'request' | 'tunnel' | 'appUrl' | 'local', needsHttps: boolean }}
 */
export function pickQrTarget({ requestOrigin, recordedUrl = null, appUrl = null }) {
  const app = appUrl ? cleanOrigin(appUrl) : null;
  const request = cleanOrigin(requestOrigin) ?? 'http://localhost';
  if (app && isPublicHttpsOrigin(app)) return { url: app, source: 'appUrl', needsHttps: false };
  if (isPublicHttpsOrigin(request)) return { url: request, source: 'request', needsHttps: false };
  if (recordedUrl && isTunnelUrl(recordedUrl)) return { url: recordedUrl, source: 'tunnel', needsHttps: false };
  if (app) return { url: app, source: 'appUrl', needsHttps: true };
  return { url: request, source: 'local', needsHttps: true };
}

/**
 * Коренът, в който /install търси записа за тунела. PARKIT_RECORD_ROOT е само за e2e (изолиран, празен).
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [cwd]
 */
export function recordRoot(env = process.env, cwd = process.cwd()) {
  return env.PARKIT_RECORD_ROOT || cwd;
}
