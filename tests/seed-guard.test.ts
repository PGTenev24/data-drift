import { describe, expect, it } from 'vitest';
import { demoSeedAllowed } from '../prisma/seed-guard';

describe('demoSeedAllowed', () => {
  it('creates demo accounts locally (development, test or no NODE_ENV)', () => {
    expect(demoSeedAllowed({})).toBe(true);
    expect(demoSeedAllowed({ NODE_ENV: 'development' })).toBe(true);
    expect(demoSeedAllowed({ NODE_ENV: 'test' })).toBe(true);
  });

  it('refuses in production unless ALLOW_DEMO_SEED=true', () => {
    expect(demoSeedAllowed({ NODE_ENV: 'production' })).toBe(false);
    expect(demoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: 'false' })).toBe(false);
    expect(demoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: '1' })).toBe(false);
    expect(demoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: '' })).toBe(false);
  });

  it('allows production with an explicit ALLOW_DEMO_SEED=true (public demo)', () => {
    expect(demoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: 'true' })).toBe(true);
    expect(demoSeedAllowed({ NODE_ENV: 'production', ALLOW_DEMO_SEED: ' TRUE ' })).toBe(true);
  });
});
