import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { collectConsoleErrors, loginAs } from './helpers';
import { ZONE_COLORS } from '../src/lib/constants';
import { ACCENTS, themeColor, tokens, type Accent, type Mode } from '../src/lib/themes';

const ACCENT_LABELS: Record<Accent, string> = {
  blue: 'Синьо',
  green: 'Зелено',
  purple: 'Лилаво',
  orange: 'Оранжево',
  pink: 'Розово',
  contrast: 'Висок контраст',
};
const MODES: Mode[] = ['light', 'dark'];

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

const html = (page: Page) => page.locator('html');
const meta = (page: Page) => page.locator('meta[name="theme-color"]');

/** Първият основен бутон-връзка в <main> (на /settings без вход: „Вход“). */
const primaryButton = (page: Page) => page.locator('main a.bg-primary').first();

async function noTransitions(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
}

test('Настройки: всеки цвят и режим се избира, пази се след презареждане и сменя лентата на браузъра', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 2, name: 'Външен вид' })).toBeVisible();
  await expect(meta(page)).toHaveCount(1);

  await expect(page.getByRole('group', { name: 'Цвят на приложението' })).toBeVisible();

  // Достъпност: всяка плочка е радио с видим текст, цел ≥ 56 px, избраната има отметка.
  for (const a of ACCENTS) {
    const tile = page.locator(`[data-accent-option="${a}"]`);
    await expect(tile).toContainText(ACCENT_LABELS[a]);
    const box = (await tile.boundingBox())!;
    expect(box.height, `${a}: височина`).toBeGreaterThanOrEqual(56);
    expect(box.width, `${a}: ширина`).toBeGreaterThanOrEqual(56);
  }

  const seen = new Set<string>();
  for (const a of ACCENTS) {
    await page.locator(`[data-accent-option="${a}"]`).click();
    await expect(page.getByRole('radio', { name: ACCENT_LABELS[a] })).toBeChecked();
    await expect(html(page)).toHaveAttribute('data-accent', a);
    await expect(page.locator(`[data-accent-option="${a}"] svg`)).toHaveCount(1); // отметката
    await expect(page.locator('[data-accent-option] svg')).toHaveCount(1); // само при избраната
    await expect(meta(page)).toHaveAttribute('content', themeColor(a, 'light'));
    // toHaveCSS повтаря проверката: бутонът има CSS преход (150 ms) и цветът се сменя плавно.
    await expect(primaryButton(page)).toHaveCSS('background-color', rgb(tokens(a, 'light').primary));

    await page.reload();
    await expect(html(page)).toHaveAttribute('data-accent', a);
    await expect(page.getByRole('radio', { name: ACCENT_LABELS[a] })).toBeChecked();
    await expect(meta(page)).toHaveAttribute('content', themeColor(a, 'light'));
    // toHaveCSS повтаря проверката: бутонът има CSS преход (150 ms) и цветът се сменя плавно.
    await expect(primaryButton(page)).toHaveCSS('background-color', rgb(tokens(a, 'light').primary));
    seen.add(await meta(page).getAttribute('content') as string);
  }
  expect(seen.size, 'лентата на браузъра е различна за всеки цвят').toBe(ACCENTS.length);

  // Режими (съществуващият ключ pbg:theme): тъмна → светла → като устройството (при тъмно устройство).
  await page.locator('[data-accent-option="green"]').click();
  await page.getByText('Тъмна', { exact: true }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(html(page)).toHaveAttribute('data-accent', 'green');
  await expect(meta(page)).toHaveAttribute('content', themeColor('green', 'dark'));
  // toHaveCSS повтаря проверката: бутонът има CSS преход (150 ms) и цветът се сменя плавно.
  await expect(primaryButton(page)).toHaveCSS('background-color', rgb(tokens('green', 'dark').primary));
  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => localStorage.getItem('pbg:theme'))).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('pbg:accent'))).toBe('green');

  await page.getByText('Светла', { exact: true }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect(meta(page)).toHaveAttribute('content', themeColor('green', 'light'));

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByText('Като устройството', { exact: true }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => localStorage.getItem('pbg:theme'))).toBeNull();

  // Синьото е по подразбиране и не се пази.
  await page.locator('[data-accent-option="blue"]').click();
  expect(await page.evaluate(() => localStorage.getItem('pbg:accent'))).toBeNull();

  expect(errors).toEqual([]);
});

test('Настройки: цветовете и режимите се избират с клавиатурата', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Синьо' }).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  const checked = await page.locator('[data-accent-option] input:checked').getAttribute('value');
  expect(checked).not.toBe('blue');
  await expect(html(page)).toHaveAttribute('data-accent', checked!);
  // видим фокус: контур около плочката
  const outline = await page.locator(`[data-accent-option="${checked}"]`).evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
});

test('Без премигване: темата, акцентът и лентата са готови преди хидратацията', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pbg:theme', 'dark');
    localStorage.setItem('pbg:accent', 'purple');
  });
  // Скриптовете на Next не се зареждат → хидратация няма; остава само вграденият скрипт в <head>.
  await page.route('**/_next/static/**/*.js', (r) => r.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const early = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    accent: document.documentElement.dataset.accent,
    color: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
    bg: getComputedStyle(document.body).backgroundColor,
  }));
  expect(early).toEqual({
    theme: 'dark',
    accent: 'purple',
    color: themeColor('purple', 'dark'),
    primary: tokens('purple', 'dark').primary,
    bg: rgb(tokens('purple', 'dark').bg),
  });
});

