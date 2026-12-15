import { useState, type FormEvent } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Button, Card } from '../../components/ui.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { isValidRoomCode, normalizeRoomCode } from './live.ts';

export function GuestCodeForm({ onJoinCode }: { onJoinCode: (code: string) => void }) {
  const t = useLiveT();
  const [rawCode, setRawCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const code = normalizeRoomCode(rawCode);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidRoomCode(code)) {
      setError(t('Bitte gib einen 6-stelligen Zahlencode ein.'));
      return;
    }
    setError(null);
    onJoinCode(code);
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5 py-4">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-primary/25 bg-primary-soft text-primary">
          <Icon name="live" size={20} />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            {t('Live-Challenge')}
          </h1>
          <p className="text-sm text-muted">{t('Code vom Beamer eingeben')}</p>
        </div>
      </div>

      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">
              {t('6-stelligen Raumcode eingeben')}
            </span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              autoFocus
              value={code}
              onChange={(e) => {
                setRawCode(normalizeRoomCode(e.target.value));
                if (error) setError(null);
              }}
              placeholder="000000"
              aria-label={t('6-stelligen Raumcode eingeben')}
              className="w-full rounded-[12px] border border-line-strong bg-surface-2 px-4 py-3.5 text-center font-mono text-3xl font-bold tracking-[0.22em] text-ink outline-none placeholder:text-muted/45 focus:border-primary"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-[10px] border border-error/30 bg-error-soft px-3 py-2 text-sm font-medium text-error-text">
              {error}
            </p>
          )}

          <Button type="submit" size="lg" full disabled={code.length < 6}>
            <span>{t('Beitreten')}</span>
            <Icon name="arrowRight" size={18} />
          </Button>
        </form>
      </Card>

      <div className="space-y-3 text-center text-sm text-muted">
        <p>
          {t('Keine Anmeldung. Deine Antworten werden nach der Runde gelöscht.')}{' '}
          <Link href="/datenschutz" className="font-medium text-primary-text hover:underline">
            {t('Hinweise zum Datenschutz')}
          </Link>
        </p>
        <p>
          <Link href="/" className="text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
            {t('LernQuest ausprobieren')}
          </Link>
        </p>
      </div>
    </div>
  );
}
