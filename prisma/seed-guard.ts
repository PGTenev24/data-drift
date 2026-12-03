// Кога seed-ът може да създаде демо акаунтите (user@demo.bg, admin@demo.bg, inspector@demo.bg…)
// с известната парола от seed-data.ts. В production това би дало на всеки вход като админ и контрольор.

/**
 * Демо акаунти се създават само извън production или когато изрично е разрешено с ALLOW_DEMO_SEED=true
 * (напр. публично демо, качено с NODE_ENV=production). Локалният `npm run setup` ги създава винаги.
 */
export function demoSeedAllowed(env: { NODE_ENV?: string; ALLOW_DEMO_SEED?: string }): boolean {
  return env.NODE_ENV !== 'production' || env.ALLOW_DEMO_SEED?.trim().toLowerCase() === 'true';
}
