import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import type { LiveJoinRes, LiveSnapshot } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { PublicPage } from '../components/PublicPage.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, Card, Spinner } from '../components/ui.tsx';
import { GuestCodeForm } from '../features/live/GuestCodeForm.tsx';
import { GuestLobby } from '../features/live/GuestLobby.tsx';
import { GuestRound } from '../features/live/GuestRound.tsx';
import {
  clearGuestSession,
  isValidRoomCode,
  loadGuestSession,
  saveGuestSession,
  type StoredGuestSession,
} from '../features/live/live.ts';
import { useLiveRoom } from '../features/live/useLiveRoom.ts';
import { useLiveT } from '../i18n/features/live.ts';
import { api, ApiError } from '../lib/api.ts';

const inFlightJoins = new Map<string, Promise<StoredGuestSession & { snapshot: LiveSnapshot }>>();

async function performJoin(code: string): Promise<StoredGuestSession & { snapshot: LiveSnapshot }> {
  const saved = loadGuestSession(code);
  try {
    const res = await api<LiveJoinRes>(`/api/live/${code}/join`, {
      method: 'POST',
      body: saved ? { playerKey: saved.playerKey } : {},
    });
    const nextSession: StoredGuestSession = {
      code,
      playerId: res.playerId,
      playerKey: res.playerKey,
      alias: res.alias,
      answers: saved?.answers ?? {},
    };
    saveGuestSession(nextSession);
    return { ...nextSession, snapshot: res.snapshot };
  } catch (err) {
    if (saved && err instanceof ApiError && err.code === 'invalid_player_key') {
      clearGuestSession(code);
      const fresh = await api<LiveJoinRes>(`/api/live/${code}/join`, {
        method: 'POST',
        body: {},
      });
      const nextSession: StoredGuestSession = {
        code,
        playerId: fresh.playerId,
        playerKey: fresh.playerKey,
        alias: fresh.alias,
        answers: {},
      };
      saveGuestSession(nextSession);
      return { ...nextSession, snapshot: fresh.snapshot };
    }
    throw err;
  }
}

function joinRoomOnce(code: string): Promise<StoredGuestSession & { snapshot: LiveSnapshot }> {
  const existing = inFlightJoins.get(code);
  if (existing) return existing;
  const promise = performJoin(code).finally(() => {
    if (inFlightJoins.get(code) === promise) inFlightJoins.delete(code);
  });
  inFlightJoins.set(code, promise);
  return promise;
}

function joinErrorMessage(err: unknown, t: ReturnType<typeof useLiveT>): string {
  if (err instanceof ApiError) {
    if (err.code === 'room_gone') return t('Dieser Raum ist nicht mehr aktiv oder der Code stimmt nicht.');
    if (err.code === 'room_started') return t('Diese Runde hat schon begonnen.');
    if (err.code === 'room_full') return t('Dieser Raum ist voll.');
    return err.message;
  }
  return t('Dieser Raum ist nicht mehr aktiv oder der Code stimmt nicht.');
}

