import { expect, test, type Page } from '@playwright/test';
import { collectConsoleErrors, loginAs } from './helpers';

// Телефони: най-тесният Android, iPhone, голям iPhone, хоризонтално положение.
const PORTRAIT = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
const LANDSCAPE = { width: 844, height: 390 };

test.use({ hasTouch: true, isMobile: true });

/**
 * Чака страницата да се установи, после връща колко е излязла встрани.
 * Без `networkidle` (картата и опресняването на сесиите не спират мрежата): чака шрифтовете и докато размерът на
 * документа спре да се мени (данните от API-то са дорисувани).
 */
async function overflowOf(page: Page) {
  await expect(page.locator('#main')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  let previous = '';
  await expect
    .poll(
      async () => {
        const size = await page.evaluate(
          () => `${document.documentElement.scrollWidth}x${document.documentElement.scrollHeight}`,
        );
        const stable = size === previous;
        previous = size;
        return stable;
      },
      { intervals: [300] },
    )
    .toBe(true);
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** Прекратява всички активни паркирания на влезлия потребител (почистване и при паднал тест). */
async function cancelActiveSessions(page: Page) {
  const res = await page.request.get('/api/sessions/active');
  if (!res.ok()) return;
  const { sessions } = (await res.json()) as { sessions: { id: string }[] };
  for (const s of sessions) await page.request.post(`/api/sessions/${s.id}/cancel`);
}

async function firstZoneId(page: Page) {
  const res = await page.request.get('/api/zones?municipality=burgas');
  const { zones } = (await res.json()) as { zones: { id: string }[] };
  return zones[0].id;
}

for (const size of [...PORTRAIT, LANDSCAPE]) {
  test.describe(`${size.width}×${size.height}`, () => {
    test.use({ viewport: size });

    test('няма хоризонтално превъртане: гост', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      for (const path of ['/login', '/register', '/zones', '/legal', '/sources', '/nope']) {
        await page.goto(path);
        expect(await overflowOf(page), `${path} (гост)`).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });

    test('няма хоризонтално превъртане: шофьор', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await loginAs(page, 'Шофьор');
      const zoneId = await firstZoneId(page);
      for (const path of ['/', `/park/${zoneId}?src=MANUAL`, '/history', '/vehicles', '/settings', '/zones']) {
        await page.goto(path);
        expect(await overflowOf(page), path).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });

    test('няма хоризонтално превъртане: администратор и контрольор', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await loginAs(page, 'Администратор (демо)');
      const zoneId = await firstZoneId(page);
      for (const path of ['/admin', '/admin/zones', `/admin/zones/${zoneId}`, '/admin/zones/new']) {
        await page.goto(path);
        expect(await overflowOf(page), path).toBeLessThanOrEqual(0);
      }
      await loginAs(page, 'Контрольор');
      await page.goto('/inspector');
      expect(await overflowOf(page), '/inspector').toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('360×640', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('паркиране с точно 3 докосвания; „Плати“ се вижда без превъртане; таймерът е на главния екран', async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await loginAs(page, 'Шофьор');
    await cancelActiveSessions(page); // чисто начало, дори ако друг тест е паднал по средата
    try {
      await parkInThreeTaps(page);
    } finally {
      // И при паднала проверка не оставяме активно паркиране — иначе следващите тестове падат с ACTIVE_SESSION_EXISTS.
      await cancelActiveSessions(page);
    }
    expect(errors).toEqual([]);
  });

  test('карта: бутоните, авторството и панелът не се застъпват; картата не превърта страницата', async ({ page }) => {
    for (const large of [false, true]) {
      if (large) await page.addInitScript(() => localStorage.setItem('pbg:text', 'large'));
      await page.goto('/');
      await page.locator('[data-map-ready]').first().waitFor({ timeout: 30_000 });
      const boxes = await page.evaluate(() => {
        const r = (sel: string) => {
          const el = document.querySelector(sel);
          const b = el?.getBoundingClientRect();
          return b ? { l: b.left, t: b.top, r: b.right, b: b.bottom } : null;
        };
        const controls = [...document.querySelectorAll('[data-map-control]')].map((e) => {
          const b = e.getBoundingClientRect();
          return { l: b.left, t: b.top, r: b.right, b: b.bottom };
        });
        return {
          controls,
          attribution: r('.map-attribution'),
          aside: r('aside'),
          map: r('.pbg-map'),
          touchAction: getComputedStyle(document.querySelector('.pbg-map')!).touchAction,
        };
      });
      type Box = { l: number; t: number; r: number; b: number };
      const overlap = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      expect(boxes.touchAction).toBe('none');
      expect(boxes.controls.length).toBeGreaterThanOrEqual(2);
      boxes.controls.forEach((a, i) => {
        boxes.controls.slice(i + 1).forEach((b) => expect(overlap(a, b), 'бутоните на картата се застъпват').toBe(false));
        expect(overlap(a, boxes.attribution!), 'бутон върху авторството').toBe(false);
        expect(a.b, 'бутон под панела').toBeLessThanOrEqual(boxes.aside!.t + 0.5);
      });
      expect(boxes.attribution!.b, 'авторство под панела').toBeLessThanOrEqual(boxes.aside!.t + 0.5);
      expect(boxes.map!.b - boxes.map!.t, 'картата е поне 160 px').toBeGreaterThanOrEqual(160);

      // Картата е с разумен дял, а „Паркирай тук“ остава над сгъвката (и при голям текст).
      await page.getByRole('button', { name: 'Демо локация' }).tap();
      await expect(page.getByRole('link', { name: /Паркирай тук/ })).toBeInViewport({ ratio: 1 });
    }
  });

  for (const large of [false, true]) {
    test(`долната навигация: етикетите не се режат${large ? ' (голям текст)' : ''}`, async ({ page }) => {
      if (large) await page.addInitScript(() => localStorage.setItem('pbg:text', 'large'));
      for (const who of ['Шофьор', 'Администратор (демо)', 'Контрольор'] as const) {
        await loginAs(page, who);
        await expect(page.locator('#main')).toBeVisible();
        const labels = page.locator('nav.app-nav .app-nav-label');
        await expect(labels.first()).toBeVisible();
        const info = await labels.evaluateAll((els) =>
          els.map((el) => ({
            text: el.textContent,
            clipped: el.scrollWidth > el.clientWidth,
            lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
            size: parseFloat(getComputedStyle(el).fontSize),
            inside: el.getBoundingClientRect().right <= window.innerWidth && el.getBoundingClientRect().left >= 0,
          })),
        );
        expect(info.length).toBeGreaterThanOrEqual(4);
        for (const l of info) {
          expect(l.clipped, `${who}: „${l.text}“ е нарязан`).toBe(false);
          expect(l.lines, `${who}: „${l.text}“ е на един ред`).toBe(1);
          expect(l.size).toBeGreaterThanOrEqual(16);
          expect(l.inside).toBe(true);
        }
        // И самите връзки са ≥ 56 px високи и не излизат встрани от екрана.
        const links = await page.locator('nav.app-nav a').evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            return { h: r.height, ok: el.scrollWidth <= el.clientWidth };
          }),
        );
        for (const l of links) {
          expect(l.h).toBeGreaterThanOrEqual(56);
          expect(l.ok).toBe(true);
        }
      }
    });
  }

  test('бутони ≥ 56 px, полета ≥ 16 px, номерът е с главни букви и без автокорекция', async ({ page }) => {
    await loginAs(page, 'Шофьор');
    await page.goto('/vehicles');
    const plate = page.getByLabel('Регистрационен номер');
    await expect(plate).toHaveAttribute('autocapitalize', 'characters');
    await expect(plate).toHaveAttribute('autocomplete', 'off');
    await expect(plate).toHaveAttribute('autocorrect', 'off');
    await expect(plate).toHaveAttribute('spellcheck', 'false');
    await expect(plate).toHaveAttribute('enterkeyhint', /.+/);

    const measure = (p: Page) =>
      p.evaluate(() => {
        const visible = (el: Element) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('.sr-only, .maplibregl-map, .map-attribution');
        };
        const short = [...document.querySelectorAll<HTMLElement>('main button, header a, header button, nav.app-nav a, main a.rounded-2xl, main a[class*="min-h-"]')]
          .filter(visible)
          .filter((el) => el.getBoundingClientRect().height < 55.5)
          .map((el) => `${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}:${Math.round(el.getBoundingClientRect().height)}`);
        const smallFont = [...document.querySelectorAll<HTMLElement>('input:not([type=checkbox]):not([type=radio]), textarea, select')]
          .filter(visible)
          .map((el) => parseFloat(getComputedStyle(el).fontSize))
          .filter((s) => s < 16);
        return { short, smallFont };
      });

    const check = async (path: string) => {
      await page.goto(path);
      await expect(page.locator('#main')).toBeVisible();
      const m = await measure(page);
      expect(m.short, `${path}: бутони под 56 px`).toEqual([]);
      expect(m.smallFont, `${path}: полета под 16 px`).toEqual([]);
    };
    for (const path of ['/vehicles', '/zones', '/history', '/settings']) await check(path);
    await loginAs(page, 'Контрольор');
    await check('/inspector');
    await page.context().clearCookies();
    for (const path of ['/login', '/register']) await check(path);

    // Админ текстовото поле за границата и голям текст.
    await page.addInitScript(() => localStorage.setItem('pbg:text', 'large'));
    await loginAs(page, 'Администратор (демо)');
    await page.goto('/admin/zones/new');
    await expect(page.locator('#main')).toBeVisible();
    const m = await measure(page);
    expect(m.smallFont, 'админ с голям текст: полета под 16 px').toEqual([]);
  });
});

