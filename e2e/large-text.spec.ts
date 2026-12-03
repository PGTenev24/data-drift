import { expect, test, type Page } from '@playwright/test';
import { loginAs } from './helpers';

/** С7/Д8: при „Голям текст“ нищо в навигацията и шапката не се реже и страницата не се разширява встрани. */
async function expectNoOverflow(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('#main')).toBeVisible();
  const m = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad: string[] = [];
    const items = document.querySelectorAll<HTMLElement>('header a, header button, nav[aria-label] a');
    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue; // скрит на този размер
      const label = (el.textContent ?? '').trim().slice(0, 20);
      if (el.scrollWidth > el.clientWidth + 1) bad.push(`${label}: scrollWidth ${el.scrollWidth} > ${el.clientWidth}`);
      if (r.left < -0.5 || r.right > vw + 0.5) bad.push(`${label}: извън екрана ${r.left}..${r.right}`);
      for (const child of el.querySelectorAll<HTMLElement>('*')) {
        const c = child.getBoundingClientRect();
        if (c.width > 1 && (child.scrollWidth > child.clientWidth + 1 || c.left < -0.5 || c.right > vw + 0.5)) {
          bad.push(`${label} › ${(child.textContent ?? '').trim().slice(0, 20)}: реже се`);
        }
      }
    }
    const logo = document.querySelector<HTMLElement>('header a[href="/"]')!.getBoundingClientRect();
    return { overflow: document.documentElement.scrollWidth - vw, bad, logoH: logo.height };
  });
  expect(m.overflow, `${path}: хоризонтално разширяване`).toBeLessThanOrEqual(0);
  expect(m.bad, `${path}: нарязана навигация`).toEqual([]);
  expect(m.logoH, `${path}: логото е ≥ 44 px`).toBeGreaterThanOrEqual(44);
}

test('Голям текст: навигацията и шапката не се режат', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pbg:text', 'large'));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');

  for (const path of ['/', '/zones', '/login', '/legal', '/sources']) await expectNoOverflow(page, path);

  await loginAs(page, 'Шофьор');
  for (const path of ['/history', '/vehicles', '/settings']) await expectNoOverflow(page, path);

  await page.context().clearCookies();
  await loginAs(page, 'Администратор (демо)');
  for (const path of ['/admin', '/admin/zones']) await expectNoOverflow(page, path);

  await page.context().clearCookies();
  await loginAs(page, 'Контрольор');
  await expectNoOverflow(page, '/inspector');
});
