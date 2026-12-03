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
  /** ArcGIS API ключ за официалния Esri basemap сервис. Празно → публичните плочки (само за разработка и демо). */
  get arcgisApiKey() {
    return process.env.ARCGIS_API_KEY?.trim() || null;
  },
  /** Имейл за контакт по поверителност и правни въпроси (показва се на /legal). Празно → „не е посочен“. */
  get contactEmail() {
    return process.env.CONTACT_EMAIL?.trim() || null;
  },
  /**
   * Публичният адрес на приложението (напр. https://parkiraibg.example), без наклонена черта накрая.
   * Зададен → адресите за връщане от Stripe се строят само от него, не от заглавните редове на заявката.
   */
  get appUrl() {
    const raw = process.env.APP_URL?.trim().replace(/\/+$/, '');
    return raw && /^https?:\/\/[^/\s]+$/i.test(raw) ? raw : null;
  },
  get paymentProvider(): 'MOCK' | 'STRIPE' {
    return this.demoMode ? 'MOCK' : 'STRIPE';
  },
};
