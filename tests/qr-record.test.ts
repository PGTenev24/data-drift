import { mkdtempSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearRecord,
  isRecordFresh,
  makeRecord,
  MAX_AGE_MS,
  parseRecord,
  pidAlive,
  qrPngPath,
  readFreshRecord,
  recordPath,
  writeRecord,
} from '../scripts/qr-lib.mjs';

const URL1 = 'https://calm-fox-123.trycloudflare.com';
const alive = () => true;
const dead = () => false;

describe('tunnel record freshness', () => {
  const rec = makeRecord({ url: URL1, port: 3000, pid: 42, now: 1_000_000 });

  it('is fresh right after writing and during the max age', () => {
    expect(isRecordFresh(rec, 1_000_000, alive)).toBe(true);
    expect(isRecordFresh(rec, 1_000_000 + MAX_AGE_MS, alive)).toBe(true);
  });
  it('is stale after the max age (no heartbeat)', () => {
    expect(isRecordFresh(rec, 1_000_000 + MAX_AGE_MS + 1, alive)).toBe(false);
  });
  it('is stale when the process is dead', () => {
    expect(isRecordFresh(rec, 1_000_001, dead)).toBe(false);
  });
  it('is stale when the clock is far in the past (record from the future)', () => {
    expect(isRecordFresh(rec, 1_000_000 - 60_000, alive)).toBe(false);
  });
  it('null is never fresh', () => {
    expect(isRecordFresh(null, 1, alive)).toBe(false);
  });
  it('pidAlive: own pid yes, garbage no', () => {
    expect(pidAlive(process.pid)).toBe(true);
    expect(pidAlive(0)).toBe(false);
    expect(pidAlive(-5)).toBe(false);
    expect(pidAlive(NaN)).toBe(false);
  });
});

describe('parseRecord', () => {
  const ok = { url: URL1, port: 3000, pid: 1, startedAt: 1, updatedAt: 2 };
  it('accepts a valid record (object or JSON text)', () => {
    expect(parseRecord(ok)).toEqual(ok);
    expect(parseRecord(JSON.stringify(ok))).toEqual(ok);
  });
  it('rejects broken input', () => {
    expect(parseRecord('{nope')).toBeNull();
    expect(parseRecord(null)).toBeNull();
    expect(parseRecord({ ...ok, url: 'https://evil.example' })).toBeNull();
    expect(parseRecord({ ...ok, pid: 'x' })).toBeNull();
    expect(parseRecord({ ...ok, updatedAt: undefined })).toBeNull();
  });
});

describe('record files', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'parkit-qr-'));
    mkdirSync(path.join(root, 'public'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('lives in .parkit/tunnel.json and the PNG in public/', () => {
    expect(path.relative(root, recordPath(root))).toBe(path.join('.parkit', 'tunnel.json'));
    expect(path.relative(root, qrPngPath(root))).toBe(path.join('public', 'install-qr.png'));
  });
  it('write then read returns the fresh record', () => {
    const r = makeRecord({ url: URL1, port: 3000, pid: process.pid });
    writeRecord(root, r);
    expect(readFreshRecord(root, r.updatedAt, alive)).toEqual(r);
  });
  it('a missing, stale or corrupt file reads as null and never throws', () => {
    expect(readFreshRecord(root)).toBeNull();
    const r = makeRecord({ url: URL1, port: 3000, pid: process.pid, now: 1 });
    writeRecord(root, r);
    expect(readFreshRecord(root, 1 + MAX_AGE_MS + 1, alive)).toBeNull();
    writeFileSync(recordPath(root), 'garbage');
    expect(readFreshRecord(root)).toBeNull();
  });
  it('clearRecord removes the record and the PNG of the same pid', () => {
    writeRecord(root, makeRecord({ url: URL1, port: 3000, pid: 7 }));
    writeFileSync(qrPngPath(root), 'png');
    clearRecord(root, 7);
    expect(existsSync(recordPath(root))).toBe(false);
    expect(existsSync(qrPngPath(root))).toBe(false);
  });
  it('clearRecord leaves another process record alone', () => {
    writeRecord(root, makeRecord({ url: URL1, port: 3000, pid: 8 }));
    clearRecord(root, 7);
    expect(readFileSync(recordPath(root), 'utf8')).toContain('"pid": 8');
  });
});

describe('slides QR script (docs/slides/qr.js)', () => {
  it('stores only a checked https address and cannot break out of the script', async () => {
    const { slidesQrScript } = await import('../scripts/qr-lib.mjs');
    const js = slidesQrScript('https://calm-fox-123.trycloudflare.com', Date.UTC(2026, 11, 5));
    const win: { PARKIT_QR?: { url: string; updatedAt: string } } = {};
    new Function('window', js)(win);
    expect(win.PARKIT_QR).toEqual({ url: 'https://calm-fox-123.trycloudflare.com', updatedAt: '2026-12-05T00:00:00.000Z' });
    expect(() => slidesQrScript('javascript:alert(1)')).toThrow();
    expect(() => slidesQrScript('http://localhost:3000')).toThrow();
  });
  it('npm run qr cleanup removes the slides QR files too', async () => {
    const { clearRecord, SLIDES_QR_JS, SLIDES_QR_PNG } = await import('../scripts/qr-lib.mjs');
    const root = mkdtempSync(path.join(os.tmpdir(), 'pk-slides-'));
    mkdirSync(path.join(root, 'docs', 'slides'), { recursive: true });
    writeFileSync(path.join(root, SLIDES_QR_PNG), 'x');
    writeFileSync(path.join(root, SLIDES_QR_JS), 'x');
    clearRecord(root, process.pid);
    expect(existsSync(path.join(root, SLIDES_QR_PNG))).toBe(false);
    expect(existsSync(path.join(root, SLIDES_QR_JS))).toBe(false);
    rmSync(root, { recursive: true, force: true });
  });
});
