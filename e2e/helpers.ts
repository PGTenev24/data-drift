import { expect, type Cookie, type Page } from '@playwright/test';

type Role = 'Шофьор' | 'Администратор (демо)' | 'Контрольор';

// Бисквитката на сесията за всяка роля (само в паметта на този процес — при всяко пускане базата се зарежда наново).
// Сървърът ограничава входа до 30 опита на имейл за 10 минути (src/server/auth.ts). При `--repeat-each=3`
// шофьорът би влязъл ~80 пъти и тестовете щяха да падат с RATE_LIMITED. Затова всяка роля влиза през интерфейса
// само първия път, а после се ползва същата сесия — ограничението в продукция остава непокътнато.
const sessions = new Map<Role, Cookie[]>();
const isSessionCookie = (c: Cookie) => /session-token/.test(c.name);

/** Вход с демо акаунт (бутонът с едно докосване на страницата за вход). */
export async function loginAs(page: Page, who: Role) {
  const cached = sessions.get(who);
  if (cached) {
    const context = page.context();
    const others = (await context.cookies()).filter((c) => !isSessionCookie(c));
    await context.clearCookies();
    await context.addCookies([...others, ...cached]);
    // Същото място, където води и входът през интерфейса (без ?next= → началната страница).
    await page.goto('/');
    await expect(page).not.toHaveURL(/\/login/);
    return;
  }
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(who.replace(/[()]/g, '\\$&')) }).click();
  await expect(page).not.toHaveURL(/\/login/);
  const session = (await page.context().cookies()).filter(isSessionCookie);
  if (session.length) sessions.set(who, session);
}

/** Събира грешките в конзолата на страницата (без 404 за ресурси). */
export function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}
