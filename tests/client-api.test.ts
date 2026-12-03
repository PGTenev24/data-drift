import { afterEach, describe, expect, it, vi } from 'vitest';
import { newKey } from '@/client/api';

const KEY = /^[A-Za-z0-9-]{8,100}$/; // същото правило като idempotencyKey в schemas.ts

describe('newKey', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('works during server rendering (no window) instead of throwing ReferenceError', () => {
    expect(typeof window).toBe('undefined');
    expect(() => newKey()).not.toThrow();
    expect(newKey()).toMatch(KEY);
  });

  it('uses randomUUID in a secure browser context', () => {
    vi.stubGlobal('window', { isSecureContext: true });
    expect(newKey()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('falls back to getRandomValues over plain HTTP (insecure context)', () => {
    vi.stubGlobal('window', { isSecureContext: false });
    const k = newKey();
    expect(k).toMatch(/^[0-9a-f]{32}$/);
    expect(k).toMatch(KEY);
  });

  it('gives a different key each call', () => {
    expect(newKey()).not.toBe(newKey());
  });
});
