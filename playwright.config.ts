import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

// Отделна база за тестовете — демо данните се зареждат наново при всяко пускане.
const env = {
  DATABASE_URL: 'file:./prisma/e2e.db',
  DEMO_MODE: 'true',
  DEMO_IGNORE_SCHEDULE: 'true',
  AUTH_SECRET: process.env.AUTH_SECRET ?? 'e2e-only-secret-not-for-production-0123456789',
  AUTH_TRUST_HOST: 'true',
  STRIPE_SECRET_KEY: '',
  // Ограниченията за брой заявки ×10 само тук: `--repeat-each=3` прави ~3× повече паркирания и удължавания
  // на един и същ демо шофьор за 10 минути (продукцията ползва множител 1, виж src/server/env.ts).
  RATE_LIMIT_SCALE: '10',
  // /install не бива да зависи от машината: без APP_URL от .env и без запис от пуснат `npm run qr` (празна папка).
  APP_URL: '',
  PARKIT_RECORD_ROOT: path.join(os.tmpdir(), 'parkit-e2e-no-tunnel'),
  NEXT_TELEMETRY_DISABLED: '1',
};

// По подразбиране ползва инсталирания Google Chrome; PW_CHANNEL=chromium → браузъра от `npm run e2e:install`.
const channel = process.env.PW_CHANNEL ?? 'chrome';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'bg-BG',
    timezoneId: 'Europe/Sofia',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    channel,
  },
  projects: [
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, channel },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 }, channel },
    },
  ],
  webServer: {
    command: `npm run db:reset && npm run build && npm start -- --port ${PORT}`,
    url: `${baseURL}/api/config`,
    timeout: 300_000,
    reuseExistingServer: false,
    env,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
