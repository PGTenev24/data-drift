import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { collectConsoleErrors, loginAs } from './helpers';

// Тъмна тема: нито един светъл фон или светло поле, текстът се чете (axe), първият кадър е тъмен,
// картата е с тъмна подложка и „Като системата“ следва устройството на живо.

/** Задава тъмна тема (и по желание цвят и голям текст) преди първото рисуване. */
async function useDark(page: Page, accent = 'blue', large = false) {
  await page.addInitScript(
    ([a, l]) => {
      try {
        localStorage.setItem('pbg:theme', 'dark');
        if (a !== 'blue') localStorage.setItem('pbg:accent', a);
        else localStorage.removeItem('pbg:accent');
        if (l) localStorage.setItem('pbg:text', 'large');
      } catch {}
    },
    [accent, large] as const,
  );
}

/**
 * Светли повърхности в тъмна тема: видими елементи с непрозрачен фон по-светъл от 60 % (освен плътните бутони
 * в цвета на приложението/успех/опасност — те са светли нарочно и се проверяват от axe), както и полета със светъл фон.
 * Изключения: QR кодът (трябва бял фон), значките на зоните (цветът им носи смисъл), картата, картинки и SVG.
 */
async function lightSurfaces(page: Page) {
  return page.evaluate(() => {
    const lum = (c: string) => {
      const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
      if (!m || (m[4] !== undefined && Number(m[4]) < 0.5)) return null;
      const ch = (v: number) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * ch(+m[1]) + 0.7152 * ch(+m[2]) + 0.0722 * ch(+m[3]);
    };
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('[data-testid="install-qr"], .maplibregl-map, svg, img, .accent-swatch')) continue;
      if (el.closest('[style*="background"]')) continue; // значки на зони (инлайн цвят на зоната)
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 300) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.1) continue;
      const L = lum(cs.backgroundColor);
      if (L === null) continue;
      const field = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      const solidButton = /\bbg-(primary|success|danger)\b/.test(el.className);
      if ((field && L > 0.3) || (!field && !solidButton && L > 0.6)) {
        bad.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} ${cs.backgroundColor}`);
      }
    }
    return [...new Set(bad)];
  });
}

async function expectDarkAndReadable(page: Page, label: string) {
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(await lightSurfaces(page), `${label}: светли повърхности в тъмна тема`).toEqual([]);
  const axe = await new AxeBuilder({ page }).withRules(['color-contrast']).exclude('.maplibregl-canvas-container').analyze();
  expect(
    axe.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' '))),
    `${label}: текст с недостатъчен контраст`,
  ).toEqual([]);
}

for (const accent of ['blue', 'orange'] as const) {
  test(`тъмна тема (${accent}): страниците за гост нямат светли фонове и текстът се чете`, async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await useDark(page, accent);
    for (const path of ['/zones', '/login', '/register', '/legal', '/sources', '/install', '/no-such-page']) {
      await page.goto(path);
      await expectDarkAndReadable(page, path);
    }
    expect(errors).toEqual([]);
  });
}

test('тъмна тема: шофьор — карта, паркиране, плащане, таймер, диалог, разписка, коли, история, настройки', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await useDark(page, 'green', true);
  await loginAs(page, 'Шофьор');
  for (const path of ['/history', '/vehicles', '/settings']) {
    await page.goto(path);
    await expectDarkAndReadable(page, path);
  }
  // Грешка в поле (празна/невалидна кола).
  await page.goto('/vehicles');
  await page.getByLabel('Регистрационен номер').fill('???');
  await page.getByRole('button', { name: 'Добави кола' }).click();
  await expectDarkAndReadable(page, '/vehicles (грешка)');

  // Карта → паркиране → плащане → таймер → диалог → разписка.
  await page.goto('/');
  const map = page.locator('.pbg-map[data-map-ready="true"]').first();
  await map.waitFor({ timeout: 15_000 });
  await expect(map).toHaveAttribute('data-basemap', 'dark');
  await page.getByRole('button', { name: 'Демо локация' }).click();
  await expectDarkAndReadable(page, '/ (зона)');
  try {
    await page.getByRole('link', { name: /Паркирай тук/ }).first().click();
    await expect(page).toHaveURL(/\/park\//);
    await page.getByText('1 ч', { exact: true }).click();
    await expectDarkAndReadable(page, '/park');
    await page.getByRole('button', { name: /^Плати/ }).click();
    await expect(page).toHaveURL(/\/session\//);
    await expect(page.getByRole('timer')).toBeVisible();
    await expectDarkAndReadable(page, '/session');
    await page.getByRole('button', { name: 'Прекрати' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectDarkAndReadable(page, 'диалог');
    await page.getByRole('button', { name: 'Да, прекрати' }).click();
    await expect(page.getByText('Прекратено', { exact: true }).first()).toBeVisible();
  } finally {
    // Без активно паркиране за следващите тестове, дори ако проверка по-горе падне.
    const res = await page.request.get('/api/sessions/active');
    if (res.ok()) for (const s of (await res.json()).sessions as { id: string }[]) await page.request.post(`/api/sessions/${s.id}/cancel`);
  }
  const { items } = (await (await page.request.get('/api/sessions?limit=20')).json()) as {
    items: { payments?: { id: string; status: string }[] }[];
  };
  const paid = items.flatMap((s) => s.payments ?? []).find((p) => p.status === 'SUCCEEDED' || p.status === 'DECLARED');
  await page.goto(`/receipt/${paid!.id}`);
  await expectDarkAndReadable(page, '/receipt');
  expect(errors).toEqual([]);
});

test('тъмна тема: контрольор (платено, SMS, неплатено)', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await useDark(page, 'purple');
  await loginAs(page, 'Контрольор');
  await page.goto('/inspector');
  for (const plate of ['CA7777BB', 'CO2468KX', 'PB1111AA']) {
    await page.getByLabel('Регистрационен номер').fill(plate);
    await page.getByRole('button', { name: 'Провери' }).click();
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await expectDarkAndReadable(page, `/inspector ${plate}`);
  }
  expect(errors).toEqual([]);
});

test('тъмна тема: админ (табло, зони, нова зона, редактор)', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await useDark(page, 'pink', true);
  await loginAs(page, 'Администратор (демо)');
  for (const path of ['/admin', '/admin/zones', '/admin/zones/new']) {
    await page.goto(path);
    await expectDarkAndReadable(page, path);
  }
  await page.goto('/admin/zones');
  await page.getByRole('link', { name: /Синя зона – Подзона 1\b/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/admin\/zones\/.+/);
  await expectDarkAndReadable(page, 'редактор на зона');
  expect(errors).toEqual([]);
});

test('тъмна тема: първият кадър е тъмен (без бял проблясък)', async ({ page }) => {
  await useDark(page);
  for (const path of ['/', '/settings', '/install']) {
    await page.goto(path, { waitUntil: 'commit' });
    await page.waitForLoadState('domcontentloaded');
    const first = await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      bg: getComputedStyle(document.documentElement).backgroundColor,
    }));
    expect(first.theme, path).toBe('dark');
    expect(first.bg, path).toBe('rgb(11, 18, 32)');
  }
});

test('„Като системата“ следва устройството на живо (без презареждане)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', /^#0b1220$/i);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'light');
  // Изричен избор „Тъмна“ не се влияе от устройството.
  await page.getByText('Тъмна', { exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
});
