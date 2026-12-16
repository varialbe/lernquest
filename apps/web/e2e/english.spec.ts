import { expect, test } from '@playwright/test';
import { apiPath, gotoApp, loginViaApi } from './helpers.ts';

test('settings can switch the real app to English and back', async ({ page }) => {
  const token = await loginViaApi(page, 'Testuser');
  const headers = { authorization: `Bearer ${token}` };
  const meResponse = await page.request.get(apiPath('/api/me'), { headers });
  expect(meResponse.ok()).toBeTruthy();
  const originalLocale = ((await meResponse.json()).settings.locale ?? 'auto') as 'auto' | 'de' | 'en';

  try {
    await gotoApp(page, '/einstellungen');
    const language = page.getByLabel('Sprache');
    await expect(language).toBeVisible();
    await language.selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

    await gotoApp(page, '/klausur');
    await expect(page.getByRole('heading', { name: 'Exam setup' })).toBeVisible();
    await gotoApp(page, '/karten?m=DS');
    await expect(page.getByRole('heading', { name: 'Your flashcard deck' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  } finally {
    await page.request.patch(apiPath('/api/me/settings'), {
      headers,
      data: { locale: originalLocale === 'auto' ? null : originalLocale },
    });
    await page.evaluate(() => localStorage.removeItem('lq.locale'));
  }
});
