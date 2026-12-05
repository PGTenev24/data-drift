import { expect, test } from '@playwright/test';
import { collectConsoleErrors, loginAs, api } from './helpers';

test('вход → демо локация → паркирай → плати → таймер → удължи → прекрати', async ({ page }, info) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Шофьор');

  await page.getByRole('button', { name: 'Демо локация' }).click();
  await page.getByRole('link', { name: /Паркирай тук · Синя зона/ }).click();
  await expect(page).toHaveURL(/\/park\//);

  // Помнената кола е избрана; избираме 1 час.
  await page.getByText('1 ч', { exact: true }).click();
  await expect(page.getByText(/Ще платиш 1,02\s€ за 1\sч в Синя зона – Подзона 4, София\./)).toBeVisible();
  await expect(page.getByText('ДЕМО плащане — не се теглят пари')).toBeVisible();
  await page.screenshot({ path: info.outputPath('1-park.png'), fullPage: true });

  await page.getByRole('button', { name: 'Плати 1,02 €' }).click();
  await expect(page).toHaveURL(/\/session\/.+paid=1/);
  await expect(page.getByText('Плащането мина!')).toBeVisible();
  const timer = page.getByRole('timer');
  await expect(timer).toHaveText(/^(1:00:00|59:\d\d)$/);
  await page.screenshot({ path: info.outputPath('2-session.png'), fullPage: true });

  const before = await page.getByText(/^Платено до \d\d:\d\d$/).textContent();
  // Стъпката в София е 30 мин (0,51 €) → таймерът минава към 1 ч 30 мин.
  await page.getByRole('button', { name: /^Удължи с .+ · \d,\d\d\s€$/ }).click();
  await expect(page.getByText(/^Удължено до \d\d:\d\d$/)).toBeVisible();
  await expect(timer).toHaveText(/^(1:2\d:\d\d|1:30:00)$/);
  const after = await page.getByText(/^Платено до \d\d:\d\d$/).textContent();
  expect(after).not.toBe(before);

  // Началният екран показва огромния таймер.
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Паркирал си: CB 1234 AB/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('3-home-timer.png') });

  // Прекратяване (за да е чисто за следващия тест).
  await page.getByRole('link', { name: /Паркирал си: CB 1234 AB/ }).click();
  await page.getByRole('button', { name: 'Прекрати' }).click();
  await page.getByRole('button', { name: 'Да, прекрати' }).click();
  await expect(page.getByText('Прекратено')).toBeVisible();

  expect(errors).toEqual([]);
});

test('SMS зона (Варна, Зелена, демо): линкът е попълнен, не се отваря сам и плащането може да се отмени', async ({ page, request }) => {
  const errors = collectConsoleErrors(page);
  await loginAs(page, 'Шофьор');
  const { zones } = await (await api(request).get('/api/zones?municipality=varna')).json();
  const green = zones.find((z: { color: string }) => z.color === 'green');

  await page.goto(`/park/${green.id}?src=MANUAL`);
  await page.getByText('A 1234 KH').click();
  await expect(page.getByText(/Ще изпратиш SMS на \d+/)).toBeVisible();
  await page.getByRole('button', { name: 'Изпрати SMS' }).click();
  await expect(page).toHaveURL(/sms=1/);
  await expect(page.getByRole('link', { name: /Отвори SMS приложението/ })).toHaveAttribute(
    'href',
    /^sms:\d+\?&body=A1234KH$/,
  );
  await expect(page.getByText('Платено с SMS (непроверено)')).toBeVisible();

  await page.getByRole('button', { name: 'Отмени паркирането' }).click();
  await expect(page.getByText('Прекратено')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Моите коли: кирилски номер се записва на латиница', async ({ page }) => {
  await loginAs(page, 'Шофьор');
  await page.goto('/vehicles');
  await page.getByLabel('Регистрационен номер').fill('ра 7777 вв');
  await expect(page.getByText('PA 7777 BB')).toBeVisible();
  await page.getByRole('button', { name: 'Добави кола' }).click();
  await expect(page.getByText('Запазено.')).toBeVisible();
  await page.getByRole('button', { name: 'Изтрий PA 7777 BB' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Изтрий' }).click();
  await expect(page.getByText('PA 7777 BB')).toHaveCount(0);
});
