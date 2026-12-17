import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { JoinSpaceResponse } from '@lernquest/shared';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { PublicPage } from '../../components/PublicPage.tsx';
import { Page } from '../../components/Shell.tsx';
import { Button, Card, EmptyState, Spinner } from '../../components/ui.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { api, ApiError } from '../../lib/api.ts';
import { clearPendingJoinToken, savePendingJoinToken } from './engineModel.ts';
import { useJoinPreview } from './queries.ts';

function JoinContent({ token, authenticated }: { token: string; authenticated: boolean }) {
  const t = useEngineT();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const cleanToken = token.trim();
  const { data, isLoading, error } = useJoinPreview(cleanToken);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (!authenticated && data && cleanToken) {
      savePendingJoinToken(cleanToken);
    }
  }, [authenticated, data, cleanToken]);

  useEffect(() => {
    if (error && (error as ApiError).status !== 429) {
      clearPendingJoinToken();
    }
  }, [error]);

  const joinMutation = useMutation({
    mutationFn: () => api<JoinSpaceResponse>(`/api/join/${encodeURIComponent(cleanToken)}`, { method: 'POST', body: {} }),
    onSuccess: async (res) => {
      clearPendingJoinToken();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['spaces'] }),
        qc.invalidateQueries({ queryKey: ['me'] }),
        qc.invalidateQueries({ queryKey: ['path'] }),
        qc.invalidateQueries({ queryKey: ['knowledge'] }),
        qc.invalidateQueries({ queryKey: ['cards'] }),
        qc.invalidateQueries({ queryKey: ['mastery'] }),
        qc.invalidateQueries({ queryKey: ['duels'] }),
        qc.invalidateQueries({ queryKey: ['lb'] }),
        qc.invalidateQueries({ queryKey: ['discover'] }),
      ]);
      navigate(`/bereich?joined=${encodeURIComponent(res.spaceId)}`);
    },
    onError: (err) => setJoinError((err as Error).message),
  });

  if (!cleanToken) {
    return (
      <EmptyState
        icon={<Icon name="link" size={22} />}
        title={t('Ungültiger Einladungslink')}
        description={t('Dieser Einladungslink ist ungültig oder wurde vom Besitzer erneuert.')}
        action={
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-2"
          >
            {t('Zur Startseite')}
          </Link>
        }
      />
    );
  }

  if (isLoading) {
    return <Spinner label={t('Prüfe Einladungslink …')} />;
  }

  if (error || !data) {
    const isRateLimited = error instanceof ApiError && error.status === 429;
    return (
      <EmptyState
        icon={<Icon name={isRateLimited ? 'clock' : 'alert'} size={22} />}
        title={isRateLimited ? t('Zu viele Anfragen – bitte warte einen Moment.') : t('Ungültiger Einladungslink')}
        description={!isRateLimited ? t('Dieser Einladungslink ist ungültig oder wurde vom Besitzer erneuert.') : undefined}
        action={
          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-2"
          >
            {t('Zur Startseite')}
          </Link>
        }
      />
    );
  }

  return (
    <Card className="mx-auto max-w-lg p-6">
      <div className="flex items-center gap-2.5 text-primary-text">
        <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-primary/25 bg-primary-soft">
          <Icon name="users" size={20} />
        </span>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider">
          {authenticated ? t('Wissensbereich beitreten?') : t('Einladung zum Wissensbereich')}
        </p>
      </div>

      <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink">{data.spaceName}</h1>
      <p className="mt-1 text-sm font-medium text-muted">{t('von {name}', { name: data.ownerName })}</p>

      <div className="mt-4 rounded-[12px] border border-line bg-surface-2/70 p-3.5 text-sm leading-6 text-muted">
        {t(
          'Als Mitglied siehst und lernst du die Fächer, Vorlesungen und Fragen in diesem Bereich. Andere Mitglieder sehen deinen Anzeigenamen, XP, Streak und deine Rangliste. Ein Beitritt gibt kein eigenes Upload-Recht.',
        )}
      </div>

      {joinError && (
        <p role="alert" className="mt-3 rounded-[10px] border border-error/30 bg-error-soft px-3 py-2 text-sm text-error-text">
          {joinError}
        </p>
      )}

      {authenticated ? (
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            full
            disabled={joinMutation.isPending}
            onClick={() => joinMutation.mutate()}
          >
            {joinMutation.isPending ? t('Wird beigetreten …') : t('Jetzt beitreten')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            full
            disabled={joinMutation.isPending}
            onClick={() => {
              clearPendingJoinToken();
              navigate('/bereich');
            }}
          >
            {t('Abbrechen')}
          </Button>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            full
            onClick={() => {
              savePendingJoinToken(cleanToken);
              navigate('/login');
            }}
          >
            {t('Anmelden & beitreten')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            full
            onClick={() => {
              savePendingJoinToken(cleanToken);
              navigate('/register');
            }}
          >
            {t('Konto erstellen')}
          </Button>
        </div>
      )}
    </Card>
  );
}

export default function JoinPage({ token, authenticated }: { token: string; authenticated: boolean }) {
  const t = useEngineT();

  if (!authenticated) {
    return (
      <PublicPage width="normal">
        <header className="mb-8 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg text-ink focus-visible:outline">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary text-on-primary">
              <Icon name="path" size={19} />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">LernQuest</span>
          </Link>
        </header>
        <JoinContent token={token} authenticated={false} />
      </PublicPage>
    );
  }

  return (
    <Page
      width="narrow"
      title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Wissensbereich')}</h1>}
    >
      <div className="py-4">
        <JoinContent token={token} authenticated />
      </div>
    </Page>
  );
}
