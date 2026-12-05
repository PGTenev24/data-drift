import { expect, test, type Page } from '@playwright/test';
import { api, loginAs } from './helpers';

// Надписите се побират: никоя дума не е по-широка от мястото си (иначе се чупи посред думата или излиза от бутона),
// и бутоните/етикетите не преливат. На телефон, с нормален и с „Голям текст“.

test.use({ hasTouch: true, isMobile: true });

async function wordsThatDoNotFit(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const bad: string[] = [];
    const main = document.querySelector('main') ?? document.body;
    for (const el of main.querySelectorAll<HTMLElement>('label, button, a, h1, h2, h3, legend, p, span, dt, dd, li')) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || el.closest('.sr-only, .maplibregl-map')) continue;
      // Адреси и кодове могат да се пренасят където и да е.
      if (cs.wordBreak === 'break-all' || cs.overflowWrap === 'anywhere' || cs.fontFamily.includes('mono')) continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join(' ').trim();
      if (own) {
        // Ширината, в която текстът може да се пренася: на самия елемент, а за вградените — на най-близкия блок.
        let box: HTMLElement = el;
        while (getComputedStyle(box).display === 'inline' && box.parentElement) box = box.parentElement;
        const bcs = getComputedStyle(box);
        const avail = box.clientWidth - parseFloat(bcs.paddingLeft) - parseFloat(bcs.paddingRight);
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        for (const word of own.split(/\s+/)) {
          const w = ctx.measureText(word).width + word.length * (parseFloat(cs.letterSpacing) || 0);
          if (avail > 0 && w > avail + 2) bad.push(`„${word}“ ${Math.round(w)}>${Math.round(avail)} в ${el.tagName.toLowerCase()}`);
        }
      }
      if (/^(LABEL|BUTTON|A)$/.test(el.tagName) && cs.display !== 'inline' && el.scrollWidth > el.clientWidth + 1) {
        bad.push(`прелива: ${el.tagName.toLowerCase()} „${(el.textContent ?? '').trim().slice(0, 30)}“`);
      }
    }
    return [...new Set(bad)];
  });
}

for (const width of [360, 430]) {
  for (const large of [false, true]) {
    test(`${width} px${large ? ', голям текст' : ''}: надписите се побират без чупене посред думата`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      if (large) await page.addInitScript(() => localStorage.setItem('pbg:text', 'large'));
      for (const path of ['/settings', '/zones', '/login', '/register', '/install']) {
        await page.goto(path);
        await expect(page.locator('main')).toBeVisible();
        expect(await wordsThatDoNotFit(page), `${path} (гост)`).toEqual([]);
      }
      await loginAs(page, 'Шофьор');
      const { zones } = (await (await api(page).get('/api/zones?municipality=burgas')).json()) as { zones: { id: string }[] };
      for (const path of ['/', '/history', '/vehicles', '/settings', `/park/${zones[0].id}?src=MANUAL`]) {
        await page.goto(path);
        await expect(page.locator('main')).toBeVisible();
        expect(await wordsThatDoNotFit(page), path).toEqual([]);
      }
    });
  }
}
