/** Fetch-Wrapper: Bearer-Token (Browser + Capacitor), JSON, deutsche Fehlermeldungen. */
import { getDeviceLocale, getLocalePreference } from '../i18n/index.tsx';
const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';
const TOKEN_KEY = 'lq.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

function localeHeaders(): { locale: 'de' | 'en'; headers: Record<string, string> } {
  const preference = getLocalePreference();
  const deviceLocale = getDeviceLocale();
  const locale = preference === 'auto' ? deviceLocale : preference;
  const headers: Record<string, string> = {
    'accept-language': locale === 'de' ? 'de' : 'en',
    'x-lq-locale': preference,
    'x-lq-device-locale': deviceLocale,
  };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  return { locale, headers };
}

function toApiError(status: number, json: { error?: string; message?: string } | null, locale: 'de' | 'en'): ApiError {
  if (status === 401 && getToken()) onUnauthorized?.();
  const code = json?.error ?? 'error';
  const german = locale === 'de';
  const known: Record<string, string> = {
    invalid_credentials: german ? 'Benutzername/E-Mail oder Passwort falsch.' : 'Incorrect username/email or password.',
    google_only: german ? 'Dieses Konto nutzt „Mit Google anmelden“. Über „Passwort vergessen?“ kannst du zusätzlich ein Passwort festlegen.' : 'This account uses Google sign-in. Use “Forgot password?” to set a password as well.',
    disabled: german ? 'Dein Account ist gesperrt.' : 'Your account is disabled.',
    unauthorized: german ? 'Bitte melde dich an.' : 'Please sign in.',
    forbidden: german ? 'Dafür hast du keine Berechtigung.' : 'You do not have permission to do that.',
    username_taken: german ? 'Benutzername ist schon vergeben.' : 'That username is already taken.',
    wrong_password: german ? 'Aktuelles Passwort ist falsch.' : 'The current password is incorrect.',
    rate_limited: german ? 'Zu viele Versuche – bitte warte kurz.' : 'Too many attempts. Please wait a moment.',
    validation: german ? 'Bitte prüfe deine Eingaben.' : 'Please check your entries.',
    no_invite: german ? 'Für eigene Uploads brauchst du ein Konto mit Einladungscode.' : 'You need an account created with an invite code to upload files.',
    limit_reached: german ? 'Tageslimit erreicht – morgen geht es weiter.' : 'Daily upload limit reached — try again tomorrow.',
    rights_required: german ? 'Bitte bestätige vorher, dass du das Werk verwenden darfst.' : 'Please confirm permission to use this file before uploading.',
    file_too_large: german ? 'Die Datei überschreitet das Größenlimit.' : 'The file exceeds the size limit.',
    unsupported_type: german ? 'Dieses Dateiformat wird nicht unterstützt.' : 'This file format is not supported.',
    upload_running: german ? 'Laufende Verarbeitungen können nicht gelöscht werden.' : 'Running uploads cannot be deleted.',
    owner_cannot_leave: german ? 'Als Besitzer kannst du deinen eigenen Bereich nicht verlassen.' : 'As the owner, you cannot leave your own space.',
    internal: german ? 'Interner Fehler' : 'Something went wrong.',
    error: german ? `Fehler ${status}` : `Request failed (${status})`,
  };
  const message = known[code] ?? (german ? json?.message ?? `Fehler ${status}` : 'Request failed');
  return new ApiError(status, code, message);
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const { locale, headers } = localeHeaders();
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method: opts.method ?? 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined, signal: opts.signal });
  } catch {
    throw new ApiError(0, 'offline', locale === 'de' ? 'Keine Verbindung – bist du offline?' : 'No connection — are you offline?');
  }
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, json, locale);
  return json as T;
}

/** Multipart-Upload mit echtem Fortschritt (0–100 %). */
export function apiUpload<T>(
  path: string,
  formData: FormData,
  opts: { onProgress?: (percent: number) => void; signal?: AbortSignal } = {},
): Promise<T> {
  const { locale, headers } = localeHeaders();
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }
    const onAbort = () => xhr.abort();
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !opts.onProgress) return;
      const pct = Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100)));
      opts.onProgress(pct);
    };
    xhr.onerror = () => {
      opts.signal?.removeEventListener('abort', onAbort);
      reject(new ApiError(0, 'offline', locale === 'de' ? 'Keine Verbindung – bist du offline?' : 'No connection — are you offline?'));
    };
    xhr.onabort = () => {
      opts.signal?.removeEventListener('abort', onAbort);
      reject(new ApiError(0, 'aborted', locale === 'de' ? 'Upload abgebrochen.' : 'Upload cancelled.'));
    };
    xhr.onload = () => {
      opts.signal?.removeEventListener('abort', onAbort);
      let json: { error?: string; message?: string } | null = null;
      try {
        json = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        json = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        opts.onProgress?.(100);
        resolve(json as T);
      } else {
        reject(toApiError(xhr.status, json, locale));
      }
    };
    xhr.send(formData);
  });
}

/** Bilder liegen in public/assets; in der iOS-App relativ zum Bundle. */
export const assetUrl = (name: string) => `${import.meta.env.BASE_URL}assets/${name}.webp`;
