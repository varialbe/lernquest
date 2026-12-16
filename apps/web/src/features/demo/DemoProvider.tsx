import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Router, type BaseLocationHook } from 'wouter';
import { checkAnswer, type KnowledgeEntryQuestionsResponse, type ModuleId } from '@lernquest/shared';
import { useLocale } from '../../i18n/index.tsx';
import { isMuted, setMuted } from '../../lib/sound.ts';
import {
  buildDemoSnapshot,
  DEMO_GRAPH_TARGET_ID,
  type DemoSnapshot,
} from './demoData.ts';
import { demoKnowledgeEntryId } from './demoApi.ts';
import {
  buildSceneUrl,
  DEMO_SCENE_COUNT,
  mapDemoRouteToScene,
  parseSceneParam,
  resolveDemoKeyAction,
} from './demoScenes.ts';

const ISOLATED_STORAGE_KEYS = [
  'lq.module',
  'lq.knowledge.known',
  'lq.knowledge.bookmarks',
] as const;

export interface DemoContextValue {
  scene: number;
  setScene: (next: number) => void;
  nextScene: () => void;
  prevScene: () => void;
  resetVersion: number;
  resetArmed: boolean;
  resetNotice: boolean;
  resetDemo: () => void;
  isOnline: boolean;
  isFullscreen: boolean;
  toggleFullscreen: () => void;
  snapshot: DemoSnapshot;
  graphEntryId: string;
  openGraphForEntry: (entryId: string | null) => void;
  activeModule: ModuleId;
  setActiveModule: (mod: ModuleId) => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function useDemo(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error('useDemo must be used inside DemoProvider');
  return ctx;
}

function seedDemoQueryClient(qc: QueryClient, snap: DemoSnapshot) {
  qc.setQueryData(['me'], snap.me);
  qc.setQueryData(['path'], snap.path);
  qc.setQueryData(['profile', 'me'], snap.profile);
  qc.setQueryData(['cards'], snap.cards);
  qc.setQueryData(['quests'], snap.quests);
  qc.setQueryData(['mastery'], snap.mastery);
  qc.setQueryData(['training-next'], snap.trainingNext);
  qc.setQueryData(['exams'], snap.exams);
  qc.setQueryData(['knowledge', 'DS'], snap.knowledgeDs);
  qc.setQueryData(['question-foundations', snap.quizQuestion.id], snap.questionFoundations);
}

function resetDemoLocalStorage() {
  try {
    localStorage.setItem('lq.module', 'DS');
    localStorage.removeItem('lq.knowledge.known');
    localStorage.removeItem('lq.knowledge.bookmarks');
  } catch {
    /* privater Modus */
  }
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function resolveApiPath(input: RequestInfo | URL): string | null {
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return url.pathname.startsWith('/api/') ? url.pathname : null;
  } catch {
    return null;
  }
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const { locale } = useLocale();

  const [scene, setSceneState] = useState<number>(() =>
    typeof window !== 'undefined' ? parseSceneParam(window.location.search) : 1,
  );
  const [resetVersion, setResetVersion] = useState(0);
  const [resetArmed, setResetArmed] = useState(false);
  const [resetNotice, setResetNotice] = useState(false);
  const [graphEntryId, setGraphEntryId] = useState<string>(DEMO_GRAPH_TARGET_ID);
  const [activeModule, setActiveModule] = useState<ModuleId>('DS');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );

  const snapshot = useMemo(() => {
    void resetVersion;
    return buildDemoSnapshot(locale);
  }, [locale, resetVersion]);

