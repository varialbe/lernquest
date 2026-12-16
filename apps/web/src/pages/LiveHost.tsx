import { useCallback, useEffect, useState } from 'react';
import { Link } from 'wouter';
import type { CreateLiveRoomRes, LiveSnapshot } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, Modal, Spinner } from '../components/ui.tsx';
import { HostLobby } from '../features/live/HostLobby.tsx';
import { HostPreparation } from '../features/live/HostPreparation.tsx';
import { HostStage } from '../features/live/HostStage.tsx';
import {
  clearHostSession,
  DEFAULT_DURATION_SEC,
  loadHostSession,
  saveHostSession,
} from '../features/live/live.ts';
import { useLiveRoom } from '../features/live/useLiveRoom.ts';
import { useLiveT } from '../i18n/features/live.ts';
import { api, ApiError } from '../lib/api.ts';

export default function LiveHost() {
  const t = useLiveT();
  const [hostSession, setHostSession] = useState<{ code: string; hostKey: string } | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<LiveSnapshot | null>(null);
  const [durationSec, setDurationSec] = useState<number>(DEFAULT_DURATION_SEC);
  const [restoring, setRestoring] = useState<boolean>(() => Boolean(loadHostSession()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const saved = loadHostSession();
    if (!saved) {
      setRestoring(false);
      return;
    }
    let alive = true;
    api<LiveSnapshot>(`/api/live/${saved.code}/host-state`)
      .then((snap) => {
        if (!alive) return;
        if (snap.phase === 'closed') {
          clearHostSession();
        } else {
          setHostSession(saved);
          setInitialSnapshot(snap);
          setDurationSec(snap.durationSec);
        }
      })
      .catch(() => {
        if (alive) clearHostSession();
      })
      .finally(() => {
        if (alive) setRestoring(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const { snapshot: liveSnapshot, clockOffsetMs, connection, syncNow, applySnapshot } = useLiveRoom(
    hostSession?.code ?? null,
    initialSnapshot,
    'host',
  );
  const snapshot = liveSnapshot as LiveSnapshot | null;

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* Vollbild nicht unterstützt */
    }
  }, []);

  const createRoom = useCallback(async (questionIds: string[], roundDurationSec: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<CreateLiveRoomRes>('/api/live/rooms', {
        method: 'POST',
        body: { questionIds },
      });
      saveHostSession({ code: res.code, hostKey: res.hostKey });
      setDurationSec(roundDurationSec);
      setInitialSnapshot(res.snapshot);
      setHostSession({ code: res.code, hostKey: res.hostKey });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Raum konnte nicht erstellt werden.') as string);
    } finally {
      setBusy(false);
    }
  }, [t]);

  const runAction = useCallback(
    async (endpoint: 'start' | 'reveal' | 'next', extra: Record<string, unknown> = {}) => {
      if (!hostSession || busy) return;
      setBusy(true);
      setError(null);
      try {
        const next = await api<LiveSnapshot>(`/api/live/${hostSession.code}/${endpoint}`, {
          method: 'POST',
          body: { hostKey: hostSession.hostKey, ...extra },
        });
        applySnapshot(next);
      } catch (err) {
        if (err instanceof ApiError && err.status === 410) {
          clearHostSession();
          setHostSession(null);
          setInitialSnapshot(null);
        } else {
          setError(err instanceof Error ? err.message : null);
        }
      } finally {
        setBusy(false);
      }
    },
    [hostSession, busy, applySnapshot],
  );

  const closeRoom = useCallback(async () => {
    if (!hostSession) return;
    setBusy(true);
    try {
      await api(`/api/live/${hostSession.code}/close`, {
        method: 'POST',
        body: { hostKey: hostSession.hostKey },
      });
    } catch {
      /* Raum ggf. bereits beendet */
    } finally {
      clearHostSession();
      setConfirmLeave(false);
      setHostSession(null);
      setInitialSnapshot(null);
      setBusy(false);
    }
  }, [hostSession]);

  const resetToPrep = useCallback(() => {
    clearHostSession();
    setHostSession(null);
    setInitialSnapshot(null);
    setError(null);
  }, []);

  // Tastatursteuerung: Leertaste oder Pfeil rechts für nächsten Schritt
  useEffect(() => {
    if (!snapshot || !hostSession || confirmLeave) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== ' ' && e.key !== 'ArrowRight') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'A') return;
      if (e.key === ' ' && tag === 'BUTTON') return;
      if (busy) return;

      if (snapshot.phase === 'lobby') {
        e.preventDefault();
        void runAction('start', { durationSec });
      } else if (snapshot.phase === 'question') {
        e.preventDefault();
        void runAction('reveal');
      } else if (snapshot.phase === 'revealed') {
        e.preventDefault();
        void runAction('next', { durationSec });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot, hostSession, confirmLeave, busy, durationSec, runAction]);

  const topLeft = hostSession && snapshot && snapshot.phase !== 'finished' ? (
    <button
      type="button"
      onClick={() => setConfirmLeave(true)}
      className="inline-flex items-center gap-1.5 rounded-[10px] px-2 py-1 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink"
    >
      <Icon name="chevronLeft" size={18} />
      <span>{t('Live-Challenge')}</span>
    </button>
  ) : (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 rounded-[10px] px-2 py-1 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink"
    >
      <Icon name="chevronLeft" size={18} />
      <span>{t('Zurück zur Übersicht')}</span>
    </Link>
  );

  return (
    <Page focus width="full" topLeft={topLeft}>
      <div className="w-full [[class~=max-w-xl]>&]:relative [[class~=max-w-xl]>&]:left-1/2 [[class~=max-w-xl]>&]:w-[min(calc(100vw-2rem),1280px)] [[class~=max-w-xl]>&]:-translate-x-1/2">
        {restoring ? (
          <Spinner label={t('Live-Challenge')} />
        ) : !hostSession || !snapshot || snapshot.phase === 'closed' ? (
          <HostPreparation busy={busy} error={error} onCreateRoom={createRoom} />
        ) : snapshot.phase === 'lobby' ? (
          <HostLobby
            snapshot={snapshot}
            connection={connection}
            busy={busy}
            onStart={() => void runAction('start', { durationSec })}
            onRetryConnection={syncNow}
            onToggleFullscreen={() => void toggleFullscreen()}
            isFullscreen={isFullscreen}
            onRequestLeave={() => setConfirmLeave(true)}
          />
        ) : (
          <HostStage
            snapshot={snapshot}
            clockOffsetMs={clockOffsetMs}
            connection={connection}
            busy={busy}
            isFullscreen={isFullscreen}
            onReveal={() => void runAction('reveal')}
            onNext={() => void runAction('next', { durationSec })}
            onResetToPrep={resetToPrep}
            onRetryConnection={syncNow}
            onToggleFullscreen={() => void toggleFullscreen()}
            onRequestLeave={() => setConfirmLeave(true)}
          />
        )}
      </div>

      <Modal
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title={t('Live-Session beenden?')}
        size="sm"
      >
        <p className="text-sm leading-relaxed text-muted">
          {t('Alle Teilnehmenden werden getrennt und die Antworten der Runde verfallen.')}
        </p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirmLeave(false)}>
            {t('Weiterlaufen lassen')}
          </Button>
          <Button variant="error" disabled={busy} onClick={() => void closeRoom()}>
            {t('Session beenden')}
          </Button>
        </div>
      </Modal>
    </Page>
  );
}
