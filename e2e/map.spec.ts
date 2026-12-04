import { expect, test } from '@playwright/test';
import { collectConsoleErrors } from './helpers';

// Основната карта (MapLibre GL JS + OpenFreeMap): рисува се, управлява се само с приближи/отдалечи и „Моето място“,
// зона се избира с клик по картата; без WebGL2 — съобщение и списък, без картинка.

const MAP = '[data-map-ready="true"]';

test('картата се рисува (canvas) и е готова', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  const map = page.locator(MAP).first();
  await map.waitFor({ timeout: 30_000 });
  const canvas = map.locator('canvas.maplibregl-canvas');
  await expect(canvas).toHaveCount(1);
  const box = (await canvas.boundingBox())!;
  expect(box.width).toBeGreaterThan(200);
  expect(box.height).toBeGreaterThan(150);
  expect(errors).toEqual([]);
});

test('само приближи, отдалечи и „Моето място“ — без стрелки и други контроли', async ({ page }) => {
  await page.goto('/');
  const map = page.locator(MAP).first();
  await map.waitFor({ timeout: 30_000 });
  const wrapper = map.locator('xpath=..');

  const group = wrapper.getByRole('group', { name: 'Управление на картата' });
  const buttons = group.getByRole('button');
  await expect(buttons).toHaveText(['', '', '']);
  const names = await buttons.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(names).toEqual(['Приближи', 'Отдалечи', 'Моето място']);
  for (const b of await buttons.all()) {
    const box = (await b.boundingBox())!;
    expect(box.width, 'бутонът е поне 48 px').toBeGreaterThanOrEqual(48);
    expect(box.height).toBeGreaterThanOrEqual(48);
  }

  // Никакви стрелки (←↑↓→), компас, цял екран, мащаб; зоните като бутони за клавиатура (.map-zone-buttons) са единствените други бутони.
  const arrows = await wrapper.evaluate((root) => {
    const bad: string[] = [];
    for (const el of root.querySelectorAll('*')) {
      const txt = `${el.textContent ?? ''} ${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''}`;
      if (el.children.length === 0 && /[←↑↓→↖↗↘↙⬅⬆⬇➡]/.test(txt)) bad.push(el.outerHTML.slice(0, 80));
    }
    return bad;
  });
  expect(arrows).toEqual([]);
  await expect(wrapper.locator('.maplibregl-ctrl, .maplibregl-ctrl-compass, .maplibregl-ctrl-scale')).toHaveCount(0);
  await expect(wrapper.getByRole('button', { name: /Мести|Наляво|Надясно|Нагоре|Надолу/ })).toHaveCount(0);
  // (бутоните на зоните за клавиатура са скрити до фокус и не са управление на картата)
  const outside = await wrapper
    .locator('button')
    .evaluateAll((els) => els.filter((e) => !e.closest('[role="group"]') && !e.closest('.map-zone-buttons')).length);
  expect(outside).toBe(0);

  // Бутоните работят: приближаване променя кадъра (data-zone-points се обновява след движението).
  const before = await map.getAttribute('data-zone-points');
  await group.getByRole('button', { name: 'Приближи' }).click();
  await expect.poll(async () => map.getAttribute('data-zone-points'), { timeout: 10_000 }).not.toBe(before);
  await group.getByRole('button', { name: 'Отдалечи' }).click();
});

test('клик по зона върху картата я избира', async ({ page }) => {
  await page.goto('/');
  const map = page.locator(MAP).first();
  await map.waitFor({ timeout: 30_000 });
  const box = (await map.boundingBox())!;
  // Точките на надписите (винаги върху зоната) в кадъра, px спрямо картата; без ъглите с бутоните и авторството.
  // На тесен екран в началния кадър може да няма такава точка → отдалечаваме с една стъпка (етикетите са от z14).
  const inFrame = async () => {
    const points = JSON.parse((await map.getAttribute('data-zone-points')) || '{}') as Record<string, [number, number]>;
    return Object.entries(points).find(([, [x, y]]) => x > 24 && x < box.width - 90 && y > 24 && y < box.height - 70);
  };
  if (!(await inFrame())) {
    const before = await map.getAttribute('data-zone-points');
    await page.getByRole('button', { name: 'Отдалечи' }).click();
    await expect.poll(async () => map.getAttribute('data-zone-points'), { timeout: 10_000 }).not.toBe(before);
  }
  const pick = await inFrame();
  expect(pick, 'има зона в кадъра на картата').toBeTruthy();
  const [, [x, y]] = pick!;
  await page.mouse.click(box.x + x, box.y + y);
  // Избрана зона: адресът е ?zone=<id>, панелът показва „Паркирай тук“ и бутонът на зоната е натиснат.
  await expect(page).toHaveURL(/[?&]zone=/);
  await expect(page.getByRole('link', { name: /Паркирай тук/ })).toBeVisible();
  await expect(page.locator('nav[aria-label="Зони на картата"] button[aria-pressed="true"]')).toHaveCount(1);
});

test('?nowebgl=1: съобщение и списък със зони, без картинка на картата', async ({ page }) => {
  const tiles: string[] = [];
  page.on('request', (r) => {
    if (/openfreemap\.org/.test(r.url())) tiles.push(r.url());
  });
  await page.goto('/?nowebgl=1');
  await expect(page.getByText('Картата не може да се покаже на това устройство. Избери зона от списъка.')).toBeVisible();
  const fallback = page.locator('[data-map-fallback="true"]');
  await expect(fallback.getByLabel('Търсене на зона')).toBeVisible();
  await expect(page.locator('[data-map-ready]')).toHaveCount(0);
  await expect(fallback.locator('canvas, img, svg[role="group"]')).toHaveCount(0);
  // Избор от списъка работи.
  await fallback.getByRole('button', { name: /Зелена 1/ }).first().click();
  await expect(page.getByRole('link', { name: /Паркирай тук · Зелена зона – Подзона 1/ })).toBeVisible();
  expect(tiles, 'без WebGL2 не се тегли нищо от OpenFreeMap').toEqual([]);
});

test('админ: ивична зона (с дупки) се вижда в редактора само за гледане', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/login');
  await page.getByRole('button', { name: /Администратор \(демо\)/ }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto('/admin/zones');
  await page.getByRole('link', { name: /Синя зона – Подзона 1\b/ }).first().click();
  await page.locator('[data-map-ready="true"]').first().waitFor({ timeout: 30_000 });
  await expect(page.getByText(/Тази граница е от ивици около улиците/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('бавен сървър за шрифтове: зоните се рисуват и избират, без да чакат надписите', async ({ page }) => {
  // Шрифтовете на OpenFreeMap „висят“ (никога не отговарят) — както при претоварен сървър или слаб мобилен интернет.
  await page.route(/tiles\.openfreemap\.org\/fonts\//, () => {});
  await page.goto('/');
  await page.locator(`${MAP}`).first().waitFor({ timeout: 15_000 });
  const green = page.getByRole('navigation', { name: 'Зони на картата' }).getByRole('button', { name: 'Зелена 1', exact: true });
  await green.focus();
  await page.keyboard.press('Enter');
  await expect(green).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: /Паркирай тук · Зелена зона – Подзона 1/ })).toBeVisible();
});
