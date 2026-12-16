import { expect, test } from '@playwright/test';
import { gotoApp, loginViaApi } from './helpers.ts';

test('learning, practice, knowledge and profile routes render', async ({ page }) => {
  await loginViaApi(page, 'Testuser');
  const screens: [string, 'heading' | 'banner', RegExp][] = [
    ['/train', 'banner', /Training/],
    ['/mastery', 'heading', /Kompetenzübersicht|Mastery/],
    ['/duels', 'banner', /Duelle|Duels/],
    ['/labs', 'heading', /Labs/],
    ['/wissen?m=DS', 'banner', /Wissen|Knowledge/],
    ['/karten?m=DS', 'heading', /Dein Kartenstapel|Your flashcard deck/],
    ['/klausur', 'heading', /Klausur vorbereiten|Exam setup/],
    ['/einstellungen', 'heading', /Einstellungen|Settings/],
  ];

  for (const [path, location, title] of screens) {
    await gotoApp(page, path);
    if (location === 'banner') await expect(page.getByRole('banner').getByText(title).first()).toBeVisible();
    else await expect(page.getByRole('heading', { name: title }).first()).toBeVisible();
  }
});

test('exam setup allows selecting the short format', async ({ page }) => {
  await loginViaApi(page, 'Testuser');
  await gotoApp(page, '/klausur?m=DS');
  const quickTest = page.getByRole('button', { name: /Kurztest 10 Fragen|Quick test 10 questions/ });
  await expect(quickTest).toBeVisible();
  await quickTest.click();
  await expect(quickTest).toHaveAttribute('aria-pressed', 'true');
  const start = page.getByRole('button', { name: /Klausur starten|Start exam/ });
  await expect(start).toBeEnabled();
});
