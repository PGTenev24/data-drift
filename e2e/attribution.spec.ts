import { expect, test, type Locator, type Page } from '@playwright/test';
import { loginAs } from './helpers';

// Задължителното авторство (OpenFreeMap): „OpenFreeMap © OpenMapTiles Data from © OpenStreetMap contributors“ с връзки —
// видимо, цяло (без „…“), в екрана и незакрито от бутони/долна лента на всяка карта (390 и 1920 px).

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
  const box = page.locator('[data-map-attribution="true"]').first();
  await expect(box).toContainText('OpenFreeMap');
  await expect(box).toContainText('OpenMapTiles');
  await expect(box).toContainText('OpenStreetMap');
  const ofm = box.getByRole('link', { name: 'OpenFreeMap', exact: true });
  const omt = box.getByRole('link', { name: '© OpenMapTiles', exact: true });
  const osm = box.getByRole('link', { name: '© OpenStreetMap contributors', exact: true });
  await expect(ofm).toHaveAttribute('href', /^https:\/\/openfreemap\.org\/?$/);
  await expect(omt).toHaveAttribute('href', /^https:\/\/www\.openmaptiles\.org\/?$/);
  await expect(osm).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
  await expectFullyVisible(box, 'Авторството на картата', scroll);
  for (const [link, name] of [[ofm, 'OpenFreeMap'], [omt, '© OpenMapTiles'], [osm, '© OpenStreetMap contributors']] as const) {
    await expectFullyVisible(link, name, scroll);
  }
}

test('авторството е видимо и незакрито на главната карта', async ({ page }) => {
  await page.goto('/');
  await checkAttribution(page, false);
  // Не се застъпва с бутоните на картата.
  const [attr, controls] = await Promise.all([
    page.locator('[data-map-attribution="true"]').first().boundingBox(),
    page.getByRole('group', { name: 'Управление на картата' }).boundingBox(),
  ]);
  expect(controls!.y + controls!.height, 'бутоните застъпват авторството').toBeLessThanOrEqual(attr!.y + 1);
});

test('авторството е видимо и незакрито в редактора на зони', async ({ page }) => {
  await loginAs(page, 'Администратор (демо)');
  await page.goto('/admin/zones/new');
  await checkAttribution(page, true);
});
