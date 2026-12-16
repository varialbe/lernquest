import { expect, test } from '@playwright/test';
import { apiPath, gotoApp, loginViaApi } from './helpers.ts';

test.use({ serviceWorkers: 'allow', locale: 'en-US' });

test('offline API cache separates languages and login sessions', async ({ page, context, baseURL }) => {
  expect(baseURL && ['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname)).toBeTruthy();
  const token = await loginViaApi(page);
  const headers = { authorization: `Bearer ${token}` };
  const before = await page.request.get(apiPath('/api/me'), { headers });
  const original = (await before.json()).settings.locale;
  await page.addInitScript(() => localStorage.setItem('lq.locale', 'en'));
  try {
    await page.request.patch(apiPath('/api/me/settings'), { headers, data: { locale: 'en' } });
    await gotoApp(page, '/');
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), { timeout: 10_000 }).toBeGreaterThan(0);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    const levelUrl = apiPath('/api/levels/ds-01-l1');
    const fetchLevel = (locale: string, session = token) => page.evaluate(async ({ locale, session, levelUrl }) => {
      try {
        const response = await fetch(levelUrl, { headers: {
          authorization: `Bearer ${session}`, 'accept-language': locale,
          'x-lq-locale': locale, 'x-lq-device-locale': 'en',
        } });
        return { ok: response.ok, data: await response.json() };
      } catch { return { ok: false, data: null }; }
    }, { locale, session, levelUrl });

    const english = await fetchLevel('en');
    expect(english.ok).toBe(true);
    await expect.poll(() => page.evaluate(async ({ expectedPath }) => (await (await caches.open('lq-api-v3')).keys()).some((r) => new URL(r.url).pathname === expectedPath), { expectedPath: levelUrl })).toBe(true);
    await page.request.patch(apiPath('/api/me/settings'), { headers, data: { locale: 'de' } });
    const german = await fetchLevel('de');
    expect(german.ok).toBe(true);
    expect(english.data.level.title).not.toBe(german.data.level.title);

    // Wait for Workbox's cache write, not just for the network response.
    await expect.poll(() => page.evaluate(async ({ expectedPath }) => {
      const cache = await caches.open('lq-api-v3');
      const requests = await cache.keys();
      return requests.filter((r) => new URL(r.url).pathname === expectedPath).length;
    }, { expectedPath: levelUrl })).toBeGreaterThanOrEqual(2);

    await context.setOffline(true);
    expect((await fetchLevel('en')).data).toEqual(english.data);
    expect((await fetchLevel('de')).data).toEqual(german.data);
    expect((await fetchLevel('en', 'another-session')).ok).toBe(false);
  } finally {
    await context.setOffline(false);
    await page.request.patch(apiPath('/api/me/settings'), { headers, data: { locale: original } });
  }
});

test('answers a cached quiz level offline and syncs its completion when online', async ({ page, context }) => {
  const token = await loginViaApi(page, 'Admin');
  const levelId = 'ds-01-l1';
  const levelResponse = await page.request.get(apiPath(`/api/levels/${levelId}`), { headers: { authorization: `Bearer ${token}` } });
  expect(levelResponse.ok()).toBe(true);
  const level = await levelResponse.json() as { questions: { id: string; correct: string[] }[] };

  await gotoApp(page, '/');
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), { timeout: 10_000 }).toBeGreaterThan(0);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 10_000 }).toBe(true);
  await gotoApp(page, `/level/${levelId}`);
  await expect(page.locator('[data-option-id]').first()).toBeVisible();
  const levelPath = apiPath(`/api/levels/${levelId}`);
  await expect.poll(() => page.evaluate(async ({ expectedPath }) =>
    (await (await caches.open('lq-api-v3')).keys()).some((request) => new URL(request.url).pathname === expectedPath),
    { expectedPath: levelPath },
  )).toBe(true);

  await context.setOffline(true);
  for (const question of level.questions) {
    for (const optionId of question.correct) {
      await page.locator(`[data-option-id="${optionId}"]`).click();
    }
    await page.getByRole('button', { name: /prüfen|check/i }).click();
    await page.getByRole('button', { name: /weiter|continue/i }).click();
  }

  await expect(page.getByRole('heading', { name: /offline gespeichert|saved offline/i })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lq.pending') ?? '[]').length)).toBe(1);

  const completionPath = apiPath(`/api/levels/${levelId}/complete`);
  const completion = page.waitForResponse((response) =>
    response.url().includes(completionPath) && response.request().method() === 'POST',
  );
  await context.setOffline(false);
  expect((await completion).status()).toBe(200);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lq.pending') ?? '[]').length)).toBe(0);
});