test('Непознат запазен акцент → синьо, един таг theme-color', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pbg:accent', 'не-съществува'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(html(page)).toHaveAttribute('data-accent', 'blue');
  await expect(meta(page)).toHaveCount(1);
});

test('Промяна в друг раздел се прилага и тук (storage)', async ({ page, context }) => {
  await page.goto('/settings');
  const other = await context.newPage();
  await other.goto('/settings');
  await other.locator('[data-accent-option="orange"]').click();
  await expect(html(other)).toHaveAttribute('data-accent', 'orange');
  await expect(html(page)).toHaveAttribute('data-accent', 'orange');
  await expect(page.getByRole('radio', { name: 'Оранжево' })).toBeChecked();
  await expect(meta(page)).toHaveAttribute('content', themeColor('orange', 'light'));
  await other.close();
});

test('Английски: имената на цветовете са преведени', async ({ page }) => {
  await page.goto('/settings');
  await page.getByText('English', { exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Appearance' })).toBeVisible();
  for (const name of ['Blue', 'Green', 'Purple', 'Orange', 'Pink', 'High contrast']) {
    await expect(page.getByRole('radio', { name })).toBeAttached();
  }
});

/** Axe `color-contrast` за всички 12 комбинации върху една страница (темата се слага направо на <html>). */
async function expectContrastEverywhere(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('#main')).toBeVisible();
  await noTransitions(page);
  for (const accent of ACCENTS) {
    for (const mode of MODES) {
      await page.evaluate(
        ([a, m]) => {
          document.documentElement.dataset.accent = a;
          document.documentElement.dataset.theme = m;
        },
        [accent, mode],
      );
      const res = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      const bad = res.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1] ?? ''}`));
      expect(bad, `${path} ${accent}/${mode}`).toEqual([]);
    }
  }
}

// По един тест на страница (12 комбинации във всеки), за да се събере във времето на теста.
for (const path of ['/', '/settings', '/login', '/zones', '/legal']) {
  test(`Контраст (axe, AA): всички цветове и режими — ${path}`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await expectContrastEverywhere(page, path);
    expect(errors).toEqual([]);
  });
}

for (const path of ['/history', '/vehicles', '/settings']) {
  test(`Контраст (axe, AA): всички цветове и режими — след вход ${path}`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await loginAs(page, 'Шофьор');
    await expectContrastEverywhere(page, path);
    expect(errors).toEqual([]);
  });
}

test('Цветовете на зоните не се менят с темата', async ({ page }) => {
  await page.goto('/zones');
  await expect(page.locator('#main')).toBeVisible();
  const badges = page.locator('main span.inline-flex.rounded-full[style*="background-color"]');
  await expect(badges.first()).toBeVisible();
  const read = () =>
    badges.evaluateAll((els) =>
      els.map((el) => ({ text: (el.textContent ?? '').trim(), bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color })),
    );
  const allowed = new Set(Object.values(ZONE_COLORS).map((c) => rgb(c.bg)));
  let baseline: Awaited<ReturnType<typeof read>> | null = null;
  for (const accent of ACCENTS) {
    for (const mode of MODES) {
      await page.evaluate(
        ([a, m]) => {
          document.documentElement.dataset.accent = a;
          document.documentElement.dataset.theme = m;
        },
        [accent, mode],
      );
      const now = await read();
      baseline ??= now;
      expect(now, `${accent}/${mode}`).toEqual(baseline);
      for (const b of now) {
        expect(b.text, 'цветът на зоната винаги е с текст').not.toBe('');
        expect(allowed.has(b.bg), `${b.text}: ${b.bg}`).toBe(true);
      }
    }
  }
});

test('Карта: светла ↔ тъмна подложка на живо, без да се губи изборът на зона', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  const map = page.locator('.pbg-map[data-map-ready="true"]').first();
  await map.waitFor({ timeout: 30_000 });
  await expect(map).toHaveAttribute('data-basemap', 'light');

  // Бързо превключване (три пъти) и избор на зона веднага, докато новият стил още се зарежда.
  await page.evaluate(() => {
    const d = document.documentElement;
    for (let i = 0; i < 3; i++) d.dataset.theme = d.dataset.theme === 'dark' ? 'light' : 'dark';
  });
  const green = page.getByRole('navigation', { name: 'Зони на картата' }).getByRole('button', { name: 'Зелена 1', exact: true });
  await green.focus();
  await page.keyboard.press('Enter');

  await expect(map).toHaveAttribute('data-basemap', 'dark');
  await expect(green).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: /Паркирай тук · Зелена зона – Подзона 1/ })).toBeVisible();
  // Картата не е паднала към запасния списък и още реагира: избор на друга зона след смяната.
  const blue = page.getByRole('navigation', { name: 'Зони на картата' }).getByRole('button', { name: 'Синя 1', exact: true });
  await blue.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /Паркирай тук · Синя зона – Подзона 1/ })).toBeVisible();

  // И обратно към светла.
  await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
  await expect(map).toHaveAttribute('data-basemap', 'light');
  expect(errors).toEqual([]);
});
