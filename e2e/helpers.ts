import { expect, type APIRequestContext, type Cookie, type Page } from '@playwright/test';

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
  const button = page.getByRole('button', { name: new RegExp(who.replace(/[()]/g, '\\$&')) });
  // Бутонът е нарисуван от сървъра; натискане преди хидратацията (бавна машина) не прави нищо.
  // Затова натискаме, докато страницата не напусне /login (повторното натискане след успешен вход не се стига).
  await expect(async () => {
    if (/\/login/.test(new URL(page.url()).pathname)) await button.click({ timeout: 2_000 });
    await expect(page).not.toHaveURL(/\/login/, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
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

/**
 * API заявки от тестовете без преизползване на keep-alive връзка. Playwright държи отворени сокети между тестовете,
 * а Node сървърът ги затваря след 5 s бездействие — ако заявката попадне точно тогава, излиза ECONNRESET.
 * С `Connection: close` всяка заявка е на нова връзка.
 */
export function api(target: Page | APIRequestContext) {
  const ctx: APIRequestContext = 'request' in target ? target.request : target;
  const close = <T extends { headers?: Record<string, string> }>(o?: T) => ({ ...o, headers: { ...o?.headers, connection: 'close' } });
  return {
    get: (url: string, o?: Parameters<APIRequestContext['get']>[1]) => ctx.get(url, close(o)),
    post: (url: string, o?: Parameters<APIRequestContext['post']>[1]) => ctx.post(url, close(o)),
  };
}
