import { expect, test, type Page } from '@playwright/test';
import { loginAs } from './helpers';

// Задължителната атрибуция на Esri/OSM трябва да е видима, цяла и незакрита на всяка карта.
async function checkAttribution(page: Page) {
  const attr = page.locator('.leaflet-control-attribution');
  await expect(attr).toBeVisible();
  await expect(attr).toContainText('Powered by Esri');
  await expect(attr.locator('a[href*="openstreetmap.org/copyright"]')).toBeVisible();

  // Картата може да е по-надолу на страницата (редакторът на зони) — първо я показваме на екрана.
  await attr.scrollIntoViewIfNeeded();
  const result = await attr.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // Точките са на 10 px навътре: ъглите на кутията са заоблени и там отдолу се вижда самата карта.
    const inset = 10;
    const points: [number, number][] = [
      [r.left + r.width / 2, r.top + r.height / 2],
      [r.left + inset, r.top + inset],
      [r.right - inset, r.top + inset],
      [r.left + inset, r.bottom - inset],
      [r.right - inset, r.bottom - inset],
    ];
    const covered = points.filter(([x, y]) => {
      const top = document.elementFromPoint(x, y);
      return !top || !(top === el || el.contains(top));
    });
    return {
      inside: r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh,
      clipped: el.scrollWidth > el.clientWidth + 1,
      coveredBy: covered.map(([x, y]) => {
        const t = document.elementFromPoint(x, y);
        return t ? `${t.tagName}.${t.className}` : 'none';
      }),
      box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, vw, vh },
    };
  });
  expect(result.inside, JSON.stringify(result.box)).toBe(true);
  expect(result.clipped).toBe(false);
  expect(result.coveredBy, JSON.stringify(result.box)).toEqual([]);
}

test('атрибуцията е видима и незакрита на главната карта', async ({ page }) => {
  await page.goto('/');
  await page.locator('.leaflet-container').first().waitFor();
  await checkAttribution(page);
});

test('атрибуцията е видима и незакрита в редактора на зони', async ({ page }) => {
  await loginAs(page, 'Администратор (демо)');
  await page.goto('/admin/zones/new');
  await page.locator('.leaflet-container').first().waitFor();
  await checkAttribution(page);
});
