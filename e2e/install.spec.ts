import { expect, test } from '@playwright/test';
import { collectConsoleErrors, loginAs, api } from './helpers';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

test.describe('install page', () => {
  test('shows a QR code, the address and both instruction blocks', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/install');
    await expect(page.getByRole('heading', { level: 1, name: 'Инсталирай ParkIt' })).toBeVisible();

    const qr = page.getByTestId('install-qr');
    await expect(qr).toBeVisible();
    const label = await qr.getAttribute('aria-label');
    const url = (await page.getByTestId('install-url').textContent())!.trim();
    expect(url).toMatch(/^https?:\/\//);
    expect(label).toContain(url);
    await expect(page.getByTestId('install-url')).toHaveAttribute('href', url);

    const svg = qr.locator('svg');
    await expect(svg).toHaveCount(1);
    const d = await svg.locator('path').evaluateAll((ps) => ps.map((p) => p.getAttribute('d') ?? '').join(''));
    expect(d.length).toBeGreaterThan(300);
    const box = await qr.boundingBox();
    expect(box!.width).toBeGreaterThan(200);

    await expect(page.getByRole('heading', { name: /Android/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /iPhone/ })).toBeVisible();
    await expect(page.locator('#android li')).toHaveCount(3);
    await expect(page.locator('#ios li')).toHaveCount(3);
    await expect(page.locator('#ios')).toContainText('Добави към началния екран');
    // На локален http адрес телефонът не може да инсталира — страницата го казва.
    await expect(page.getByRole('status')).toContainText('npm run qr');
    expect(errors).toEqual([]);
  });

  test('is public: works without login and in English', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'pbg_lang', value: 'en', url: baseURL! }]);
    await page.goto('/install');
    await expect(page).toHaveURL(/\/install$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Install ParkIt' })).toBeVisible();
    await expect(page.locator('#android')).toContainText('Install app');
    await expect(page.locator('#ios')).toContainText('Add to Home Screen');
  });

  test('a public https request makes the QR point to itself (tunnel host)', async ({ page }) => {
    // Запитването отива към localhost, но Host казва, че сме през тунел.
    const res = await api(page).get('/install', {
      headers: { host: 'calm-fox-123.trycloudflare.com', 'x-forwarded-proto': 'https' },
    });
    const html = await res.text();
    expect(html).toContain('https://calm-fox-123.trycloudflare.com');
    expect(html).not.toContain('npm run qr');
  });

  test('no horizontal scroll at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/install');
    await expect(page.getByTestId('install-qr')).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });

  test('the install button is visible in a browser tab', async ({ page }) => {
    await page.goto('/install');
    const button = page.getByRole('link', { name: 'Инсталирай приложението' });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(56);
  });

  test('the install button is hidden when the app runs standalone', async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q: string) => {
        if (!q.includes('display-mode: standalone')) return original(q);
        return {
          matches: true,
          media: q,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        } as MediaQueryList;
      };
    });
    await page.goto('/install');
    await expect(page.getByTestId('install-qr')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Инсталирай приложението' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Инсталирай приложението' })).toHaveCount(0);
  });

  test('the install button uses the stored browser prompt when there is one', async ({ page }) => {
    await page.goto('/install');
    // Бутонът се показва едва след хидратиране — тогава слушателят на PlatformClient вече е закачен.
    await expect(page.getByRole('link', { name: 'Инсталирай приложението' })).toBeVisible();
    await page.evaluate(() => {
      const ev = new Event('beforeinstallprompt', { cancelable: true });
      (window as unknown as { __prompted: number }).__prompted = 0;
      Object.assign(ev, {
        prompt: async () => {
          (window as unknown as { __prompted: number }).__prompted += 1;
        },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      });
      window.dispatchEvent(ev);
    });
    const button = page.getByRole('button', { name: 'Инсталирай приложението' });
    await expect(button).toBeVisible();
    await button.click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
    // След еднократната употреба събитието е изхабено → пак връзка към /install.
    await expect(page.getByRole('link', { name: 'Инсталирай приложението' })).toBeVisible();
  });

  test.describe('iPhone', () => {
    test.use({ userAgent: IPHONE_UA });

    test('the button opens the iOS instructions', async ({ page }) => {
      await page.goto('/install');
      await page.getByRole('button', { name: 'Инсталирай приложението' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText('Сподели');
      await expect(dialog).toContainText('Добави към началния екран');
      await dialog.getByRole('button', { name: 'Разбрах' }).click();
      await expect(dialog).toBeHidden();
    });
  });
});

