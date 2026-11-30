import { expect, type Page } from '@playwright/test';

/** Вход с демо акаунт (бутонът с едно докосване на страницата за вход). */
export async function loginAs(page: Page, who: 'Шофьор' | 'Община София (админ)' | 'Контрольор') {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(who.replace(/[()]/g, '\\$&')) }).click();
  await expect(page).not.toHaveURL(/\/login/);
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
