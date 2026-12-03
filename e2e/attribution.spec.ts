import { expect, test, type Locator, type Page } from '@playwright/test';
import { loginAs } from './helpers';

// Задължителната атрибуция (ArcGIS Maps SDK): „Powered by Esri“ + източниците на слоя, плюс връзката
// „© OpenStreetMap contributors“ — видими, цели (без „…“), в екрана и незакрити на всяка карта.

/** Проверява, че елементът е на екрана, не е орязан и нищо не го закрива. */
async function expectFullyVisible(el: Locator, label: string, scroll: boolean) {
  await expect(el, label).toBeVisible();
  // Главната карта: БЕЗ превъртане — атрибуцията е в първоначалния екран. Редакторът на зони е по-надолу → показва се на екрана.
  if (scroll) await el.scrollIntoViewIfNeeded();
  else expect(await el.evaluate(() => window.scrollY), 'страницата не бива да е превъртана').toBe(0);
  const result = await el.evaluate((node) => {
    const r = node.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // Точките са навътре от ръба: ъглите на кутиите са заоблени и там отдолу се вижда самата карта.
    const ix = Math.min(10, r.width / 4);
    const iy = Math.min(6, r.height / 4);
    const points: [number, number][] = [
      [r.left + r.width / 2, r.top + r.height / 2],
      [r.left + ix, r.top + iy],
      [r.right - ix, r.top + iy],
      [r.left + ix, r.bottom - iy],
      [r.right - ix, r.bottom - iy],
    ];
    const covered = points
      .map(([x, y]) => document.elementFromPoint(x, y))
      .filter((top) => !top || !(top === node || node.contains(top)))
      .map((top) => (top ? `${top.tagName}.${String(top.className).slice(0, 60)}` : 'none'));
    const all = [node, ...node.querySelectorAll('*')] as HTMLElement[];
    const clipped = all.some(
      (n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1 || getComputedStyle(n).textOverflow === 'ellipsis',
    );
    // Контейнерите отгоре не бива да режат кутията (overflow: hidden).
    let cutByAncestor = false;
    for (let p = node.parentElement; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(hidden|clip)/.test(cs.overflowY + cs.overflowX)) {
        const pr = p.getBoundingClientRect();
        if (r.bottom > pr.bottom + 0.5 || r.right > pr.right + 0.5 || r.top < pr.top - 0.5 || r.left < pr.left - 0.5) cutByAncestor = true;
      }
    }
    return {
      inside: r.left >= 0 && r.top >= 0 && Math.round(r.right) <= vw && Math.round(r.bottom) <= vh,
      clipped,
      cutByAncestor,
      covered,
      box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, vw, vh },
    };
  });
  expect(result.inside, `${label} е извън екрана: ${JSON.stringify(result.box)}`).toBe(true);
  expect(result.clipped, `${label} е орязан`).toBe(false);
  expect(result.cutByAncestor, `${label} е отрязан от контейнера си`).toBe(false);
  expect(result.covered, `${label} е закрит: ${JSON.stringify(result.box)}`).toEqual([]);
}

async function checkAttribution(page: Page, scroll: boolean) {
  await page.locator('[data-map-ready="true"]').first().waitFor({ timeout: 30_000 });
  const esri = page.locator('.esri-attribution').first();
  await expect(esri).toContainText('Powered by');
  await expect(esri.locator('a[href*="esri.com"]')).toBeVisible();
  await expect(esri.locator('.esri-attribution__sources')).toContainText('Esri');
  await expectFullyVisible(esri, 'Атрибуцията на Esri', scroll);

  const osm = page.locator('.map-osm-credit a[href="https://www.openstreetmap.org/copyright"]').first();
  await expect(osm).toHaveText('© OpenStreetMap contributors', scroll);
  await expectFullyVisible(osm, '© OpenStreetMap contributors', scroll);
}

test('атрибуцията е видима и незакрита на главната карта', async ({ page }) => {
  await page.goto('/');
  await checkAttribution(page, false);
  // Кредитът на OSM и атрибуцията на Esri не се застъпват.
  const [osm, esri] = await Promise.all([
    page.locator('.map-osm-credit').first().boundingBox(),
    page.locator('.esri-attribution').first().boundingBox(),
  ]);
  expect(osm!.y + osm!.height, 'OSM кредитът застъпва атрибуцията на Esri').toBeLessThanOrEqual(esri!.y + 1);
});

test('атрибуцията е видима и незакрита в редактора на зони', async ({ page }) => {
  await loginAs(page, 'Администратор (демо)');
  await page.goto('/admin/zones/new');
  await checkAttribution(page, true);
});