  const [queryClient] = useState(() => {
    const qc = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          staleTime: Infinity,
          gcTime: Infinity,
          refetchOnWindowFocus: false,
          refetchOnReconnect: false,
          refetchOnMount: false,
        },
        mutations: {
          retry: false,
        },
      },
    });
    seedDemoQueryClient(qc, snapshot);
    return qc;
  });

  const snapshotRef = useRef<DemoSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  // React-Query-Cache vor Child-Effects mit aktuellen Demo-Daten füllen
  useLayoutEffect(() => {
    seedDemoQueryClient(queryClient, snapshot);
  }, [queryClient, snapshot]);

  // Lokalen Zustand (Stumm, Modul, Wissens-Markierungen) auf Demo isolieren und beim Verlassen wiederherstellen
  useEffect(() => {
    const prevMuted = isMuted();
    const savedStorage = new Map<string, string | null>();
    for (const key of ISOLATED_STORAGE_KEYS) {
      try {
        savedStorage.set(key, localStorage.getItem(key));
      } catch {
        savedStorage.set(key, null);
      }
    }

    setMuted(true);
    resetDemoLocalStorage();

    return () => {
      setMuted(prevMuted);
      for (const [key, value] of savedStorage) {
        try {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        } catch {
          /* ignorieren */
        }
      }
    };
  }, []);

  // API-Zugriffe vor allen Child-Mounts abfangen: nichts erreicht echte Endpunkte oder Konten
  useLayoutEffect(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const apiPath = resolveApiPath(input);
      if (!apiPath) return originalFetch(input, init);

      const snap = snapshotRef.current;
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

      if (method === 'GET') {
        if (apiPath.startsWith('/api/v2/levels/') || apiPath.startsWith('/api/v2/free/levels/')) return jsonResponse(snap.quizLevel);
        if (apiPath === '/api/v2/practice') return jsonResponse({ questions: [snap.quizQuestion] });
        if (apiPath === '/api/me') return jsonResponse(snap.me);
        if (apiPath === '/api/path') return jsonResponse(snap.path);
        if (apiPath === '/api/profile/me') return jsonResponse(snap.profile);
        if (apiPath === '/api/cards') return jsonResponse(snap.cards);
        if (apiPath === '/api/quests') return jsonResponse(snap.quests);
        if (apiPath === '/api/mastery') return jsonResponse(snap.mastery);
        if (apiPath === '/api/training/next') return jsonResponse(snap.trainingNext);
        if (apiPath === '/api/exams') return jsonResponse(snap.exams);
        const entryId = demoKnowledgeEntryId(apiPath);
        if (entryId) {
          const entry = snap.knowledgeDs.units.flatMap((u) => u.entries).find((e) => e.id === entryId);
          const body: KnowledgeEntryQuestionsResponse = {
            entryId,
            term: entry?.term ?? entryId,
            questions: entryId === 'ds-15-k19' || entryId === 'ds-15-k16' ? [snap.quizQuestion] : [],
          };
          return jsonResponse(body);
        }
        if (apiPath.startsWith('/api/knowledge/')) {
          return jsonResponse(snap.knowledgeDs);
        }
        if (apiPath.startsWith('/api/questions/') && apiPath.endsWith('/foundations')) {
          return jsonResponse(snap.questionFoundations);
        }
        return jsonResponse({});
      }

      if (method === 'POST' && apiPath.startsWith('/api/quests/') && apiPath.endsWith('/claim')) {
        const questId = apiPath.split('/')[3];
        let rewardCoins = 0;
        const nextQuests = {
          ...snap.quests,
          quests: snap.quests.quests.map((q) => {
            if (q.id === questId && q.done && !q.claimed) {
              rewardCoins = q.coins;
              return { ...q, claimed: true };
            }
            return q;
          }),
        };
        const nextMe = {
          ...snap.me,
          stats: { ...snap.me.stats, coins: snap.me.stats.coins + rewardCoins },
        };
        snapshotRef.current = { ...snap, quests: nextQuests, me: nextMe };
        queryClient.setQueryData(['quests'], nextQuests);
        queryClient.setQueryData(['me'], nextMe);
        return jsonResponse(nextQuests);
      }

      if (method === 'POST' && apiPath.startsWith('/api/v2/questions/') && apiPath.endsWith('/check')) {
        const questionId = apiPath.split('/')[4] ?? '';
        if (questionId !== snap.quizQuestion.id) return jsonResponse({ error: 'not_found' }, 404);
        let selected: string[] = [];
        try {
          const payload = typeof init?.body === 'string' ? JSON.parse(init.body) as { selected?: string[] } : {};
          selected = payload.selected ?? [];
        } catch {
          selected = [];
        }
        return jsonResponse({
          correct: checkAnswer(snap.quizQuestion, selected),
          correctOptionIds: snap.quizQuestion.correct,
          explanation: snap.quizQuestion.explanation,
          ...(snap.quizQuestion.slider ? { sliderAnswer: snap.quizQuestion.slider.answer } : {}),
        });
      }

      return jsonResponse({ ok: true });
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, [queryClient]);

  // Online-/Offline-Status beobachten (für Szene 7)
  useEffect(() => {
    const syncOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  // Vollbildstatus beobachten
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const setScene = useCallback((next: number) => {
    const clamped = Math.max(1, Math.min(DEMO_SCENE_COUNT, Math.round(next)));
    setSceneState(clamped);
    setResetArmed(false);
  }, []);

  const nextScene = useCallback(() => {
    setSceneState((prev) => Math.min(DEMO_SCENE_COUNT, prev + 1));
    setResetArmed(false);
  }, []);

  const prevScene = useCallback(() => {
    setSceneState((prev) => Math.max(1, prev - 1));
    setResetArmed(false);
  }, []);

  // URL ?s=... sauber mit aktueller Szene synchronisieren
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextUrl = buildSceneUrl(window.location.pathname, window.location.search, scene);
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [scene]);

  // Browser-Navigation (?s=...) synchron halten
  useEffect(() => {
    const onPopState = () => {
      setSceneState(parseSceneParam(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const armTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const resetDemo = useCallback(() => {
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    resetDemoLocalStorage();
    setResetArmed(false);
    setGraphEntryId(DEMO_GRAPH_TARGET_ID);
    setActiveModule('DS');
    setResetVersion((v) => v + 1);
    setResetNotice(true);
    noticeTimerRef.current = window.setTimeout(() => setResetNotice(false), 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const triggerResetConfirm = useCallback(() => {
    if (resetArmed) {
      resetDemo();
      return;
    }
    setResetArmed(true);
    if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
    armTimerRef.current = window.setTimeout(() => {
      setResetArmed(false);
      armTimerRef.current = null;
    }, 3500);
  }, [resetArmed, resetDemo]);

  // Tastatur & Presenter-Klicker (← / → / Leertaste / PageUp / PageDown / R×2)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInteractiveTarget = Boolean(
        target?.closest('input, textarea, select, [contenteditable="true"], [data-graph-node]'),
      );
      const isButtonTarget = Boolean(target?.closest('button, a, [role="button"], [role="switch"]'));

      const action = resolveDemoKeyAction({
        key: e.key,
        code: e.code,
        defaultPrevented: e.defaultPrevented,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        repeat: e.repeat,
        isInteractiveTarget,
        isButtonTarget,
      });

      if (!action) return;
      e.preventDefault();
      if (action === 'next') nextScene();
      else if (action === 'prev') prevScene();
      else if (action === 'reset') triggerResetConfirm();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextScene, prevScene, triggerResetConfirm]);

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

  const openGraphForEntry = useCallback(
    (entryId: string | null) => {
      setGraphEntryId(entryId ?? DEMO_GRAPH_TARGET_ID);
      setScene(4);
    },
    [setScene],
  );

  // Eingebetteter Wouter-Router, damit Klicks auf echte App-Links in der Demo bleiben
  const useDemoRouterHook: BaseLocationHook = useCallback(() => {
    const demoNavigate = (to: string) => {
      if (to.startsWith('/live/host')) {
        if (isOnline) {
          const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
          window.location.assign(`${base}${to}`);
        }
        return;
      }
      const mapped = mapDemoRouteToScene(to);
      if (mapped !== null) {
        setScene(mapped);
      }
    };
    return [`/demo?s=${scene}`, demoNavigate] as [string, (to: string) => void];
  }, [scene, isOnline, setScene]);

  const value = useMemo<DemoContextValue>(
    () => ({
      scene,
      setScene,
      nextScene,
      prevScene,
      resetVersion,
      resetArmed,
      resetNotice,
      resetDemo,
      isOnline,
      isFullscreen,
      toggleFullscreen,
      snapshot,
      graphEntryId,
      openGraphForEntry,
      activeModule,
      setActiveModule,
    }),
    [
      scene,
      setScene,
      nextScene,
      prevScene,
      resetVersion,
      resetArmed,
      resetNotice,
      resetDemo,
      isOnline,
      isFullscreen,
      toggleFullscreen,
      snapshot,
      graphEntryId,
      openGraphForEntry,
      activeModule,
      setActiveModule,
    ],
  );

  return (
    <DemoContext.Provider value={value}>
      <QueryClientProvider client={queryClient}>
        <Router hook={useDemoRouterHook}>{children}</Router>
      </QueryClientProvider>
    </DemoContext.Provider>
  );
}
