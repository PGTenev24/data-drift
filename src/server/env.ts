import 'server-only';

const flag = (v: string | undefined) => v === 'true' || v === '1';

/** Настройките от .env, прочетени на едно място. */
export const env = {
  get stripeKey() {
    return process.env.STRIPE_SECRET_KEY?.trim() || null;
  },
  get stripeWebhookSecret() {
    return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
  },
  /**
   * Демо режим: mock плащане. Само изрично с DEMO_MODE=true — ако на сървъра липсва Stripe ключ,
   * плащането с карта връща PAYMENT_PROVIDER_UNAVAILABLE, вместо тихо да мине като демо.
   */
  get demoMode() {
    return flag(process.env.DEMO_MODE);
  },
  get ignoreSchedule() {
    return flag(process.env.DEMO_IGNORE_SCHEDULE);
  },
  /**
   * Пред приложението има доверен прокси, който сам слага IP-то на клиента в x-forwarded-for.
   * TRUST_PROXY=true е изричното включване. VERCEL=1 Vercel слага сам, но само ако в проекта е
   * разрешен достъпът до системните променливи — затова в README пише да се зададе TRUST_PROXY.
   */
  get trustProxy() {
    return flag(process.env.TRUST_PROXY) || flag(process.env.VERCEL);
  },
  /** Имейл за контакт по поверителност и правни въпроси (показва се на /legal). Празно → „не е посочен“. */
  get contactEmail() {
    return process.env.CONTACT_EMAIL?.trim() || null;
  },
  /**
   * Публичният адрес на приложението (напр. https://parkit.example), без наклонена черта накрая.
   * Зададен → адресите за връщане от Stripe се строят само от него, не от заглавните редове на заявката.
   */
  get appUrl() {
    const raw = process.env.APP_URL?.trim().replace(/\/+$/, '');
    return raw && /^https?:\/\/[^/\s]+$/i.test(raw) ? raw : null;
  },
  /**
   * Множител на ограниченията за брой заявки (вход, паркирания, удължавания). По подразбиране 1 — продукцията
   * не се променя. Само e2e сървърът го вдига (playwright.config.ts), за да могат тестовете да се пускат по 3 пъти
   * подред (`--repeat-each=3`). Приемат се цели числа 1–100; всичко друго → 1.
   */
  get rateLimitScale() {
    const n = Number(process.env.RATE_LIMIT_SCALE);
    return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 1;
  },
  get paymentProvider(): 'MOCK' | 'STRIPE' {
    return this.demoMode ? 'MOCK' : 'STRIPE';
  },
};
