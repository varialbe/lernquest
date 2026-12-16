import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ECONOMY, THEMES, type MeResponse } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { PasskeySettings } from '../../components/PasskeySettings.tsx';
import { Button, Card, Modal, SectionTitle, Toast } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { APP_VERSION, isNative, localRemindersOn, rescheduleReminders, scheduleRecap, setLocalReminders } from '../../lib/native.ts';
import { pushSupported, currentSubscription, enablePush, disablePush } from '../../lib/push.ts';
import { useConfig, useMeMutation } from '../../lib/queries.ts';
import { ChangePassword } from '../../pages/Auth.tsx';
import { Copyright } from '../../pages/Legal.tsx';
import { GOOGLE_G, startGoogle } from '../../lib/google.ts';
import { useLocale, type LocalePreference } from '../../i18n/index.tsx';
import { localizedShopItem, themeName } from '../../i18n/catalog.ts';
import { useProfileT } from '../../i18n/features/profile.ts';

const row = 'flex min-h-12 items-center justify-between gap-4 py-2.5';

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <Card className="divide-y divide-line py-1">{children}</Card>
    </section>
  );
}

function Switch({ checked, label, disabled, onClick }: { checked: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40 ${checked ? 'bg-primary' : 'bg-line-strong'}`}
    >
      <span className={`absolute left-0 top-1 h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-7' : 'translate-x-1'}`} />
    </button>
  );
}

