import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Page } from '@playwright/test';

const configuredBase = process.env.E2E_BASE_PATH ?? '';
const cleanBase = configuredBase.replace(/^\/+|\/+$/g, '');
export const APP_BASE_PATH = cleanBase ? `/${cleanBase}` : '';

/** App-Routen bleiben relativ zum konfigurierten Vite-Basispfad. */
export function appPath(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  if (suffix === '/') return APP_BASE_PATH ? `${APP_BASE_PATH}/` : '/';
  return `${APP_BASE_PATH}${suffix}`;
}

/** API-Routen werden bei einem Präfix-Build ebenfalls darunter angefragt. */
export function apiPath(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  if (APP_BASE_PATH && (suffix === APP_BASE_PATH || suffix.startsWith(`${APP_BASE_PATH}/`))) return suffix;
  return `${APP_BASE_PATH}${suffix}`;
}

export async function gotoApp(page: Page, path: string) {
  return page.goto(appPath(path));
}

export function creds(kind: 'Testuser' | 'Admin') {
  const env = kind === 'Testuser' ? [process.env.TEST_USER, process.env.TEST_PASS] : [process.env.ADMIN_USER, process.env.ADMIN_PASS];
  if (env[0] && env[1]) return { username: env[0], password: env[1] };
  const file = readFileSync(resolve(import.meta.dirname, '../../../CREDENTIALS.local.md'), 'utf8');
  const m = new RegExp(`${kind}: \`([^\`]+)\` / \`([^\`]+)\``).exec(file);
  if (!m) throw new Error(`${kind} nicht in CREDENTIALS.local.md`);
  return { username: m[1]!, password: m[2]! };
}

/** Tokens zwischen Tests wiederverwenden – sonst greift bei vielen Läufen das Login-Rate-Limit (10 / 15 min). */
const TOKEN_CACHE = resolve(import.meta.dirname, '../../../.tmp/e2e-tokens.json');
function cachedTokens(): Record<string, string> {
  try {
    return JSON.parse(readFileSync(TOKEN_CACHE, 'utf8'));
  } catch {
    return {};
  }
}

export async function loginViaApi(page: Page, kind: 'Testuser' | 'Admin' = 'Testuser') {
  const cache = cachedTokens();
  let token = cache[kind];
  if (!token || !(await page.request.get(apiPath('/api/me'), { headers: { authorization: `Bearer ${token}` } })).ok()) {
    const res = await page.request.post(apiPath('/api/auth/login'), { data: creds(kind) });
    if (res.status() === 429) throw new Error('Login-Rate-Limit erreicht (10 pro 15 min) – kurz warten oder Token-Cache .tmp/e2e-tokens.json nutzen');
    if (!res.ok()) throw new Error(`Login als ${kind} fehlgeschlagen: ${res.status()}`);
    token = (await res.json()).token as string;
    mkdirSync(dirname(TOKEN_CACHE), { recursive: true });
    writeFileSync(TOKEN_CACHE, JSON.stringify({ ...cache, [kind]: token }), { mode: 0o600 });
  }
  await page.addInitScript((sessionToken) => {
    localStorage.setItem('lq.token', sessionToken);
    localStorage.setItem('lq.muted', '1');
  }, token);
  return token as string;
}

/** Keine horizontale Scrollbar, nichts über den Rand. */
export async function assertNoHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

export function screenshotPath(name: string) {
  const out = process.env.SHOT_DIR ?? resolve(import.meta.dirname, '../../../.tmp/shots');
  const path = resolve(out, name);
  mkdirSync(dirname(path), { recursive: true });
  return path;
}

export async function settlePage(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 0));
}
