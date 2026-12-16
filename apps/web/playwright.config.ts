import { defineConfig } from '@playwright/test';

const previewPort = Number(process.env.PREVIEW_PORT ?? 4173);

/** Die E2E-Suite läuft gegen den mit `pnpm build` erzeugten Produktions-Build. */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 12_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? `http://127.0.0.1:${previewPort}`,
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: 'block',
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npx vite preview --port ${previewPort} --strictPort`,
        url: `http://127.0.0.1:${previewPort}`,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
