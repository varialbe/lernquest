import { useState } from 'react';
import { useLocation } from 'wouter';
import { useLocale } from '../../i18n/index.tsx';
import { useCommonT } from '../../i18n/common.ts';
import { GOOGLE_G, exchangeGoogleCode, startGoogle } from '../../lib/google.ts';
import { useConfig } from '../../lib/queries.ts';

export function AuthGoogleButton({ label, onLogin, onError }: { label: string; onLogin: (token: string) => void; onError: (message: string) => void }) {
  const { locale } = useLocale();
  const ct = useCommonT();
  const { data: cfg } = useConfig();
  const [, navigate] = useLocation();
  const [busy, setBusy] = useState(false);

  if (!cfg?.googleLogin) return null;

  const go = async () => {
    setBusy(true);
    try {
      const result = await startGoogle('login');
      if (!result) return;
      if (result.status === 'code') onLogin(await exchangeGoogleCode(result.code));
      else if (result.status === 'pending') navigate('/register?google=' + encodeURIComponent(result.pendingId));
      else if (result.status === 'error') onError(locale === 'en' ? ct('Die Google-Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.') : result.message);
      else if (result.status === 'expired') onError(ct('Google-Anmeldung abgelaufen – bitte nochmal.'));
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="my-1 flex items-center gap-3 text-xs font-semibold text-muted">
        <span className="h-px flex-1 bg-line" />{ct('oder')}<span className="h-px flex-1 bg-line" />
      </div>
      <button
        type="button"
        onClick={() => void go()}
        disabled={busy}
        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-line-strong bg-surface px-4 font-semibold text-ink transition-colors hover:bg-surface-2 disabled:opacity-60 focus-visible:outline"
      >
        <span dangerouslySetInnerHTML={{ __html: GOOGLE_G }} />
        {busy ? ct('Einen Moment …') : label}
      </button>
    </>
  );
}
