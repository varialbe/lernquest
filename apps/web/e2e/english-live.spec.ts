import { expect, test } from '@playwright/test';
import { apiPath, assertNoHorizontalOverflow, gotoApp, loginViaApi, screenshotPath, settlePage } from './helpers.ts';

test('English settings, home, quiz, knowledge, cards and exam setup', async ({ page }) => {
  const token = await loginViaApi(page, 'Testuser');
  const headers = { authorization: `Bearer ${token}` };
  const meResponse = await page.request.get(apiPath('/api/me'), { headers });
  expect(meResponse.ok()).toBeTruthy();
  const originalLocale = ((await meResponse.json()).settings.locale ?? 'auto') as 'auto' | 'de' | 'en';

  try {
    await gotoApp(page, '/einstellungen');
    await page.getByLabel('Sprache').selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

    const screens: [string, string, RegExp][] = [
      ['home', '/', /Good morning|Good afternoon|Good evening/],
      ['knowledge', '/wissen?m=DS', /Knowledge/],
      ['cards', '/karten?m=DS', /Your flashcard deck/],
      ['exam-setup', '/klausur?m=DS', /Exam setup/],
    ];
    for (const [name, path, heading] of screens) {
      await gotoApp(page, path);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      if (name === 'knowledge') await expect(page.getByRole('banner').getByText(heading)).toBeVisible();
      else await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
      await settlePage(page);
      expect(await assertNoHorizontalOverflow(page), name).toBeLessThanOrEqual(1);
      await page.screenshot({ path: screenshotPath(`english/${name}.png`), fullPage: true });
    }

    const pathResponse = await page.request.get(apiPath('/api/path'), { headers });
    const path = await pathResponse.json();
    const levelId = path.modules.flatMap((module: any) => module.units.flatMap((unit: any) => unit.levels))[0]?.id;
    expect(levelId).toBeTruthy();
    await gotoApp(page, `/level/${levelId}`);
    await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await assertNoHorizontalOverflow(page)).toBeLessThanOrEqual(1);
  } finally {
    await page.request.patch(apiPath('/api/me/settings'), {
      headers,
      data: { locale: originalLocale === 'auto' ? null : originalLocale },
    });
    await page.evaluate(() => localStorage.removeItem('lq.locale'));
  }
});
