import { Link } from 'wouter';
import type { LiveSnapshot } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Card, Pill } from '../../components/ui.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { ConnectionBadge } from './ConnectionBadge.tsx';
import { formatCodeSpaced } from './live.ts';
import type { LiveConnectionState } from './useLiveRoom.ts';

export function GuestLobby({
  alias,
  snapshot,
  connection,
  onRetryConnection,
}: {
  alias: string;
  snapshot: LiveSnapshot;
  connection: LiveConnectionState;
  onRetryConnection: () => void;
}) {
  const t = useLiveT();
  const countLabel =
    snapshot.playerCount === 1
      ? t('1 teilnehmende Person')
      : t('{count} Teilnehmende', { count: snapshot.playerCount });

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-[8px] border border-line bg-surface px-2.5 py-1 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatCodeSpaced(snapshot.code)}
          </span>
          <Pill tone="primary">{countLabel}</Pill>
        </div>
        <ConnectionBadge state={connection} onRetry={onRetryConnection} />
      </div>

      <Card className="space-y-4 p-5 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border border-primary/25 bg-primary-soft text-primary">
          <Icon name="user" size={24} />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t('Dein Name für diese Runde')}
          </p>
          <h1 data-testid="guest-alias" className="mt-1 font-display text-2xl font-bold text-ink">
            {alias}
          </h1>
        </div>
        <div className="border-t border-line pt-4">
          <p className="text-base font-semibold text-ink">{t('Warte auf den Start …')}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {t('Schau gleich auf den Beamer – sobald gestartet wird, erscheint die Frage hier.')}
          </p>
        </div>
      </Card>

      <p className="text-center text-xs leading-relaxed text-muted">
        {t('Keine Anmeldung. Deine Antworten werden nach der Runde gelöscht.')}{' '}
        <Link href="/datenschutz" className="font-medium text-primary-text hover:underline">
          {t('Hinweise zum Datenschutz')}
        </Link>
      </p>
    </div>
  );
}
