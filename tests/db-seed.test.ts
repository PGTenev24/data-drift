/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import * as db from '../scripts/db.mjs';

const { shouldRetrySeed, WINDOWS_ACCESS_VIOLATION } = db as unknown as Record<string, any>;

describe('seed retry on the Windows SQLite driver crash', () => {
  it('retries once on 0xC0000005 on Windows (both signed and unsigned exit codes)', () => {
    expect(WINDOWS_ACCESS_VIOLATION).toBe(0xc0000005);
    expect(shouldRetrySeed(3221225477, 0, 'win32')).toBe(true);
    expect(shouldRetrySeed(-1073741819, 0, 'win32')).toBe(true);
  });
  it('never retries twice, never on other platforms, never on ordinary errors', () => {
    expect(shouldRetrySeed(3221225477, 1, 'win32')).toBe(false);
    expect(shouldRetrySeed(3221225477, 0, 'linux')).toBe(false);
    expect(shouldRetrySeed(1, 0, 'win32')).toBe(false);
  });
});
