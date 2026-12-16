import { useLocale } from '../i18n/index.tsx';
import { useCommonT } from '../i18n/common.ts';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'wouter';
import { Mascot } from '../components/Pet.tsx';
import { Button } from '../components/ui.tsx';
import { Icon } from '../components/icons.tsx';
import { api } from '../lib/api.ts';
import { exchangeGoogleCode } from '../lib/google.ts';
import { Copyright } from './Legal.tsx';
import { autofillAvailable, cancelPasskeyAutofill, isCancel, loginWithPasskey, passkeyError, passkeysSupported } from '../lib/passkey.ts';
import { AuthGoogleButton } from '../features/auth/GoogleButton.tsx';
import { RegisterFlow } from '../features/auth/RegisterFlow.tsx';
import { WelcomeLanding } from '../features/auth/Welcome.tsx';

function Field({ label, hint, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block px-1 text-sm font-extrabold text-muted">{label}</span>
      <input
        {...rest}
        className="h-13 w-full rounded-2xl border-2 border-line bg-surface-2 px-4 text-base font-bold text-ink outline-none transition-colors placeholder:font-semibold placeholder:text-muted/70 focus:border-primary focus:bg-surface"
      />
      {hint && <span className="mt-1 block px-1 text-xs font-semibold text-muted">{hint}</span>}
    </label>
  );
}

function AuthLayout({ children, pose = 'happy', title, subtitle }: { children: ReactNode; pose?: 'happy' | 'cheer' | 'book'; title: string; subtitle: string }) {
  return (
    <div className="safe-top flex min-h-dvh flex-col items-center bg-[radial-gradient(120%_60%_at_50%_0%,var(--c-primary-soft),transparent_70%)] px-5 pb-10">
      <motion.div className="mt-8 animate-float" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
        <Mascot pose={pose} size={150} />
      </motion.div>
      <h1 className="mt-2 text-center text-3xl font-black tracking-tight">{title}</h1>
      <p className="mb-6 mt-1 max-w-xs text-center font-semibold text-muted">{subtitle}</p>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}

const ErrorBox = ({ msg }: { msg: string | null }) =>
  msg ? (
    <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-error-soft px-4 py-3 text-sm font-bold text-error" role="alert">
      {msg}
    </motion.p>
  ) : null;

const KNOWN = 'lq.knownDevice';
/** Wurde auf diesem Gerät schon einmal ein Konto benutzt? Dann direkt zur Anmeldung statt Begrüßung. */
export const knownDevice = () => {
  try {
    return localStorage.getItem(KNOWN) === '1';
  } catch {
    return false;
  }
};
export const rememberDevice = () => {
  try {
    localStorage.setItem(KNOWN, '1');
  } catch {
    /* privat/gesperrt – dann eben wieder die Begrüßung */
  }
};

/** Erster Besuch: Begrüßung und direkter Einstieg zur Registrierung. */
export function Welcome() {
  return <WelcomeLanding />;
}

export function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const { locale } = useLocale();
  const ct = useCommonT();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canPasskey = passkeysSupported();
  const loginRef = useRef(onLogin);
  loginRef.current = onLogin;
  // Rückkehr von Google: ?oauth=<Einmal-Code> bzw. ?oauthError=…
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const code = p.get('oauth');
    const err = p.get('oauthError');
    if (err) setError(locale === 'en' ? ct("Die Google-Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.") : err);
    if (!code) return;
    history.replaceState(null, '', location.pathname);
    setBusy(true);
    exchangeGoogleCode(code)
      .then((t) => loginRef.current(t))
      .catch((e) => setError((e as Error).message))
      .finally(() => setBusy(false));
  }, []);
  // Passkey als Vorschlag direkt im Benutzernamen-Feld (Safari/iOS „Passwörter“)
  useEffect(() => {
    let alive = true;
    void autofillAvailable().then((ok) => {
      if (!ok || !alive) return;
      loginWithPasskey(true)
        .then((t) => alive && loginRef.current(t))
        // läuft still im Hintergrund – Fehler hier nie anzeigen (z. B. Browser ohne Passkey-Vorschläge)
        .catch(() => {});
    });
    return () => {
      alive = false;
      cancelPasskeyAutofill();
    };
  }, []);
  const passkey = async () => {
    setBusy(true);
    setError(null);
    try {
      onLogin(await loginWithPasskey(false));
    } catch (e) {
      if (!isCancel(e)) setError(passkeyError(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ token: string }>('/api/auth/login', { method: 'POST', body: { username, password } });
      onLogin(r.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout title={ct("Willkommen zurück!")} subtitle={ct("Melde dich an und mach da weiter, wo du aufgehört hast.")}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={ct("Benutzername oder E-Mail")} id="username" name="username" autoComplete={canPasskey ? 'username webauthn' : 'username'} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} required />
        <Field label={ct("Passwort")} id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <div className="-mt-2 text-right">
          <Link href="/forgot" className="px-1 text-sm font-bold text-primary hover:underline">{ct("Passwort vergessen?")}</Link>
        </div>
        <ErrorBox msg={error} />
        <Button type="submit" full disabled={busy || !username || !password}>
          {busy ? ct("Einen Moment …") : ct("Anmelden")}
        </Button>
        {canPasskey && (
          <Button type="button" variant="secondary" full disabled={busy} onClick={passkey}>
            <span className="inline-flex items-center gap-2">
              <Icon name="key" size={20} />{ct("Mit Passkey anmelden")}</span>
          </Button>
        )}
        <AuthGoogleButton label={ct("Mit Google anmelden")} onLogin={onLogin} onError={setError} />
      </form>
      <p className="mt-8 text-center text-sm font-bold text-muted">{ct("Neu hier?")}{' '}
        <Link href="/register" className="text-primary underline-offset-2 hover:underline">{ct("Konto erstellen")}</Link>
      </p>
      <Copyright className="mt-6" />
    </AuthLayout>
  );
}

export function Register({ onLogin }: { onLogin: (token: string) => void }) {
  return <RegisterFlow onLogin={onLogin} />;
}

export function ChangePassword({ forced, onDone, username }: { forced?: boolean; onDone: (token: string) => void; username?: string }) {
  const ct = useCommonT();
  const [oldPassword, setOld] = useState('');
  const [newPassword, setNew] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const r = await api<{ token: string }>('/api/auth/password', { method: 'POST', body: { oldPassword, newPassword } });
      onDone(r.token);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <AuthLayout title={ct("Neues Passwort")} subtitle={forced ? ct("Leg jetzt ein eigenes Passwort fest.") : ct("Ändere dein Passwort.")} pose="book">
      <form onSubmit={submit} className="space-y-4">
        {username && <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />}
        {!forced && <Field label={ct("Aktuelles Passwort")} type="password" autoComplete="current-password" value={oldPassword} onChange={(e) => setOld(e.target.value)} required />}
        <Field label={ct("Neues Passwort")} name="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNew(e.target.value)} hint={ct("Mindestens 8 Zeichen")} required />
        <ErrorBox msg={error} />
        <Button type="submit" full disabled={newPassword.length < 8}>{ct("Speichern")}</Button>
      </form>
    </AuthLayout>
  );
}