function AccountRows({ me, save, flash }: { me: MeResponse; save: (body: Record<string, unknown>) => Promise<unknown>; flash: (message: string) => void }) {
  const t = useProfileT();
  const { locale } = useLocale();
  const qc = useQueryClient();
  const { data: config } = useConfig();
  const [editEmail, setEditEmail] = useState(false);
  const [email, setEmail] = useState(me.settings.email ?? '');
  const [busy, setBusy] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['me'] });

  useEffect(() => {
    setEmail(me.settings.email ?? '');
  }, [me.settings.email]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('google') === 'linked') flash(t('Google verbunden.'));
    if (params.has('oauthError')) flash(locale === 'de' ? params.get('oauthError')! : 'Google sign-in failed. Please try again.');
    if (params.has('google') || params.has('oauthError')) history.replaceState(null, '', location.pathname);
  }, [flash, locale, t]);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await fn();
      flash(success);
      refresh();
    } catch (error) {
      flash((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const linkGoogle = () =>
    run(async () => {
      const result = await startGoogle('link');
      if (result?.status === 'error') throw new Error(locale === 'de' ? result.message : 'Google sign-in failed. Please try again.');
    }, t('Google verbunden.'));

  return (
    <>
      <div className={row}>
        <div className="min-w-0">
          <span className="font-semibold">{t('E-Mail')}</span>
          <p className="truncate text-sm text-muted">{me.settings.email ?? t('Hinzufügen')}</p>
        </div>
        <button type="button" onClick={() => setEditEmail((open) => !open)} className="shrink-0 rounded-lg px-2 py-1 text-sm font-bold text-primary hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary">
          {editEmail ? t('Abbrechen') : t('Ändern')}
        </button>
      </div>
      {me.settings.email && (
        <div className="pb-3 text-xs font-semibold text-muted">
          {me.settings.emailVerified ? <span className="text-success">✓ {t('Bestätigt')}</span> : <>
            <span className="text-gold-dark">{t('Noch nicht bestätigt')}</span>
            <button type="button" disabled={busy} onClick={() => void run(() => api('/api/auth/verify/resend', { method: 'POST' }), t('Bestätigungsmail gesendet.'))} className="ml-3 font-bold text-primary disabled:opacity-50">
              {t('Bestätigungsmail erneut senden')}
            </button>
          </>}
        </div>
      )}
      {editEmail && (
        <form className="flex gap-2 pb-3" onSubmit={(event) => {
          event.preventDefault();
          void run(() => save({ email }).then(() => setEditEmail(false)), t('Bestätige die neue Adresse über den Link in deiner E-Mail.'));
        }}>
          <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-label={t('E-Mail')} className="min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 py-2 font-semibold outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30" />
          <Button size="sm" disabled={busy}>{t('Änderungen speichern')}</Button>
        </form>
      )}

      {(config?.googleLogin || me.settings.google) && (
        <div className={row}>
          <span className="flex items-center gap-2 font-semibold"><span className="h-5 w-5" dangerouslySetInnerHTML={{ __html: GOOGLE_G }} /> Google</span>
          {me.settings.google ? (
            <button type="button" disabled={busy} onClick={() => confirm(t('Google-Verknüpfung trennen?')) && void run(() => api('/api/me/google', { method: 'DELETE' }), t('Google getrennt.'))} className="rounded-lg px-2 py-1 text-sm font-bold text-muted hover:text-error disabled:opacity-50">{t('Verknüpft · trennen')}</button>
          ) : (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void linkGoogle()}>{t('Verknüpfen')}</Button>
          )}
        </div>
      )}
    </>
  );
}

export function SettingsPanel({ me, onLogout, onLogin }: { me: MeResponse; onLogout: () => void; onLogin: (token: string) => void }) {
  const t = useProfileT();
  const { preference, setPreference, locale } = useLocale();
  const save = useMeMutation((body: Record<string, unknown>) => api<MeResponse>('/api/me/settings', { method: 'PATCH', body }));
  const { data: config } = useConfig();
  const [displayName, setDisplayName] = useState(me.user.displayName);
  const [push, setPush] = useState<boolean | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const themes = ['default', ...me.inventory.filter((item) => item.startsWith('theme:')).map((item) => item.slice(6))];
  const frames = me.inventory.filter((item) => item.startsWith('frame:')).map((item) => item.slice(6));
  const browserCanPush = pushSupported();
  const canRemind = isNative || (browserCanPush && !!config?.vapidPublicKey);
  const reminderHint = canRemind
    ? t('Abend-Erinnerungen und Lern-Updates auf diesem Gerät.')
    : isNative
      ? t('Mitteilungen auf diesem Gerät nicht verfügbar.')
      : !browserCanPush && /iPhone|iPad/.test(navigator.userAgent)
        ? t('iPhone: LernQuest zum Home-Bildschirm hinzufügen, um Erinnerungen zu aktivieren.')
        : t('Mitteilungen werden von diesem Browser nicht unterstützt.');

  useEffect(() => setDisplayName(me.user.displayName), [me.user.displayName]);
  useEffect(() => {
    if (isNative) setPush(localRemindersOn());
    else void currentSubscription().then((subscription) => setPush(!!subscription));
  }, []);

  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3000);
  };
  const update = async (body: Record<string, unknown>, success = t('Einstellungen gespeichert.')) => {
    try {
      await save.mutateAsync(body);
      flash(success);
      return true;
    } catch (error) {
      flash((error as Error).message);
      return false;
    }
  };
  const toggleReminders = async () => {
    try {
      if (isNative) {
        await setLocalReminders(!push);
        if (!push) await rescheduleReminders(me.stats);
        await scheduleRecap(!push && me.settings.weeklyRecap, true);
      } else if (push) await disablePush();
      else if (config?.vapidPublicKey) await enablePush(config.vapidPublicKey);
      setPush(!push);
      flash(!push ? t('Erinnerung aktiviert') : t('Erinnerung aus'));
    } catch (error) {
      flash((error as Error).message);
    }
  };

  const rowClass = `${row} flex-wrap sm:flex-nowrap`;
  return (
    <div className="space-y-5">
      <SettingsSection title={t('Konto')}>
        <form className={`${rowClass} items-end`} onSubmit={(event) => { event.preventDefault(); void update({ displayName }); }}>
          <label className="min-w-0 flex-1 basis-full sm:basis-auto">
            <span className="block font-semibold">{t('Anzeigename')}</span>
            <span className="mt-0.5 block text-sm text-muted">{t('So wirst du anderen angezeigt.')}</span>
            <input maxLength={40} required value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-2 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 font-semibold outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30" />
          </label>
          <Button size="sm" className="w-full sm:w-auto" disabled={save.isPending || displayName.trim() === me.user.displayName}>{t('Änderungen speichern')}</Button>
        </form>
        <AccountRows me={me} save={(body) => save.mutateAsync(body)} flash={flash} />
      </SettingsSection>

      <SettingsSection title={t('Darstellung')}>
        <div className={rowClass}>
          <span className="font-semibold">{t('Tagesziel')}</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('Tagesziel')}>
            {ECONOMY.dailyGoalOptions.map((goal) => (
              <button type="button" key={goal} aria-pressed={me.stats.dailyGoal === goal} onClick={() => void update({ dailyGoal: goal })} disabled={save.isPending} className={`min-h-10 rounded-[10px] border px-3 font-mono text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${me.stats.dailyGoal === goal ? 'border-primary bg-primary text-white' : 'border-line bg-surface hover:bg-surface-2'}`}>{goal} XP</button>
            ))}
          </div>
        </div>
        <div className={rowClass}>
          <span className="font-semibold">{t('Farbschema')}</span>
          <div className="flex gap-2" role="group" aria-label={t('Farbschema')}>
            {themes.map((theme) => (
              <button type="button" key={theme} aria-label={themeName(theme, locale)} aria-pressed={me.settings.theme === theme} onClick={() => void update({ theme })} className={`h-9 w-9 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${me.settings.theme === theme ? 'border-ink ring-2 ring-primary/40 ring-offset-2 ring-offset-surface' : 'border-line'}`} style={{ backgroundColor: THEMES[theme]?.primary }} />
            ))}
          </div>
        </div>
        {frames.length > 0 && <div className={rowClass}>
          <span className="font-semibold">{t('Profilrahmen')}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!me.settings.frame} onClick={() => void update({ frame: null })} className={`min-h-9 rounded-[10px] border px-3 text-sm font-bold ${!me.settings.frame ? 'border-primary bg-primary-soft text-primary-text' : 'border-line'}`}>{t('Ohne')}</button>
            {frames.map((frame) => <button type="button" key={frame} aria-pressed={me.settings.frame === frame} onClick={() => void update({ frame })} className={`min-h-9 rounded-[10px] border px-3 text-sm font-bold ${me.settings.frame === frame ? 'border-primary bg-primary-soft text-primary-text' : 'border-line'}`}>{localizedShopItem(`frame:${frame}`, locale)?.name}</button>)}
          </div>
        </div>}
        <div className={rowClass}>
          <span className="font-semibold">{t('Töne')}</span>
          <Switch label={t('Töne')} checked={me.settings.soundOn} onClick={() => void update({ soundOn: !me.settings.soundOn })} />
        </div>
      </SettingsSection>

      <SettingsSection title={t('Benachrichtigungen')}>
        <div className={rowClass}>
          <div className="min-w-0">
            <span className="font-semibold">{t('Mitteilungen')}</span>
            <p className="mt-0.5 max-w-xl text-sm text-muted">{reminderHint}</p>
          </div>
          <Switch label={t('Mitteilungen')} checked={!!push} disabled={!canRemind || push === null} onClick={() => void toggleReminders()} />
        </div>
        {push && <div className={rowClass}>
          <div className="min-w-0">
            <span className="font-semibold">{t('Wochenrückblick')}</span>
            <p className="mt-0.5 max-w-xl text-sm text-muted">{t('Sonntags um 18 Uhr: XP, Trefferquote, wackelige Konzepte und fällige Wiederholungen.')}</p>
          </div>
          <Switch label={t('Wochenrückblick')} checked={me.settings.weeklyRecap} onClick={() => {
            const enabled = !me.settings.weeklyRecap;
            void update({ weeklyRecap: enabled }).then((saved) => { if (saved && isNative) void scheduleRecap(enabled, true).catch(() => {}); });
          }} />
        </div>}
        <div className={rowClass}>
          <div className="min-w-0">
            <span className="font-semibold">{t('Newsletter')}</span>
            {me.settings.newsletter === 'pending' && <p className="mt-0.5 text-sm text-muted">{t('Wartet auf deine Bestätigung.')}</p>}
            {me.settings.newsletter === 'confirmed' && <p className="mt-0.5 text-sm text-muted">{t('Bestätigt · an {email}', { email: me.settings.email ?? '' })}</p>}
          </div>
          <Switch
            label={t('Newsletter')}
            checked={me.settings.newsletter !== 'none'}
            onClick={() => {
              if (me.settings.newsletter !== 'none') void update({ newsletter: false }, t('Newsletter abbestellt.'));
              else if (me.settings.email) void update({ newsletter: true }, t('Fast geschafft: Bestätige den Newsletter in deinem Postfach.'));
              else flash(t('Bitte zuerst eine E-Mail-Adresse hinzufügen.'));
            }}
          />
        </div>
      </SettingsSection>

      <SettingsSection title={t('Sicherheit')}>
        <PasskeySettings row={row} flash={flash} />
        <button type="button" className={`${rowClass} w-full text-left font-semibold hover:text-primary`} onClick={() => setPasswordOpen(true)}>
          <span>{me.settings.hasPassword ? t('Passwort ändern') : t('Passwort festlegen')}</span><Icon name="chevronRight" className="text-muted" />
        </button>
        {me.user.role === 'admin' && <Link href="/admin" className={`${rowClass} font-semibold text-primary`}><span>{t('Admin-Bereich')}</span><Icon name="chevronRight" /></Link>}
        <div className={rowClass}><span className="font-semibold">{t('App-Version')}</span><span className="font-mono text-sm text-muted">{APP_VERSION}</span></div>
        <button type="button" className={`${rowClass} w-full text-left font-semibold text-error hover:bg-error-soft`} onClick={() => confirm(t('Konto wirklich abmelden?')) && void api('/api/auth/logout', { method: 'POST' }).finally(onLogout)}>
          <span>{t('Abmelden')}</span><Icon name="logout" />
        </button>
      </SettingsSection>

      <SettingsSection title={t('Sprache')}>
        <div className={rowClass}>
          <label htmlFor="locale-preference" className="font-semibold">{t('Sprache')}</label>
          <select
            id="locale-preference"
            value={preference}
            disabled={save.isPending}
            onChange={async (event) => {
              const next = event.target.value as LocalePreference;
              const previous = preference;
              setPreference(next);
              try {
                await save.mutateAsync({ locale: next === 'auto' ? null : next });
                flash(t('Einstellungen gespeichert.'));
              } catch (error) {
                setPreference(previous);
                flash((error as Error).message);
              }
            }}
            className="min-h-10 rounded-[10px] border border-line bg-surface px-3 font-semibold outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <option value="auto">{t('Automatisch')}</option>
            <option value="de">{t('Deutsch')}</option>
            <option value="en">{t('Englisch')}</option>
          </select>
        </div>
      </SettingsSection>

      <Copyright className="pt-2" />
      <Modal open={passwordOpen} onClose={() => setPasswordOpen(false)} titleText={me.settings.hasPassword ? t('Passwort ändern') : t('Passwort festlegen')}>
        <div className="-mx-5 -mb-6 max-h-[80dvh] overflow-y-auto">
          <ChangePassword username={me.user.username} forced={!me.settings.hasPassword} onDone={(token) => { setPasswordOpen(false); onLogin(token); }} />
        </div>
      </Modal>
      <Toast message={toast} />
    </div>
  );
}
