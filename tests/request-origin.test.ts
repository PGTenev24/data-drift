import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { originFrom } from '@/server/services/stripe';

const req = (headers: Record<string, string>, url = 'http://localhost:3000/api/sessions') => new Request(url, { headers });
const local = { appUrl: null, trustProxy: false };

describe('originFrom (адрес за връщане от Stripe)', () => {
  it('APP_URL wins over every header', () => {
    const r = req({ host: 'evil.example', 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'http' });
    expect(originFrom(r, { appUrl: 'https://parkiraibg.example', trustProxy: true })).toBe('https://parkiraibg.example');
  });

  it('without a trusted proxy x-forwarded-host is ignored', () => {
    expect(originFrom(req({ host: 'localhost:3000', 'x-forwarded-host': 'evil.example' }), local)).toBe('http://localhost:3000');
  });

  it('behind a trusted proxy x-forwarded-host is used', () => {
    const r = req({ host: 'internal:3000', 'x-forwarded-host': 'app.example, x', 'x-forwarded-proto': 'https' });
    expect(originFrom(r, { appUrl: null, trustProxy: true })).toBe('https://app.example');
  });

  it('a tunnel keeps its own host and https', () => {
    const r = req({ host: 'abc.trycloudflare.com', 'x-forwarded-proto': 'https' });
    expect(originFrom(r, local)).toBe('https://abc.trycloudflare.com');
  });

  it('only http/https are accepted as forwarded protocol', () => {
    expect(originFrom(req({ host: 'localhost:3000', 'x-forwarded-proto': 'javascript' }), local)).toBe('http://localhost:3000');
  });
});