test.describe('manifest and icons', () => {
  test('manifest describes an installable ParkIt app', async ({ page, request }) => {
    await page.goto('/install');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(href).toBeTruthy();
    const res = await api(request).get(href!);
    expect(res.status()).toBe(200);
    const m = await res.json();
    expect(m.name).toBe('ParkIt');
    expect(m.short_name).toBe('ParkIt');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/');
    expect(m.theme_color).toBe('#1749c9');
    expect(m.background_color).toBe('#f6f7f9');

    type Icon = { src: string; sizes: string; purpose?: string };
    const icons: Icon[] = m.icons;
    const find = (sizes: string, purpose: string) =>
      icons.find((i) => i.sizes === sizes && (i.purpose ?? 'any') === purpose);
    const wanted = [find('192x192', 'any'), find('512x512', 'any'), find('512x512', 'maskable')];
    for (const icon of wanted) {
      expect(icon).toBeTruthy();
      const r = await api(request).get(icon!.src);
      expect(r.status()).toBe(200);
      expect(r.headers()['content-type']).toContain('image/png');
      const body = await r.body();
      // PNG: ширина и височина са в IHDR (байтове 16–23)
      const w = body.readUInt32BE(16);
      const h = body.readUInt32BE(20);
      expect(`${w}x${h}`).toBe(icon!.sizes);
    }
  });

  test('iOS home-screen meta is present', async ({ page }) => {
    await page.goto('/install');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /apple-touch-icon\.png/);
    await expect(page.locator('meta[name="mobile-web-app-capable"], meta[name="apple-mobile-web-app-capable"]').first()).toHaveAttribute(
      'content',
      'yes',
    );
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'ParkIt');
  });
});

test.describe('header install button', () => {
  const headerInstall = (page: import('@playwright/test').Page) =>
    page.getByRole('banner').getByRole('link', { name: 'Инсталирай', exact: true });

  test('is in the header on every page (icon only on a phone, ≥ 56 px) and leads to /install', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/zones');
    const link = headerInstall(page);
    await expect(link).toBeVisible();
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(56);
    // Шапката не прелива на 360 px.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await link.click();
    await expect(page).toHaveURL(/\/install$/);
    expect(errors).toEqual([]);
  });

  test('is hidden when the app runs standalone', async ({ page }) => {
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q.includes('display-mode: standalone')
          ? ({ matches: true, media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false } as MediaQueryList)
          : original(q);
    });
    await page.goto('/zones');
    await expect(page.getByRole('banner')).toBeVisible();
    // Списъкът със зони се рисува в браузъра → страницата е хидратирана и бутонът вече би се показал, ако трябва.
    await expect(page.getByText(/Синя зона/).first()).toBeVisible();
    await expect(headerInstall(page)).toHaveCount(0);
  });
});

test('header fits at 360 px with large text: guest and logged-in driver', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addInitScript(() => localStorage.setItem('pbg:text', 'large'));
  const check = async (who: string) => {
    await page.goto('/zones');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Инсталирай', exact: true })).toBeVisible();
    const m = await page.evaluate(() => {
      const header = document.querySelector('header')!;
      return { page: document.documentElement.scrollWidth - innerWidth, header: header.scrollWidth - header.clientWidth };
    });
    expect(m.page, `${who}: страницата прелива`).toBeLessThanOrEqual(0);
    expect(m.header, `${who}: шапката прелива`).toBeLessThanOrEqual(0);
  };
  await check('гост');
  await loginAs(page, 'Шофьор');
  await check('шофьор');
});
