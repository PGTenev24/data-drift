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
  /** Демо режим: mock плащане. Включва се и автоматично, ако няма Stripe ключ. */
  get demoMode() {
    return flag(process.env.DEMO_MODE) || !this.stripeKey;
  },
  get ignoreSchedule() {
    return flag(process.env.DEMO_IGNORE_SCHEDULE);
  },
  /** ArcGIS API ключ за официалния Esri basemap сервис. Празно → публичните плочки (само за разработка и демо). */
  get arcgisApiKey() {
    return process.env.ARCGIS_API_KEY?.trim() || null;
  },
  /** Имейл за контакт по поверителност и правни въпроси (показва се на /legal). Празно → „не е посочен“. */
  get contactEmail() {
    return process.env.CONTACT_EMAIL?.trim() || null;
  },
  get paymentProvider(): 'MOCK' | 'STRIPE' {
    return this.demoMode ? 'MOCK' : 'STRIPE';
  },
};
