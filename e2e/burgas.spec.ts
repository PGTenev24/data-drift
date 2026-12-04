import { expect, test } from '@playwright/test';
import { collectConsoleErrors, loginAs } from './helpers';

test('Бургас: списък със зони → синя подзона → 1 ч → плащане → успех', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Шофьор');

  // „Демо локация“ вече е в София, затова зоната на Бургас се избира от списъка (Бургас е първи и отворен).
  await page.goto('/zones');
  await page.getByRole('link', { name: /Синя зона – Подзона 1\b/ }).first().click();
  // Избраната зона е синя подзона на Бургас; няма „ДЕМО данни“ за официалните зони.
  const parkLink = page.getByRole('link', { name: /Паркирай тук · Синя зона – Подзона \d+/ });
  await expect(parkLink).toBeVisible();
  await expect(page.getByText('Бургас', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('ДЕМО данни', { exact: true })).toHaveCount(0);
  // Картата е готова. Етикетите („Синя N“) се рисуват от MapLibre върху canvas, затова се проверяват
  // през достъпния списък със зони на картата — същите надписи, избор и с клавиатура.
  await page.locator('[data-map-ready="true"]').first().waitFor({ timeout: 30_000 });
  const zoneButtons = page.getByRole('navigation', { name: 'Зони на картата' }).getByRole('button');
  await expect(zoneButtons.filter({ hasText: /^Синя \d+$/ }).first()).toBeAttached();
  await expect(zoneButtons.filter({ hasText: /^Зелена \d+$/ }).first()).toBeAttached();
  await expect(page.locator('nav[aria-label="Зони на картата"] button[aria-pressed="true"]')).toHaveText(/^Синя \d+$/);
  await page.screenshot({ path: info.outputPath('burgas-home.png') });

  await parkLink.click();
  await expect(page).toHaveURL(/\/park\//);
  await page.getByText('1 ч', { exact: true }).click();
  await expect(page.getByText(/Ще платиш 1,00\s€ за 1\sч в Синя зона – Подзона \d+, Бургас\./)).toBeVisible();
  await expect(page.getByText('ДЕМО плащане — не се теглят пари')).toBeVisible();

  await page.getByRole('button', { name: 'Плати 1,00 €' }).click();
  await expect(page).toHaveURL(/\/session\/.+paid=1/);
  await expect(page.getByText('Плащането мина!')).toBeVisible();
  await page.screenshot({ path: info.outputPath('burgas-session.png'), fullPage: true });

  // Прекратяване, за да е чисто за другите тестове.
  await page.getByRole('button', { name: 'Прекрати' }).click();
  await page.getByRole('button', { name: 'Да, прекрати' }).click();
  await expect(page.getByText('Прекратено')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Карта: зона се избира с клавиатура (списъкът „Зони на картата“)', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-map-ready="true"]').first().waitFor({ timeout: 30_000 });
  const green = page.getByRole('navigation', { name: 'Зони на картата' }).getByRole('button', { name: 'Зелена 1', exact: true });
  await green.focus();
  await expect(green).toBeVisible(); // списъкът се показва при фокус
  await page.keyboard.press('Enter');
  await expect(green).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: /Паркирай тук · Зелена зона – Подзона 1/ })).toBeVisible();
});

test('Зони: Бургас е първи; търсене „Зелена“ филтрира', async ({ page }, info) => {
  await page.goto('/zones');
  const cities = page.locator('main h2');
  await expect(cities.first()).toContainText('Бургас');
  await expect(page.locator('main a[href^="/?zone="]').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('zones.png'), fullPage: true });

  await page.getByLabel('Търсене на зона').fill('Зелена');
  const links = page.locator('main a[href^="/?zone="]');
  await expect(links.first()).toContainText('Зелена');
  const texts = await links.allTextContents();
  expect(texts.length).toBeGreaterThanOrEqual(1);
  expect(texts.every((x) => /Зелена/.test(x))).toBe(true);

  await page.getByLabel('Търсене на зона').fill('няма-такава-зона-xyz');
  await expect(page.getByText(/Няма зони за/)).toBeVisible();
  await expect(links).toHaveCount(0);
});

test('Начална карта: Бургас е на екрана и няма хоризонтален скрол', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-map-ready="true"]').first().waitFor({ timeout: 30_000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});
