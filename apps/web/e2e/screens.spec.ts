import { expect, test } from '@playwright/test';
import { apiPath, APP_BASE_PATH, assertNoHorizontalOverflow, gotoApp, loginViaApi, screenshotPath, settlePage } from './helpers.ts';

const prefix = APP_BASE_PATH ? 'lernen' : 'root';
const layouts = [
  { name: '390x844-dark-de', width: 390, height: 844, scheme: 'dark' as const, locale: 'de' as const },
  { name: '1280x720-dark-de', width: 1280, height: 720, scheme: 'dark' as const, locale: 'de' as const },
  { name: '1440x900-dark-de', width: 1440, height: 900, scheme: 'dark' as const, locale: 'de' as const },
  { name: '1280x720-light-en', width: 1280, height: 720, scheme: 'light' as const, locale: 'en' as const },
];

test('review screenshots cover mobile, beamer, desktop, light and English layouts', async ({ page, browser, baseURL }) => {
  const token = await loginViaApi(page, 'Testuser');
  const headers = { authorization: `Bearer ${token}` };
  const meResponse = await page.request.get(apiPath('/api/me'), { headers });
  expect(meResponse.ok()).toBeTruthy();
  const originalLocale = ((await meResponse.json()).settings.locale ?? 'auto') as 'auto' | 'de' | 'en';
  const path = await (await page.request.get(apiPath('/api/path'), { headers })).json();
  const levelId = path.modules.flatMap((module: any) => module.units.flatMap((unit: any) => unit.levels))[0]?.id;
  expect(levelId).toBeTruthy();

  try {
    await gotoApp(page, '/einstellungen');
    const language = page.getByRole('combobox', { name: /Sprache|Language/ });
    await language.selectOption('de');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');

    for (const layout of layouts) {
      await page.setViewportSize({ width: layout.width, height: layout.height });
      await page.emulateMedia({ colorScheme: layout.scheme });
      await language.selectOption(layout.locale);
      await expect(page.locator('html')).toHaveAttribute('lang', layout.locale);

      const screens: [string, string, RegExp][] = [
        ['home', '/', /Guten Morgen|Guten Tag|Guten Abend|Good morning|Good afternoon|Good evening/],
        ['level', `/level/${levelId}`, /Frage|Question|Level/],
        ['cards', '/karten?m=DS', /Dein Kartenstapel|Your flashcard deck/],
        ['exam-setup', '/klausur?m=DS', /Klausur vorbereiten|Exam setup/],
        ['settings', '/einstellungen', /Einstellungen|Settings/],
      ];
      for (const [name, route, title] of screens) {
        await gotoApp(page, route);
        await expect(page.locator('html')).toHaveAttribute('lang', layout.locale);
        if (name === 'level') await expect(page.getByRole('button', { name: /^(Prüfen|Check)$/ })).toBeVisible();
        else await expect(page.getByRole('heading', { name: title }).first()).toBeVisible();
        await settlePage(page);
        expect(await assertNoHorizontalOverflow(page), `${layout.name} ${name}`).toBeLessThanOrEqual(1);
        await page.screenshot({ path: screenshotPath(`${prefix}/${layout.name}-${name}.png`) });
      }
    }

    const publicContext = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      locale: 'de-DE',
      serviceWorkers: 'block',
    });
    const publicPage = await publicContext.newPage();
    await publicPage.emulateMedia({ colorScheme: 'dark' });
    await gotoApp(publicPage, '/login');
    await expect(publicPage.getByRole('heading', { name: /Willkommen zurück|Welcome back/ })).toBeVisible();
    await settlePage(publicPage);
    await publicPage.screenshot({ path: screenshotPath(`${prefix}/390x844-dark-login.png`) });
    await gotoApp(publicPage, '/register');
    await publicPage.getByLabel('Benutzername').fill(`review_${Date.now()}`);
    await publicPage.getByLabel('E-Mail').fill(`review-${Date.now()}@example.invalid`);
    await publicPage.getByLabel('Anzeigename').fill('Review');
    await publicPage.getByRole('textbox', { name: /Passwort.*Mindestens 8 Zeichen/ }).fill('ReviewPass-123!');
    await publicPage.getByRole('button', { name: 'Weiter zur Pet-Auswahl' }).click();
    await expect(publicPage.getByRole('button', { name: /Pet auswählen:/ }).first()).toBeVisible();
    await settlePage(publicPage);
    await publicPage.screenshot({ path: screenshotPath(`${prefix}/390x844-dark-register-pet-choice.png`), fullPage: true });
    await publicContext.close();
  } finally {
    await page.request.patch(apiPath('/api/me/settings'), {
      headers,
      data: { locale: originalLocale === 'auto' ? null : originalLocale },
    });
    await page.evaluate(() => localStorage.removeItem('lq.locale'));
  }
});
