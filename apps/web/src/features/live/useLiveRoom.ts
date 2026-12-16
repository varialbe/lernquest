import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveGuestSnapshot, LiveSnapshot } from '@lernquest/shared';
import { api, ApiError } from '../../lib/api.ts';
import { getDeviceLocale, getLocalePreference } from '../../i18n/index.tsx';
import { computeClockOffset } from './live.ts';
import { livePollDelayMs } from '@lernquest/shared';

export type LiveConnectionState = 'connecting' | 'live' | 'polling' | 'reconnecting' | 'offline' | 'gone';
export type LiveRoomSnapshot = LiveSnapshot | LiveGuestSnapshot;

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';
const HEARTBEAT_TIMEOUT_MS = 22_000;

function isOpenPhase(phase: LiveSnapshot['phase'] | undefined): boolean {
  return phase === 'lobby' || phase === 'question' || phase === 'revealed';
}

export function useLiveRoom(
  code: string | null,
  initialSnapshot: LiveRoomSnapshot | null = null,
  transport: 'host' | 'guest' = 'host',
) {
  const [snapshot, setSnapshot] = useState<LiveRoomSnapshot | null>(initialSnapshot);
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
  const failureCountRef = useRef(0);
  const etagRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const closeStream = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  }, []);

  const applySnapshot = useCallback((next: LiveRoomSnapshot) => {
    if (!mountedRef.current) return;
    lastEventAtRef.current = Date.now();
    phaseRef.current = next.phase;
    setClockOffsetMs(computeClockOffset(next.serverTime));
    setSnapshot(next);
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

  const readGuestState = useCallback(async (roomCode: string) => {
    const preference = getLocalePreference();
    const deviceLocale = getDeviceLocale();
    const locale = preference === 'auto' ? deviceLocale : preference;
    let response: Response;
    try {
      response = await fetch(`${BASE}/api/live/${roomCode}/state`, {
        headers: {
          'accept-language': locale === 'de' ? 'de' : 'en',
          'x-lq-locale': preference,
          'x-lq-device-locale': deviceLocale,
          ...(etagRef.current ? { 'if-none-match': etagRef.current } : {}),
        },
      });
    } catch {
      throw new ApiError(0, 'offline', locale === 'de' ? 'Keine Verbindung.' : 'No connection.');
    }
    if (response.status === 304) return { notModified: true as const };
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(response.status, body?.error ?? 'error', body?.message ?? (locale === 'de' ? `Fehler ${response.status}` : `Request failed (${response.status})`));
    }
    etagRef.current = response.headers.get('etag');
    return { notModified: false as const, snapshot: body as LiveGuestSnapshot };
  }, []);

  const fetchState = useCallback(async (roomCode: string) => {
    if (transport === 'guest') {
      const state = await readGuestState(roomCode);
      if (!mountedRef.current) return;
      if (!state.notModified) applySnapshot(state.snapshot);
      lastEventAtRef.current = Date.now();
      failureCountRef.current = 0;
      setConnection('live');
      return;
    }
    const next = await api<LiveSnapshot>(`/api/live/${roomCode}/host-state`);
    if (!mountedRef.current) return;
    applySnapshot(next);
    if (esRef.current?.readyState !== EventSource.OPEN && isOpenPhase(next.phase)) setConnection('polling');
  }, [applySnapshot, readGuestState, transport]);

  const pollGuest = useCallback(async (roomCode: string, immediate = false) => {
    if (transport !== 'guest' || !isOpenPhase(phaseRef.current)) return;
    if (immediate) stopPolling();
    try {
      await fetchState(roomCode);
      if (!mountedRef.current || !isOpenPhase(phaseRef.current)) return;
      const delay = livePollDelayMs(phaseRef.current ?? 'lobby');
      pollTimerRef.current = window.setTimeout(() => void pollGuest(roomCode), delay);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ApiError && err.status === 410) {
        setConnection('gone');
        stopPolling();
        return;
      }
      failureCountRef.current += 1;
      if (typeof navigator !== 'undefined' && !navigator.onLine) setConnection('offline');
      else setConnection('reconnecting');
      const delay = livePollDelayMs(phaseRef.current ?? 'lobby', failureCountRef.current);
      pollTimerRef.current = window.setTimeout(() => void pollGuest(roomCode), delay);
    }
  }, [fetchState, stopPolling, transport]);

  const startPolling = useCallback((roomCode: string) => {
    if (pollTimerRef.current !== null || !isOpenPhase(phaseRef.current)) return;
    if (transport === 'guest') {
      void pollGuest(roomCode);
      return;
    }
    void fetchState(roomCode).catch(() => undefined);
    pollTimerRef.current = window.setTimeout(() => {
      pollTimerRef.current = null;
      if (isOpenPhase(phaseRef.current)) startPolling(roomCode);
    }, livePollDelayMs(phaseRef.current ?? 'lobby'));
  }, [fetchState, pollGuest, transport]);

  const openStream = useCallback((roomCode: string) => {
    if (transport === 'guest') return;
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
  }, [applySnapshot, closeStream, startPolling, stopPolling, transport]);

  const syncNow = useCallback(() => {
    if (!code) return;
    if (transport === 'guest') {
      failureCountRef.current = 0;
      setConnection('reconnecting');
      void pollGuest(code, true);
      return;
    }
    void fetchState(code).catch(() => undefined);
    if (isOpenPhase(phaseRef.current) && (!esRef.current || esRef.current.readyState === EventSource.CLOSED)) {
      setConnection('reconnecting');
      openStream(code);
    }
  }, [code, fetchState, openStream, pollGuest, transport]);

  useEffect(() => {
    mountedRef.current = true;
    if (!code) {
      closeStream();
      stopPolling();
      return;
    }

    etagRef.current = null;
    failureCountRef.current = 0;
    lastEventAtRef.current = Date.now();
    setConnection(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting');
    if (!phaseRef.current || isOpenPhase(phaseRef.current)) {
      if (transport === 'guest') void pollGuest(code, true);
      else openStream(code);
    }

    if (transport === 'host') {
      watchdogRef.current = window.setInterval(() => {
        if (!isOpenPhase(phaseRef.current)) return;
        const stale = Date.now() - lastEventAtRef.current > HEARTBEAT_TIMEOUT_MS;
        if (stale) {
          setConnection(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'polling');
          startPolling(code);
          if (!esRef.current || esRef.current.readyState === EventSource.CLOSED) openStream(code);
        }
      }, 5_000);
    }

    const onOnline = () => {
      if (!isOpenPhase(phaseRef.current)) return;
      setConnection('reconnecting');
      if (transport === 'guest') void pollGuest(code, true);
      else {
        void fetchState(code).catch(() => undefined);
        openStream(code);
      }
    };
    const onOffline = () => {
      if (isOpenPhase(phaseRef.current)) setConnection('offline');
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || !isOpenPhase(phaseRef.current)) return;
      if (transport === 'guest') void pollGuest(code, true);
      else {
        void fetchState(code).catch(() => undefined);
        if (!esRef.current || esRef.current.readyState !== EventSource.OPEN) openStream(code);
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
  }, [code, closeStream, fetchState, openStream, pollGuest, startPolling, stopPolling, transport]);

  return { snapshot, clockOffsetMs, connection, syncNow, applySnapshot };
}