export default function LiveJoin({ publicPage = false }: { publicPage?: boolean }) {
  const t = useLiveT();
  const [, navigate] = useLocation();
  const params = useParams<{ code?: string }>();
  const code = params.code?.trim() ?? '';

  const [session, setSession] = useState<StoredGuestSession | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<LiveSnapshot | null>(null);
  const [joining, setJoining] = useState<boolean>(Boolean(code));
  const [joinError, setJoinError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setSession(null);
    setInitialSnapshot(null);
    setJoinError(null);
    setSubmitError(null);

    if (!code) {
      setJoining(false);
      return;
    }
    if (!isValidRoomCode(code)) {
      setJoining(false);
      setJoinError(t('Bitte gib einen 6-stelligen Zahlencode ein.'));
      return;
    }

    let alive = true;
    setJoining(true);

    joinRoomOnce(code)
      .then(({ snapshot: snap, ...nextSession }) => {
        if (!alive) return;
        setSession(nextSession);
        setInitialSnapshot(snap);
      })
      .catch((err) => {
        if (!alive) return;
        setJoinError(joinErrorMessage(err, t));
      })
      .finally(() => {
        if (alive) setJoining(false);
      });
    return () => {
      alive = false;
    };
  }, [code, t]);

  const { snapshot, clockOffsetMs, connection, syncNow, applySnapshot } = useLiveRoom(
    session ? session.code : null,
    initialSnapshot,
  );

  useEffect(() => {
    setSubmitError(null);
  }, [snapshot?.round, snapshot?.phase]);

  const submitAnswer = useCallback(
    async (round: number, selected: string[]) => {
      if (!session || submitting) return;
      setSubmitting(true);
      setSubmitError(null);
      try {
        const res = await api<{ accepted: true; snapshot: LiveSnapshot }>(`/api/live/${session.code}/answer`, {
          method: 'POST',
          body: { playerKey: session.playerKey, round, selected },
        });
        const updated: StoredGuestSession = {
          ...session,
          answers: {
            ...session.answers,
            [round]: { selected, submitted: true },
          },
        };
        saveGuestSession(updated);
        setSession(updated);
        applySnapshot(res.snapshot);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'already_answered') {
          const updated: StoredGuestSession = {
            ...session,
            answers: {
              ...session.answers,
              [round]: { selected, submitted: true },
            },
          };
          saveGuestSession(updated);
          setSession(updated);
          syncNow();
        } else {
          setSubmitError(err instanceof Error ? err.message : null);
          syncNow();
        }
      } finally {
        setSubmitting(false);
      }
    },
    [session, submitting, applySnapshot, syncNow],
  );

  let content: React.ReactNode;

  if (!code) {
    content = <GuestCodeForm onJoinCode={(c) => navigate(`/live/${c}`)} />;
  } else if (joining) {
    content = <Spinner label={t('Trete bei …')} />;
  } else if (joinError || !session || !snapshot) {
    content = (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-6">
        <Card className="space-y-4 p-5 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[12px] border border-error/30 bg-error-soft text-error-text">
            <Icon name="alert" size={22} />
          </div>
          <p className="text-base font-semibold text-ink">
            {joinError ?? t('Dieser Raum ist nicht mehr aktiv oder der Code stimmt nicht.')}
          </p>
          <Button full onClick={() => navigate('/live')}>
            {t('Anderen Code eingeben')}
          </Button>
        </Card>
        <p className="text-center">
          <Link href="/" className="text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
            {t('LernQuest ausprobieren')}
          </Link>
        </p>
      </div>
    );
  } else if (snapshot.phase === 'closed' || connection === 'gone') {
    content = (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-6">
        <Card className="space-y-4 p-5 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-surface-2 text-muted">
            <Icon name="live" size={22} />
          </div>
          <h1 className="font-display text-xl font-bold text-ink">{t('Raum beendet')}</h1>
          <p className="text-sm text-muted">{t('Raum wurde geschlossen.')}</p>
          <Button variant="secondary" full onClick={() => navigate('/live')}>
            {t('Anderen Code eingeben')}
          </Button>
        </Card>
        <p className="text-center">
          <Link href="/" className="text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
            {t('LernQuest ausprobieren')}
          </Link>
        </p>
      </div>
    );
  } else if (snapshot.phase === 'lobby') {
    content = (
      <GuestLobby
        alias={session.alias}
        snapshot={snapshot}
        connection={connection}
        onRetryConnection={syncNow}
      />
    );
  } else {
    const roundRecord = session.answers[snapshot.round];
    content = (
      <GuestRound
        alias={session.alias}
        snapshot={snapshot}
        clockOffsetMs={clockOffsetMs}
        connection={connection}
        submittedSelection={roundRecord?.submitted ? roundRecord.selected : null}
        submitting={submitting}
        submitError={submitError}
        onSubmitAnswer={(r, sel) => void submitAnswer(r, sel)}
        onRetryConnection={syncNow}
      />
    );
  }

  return publicPage ? <PublicPage>{content}</PublicPage> : <Page focus>{content}</Page>;
}
