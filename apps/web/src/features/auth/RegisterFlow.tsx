import { useEffect, useState, type ChangeEvent, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'wouter';
import { PETS, STARTER_PETS, type PublicUser } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { PetImage } from '../../components/Pet.tsx';
import { useCommonT } from '../../i18n/common.ts';
import { translateGameText } from '../../i18n/catalog.ts';
import { useLocale } from '../../i18n/index.tsx';
import { useAuthT } from '../../i18n/features/auth.ts';
import { useLegalT } from '../../i18n/features/legal.ts';
import { api } from '../../lib/api.ts';
import { AuthPageFrame } from './AuthPageFrame.tsx';
import { AuthGoogleButton } from './GoogleButton.tsx';

function Field({ label, hint, id, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const hintId = hint && id ? id + '-hint' : undefined;
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-muted">{label}</span>
      <input
        {...rest}
        id={id}
        aria-describedby={hintId}
        className="h-12 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-base text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
      {hint && <span id={hintId} className="mt-1 block text-xs leading-5 text-muted">{hint}</span>}
    </label>
  );
}

function ErrorBox({ message }: { message: string | null }) {
  return message ? (
    <p className="rounded-xl border border-error/30 bg-error-soft px-4 py-3 text-sm font-semibold text-error-text" role="alert">
      {message}
    </p>
  ) : null;
}

function StepHeader({ step, title, subtitle }: { step: 1 | 2; title: string; subtitle: string }) {
  const t = useAuthT();
  return (
    <div className="mb-6">
      <div className="mb-5 flex items-center gap-2">
        <ol aria-label={t('Registrierungsschritt')} className="flex flex-1 items-center gap-2">
          {[1, 2].map((number) => (
            <li key={number} aria-current={step === number ? 'step' : undefined} className="flex flex-1 items-center gap-2">
              <span className={'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ' + (step >= number ? 'border-primary bg-primary text-on-primary' : 'border-line-strong bg-surface-2 text-muted')}>
                {number}
              </span>
              <span className={'hidden text-sm font-semibold sm:block ' + (step === number ? 'text-ink' : 'text-muted')}>
                {t(number === 1 ? 'Deine Kontodaten' : 'Wähle dein Pet')}
              </span>
              {number === 1 && <span className="h-px flex-1 bg-line" />}
            </li>
          ))}
        </ol>
        <span className="shrink-0 font-mono text-xs text-muted">{t('Schritt {step} von {total}', { step, total: 2 })}</span>
      </div>
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-1 text-sm leading-6 text-muted">{subtitle}</p>
    </div>
  );
}

function PetPicker({ value, onChange }: { value: string; onChange: (pet: string) => void }) {
  const { locale } = useLocale();
  const ct = useCommonT();
  const t = useAuthT();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-muted">{ct('Wähle dein erstes Pet')}</legend>
      <div className="grid grid-cols-3 gap-2.5">
        {STARTER_PETS.map((id) => {
          const pet = PETS.find((item) => item.id === id)!;
          const selected = value === id;
          const name = translateGameText(pet.name, locale);
          return (
            <button
              type="button"
              key={id}
              onClick={() => onChange(id)}
              aria-pressed={selected}
              aria-label={t('Pet auswählen: {pet}', { pet: name })}
              className={'flex min-h-[116px] flex-col items-center justify-center rounded-xl border px-2 py-2 transition-colors focus-visible:outline ' + (selected ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:bg-surface-2')}
            >
              <PetImage petId={id} stage={1} size={66} />
              <span className="mt-1 text-sm font-semibold text-ink">{name}</span>
              {selected && <span className="sr-only">{t('Ausgewählt')}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function InviteCode({ code, onChange, open }: { code: string; onChange: (value: string) => void; open?: boolean }) {
  const t = useAuthT();
  return (
    <details className="group rounded-xl border border-line bg-surface px-3.5 py-3" open={open}>
      <summary className="cursor-pointer list-none focus-visible:outline">
        <span className="flex items-center justify-between gap-3 text-sm font-semibold text-ink">
          {t('Einladungscode (optional)')}
          <Icon name="chevronRight" size={17} className="shrink-0 text-muted transition-transform group-open:rotate-90" />
        </span>
        <span className="mt-1 block text-xs leading-5 text-muted">
          {t('Nur mit gültigem Einladungscode kannst du eigenen Stoff hochladen – nachträglich geht das nicht.')}
        </span>
      </summary>
      <div className="mt-3">
        <Field
          label={t('Code von der Person, die dich eingeladen hat')}
          name="invite"
          autoComplete="off"
          placeholder="LQ-XXXX-XXXX"
          autoCapitalize="characters"
          hint={t('Ohne Code kannst du weiterhin über Bereichslinks mitlernen, aber nichts selbst hochladen.')}
          value={code}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </details>
  );
}

function Preferences({ newsletter, onNewsletter, privacy, onPrivacy }: { newsletter: boolean; onNewsletter: (value: boolean) => void; privacy: boolean; onPrivacy: (value: boolean) => void }) {
  const ct = useCommonT();
  const t = useLegalT();
  return (
    <>
      <label className="flex cursor-pointer items-start gap-3 px-1 text-sm leading-5 text-ink">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--c-primary)]" checked={newsletter} onChange={(event) => onNewsletter(event.target.checked)} />
        <span>{ct('Newsletter abonnieren (gelegentlich Neuigkeiten zu LernQuest, jederzeit abbestellbar)')}</span>
      </label>
      <label className="flex cursor-pointer items-start gap-3 px-1 text-sm leading-5 text-ink">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--c-primary)]" checked={privacy} onChange={(event) => onPrivacy(event.target.checked)} required />
        <span>
          {t('Mit der Registrierung akzeptierst du die')}{' '}
          <Link href="/agb" className="text-primary-text underline underline-offset-2">{t('AGB')}</Link>{' '}
          {t('und bestätigst, die')}{' '}
          <Link href="/datenschutz" className="text-primary-text underline underline-offset-2">{t('Datenschutzerklärung')}</Link>.
        </span>
      </label>
    </>
  );
}

function FlowFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[calc(100dvh-4rem)] px-5 pb-8 pt-5 sm:px-8 sm:pt-8">
      <main className="mx-auto w-full max-w-[500px] rounded-[18px] border border-line bg-surface p-5 sm:p-7">
        {children}
      </main>
    </div>
  );
}

export function RegisterFlow({ onLogin }: { onLogin: (token: string) => void }) {
  const pendingGoogle = new URLSearchParams(location.search).get('google');
  return (
    <AuthPageFrame>
      {pendingGoogle ? <GoogleCompletion pendingId={pendingGoogle} onLogin={onLogin} /> : <RegisterForm onLogin={onLogin} />}
    </AuthPageFrame>
  );
}

function RegisterForm({ onLogin }: { onLogin: (token: string) => void }) {
  const ct = useCommonT();
  const t = useAuthT();
  const presetCode = new URLSearchParams(location.search).get('code') ?? '';
  const [step, setStep] = useState<1 | 2>(1);
  const [fields, setFields] = useState({ inviteCode: presetCode, username: '', displayName: '', password: '', email: '' });
  const [newsletter, setNewsletter] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [pet, setPet] = useState(STARTER_PETS[0]!);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setField = (key: keyof typeof fields) => (event: ChangeEvent<HTMLInputElement>) => setFields((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: { ...fields, newsletter, acceptPrivacy: privacy, starterPet: pet },
      });
      onLogin(result.token);
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <FlowFrame>
      <StepHeader step={step} title={t('Konto erstellen')} subtitle={step === 1 ? t('Zuerst dein Konto, danach wählst du dein Pet.') : t('Wähle ein Pet als Begleiter für deinen Lernweg.')} />
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        {step === 1 ? (
          <>
            <Field label={ct('Benutzername')} id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={fields.username} onChange={setField('username')} hint={ct('3–24 Zeichen: Buchstaben, Zahlen, _ . -')} required />
            <Field label={ct('E-Mail')} id="email" name="email" type="email" autoComplete="email" value={fields.email} onChange={setField('email')} hint={ct('Zum Bestätigen und falls du dein Passwort vergisst')} required />
            <Field label={ct('Anzeigename')} id="nickname" name="nickname" autoComplete="nickname" value={fields.displayName} onChange={setField('displayName')} placeholder={ct('So sehen dich die anderen')} required />
            <Field label={ct('Passwort')} id="new-password" name="new-password" type="password" autoComplete="new-password" value={fields.password} onChange={setField('password')} hint={ct('Mindestens 8 Zeichen')} required />
            <ErrorBox message={error} />
            <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-primary bg-primary px-4 font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 active:translate-y-px disabled:opacity-60 focus-visible:outline">
              {t('Weiter zur Pet-Auswahl')} <Icon name="arrowRight" size={17} />
            </button>
            <AuthGoogleButton label={ct('Mit Google registrieren')} onLogin={onLogin} onError={setError} />
          </>
        ) : (
          <>
            <PetPicker value={pet} onChange={setPet} />
            <InviteCode code={fields.inviteCode} onChange={(inviteCode) => setFields((current) => ({ ...current, inviteCode }))} open={Boolean(presetCode)} />
            <Preferences newsletter={newsletter} onNewsletter={setNewsletter} privacy={privacy} onPrivacy={setPrivacy} />
            <ErrorBox message={error} />
            <div className="grid grid-cols-[auto_1fr] gap-2.5">
              <button type="button" onClick={() => setStep(1)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors hover:bg-surface-2 focus-visible:outline">
                <Icon name="arrowLeft" size={17} /> {t('Zurück')}
              </button>
              <button type="submit" disabled={busy || !privacy} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-primary bg-primary px-4 font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 active:translate-y-px disabled:opacity-60 focus-visible:outline">
                {busy ? ct('Einen Moment …') : t('Konto anlegen')}
              </button>
            </div>
            <AuthGoogleButton label={ct('Mit Google registrieren')} onLogin={onLogin} onError={setError} />
          </>
        )}
      </form>
    </FlowFrame>
  );
}

function GoogleCompletion({ pendingId, onLogin }: { pendingId: string; onLogin: (token: string) => void }) {
  const ct = useCommonT();
  const t = useAuthT();
  const [info, setInfo] = useState<{ email: string; name: string; username: string } | null>(null);
  const [fields, setFields] = useState({ username: '', displayName: '', inviteCode: '' });
  const [step, setStep] = useState<1 | 2>(1);
  const [pet, setPet] = useState(STARTER_PETS[0]!);
  const [newsletter, setNewsletter] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ email: string; name: string; username: string }>('/api/auth/google/pending/' + encodeURIComponent(pendingId))
      .then((result) => {
        setInfo(result);
        setFields((current) => ({ ...current, username: result.username, displayName: result.name.split(' ')[0] || result.username }));
      })
      .catch((requestError) => setError((requestError as Error).message));
  }, [pendingId]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ token: string }>('/api/auth/google/complete', {
        method: 'POST',
        body: { pendingId, ...fields, newsletter, acceptPrivacy: privacy, starterPet: pet },
      });
      history.replaceState(null, '', location.pathname);
      onLogin(result.token);
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <FlowFrame>
      <StepHeader step={step} title={t('Fast fertig!')} subtitle={info ? t('Konto für {email} anlegen', { email: info.email }) : t('Google-Konto verbinden')} />
      {!info && !error && <p className="py-8 text-center text-sm text-muted" role="status">{t('Lade dein Google-Konto.')}</p>}
      {error && !info && (
        <>
          <ErrorBox message={error} />
          <Link href="/login" className="mt-4 block text-center text-sm font-semibold text-primary-text">{t('Zurück zur Anmeldung')}</Link>
        </>
      )}
      {info && (
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {step === 1 ? (
            <>
              <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
                <span className="block text-xs font-semibold text-muted">{t('Dein Google-Konto')}</span>
                <span className="mt-1 block font-medium text-ink">{info.email}</span>
              </div>
              <Field label={ct('Benutzername')} id="username" name="username" autoComplete="username" autoCapitalize="none" value={fields.username} onChange={(event) => setFields({ ...fields, username: event.target.value })} hint={ct('3–24 Zeichen: Buchstaben, Zahlen, _ . -')} required />
              <Field label={ct('Anzeigename')} id="nickname" name="nickname" value={fields.displayName} onChange={(event) => setFields({ ...fields, displayName: event.target.value })} required />
              <ErrorBox message={error} />
              <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-primary bg-primary px-4 font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 active:translate-y-px focus-visible:outline">
                {t('Weiter zur Pet-Auswahl')} <Icon name="arrowRight" size={17} />
              </button>
            </>
          ) : (
            <>
              <PetPicker value={pet} onChange={setPet} />
              <InviteCode code={fields.inviteCode} onChange={(inviteCode) => setFields((current) => ({ ...current, inviteCode }))} />
              <Preferences newsletter={newsletter} onNewsletter={setNewsletter} privacy={privacy} onPrivacy={setPrivacy} />
              <ErrorBox message={error} />
              <div className="grid grid-cols-[auto_1fr] gap-2.5">
                <button type="button" onClick={() => setStep(1)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors hover:bg-surface-2 focus-visible:outline">
                  <Icon name="arrowLeft" size={17} /> {t('Zurück')}
                </button>
                <button type="submit" disabled={busy || !privacy} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-primary bg-primary px-4 font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 active:translate-y-px disabled:opacity-60 focus-visible:outline">
                  {busy ? ct('Einen Moment …') : t('Konto anlegen')}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </FlowFrame>
  );
}