export function Forgot() {
  const ct = useCommonT();
  const [id, setId] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/auth/forgot', { method: 'POST', body: { identifier: id } });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout title={ct("Passwort vergessen?")} subtitle={ct("Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.")} pose="book">
      {sent ? (
        <p className="rounded-2xl bg-success-soft px-4 py-3 font-bold text-success-dark dark:text-success">{ct("Wenn es ein Konto mit dieser Angabe und hinterlegter E-Mail gibt, ist der Link unterwegs. Schau auch im Spam-Ordner nach (Absender: lernquest.reset@varialbe.xyz).")}</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={ct("Benutzername oder E-Mail")} name="username" autoComplete="username" autoCapitalize="none" value={id} onChange={(e) => setId(e.target.value)} required />
          <ErrorBox msg={error} />
          <Button type="submit" full disabled={busy || !id}>
            {busy ? ct("Einen Moment …") : ct("Link schicken")}
          </Button>
        </form>
      )}
      <p className="mt-8 text-center text-sm font-bold text-muted">
        <Link href="/login" className="text-primary hover:underline">{ct("Zurück zur Anmeldung")}</Link>
      </p>
      <Copyright className="mt-6" />
    </AuthLayout>
  );
}

export function ResetPassword({ onLogin }: { onLogin: (token: string) => void }) {
  const ct = useCommonT();
  const token = new URLSearchParams(location.search).get('token') ?? '';
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ token: string }>('/api/auth/reset', { method: 'POST', body: { token, password: pw } });
      history.replaceState(null, '', location.pathname.replace(/reset$/, ''));
      onLogin(r.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout title={ct("Neues Passwort")} subtitle={ct("Leg ein neues Passwort fest. Danach bist du direkt angemeldet.")} pose="book">
      <form onSubmit={submit} className="space-y-4">
        <Field label={ct("Neues Passwort")} name="new-password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint={ct("Mindestens 8 Zeichen")} required />
        <ErrorBox msg={error} />
        <Button type="submit" full disabled={busy || pw.length < 8 || !token}>
          {busy ? ct("Einen Moment …") : ct("Speichern und anmelden")}
        </Button>
      </form>
      <Copyright className="mt-6" />
    </AuthLayout>
  );
}
