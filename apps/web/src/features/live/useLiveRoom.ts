import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveSnapshot } from '@lernquest/shared';
import { api, ApiError } from '../../lib/api.ts';
import { computeClockOffset } from './live.ts';

export type LiveConnectionState = 'connecting' | 'live' | 'polling' | 'reconnecting' | 'offline' | 'gone';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';
const HEARTBEAT_TIMEOUT_MS = 22_000;
const POLL_INTERVAL_MS = 2_000;

function isOpenPhase(phase: LiveSnapshot['phase'] | undefined): boolean {
  return phase === 'lobby' || phase === 'question' || phase === 'revealed';
}

export function useLiveRoom(code: string | null, initialSnapshot: LiveSnapshot | null = null) {
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(initialSnapshot);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(() =>
    initialSnapshot ? computeClockOffset(initialSnapshot.serverTime) : 0,
  );
  const [connection, setConnection] = useState<LiveConnectionState>(() =>
    code ? (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting') : 'connecting',
  );

  const phaseRef = useRef<LiveSnapshot['phase'] | undefined>(initialSnapshot?.phase);
  const lastEventAtRef = useRef<number>(Date.now());
  const esRef = useRef<EventSource | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const closeStream = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  }, []);

  const applySnapshot = useCallback((next: LiveSnapshot) => {
    if (!mountedRef.current) return;
    lastEventAtRef.current = Date.now();
    phaseRef.current = next.phase;
    setClockOffsetMs(computeClockOffset(next.serverTime));
    setSnapshot((prev) => {
      if (
        prev &&
        prev.code === next.code &&
        prev.phase === next.phase &&
        prev.round === next.round &&
        prev.playerCount === next.playerCount &&
        prev.answeredCount === next.answeredCount &&
        prev.deadline === next.deadline &&
        Boolean(prev.result) === Boolean(next.result)
      ) {
        return next;
      }
      return next;
    });
    if (!isOpenPhase(next.phase)) {
      stopPolling();
      closeStream();
    }
  }, [closeStream, stopPolling]);

  useEffect(() => {
    if (initialSnapshot && (!snapshot || initialSnapshot.code !== snapshot.code)) {
      applySnapshot(initialSnapshot);
    }
  }, [initialSnapshot, snapshot, applySnapshot]);

  const fetchState = useCallback(async (roomCode: string) => {
    try {
      const next = await api<LiveSnapshot>(`/api/live/${roomCode}/state`);
      if (!mountedRef.current) return;
      applySnapshot(next);
      if (esRef.current?.readyState !== EventSource.OPEN && isOpenPhase(next.phase)) {
        setConnection('polling');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ApiError && err.status === 410) {
        setConnection('gone');
        stopPolling();
        closeStream();
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnection('offline');
      }
    }
  }, [applySnapshot, closeStream, stopPolling]);

  const startPolling = useCallback((roomCode: string) => {
    if (pollTimerRef.current !== null || !isOpenPhase(phaseRef.current)) return;
    void fetchState(roomCode);
    pollTimerRef.current = window.setInterval(() => {
      if (!isOpenPhase(phaseRef.current)) {
        stopPolling();
        return;
      }
      void fetchState(roomCode);
    }, POLL_INTERVAL_MS);
  }, [fetchState, stopPolling]);

  const openStream = useCallback((roomCode: string) => {
    closeStream();
    if (phaseRef.current && !isOpenPhase(phaseRef.current)) return;

    const es = new EventSource(`${BASE}/api/live/${roomCode}/events`);
    esRef.current = es;

    const handleSnapshot = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data as string) as LiveSnapshot;
        applySnapshot(parsed);
        setConnection('live');
        stopPolling();
      } catch {
        /* fehlerhaftes SSE-Paket ignorieren */
      }
    };

    es.addEventListener('snapshot', handleSnapshot);
    es.addEventListener('heartbeat', handleSnapshot);
    es.addEventListener('room_gone', () => {
      if (!mountedRef.current) return;
      setConnection('gone');
      stopPolling();
      closeStream();
    });

    es.onopen = () => {
      if (!mountedRef.current) return;
      lastEventAtRef.current = Date.now();
      setConnection('live');
      stopPolling();
    };

    es.onerror = () => {
      if (!mountedRef.current) return;
      if (!isOpenPhase(phaseRef.current)) {
        closeStream();
        stopPolling();
        return;
      }
      setConnection(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'polling');
      startPolling(roomCode);
    };
  }, [applySnapshot, closeStream, startPolling, stopPolling]);

  const syncNow = useCallback(() => {
    if (!code) return;
    void fetchState(code);
    if (isOpenPhase(phaseRef.current) && (!esRef.current || esRef.current.readyState === EventSource.CLOSED)) {
      setConnection('reconnecting');
      openStream(code);
    }
  }, [code, fetchState, openStream]);

  useEffect(() => {
    mountedRef.current = true;
    if (!code) {
      closeStream();
      stopPolling();
      return;
    }

    lastEventAtRef.current = Date.now();
    if (!phaseRef.current || isOpenPhase(phaseRef.current)) {
      setConnection(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting');
      openStream(code);
    }

    watchdogRef.current = window.setInterval(() => {
      if (!isOpenPhase(phaseRef.current)) return;
      const stale = Date.now() - lastEventAtRef.current > HEARTBEAT_TIMEOUT_MS;
      if (stale) {
        setConnection(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'polling');
        startPolling(code);
        if (!esRef.current || esRef.current.readyState === EventSource.CLOSED) {
          openStream(code);
        }
      }
    }, 5_000);

    const onOnline = () => {
      if (!isOpenPhase(phaseRef.current)) return;
      setConnection('reconnecting');
      void fetchState(code);
      openStream(code);
    };
    const onOffline = () => {
      if (!isOpenPhase(phaseRef.current)) return;
      setConnection('offline');
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isOpenPhase(phaseRef.current)) {
        void fetchState(code);
        if (!esRef.current || esRef.current.readyState !== EventSource.OPEN) {
          openStream(code);
        }
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      closeStream();
      stopPolling();
      if (watchdogRef.current !== null) {
        window.clearInterval(watchdogRef.current);
        watchdogRef.current = null;
      }
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [code, closeStream, fetchState, openStream, startPolling, stopPolling]);

  return { snapshot, clockOffsetMs, connection, syncNow, applySnapshot };
}
