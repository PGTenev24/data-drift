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