test.describe('таблет и десктоп', () => {
  for (const size of [{ width: 768, height: 1024 }, { width: 1920, height: 1080 }]) {
    test(`${size.width}×${size.height}: няма хоризонтално превъртане`, async ({ page }) => {
      await page.setViewportSize(size);
      await loginAs(page, 'Шофьор');
      for (const path of ['/', '/history', '/vehicles', '/settings', '/zones', '/legal']) {
        await page.goto(path);
        expect(await overflowOf(page), path).toBeLessThanOrEqual(0);
      }
    });
  }
});

/** Паркиране: „Паркирай тук“ → време → „Плати“ (точно 3 докосвания), таймер, разписка, огромен таймер на главния екран. */
async function parkInThreeTaps(page: Page) {
  {
    await page.getByRole('button', { name: 'Демо локация' }).tap(); // избор на местоположение, не се брои

    let taps = 0;
    const tap = async (locator: ReturnType<Page['getByRole']>) => {
      taps += 1;
      await locator.tap();
    };

    // „Паркирай тук“ се вижда над сгъвката на главния екран.
    const parkHere = page.getByRole('link', { name: /Паркирай тук · Синя зона/ });
    await expect(parkHere).toBeInViewport({ ratio: 1 });
    await tap(parkHere);
    await expect(page).toHaveURL(/\/park\//);

    await tap(page.getByText('1 ч', { exact: true }));
    // „Демо локация“ е в София: Синя зона – Подзона 4, 1,02 €/ч.
    const pay = page.getByRole('button', { name: 'Плати 1,02 €' });
    await expect(pay).toBeInViewport({ ratio: 1 });
    // Бутонът не е под долната навигация.
    const payBox = (await pay.boundingBox())!;
    const navBox = (await page.locator('nav.app-nav').boundingBox())!;
    expect(payBox.y + payBox.height).toBeLessThanOrEqual(navBox.y + 0.5);
    await tap(pay);

    await expect(page).toHaveURL(/\/session\/.+paid=1/);
    await expect(page.getByRole('timer')).toBeVisible();
    expect(taps).toBe(3);
    expect(await overflowOf(page), 'сесия').toBeLessThanOrEqual(0);

    // Разписката на плащането (печатна страница без навигация).
    const receipt = page.getByRole('link', { name: /Разписка/ }).first();
    await receipt.scrollIntoViewIfNeeded();
    await receipt.tap();
    await expect(page).toHaveURL(/\/receipt\//);
    expect(await overflowOf(page), 'разписка').toBeLessThanOrEqual(0);

    // Таймерът е огромен и се вижда без превъртане на главния екран.
    await page.goto('/');
    const timerLink = page.getByRole('link', { name: /Паркирал си: CB 1234 AB/ });
    await expect(timerLink).toBeInViewport({ ratio: 1 });
    const timerText = timerLink.locator('.timer');
    await expect(timerText).toBeInViewport({ ratio: 1 });
    const fontSize = await timerText.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(56);

    // Прекратяване (чисто за следващите тестове).
    await timerLink.tap();
    await page.getByRole('button', { name: 'Прекрати' }).tap();
    await page.getByRole('button', { name: 'Да, прекрати' }).tap();
    await expect(page.getByText('Прекратено', { exact: true }).first()).toBeVisible();
  }
}
