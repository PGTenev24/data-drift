/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import * as lib from '../scripts/lib.mjs';

// lib.mjs е обикновен JavaScript (allowJs): типовете на параметрите са свободни, затова тук са `any`.
const { commandLineOf, isNextServerPid, browserCandidates, findBrowserPath, stopPlan } = lib as unknown as Record<string, (...a: unknown[]) => any>;

describe('isNextServerPid', () => {
  it('win32: uses PowerShell CIM and recognises next', () => {
    const calls: string[][] = [];
    const exec = (cmd: string, args: string[]) => {
      calls.push([cmd, ...args]);
      return '"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\Иван\\my app\\node_modules\\next\\dist\\bin\\next" dev --port 3000\r\n';
    };
    expect(isNextServerPid(4242, { platform: 'win32', exec })).toBe(true);
    expect(calls[0][0]).toBe('powershell.exe');
    expect(calls[0].join(' ')).toContain('ProcessId=4242');
  });
  it('win32: stale pid reused by another process or gone', () => {
    expect(isNextServerPid(4242, { platform: 'win32', exec: () => '"C:\\Windows\\System32\\svchost.exe" -k x\r\n' })).toBe(false);
    expect(isNextServerPid(4242, { platform: 'win32', exec: () => '' })).toBe(false);
  });
  it('rejects bad pids without running anything', () => {
    const exec = () => {
      throw new Error('must not run');
    };
    expect(commandLineOf(NaN, { platform: 'win32', exec })).toBe('');
    expect(commandLineOf(-1, { platform: 'win32', exec })).toBe('');
  });
  it('linux: reads /proc cmdline', () => {
    const ok = (f: string) => (f === '/proc/7/cmdline' ? 'node\0/p/node_modules/next/dist/bin/next\0dev\0' : '');
    expect(isNextServerPid(7, { platform: 'linux', readFile: ok })).toBe(true);
    expect(isNextServerPid(7, { platform: 'linux', readFile: () => 'bash\0' })).toBe(false);
    expect(
      isNextServerPid(7, {
        platform: 'linux',
        readFile: () => {
          throw new Error('ENOENT');
        },
      }),
    ).toBe(false);
  });
});

describe('browser lookup', () => {
  const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\Иван\\AppData\\Local' };
  it('win32 searches all roots for Chrome and Edge', () => {
    const c: string[] = browserCandidates({ platform: 'win32', env });
    expect(c).toContain('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    expect(c).toContain('C:\\Users\\Иван\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe');
    expect(c).toHaveLength(6);
  });
  it('finds Edge when Chrome is missing', () => {
    const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
    expect(findBrowserPath({ platform: 'win32', env }, (p: string) => p === edge)).toBe(edge);
    expect(findBrowserPath({ platform: 'win32', env }, () => false)).toBeNull();
  });
  it('linux searches PATH', () => {
    const p = '/opt/bin/chromium';
    expect(findBrowserPath({ platform: 'linux', env: { PATH: '/opt/bin' } }, (x: string) => x === p)).toBe(p);
  });
});

describe('stopPlan', () => {
  it('win32 uses taskkill tree, posix kills the group', () => {
    expect(stopPlan(10, 'win32')).toEqual({ kind: 'taskkill', cmd: 'taskkill', args: ['/PID', '10', '/T', '/F'] });
    expect(stopPlan(10, 'linux')).toEqual({ kind: 'group', pid: -10 });
  });
});

describe('cloudflared lookup (npm run tunnel / qr)', () => {
  const { cloudflaredCandidates, findCloudflared, parseTunnelUrl, cloudflaredInstallHint } = lib as unknown as Record<string, (...a: unknown[]) => any>;
  const winEnv = {
    'ProgramFiles(x86)': 'C:\\Program Files (x86)',
    ProgramFiles: 'C:\\Program Files',
    LOCALAPPDATA: 'C:\\Users\\Иван\\AppData\\Local',
    Path: 'C:\\Windows\\System32;"C:\\Tools"',
  };
  it('win32: CLOUDFLARED first, then PATH, then winget/MSI and portable locations', () => {
    const list: string[] = cloudflaredCandidates({ platform: 'win32', env: { ...winEnv, CLOUDFLARED: 'D:\\cf\\cloudflared.exe' } });
    expect(list[0]).toBe('D:\\cf\\cloudflared.exe');
    expect(list).toContain('C:\\Windows\\System32\\cloudflared.exe');
    expect(list).toContain('C:\\Tools\\cloudflared.exe');
    expect(list).toContain('C:\\Program Files (x86)\\cloudflared\\cloudflared.exe');
    expect(list).toContain('C:\\Users\\Иван\\AppData\\Local\\Programs\\cloudflared\\cloudflared.exe');
    expect(list).toContain('C:\\Users\\Иван\\AppData\\Local\\Microsoft\\WinGet\\Links\\cloudflared.exe');
  });
  it('win32: finds the MSI install even when the open terminal has a stale PATH', () => {
    const msi = 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe';
    expect(findCloudflared({ platform: 'win32', env: winEnv }, (p: string) => p === msi)).toBe(msi);
    expect(findCloudflared({ platform: 'win32', env: winEnv }, () => false)).toBeNull();
  });
  it('linux: PATH and the usual bin folders', () => {
    const list: string[] = cloudflaredCandidates({ platform: 'linux', env: { PATH: '/home/u/bin:/usr/bin' } });
    expect(list).toContain('/home/u/bin/cloudflared');
    expect(list).toContain('/usr/local/bin/cloudflared');
  });
  it('parses the quick tunnel address from cloudflared output', () => {
    const log = '2026-12-04T12:00:00Z INF |  https://quiet-river-1234.trycloudflare.com  |';
    expect(parseTunnelUrl(log)).toBe('https://quiet-river-1234.trycloudflare.com');
    expect(parseTunnelUrl('INF Starting tunnel')).toBeNull();
  });
  it('install hint names winget on Windows', () => {
    expect(cloudflaredInstallHint('win32')).toContain('winget install --id Cloudflare.cloudflared');
    expect(cloudflaredInstallHint('win32')).toContain('CLOUDFLARED');
  });
});

describe('cloudflared lookup skips folders', () => {
  const { findCloudflared } = lib as unknown as Record<string, (...a: unknown[]) => any>;
  it('CLOUDFLARED pointing at a folder is ignored instead of failing to spawn', async () => {
    const { tmpdir } = await import('node:os');
    // Само папка, без PATH и без познати места за инсталиране на тази система → няма кандидат.
    expect(findCloudflared({ platform: 'linux', env: { CLOUDFLARED: tmpdir() }, pathDirs: [] })).not.toBe(tmpdir());
  });
});
