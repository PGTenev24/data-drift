import { expect, test, type Page } from '@playwright/test';
import { collectConsoleErrors, loginAs } from './helpers';

// Устройство без WebGL2: getContext('webgl2') връща null (както на стари/блокирани GPU).
// Приложението не бива да зарежда ArcGIS SDK-то, нито да показва английския текст на Esri, а да работи без карта.
test.describe('без WebGL2', () => {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      // @ts-expect-error — подменяме само 'webgl2', останалото остава както е
      HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
        if (type === 'webgl2') return null;
        return original.call(this, type, ...(rest as []));
      };
    });
  });

  /** SDK-то не се тегли изобщо (нито нашите части с него, нито CDN-ът на Esri). */
  function watchSdk(page: Page) {
    const sdk: string[] = [];
    page.on('request', (r) => {
      if (/js\.arcgis\.com|basemapstyles-api|\/MapServer\/tile\//.test(r.url())) sdk.push(r.url());
    });
    return sdk;
  }

  test('зона → кола → време → плащане → таймер → удължи, без карта', async ({ page }, info) => {
    const errors = collectConsoleErrors(page);
    const sdk = watchSdk(page);
    await loginAs(page, 'Шофьор');

    // Съобщение вместо карта; без текста на Esri; списъкът със зони е отворен.
    await expect(page.getByText('Картата не може да се покаже на това устройство. Избери зона от списъка.')).toBeVisible();
    await expect(page.getByText(/Unable to display map|WebGL2 support is required/)).toHaveCount(0);
    await expect(page.locator('[data-map-ready]')).toHaveCount(0);
    await expect(page.getByLabel('Търсене на зона')).toBeVisible();
    await expect(page.getByRole('button', { name: /Зелена 1/ }).first()).toBeVisible();
    // Пълна атрибуция под статичната картинка.
    const fallback = page.locator('[data-map-fallback="true"]');
    await expect(fallback.getByRole('link', { name: 'Powered by Esri' })).toBeVisible();
    await expect(fallback.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible();

    // Избор от списъка работи без карта.
    await page.getByLabel('Търсене на зона').fill('Зелена 1');
    await page.getByRole('button', { name: /Зелена 1/ }).first().click();
    await expect(page.getByRole('link', { name: /Паркирай тук · Зелена зона – Подзона 1/ })).toBeVisible();

    // „Демо локация“ определя зоната по точка в полигон и я избира.
    await page.getByRole('button', { name: 'Демо локация' }).click();
    const parkLink = page.getByRole('link', { name: /Паркирай тук · Синя зона – Подзона 5/ });
    await expect(parkLink).toBeVisible();
    await page.screenshot({ path: info.outputPath('no-webgl-home.png'), fullPage: true });

    await parkLink.click();
    await expect(page).toHaveURL(/\/park\//);
    await page.getByText('1 ч', { exact: true }).click();
    await expect(page.getByText(/Ще платиш 1,00\s€ за 1\sч в Синя зона – Подзона 5, Бургас\./)).toBeVisible();
    await page.getByRole('button', { name: 'Плати 1,00 €' }).click();
    await expect(page).toHaveURL(/\/session\/.+paid=1/);
    await expect(page.getByText('Плащането мина!')).toBeVisible();
    const timer = page.getByRole('timer');
    await expect(timer).toHaveText(/^(1:00:00|59:\d\d)$/);

    await page.getByRole('button', { name: /^Удължи с .+ · \d,\d\d\s€$/ }).click();
    await expect(page.getByText(/^Удължено до \d\d:\d\d$/)).toBeVisible();
    await expect(timer).toHaveText(/^(1:[5]\d:\d\d|2:00:00)$/);

    // Прекратяване, за да е чисто за другите тестове.
    await page.getByRole('button', { name: 'Прекрати' }).click();
    await page.getByRole('button', { name: 'Да, прекрати' }).click();
    await expect(page.getByText('Прекратено')).toBeVisible();

    expect(sdk, 'ArcGIS SDK/плочки не бива да се теглят без WebGL2').toEqual([]);
    expect(errors).toEqual([]);
  });

  test('админ: границата на зона се въвежда като GeoJSON (с валидация)', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await loginAs(page, 'Администратор (демо)');
    await page.goto('/admin/zones/new');
    await expect(page.getByText(/Картата не може да се покаже на това устройство\. Въведи границата/)).toBeVisible();
    await expect(page.locator('[data-map-ready]')).toHaveCount(0);

    const field = page.getByLabel('Граница (GeoJSON Polygon)');
    const apply = page.getByRole('button', { name: 'Приложи границата' });

    await field.fill('{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.5],[27.48,42.49],[27.47,42.5],[27.47,42.49]]]}');
    await apply.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Границата се пресича сама.' })).toBeVisible();

    await field.fill('{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.49],[27.48,42.5]]]}');
    await apply.click();
    await expect(page.getByRole('alert').filter({ hasText: /не е затворен/ })).toBeVisible();

    await field.fill('{"type":"Polygon","coordinates":[[[27.47,42.49],[27.48,42.49],[27.48,42.5],[27.47,42.5],[27.47,42.49]]]}');
    await apply.click();
    await expect(page.getByText('Границата е приложена (4 точки).')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test('?nowebgl=1 включва запасния вариант и при работещ WebGL2', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/?nowebgl=1');
  await expect(page.getByText('Картата не може да се покаже на това устройство. Избери зона от списъка.')).toBeVisible();
  await expect(page.locator('[data-map-ready]')).toHaveCount(0);
  // Помни се за раздела, докато не дойде ?nowebgl=0.
  await page.goto('/');
  await expect(page.locator('[data-map-fallback="true"]')).toBeVisible();
  await page.goto('/?nowebgl=0');
  await expect(page.locator('[data-map-ready="true"]')).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});
