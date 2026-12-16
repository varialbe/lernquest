import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiPath, APP_BASE_PATH, appPath, gotoApp, loginViaApi } from './helpers.ts';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('production assets, deep links, live QR and guest polling honor the base path', async ({ page, browser, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const token = await loginViaApi(page, 'Testuser');
  const headers = { authorization: `Bearer ${token}` };
  const assetResponses: { url: string; status: number }[] = [];
  page.on('response', (response) => {
    if (['script', 'stylesheet'].includes(response.request().resourceType())) {
      assetResponses.push({ url: response.url(), status: response.status() });
    }
  });

  await gotoApp(page, '/einstellungen');
  await expect(page.getByRole('heading', { name: /Einstellungen|Settings/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('script[src], link[rel="stylesheet"][href]').length)).toBeGreaterThan(0);
  const assetPaths = await page.evaluate(() => Array.from(document.querySelectorAll('script[src], link[rel="stylesheet"][href]')).map((element) => {
    const url = element instanceof HTMLScriptElement ? element.src : (element as HTMLLinkElement).href;
    return new URL(url).pathname;
  }));
  expect(assetPaths.length).toBeGreaterThan(0);
  for (const asset of assetPaths) expect(asset.startsWith(`${APP_BASE_PATH}/`), `asset outside base: ${asset}`).toBeTruthy();

  await gotoApp(page, '/karten?m=DS');
  await expect(page.getByRole('heading', { name: /Dein Kartenstapel|Your flashcard deck/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /Dein Kartenstapel|Your flashcard deck/ })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(appPath('/karten'));

  let roomCode = '';
  let hostKey = '';
  let guestContext: BrowserContext | undefined;
  let guestPage: Page | undefined;
  try {
    await gotoApp(page, '/live/host');
    await page.getByRole('button', { name: /Live-Raum öffnen|Open live room/ }).click();
    const code = page.getByTestId('live-room-code');
    await expect(code).toBeVisible({ timeout: 20_000 });
    roomCode = (await code.innerText()).replace(/\s/g, '');
    expect(roomCode).toMatch(/^\d{6}$/);
    const session = await page.evaluate(() => JSON.parse(sessionStorage.getItem('lq.live.host') ?? 'null'));
    expect(session?.code).toBe(roomCode);
    hostKey = session.hostKey as string;

    const target = page.getByText(new RegExp(`/live/${escapeRegex(roomCode)}`)).first();
    await expect(target).toBeVisible();
    const displayedTarget = await target.innerText();
    expect(displayedTarget).toContain(`${APP_BASE_PATH}/live/${roomCode}`);
    const qr = page.getByRole('img', { name: /QR-Code zum Mitmachen|QR code to join/ });
    await expect(qr).toBeVisible();
    await expect(qr.locator('svg')).toHaveCount(1);

    guestContext = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    guestPage = await guestContext.newPage();
    const guestPoll = guestPage.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname === apiPath(`/api/live/${roomCode}/state`);
    }, { timeout: 15_000 });
    await gotoApp(guestPage, `/live/${roomCode}`);
    const poll = await guestPoll;
    expect(new URL(poll.url()).pathname).toBe(apiPath(`/api/live/${roomCode}/state`));
    await expect(guestPage.getByRole('main').getByRole('heading')).toBeVisible();

  } finally {
    if (guestContext) await guestContext.close();
    if (roomCode && hostKey) {
      const close = await page.request.post(apiPath(`/api/live/${roomCode}/close`), {
        headers,
        data: { hostKey },
      });
      expect(close.ok()).toBeTruthy();
    }
  }

  expect(assetResponses.length).toBeGreaterThan(0);
  expect(assetResponses.filter((asset) => asset.status !== 200 && asset.status !== 304), 'script/style asset responses').toEqual([]);
  expect(errors, errors.join('\n')).toEqual([]);
});
