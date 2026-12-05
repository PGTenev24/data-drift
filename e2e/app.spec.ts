import { expect, test } from '@playwright/test';
import { collectConsoleErrors, loginAs, api } from './helpers';

type Payment = { id: string; status: string };
type HistoryItem = { id: string; payments?: Payment[] };

test('История → разписка за печат', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Шофьор');

  await page.goto('/history');
  await expect(page.getByRole('heading', { level: 1, name: 'История' })).toBeVisible();
  await expect(page.getByText('Този месец')).toBeVisible();
  await page.screenshot({ path: info.outputPath('history.png'), fullPage: true });

  // Първото платено паркиране от историята (бисквитките са общи със страницата).
  const res = await api(page).get('/api/sessions?limit=20');
  const { items } = (await res.json()) as { items: HistoryItem[] };
  const paid = items
    .flatMap((s) => s.payments ?? [])
    .find((p) => p.status === 'SUCCEEDED' || p.status === 'DECLARED');
  expect(paid, 'в демо данните има платено паркиране').toBeTruthy();

  await page.goto(`/receipt/${paid!.id}`);
  await expect(page.getByRole('heading', { name: 'Разписка' })).toBeVisible();
  await expect(page.getByText('Това е разписка, не фактура.')).toBeVisible();
  await expect(page.getByText(/^PBG-\d{4}-[A-Z0-9]{6}$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Печат/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('receipt.png'), fullPage: true });

  // Чужда разписка не се показва.
  const other = await api(page).get('/api/payments/no-such-payment/receipt');
  expect(other.status()).toBe(404);
  expect(errors).toEqual([]);
});

test('Админ: табло и зони', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Администратор (демо)');

  await page.goto('/admin');
  await expect(page.getByText('Паркирани сега').first()).toBeVisible();
  await expect(page.getByText('Приходи по дни').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('admin-dashboard.png'), fullPage: true });

  await page.goto('/admin/zones');
  // На телефон списъкът е с карти, на широк екран — таблица; в DOM са и двете, затова се гледа видимото.
  await expect(page.getByText('Синя зона').filter({ visible: true }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('admin-zones.png'), fullPage: true });

  await page.goto('/admin/zones/new');
  await expect(page.getByRole('heading', { name: 'Нова зона' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Шофьор няма достъп до админ и контрол', async ({ page }) => {
  await loginAs(page, 'Шофьор');
  await page.goto('/admin');
  await expect(page).not.toHaveURL(/\/admin/);
  await page.goto('/inspector');
  await expect(page).not.toHaveURL(/\/inspector/);
  expect((await api(page).get('/api/admin/stats')).status()).toBe(403);
});

test('Контрольор: платено, SMS и неплатено', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Контрольор');
  await page.goto('/inspector');
  const plate = page.getByLabel('Регистрационен номер');

  // Номер, написан на кирилица и с малки букви.
  await plate.fill('са 7777 вв');
  await page.getByRole('button', { name: 'Провери' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /^ПЛАТЕНО до \d\d:\d\d$/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('inspector-paid.png'), fullPage: true });

  await plate.fill('CO2468KX');
  await page.getByRole('button', { name: 'Провери' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /^Платено с SMS до \d\d:\d\d$/ })).toBeVisible();

  await plate.fill('PB1111AA');
  await page.getByRole('button', { name: 'Провери' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'НЯМА ПЛАЩАНЕ' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Настройки: голям текст, тъмна тема и английски', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Настройки' })).toBeVisible();

  await page.getByRole('switch', { name: /Голям текст/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');

  await page.getByText('Тъмна', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Тъмна' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({ path: info.outputPath('settings-dark-large.png'), fullPage: true });

  // Изборът се пази след презареждане.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByText('English', { exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(errors).toEqual([]);
});

test('Приложението може да се инсталира (manifest, иконки, service worker)', async ({ request }) => {
  const manifest = await (await api(request).get('/manifest.webmanifest')).json();
  expect(manifest.name).toBe('ParkIt');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('/');
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose?.includes('maskable'))).toBe(true);

  for (const path of ['/sw.js', '/offline.html', '/icons/icon-192.png', '/icons/icon-512.png', '/favicon.ico']) {
    expect((await api(request).get(path)).status(), path).toBe(200);
  }
});

test('Админ: граница на нова зона се чертае на картата (terra-draw)', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Администратор (демо)');
  await page.goto('/admin/zones/new');
  const map = page.locator('[data-map-ready="true"]').first();
  await map.waitFor({ timeout: 30_000 });
  await map.scrollIntoViewIfNeeded();

  await page.getByRole('button', { name: 'Начертай', exact: true }).click();
  const box = (await map.boundingBox())!;
  const at = (fx: number, fy: number) => [box.x + box.width * fx, box.y + box.height * fy] as const;
  // Четириъгълник в средата на картата; двойното кликване завършва фигурата.
  for (const [fx, fy] of [
    [0.35, 0.35],
    [0.65, 0.35],
    [0.65, 0.65],
  ] as const) {
    await page.mouse.click(...at(fx, fy));
    await page.waitForTimeout(150);
  }
  await page.mouse.dblclick(...at(0.35, 0.65));

  // Полигонът е минал през конвертора в GeoJSON и формата го е приела.
  await expect(page.getByRole('button', { name: 'Начертай наново' })).toBeVisible();
  await expect(page.getByText(/^(4|5) точки$/)).toBeVisible();
  await page.screenshot({ path: info.outputPath('admin-draw.png') });
  expect(errors).toEqual([]);
});
