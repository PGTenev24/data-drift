import { describe, expect, it, vi } from 'vitest';
import { clientIp, MAX_BUCKETS, rateLimit } from '@/server/http';

// http.ts imports 'server-only', which throws outside a React server build; in tests it is a no-op.
// (vi.mock is hoisted above the imports, so the mock is in place before http.ts loads.)
vi.mock('server-only', () => ({}));

// The in-memory rate limiter: counts per key, and memory stays bounded.
describe('rateLimit', () => {
  it('allows up to the limit, then refuses', () => {
    rateLimit('t:basic', 2, 60_000);
    rateLimit('t:basic', 2, 60_000);
    expect(() => rateLimit('t:basic', 2, 60_000)).toThrow('RATE_LIMITED');
  });

  it('RATE_LIMIT_SCALE multiplies the limit (e2e only); invalid values fall back to 1', () => {
    const prev = process.env.RATE_LIMIT_SCALE;
    try {
      process.env.RATE_LIMIT_SCALE = '3';
      for (let i = 0; i < 6; i++) rateLimit('t:scaled', 2, 60_000);
      expect(() => rateLimit('t:scaled', 2, 60_000)).toThrow('RATE_LIMITED');
      for (const bad of ['0', '-5', '1.5', 'abc', '1000', '']) {
        process.env.RATE_LIMIT_SCALE = bad;
        const key = `t:bad-${bad}`;
        rateLimit(key, 1, 60_000);
        expect(() => rateLimit(key, 1, 60_000)).toThrow('RATE_LIMITED');
      }
    } finally {
      if (prev === undefined) delete process.env.RATE_LIMIT_SCALE;
      else process.env.RATE_LIMIT_SCALE = prev;
    }
  });

  it('keeps separate counters for separate keys', () => {
    rateLimit('t:one', 1, 60_000);
    expect(() => rateLimit('t:two', 1, 60_000)).not.toThrow();
  });

  // Hard cap: when the map is full, a new key pushes out the oldest counter.
  it('never holds more than MAX_BUCKETS counters', () => {
    rateLimit('t:oldest', 1, 60_000);
    expect(() => rateLimit('t:oldest', 1, 60_000)).toThrow('RATE_LIMITED');
    for (let i = 0; i < MAX_BUCKETS; i++) rateLimit(`t:fill-${i}`, 1, 60_000);
    // 't:oldest' was dropped to make room, so it starts again from zero.
    expect(() => rateLimit('t:oldest', 1, 60_000)).not.toThrow();
  });
});

// The client IP for per-address limits: forwarding headers count only behind a trusted proxy,
// because a client can send them itself and look like a new address on every request.
describe('clientIp', () => {
  const req = (headers: Record<string, string>) => new Request('https://app.test/api', { headers });

  it('ignores forwarding headers when there is no trusted proxy', () => {
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '5.6.7.8' }), false)).toBe('local');
  });

  it('behind a trusted proxy, takes the last x-forwarded-for address (the one the proxy saw)', () => {
    expect(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 1.2.3.4' }), true)).toBe('1.2.3.4');
  });

  it('never reads x-real-ip, which the client could set', () => {
    expect(clientIp(req({ 'x-real-ip': '5.6.7.8' }), true)).toBe('local');
  });

  it('reads TRUST_PROXY from the environment by default', () => {
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('TRUST_PROXY', 'true');
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }))).toBe('1.2.3.4');
    vi.stubEnv('TRUST_PROXY', '');
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }))).toBe('local');
    vi.unstubAllEnvs();
  });
});
