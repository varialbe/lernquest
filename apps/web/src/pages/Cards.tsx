import { moduleInfo, type CardSession, type CardsOverview, type KnowledgeModuleResponse, type ModuleId } from '@lernquest/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { MathText } from '../components/MathText.tsx';
import { Mascot } from '../components/Pet.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, ProgressBar, Spinner } from '../components/ui.tsx';
import { CardSetup } from '../features/cards/CardSetup.tsx';
import { FlashCard } from '../features/cards/FlashCard.tsx';
import { cardSessionHref, getCardCounts, parseCardRound, restoreCardQueue, type CardRoundProgress } from '../features/cards/cardModel.ts';
import { usePageT } from '../i18n/pages.ts';
import { useCardsT } from '../i18n/features/cards.ts';
import { useLocale } from '../i18n/index.tsx';
import { useShellT } from '../i18n/features/shell.ts';
import { api } from '../lib/api.ts';
import { savedModule, useCardsOverview, useMe } from '../lib/queries.ts';
import { sfx } from '../lib/sound.ts';
import { moduleColor } from '../lib/theme.ts';
import { ContentEmptyState } from '../features/content/ContentEmptyState.tsx';
import { ModuleContentEmptyState } from '../features/content/ModuleContentEmptyState.tsx';
import { useContentT } from '../i18n/features/content.ts';

type Card = CardSession['cards'][number];
type ReviewResult = { box: number; dueDay: string };

const emptyRoundProgress = (): CardRoundProgress => ({
  queue: [], answered: {}, seen: [], flipped: false, cardTurn: 0, reviewSchedule: {}, pendingReviews: 0, reviewFailed: false,
});

export default function Cards() {
  const pageT = usePageT();
  const t = useCardsT();
  const contentT = useContentT();
  const shellT = useShellT();
  const { locale } = useLocale();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const { data: me } = useMe();
  const availableModules = me?.modules ?? [];
  const moduleIds = useMemo(() => availableModules.map((m) => m.id), [availableModules]);
  const initialMod = params.get('m')?.toUpperCase();
  const [selectedMod, setMod] = useState<ModuleId | null>(() => (initialMod && moduleIds.includes(initialMod) ? initialMod : savedModule(availableModules)));
  const mod = selectedMod && moduleIds.includes(selectedMod) ? selectedMod : (initialMod && moduleIds.includes(initialMod) ? initialMod : (availableModules[0]?.id ?? null));
  const [unit, setUnit] = useState<string | null>(() => params.get('unit'));
  const [started, setStarted] = useState(() => params.get('start') === '1');
  const [round, setRound] = useState(() => parseCardRound(search));
  const [queue, setQueue] = useState<Card[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  const [flipped, setFlipped] = useState(false);
  const [cardTurn, setCardTurn] = useState(0);
  const [reviewSchedule, setReviewSchedule] = useState<Record<string, string>>({});
  const [pendingReviews, setPendingReviews] = useState(0);
  const [reviewFailed, setReviewFailed] = useState(false);
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const color = moduleColor(mod ?? '');
  const answerLock = useRef<number | null>(null);
  const pendingRef = useRef(0);
  const playedCompletion = useRef(false);

  const { data: knowledge, isLoading: knowledgeLoading } = useQuery({
    queryKey: ['knowledge', mod],
    queryFn: () => api<KnowledgeModuleResponse>(`/api/knowledge/${mod}`),
    enabled: Boolean(mod),
    staleTime: 5 * 60_000,
  });
  const { data: overview } = useCardsOverview();
  const sessionKey = `cardSession:${mod ?? 'none'}:${unit ?? 'all'}:${round}`;
  const progressKey = useMemo(() => ['cardProgress', sessionKey] as const, [sessionKey]);
  const saveRoundProgress = useCallback((patch: Partial<CardRoundProgress>) => {
    qc.setQueryData<CardRoundProgress>(progressKey, (current) => ({ ...emptyRoundProgress(), ...current, ...patch }));
  }, [progressKey, qc]);
  const { data: session, isLoading: sessionLoading, error: sessionError } = useQuery({
    queryKey: ['cardSession', mod, unit, round],
    queryFn: () => api<CardSession>(`/api/cards/${mod}${unit ? `?unit=${encodeURIComponent(unit)}` : ''}`),
    enabled: Boolean(mod),
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!session) return;
    const cached = qc.getQueryData<CardRoundProgress>(progressKey);
    const progress = cached ?? { ...emptyRoundProgress(), queue: session.cards.map((item) => item.entry.id) };
    if (!cached) qc.setQueryData(progressKey, progress);
    setQueue(restoreCardQueue(session.cards, progress.queue));
    setAnswered(progress.answered);
    setSeen(new Set(progress.seen));
    setFlipped(progress.flipped);
    setCardTurn(progress.cardTurn);
    setReviewSchedule(progress.reviewSchedule);
    setReviewFailed(progress.reviewFailed);
    pendingRef.current = progress.pendingReviews;
    setPendingReviews(progress.pendingReviews);
    answerLock.current = null;
    playedCompletion.current = false;
    setLoadedKey(sessionKey);
  }, [progressKey, qc, session, sessionKey]);

  useEffect(() => qc.getQueryCache().subscribe((event) => {
    const key = event.query.queryKey;
    if (key[0] !== 'cardProgress' || key[1] !== sessionKey) return;
    const progress = qc.getQueryData<CardRoundProgress>(progressKey);
    if (!progress) return;
    pendingRef.current = progress.pendingReviews;
    setPendingReviews(progress.pendingReviews);
    setReviewSchedule(progress.reviewSchedule);
    setReviewFailed(progress.reviewFailed);
  }), [progressKey, qc, sessionKey]);

  const units = useMemo(() => (knowledge?.units ?? []).filter((item) => item.entries.length > 0), [knowledge]);
  const counts = useMemo(() => getCardCounts({
    overview,
    module: mod ?? '',
    unitId: unit,
    units: knowledge?.units ?? [],
    session,
    entryStates: knowledge?.entryStates,
    masteredEntryIds: knowledge?.masteredEntryIds,
  }), [overview, mod, unit, knowledge, session]);

  const total = session?.cards.length ?? 0;
  const ready = Boolean(session && loadedKey === sessionKey);
  const card = queue[0];
  const done = ready && started && total > 0 && queue.length === 0;
  const emptySession = ready && started && total === 0;
  const activeRound = ready && started && total > 0 && queue.length > 0 && Boolean(card);
  const firstKnown = Object.values(answered).filter(Boolean).length;
  const position = card ? Math.min(total, seen.size + (seen.has(card.entry.id) ? 0 : 1)) : 0;
  const returnTo = mod ? cardSessionHref(mod, unit, true, round) : '/karten';

  const updateUrl = useCallback((nextMod: ModuleId, nextUnit: string | null, inRound: boolean, nextRound = round) => {
    navigate(cardSessionHref(nextMod, nextUnit, inRound, nextRound), { replace: true });
  }, [navigate, round]);

  const selectModule = (next: ModuleId) => {
    setMod(next);
    setUnit(null);
    setStarted(false);
    setRound(0);
    try { localStorage.setItem('lq.module', next); } catch { /* privater Modus */ }
    updateUrl(next, null, false, 0);
  };

  const selectUnit = (next: string | null) => {
    if (!mod) return;
    setUnit(next);
    setStarted(false);
    setRound(0);
    updateUrl(mod, next, false, 0);
  };

  const answer = useCallback((known: boolean) => {
    if (!card || answerLock.current === cardTurn) return;
    answerLock.current = cardTurn;
    const entryId = card.entry.id;
    const nextSeen = new Set(seen).add(entryId);
    const nextAnswered = entryId in answered ? answered : { ...answered, [entryId]: known };
    const nextQueue = known ? queue.slice(1) : [...queue.slice(1), card];
    setSeen(nextSeen);
    if (!(entryId in answered)) {
      setAnswered(nextAnswered);
      pendingRef.current += 1;
      setPendingReviews(pendingRef.current);
      saveRoundProgress({ pendingReviews: pendingRef.current });
      void api<ReviewResult>('/api/cards/review', { method: 'POST', body: { entryId, known } })
        .then((result) => {
          const current = qc.getQueryData<CardRoundProgress>(progressKey)?.reviewSchedule ?? {};
          const next = { ...current, [entryId]: result.dueDay };
          setReviewSchedule(next);
          saveRoundProgress({ reviewSchedule: next });
        })
        .catch(() => {
          setReviewFailed(true);
          saveRoundProgress({ reviewFailed: true });
        })
        .finally(() => {
          pendingRef.current = Math.max(0, pendingRef.current - 1);
          setPendingReviews(pendingRef.current);
          saveRoundProgress({ pendingReviews: pendingRef.current });
          void qc.invalidateQueries({ queryKey: ['cards'] });
          void qc.invalidateQueries({ queryKey: ['knowledge', mod] });
        });
    }
    if (known) sfx.correct(1);
    else sfx.wrong();
    setFlipped(false);
    setCardTurn(cardTurn + 1);
    setQueue(nextQueue);
    saveRoundProgress({ queue: nextQueue.map((item) => item.entry.id), answered: nextAnswered, seen: [...nextSeen], flipped: false, cardTurn: cardTurn + 1 });
  }, [answerLock, answered, card, cardTurn, mod, progressKey, qc, queue, saveRoundProgress, seen]);

  const flipCard = useCallback(() => {
    const next = !flipped;
    setFlipped(next);
    saveRoundProgress({ flipped: next });
  }, [flipped, saveRoundProgress]);

  const flipToBack = useCallback(() => {
    setFlipped(true);
    saveRoundProgress({ flipped: true });
  }, [saveRoundProgress]);

  useEffect(() => {
    if (!activeRound || !card) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('input,textarea,select,[contenteditable="true"],button,a,summary')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        sfx.tap();
        flipCard();
      } else if (flipped && event.key === 'ArrowLeft') {
        event.preventDefault();
        answer(false);
      } else if (flipped && event.key === 'ArrowRight') {
        event.preventDefault();
        answer(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRound, answer, card, flipCard, flipped]);

  useEffect(() => {
    if (!done) {
      playedCompletion.current = false;
      return;
    }
    if (playedCompletion.current) return;
    playedCompletion.current = true;
    sfx.complete();
  }, [done]);

  const startRound = () => {
    if (!session?.cards.length || !mod) return;
    setStarted(true);
    updateUrl(mod, unit, true);
  };

  const backToSetup = () => {
    if (pendingReviews > 0 || !mod) return;
    setStarted(false);
    setFlipped(false);
    const next = round + 1;
    setRound(next);
    updateUrl(mod, unit, false, next);
  };

  const nextRound = () => {
    if (!mod) return;
    const next = round + 1;
    setRound(next);
    setStarted(true);
    updateUrl(mod, unit, true, next);
  };

  const nextDueDay = Object.values(reviewSchedule).sort()[0];
  const nextDueCount = nextDueDay ? Object.values(reviewSchedule).filter((day) => day === nextDueDay).length : 0;
  const dateLocale = locale === 'de' ? 'de-DE' : 'en-GB';
  const nextDueLabel = nextDueDay
    ? new Intl.DateTimeFormat(dateLocale, { dateStyle: 'long', timeZone: 'Europe/Berlin' }).format(new Date(`${nextDueDay}T12:00:00`))
    : null;

  if (me && availableModules.length === 0) {
    return (
      <Page title={<Link href="/train" className="flex items-center gap-1 text-xl font-bold"><Icon name="chevronLeft" /> {pageT('Karteikarten')}</Link>}>
        <ContentEmptyState
          icon={<Icon name="cards" size={24} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  const hasKnowledgeEntries = knowledge?.units.some((item) => item.entries.length > 0) ?? false;
  if (me && mod && knowledge && !knowledgeLoading && !hasKnowledgeEntries) {
    return (
      <Page title={<Link href="/train" className="flex items-center gap-1 text-xl font-bold"><Icon name="chevronLeft" /> {pageT('Karteikarten')}</Link>}>
        <ModuleContentEmptyState
          modules={availableModules}
          selectedModule={mod}
          onSelectModule={selectModule}
          icon={<Icon name="cards" size={24} />}
          title={contentT(knowledge.units.length ? 'Wissen wird noch aufgebaut' : 'Noch keine Units in diesem Fach')}
          description={contentT('Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  if (activeRound && card && session) {
    return (
      <div className="min-h-dvh bg-bg text-ink">
        <a href="#main-content" className="sr-only fixed left-3 top-3 z-[60] rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-ink focus:not-sr-only focus-visible:outline-2 focus-visible:outline-primary">
          {shellT('Zum Inhalt springen')}
        </a>
        <header className="safe-top border-b border-line bg-bg/95">
          <div className="mx-auto flex min-h-14 max-w-[980px] items-center justify-between gap-3 px-4 sm:px-6">
            <button type="button" onClick={backToSetup} disabled={pendingReviews > 0} className="inline-flex min-h-10 items-center gap-1 rounded-[10px] px-2 text-sm font-semibold text-muted outline-none hover:bg-surface-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-wait disabled:opacity-50">
              <Icon name="chevronLeft" size={18} /> {t('Zur Übersicht')}
            </button>
            <span className="font-display text-sm font-semibold text-ink">{moduleInfo(mod ?? '').short} · {t('Lernrunde')}</span>
            <span aria-label={t('{current} von {total}', { current: position, total })} className="font-mono text-sm tabular-nums text-muted">{position}/{total}</span>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[980px] px-4 py-4 outline-none sm:px-6 sm:py-5">
          <div className="mx-auto max-w-[800px]">
            <div className="flex items-center gap-3">
              <ProgressBar value={position / total} color={color} height={7} className="flex-1" />
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{t('{current} von {total}', { current: position, total })}</span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted">
              <span>{t('Im Stapel: {count}', { count: queue.length })}</span>
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono">Space</kbd>
                <span>{t('drehen')}</span>
                <kbd className="ml-1 rounded border border-line bg-surface px-1.5 py-0.5 font-mono">←</kbd>
                <span>{t('Nochmal')}</span>
                <kbd className="ml-1 rounded border border-line bg-surface px-1.5 py-0.5 font-mono">→</kbd>
                <span>{t('Gewusst')}</span>
              </span>
            </div>

            <div className="mt-3">
              <AnimatePresence mode="wait">
                <FlashCard
                  key={`${card.entry.id}-${cardTurn}`}
                  card={card}
                  color={color}
                  flipped={flipped}
                  onFlip={() => (sfx.tap(), flipToBack())}
                  onAnswer={answer}
                  position={position}
                  total={total}
                  returnTo={returnTo}
                />
              </AnimatePresence>
            </div>

            <p className="mt-2 min-h-5 text-center text-xs text-muted">{flipped ? t('Mit der linken und rechten Pfeiltaste bewertest du die Karte.') : t('Nochmal-Karten kommen nach den übrigen Karten wieder.')}</p>

            <div className="mt-3 grid grid-cols-2 gap-3">
              {flipped ? (
                <>
                  <Button variant="danger-outline" onClick={() => answer(false)}>
                    <Icon name="refresh" size={18} /> {pageT('Nochmal')}
                  </Button>
                  <Button variant="success" onClick={() => answer(true)}>
                    <Icon name="check" size={18} /> {pageT('Gewusst')}
                  </Button>
                </>
              ) : (
                <Button full className="col-span-2" onClick={() => (sfx.tap(), flipToBack())}>
                  {pageT('Umdrehen')}
                </Button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (done || emptySession) {
    return (
      <Page title={<Link href="/train" className="flex items-center gap-1 text-xl font-bold"><Icon name="chevronLeft" /> {pageT('Karteikarten')}</Link>}>
        {emptySession ? (
          <div className="flex flex-col items-center py-12 text-center">
            <Mascot pose="happy" size={128} />
            <h1 className="mt-4 font-display text-2xl font-semibold text-ink">{t('Noch keine Karten in dieser Auswahl')}</h1>
            <p className="mt-2 max-w-md text-muted">{t('Für diese Auswahl ist gerade nichts fällig und es gibt keine neuen Karten.')}</p>
            <Button className="mt-5" variant="secondary" onClick={backToSetup}>{t('Zur Übersicht')}</Button>
          </div>
        ) : (
          <motion.div initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto flex max-w-[660px] flex-col items-center py-7 text-center sm:py-10">
            <div className="flex h-14 w-14 items-center justify-center rounded-[16px] border border-success/25 bg-success-soft text-success-text"><Icon name="check" size={27} /></div>
            <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink">{t('Runde geschafft')}</h1>
            <p className="mt-2 text-base text-muted">{t('{known} von {total} auf Anhieb gewusst', { known: firstKnown, total })}</p>

            <section aria-labelledby="next-review-title" className="mt-6 w-full rounded-[16px] border border-line bg-surface p-4 text-left sm:p-5">
              <h2 id="next-review-title" className="font-display text-base font-semibold text-ink">{t('Nächste Wiederholung')}</h2>
              {session?.dueLeft ? (
                <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-muted"><Icon name="clock" size={17} className="mt-0.5 shrink-0 text-primary-text" />{t('Noch {count} Karten sind heute fällig.', { count: session.dueLeft })}</p>
              ) : pendingReviews > 0 ? (
                <div role="status" className="mt-2 flex items-start gap-2 text-sm text-muted"><Spinner size="sm" />{t('Fälligkeit wird gespeichert …')}</div>
              ) : nextDueLabel ? (
                <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-muted"><Icon name="calendar" size={17} className="mt-0.5 shrink-0 text-primary-text" />{t('Als Nächstes fällig: {date} · {count} Karten', { date: nextDueLabel, count: nextDueCount })}</p>
              ) : reviewFailed ? (
                <p className="mt-2 text-sm leading-relaxed text-muted">{t('Der nächste Fälligkeitstermin konnte nicht geladen werden.')}</p>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-muted">{t('Wiederholungen folgen den Leitner-Abständen.')}</p>
              )}
              {reviewFailed && <p role="alert" className="mt-2 text-sm text-error-text">{t('Wiederholung konnte nicht gespeichert werden.')}</p>}
            </section>

            <div className="mt-5 flex w-full max-w-sm flex-col gap-2">
              {session?.dueLeft ? (
                <Button full disabled={pendingReviews > 0} onClick={nextRound}>{t('Weitere {count} fällige Karten lernen', { count: session.dueLeft })}<Icon name="arrowRight" size={18} /></Button>
              ) : (
                <Button full disabled={pendingReviews > 0} onClick={nextRound}>{t('Runde wiederholen')}<Icon name="refresh" size={17} /></Button>
              )}
              <Button full variant="secondary" disabled={pendingReviews > 0} onClick={backToSetup}>{t('Zur Übersicht')}</Button>
              <Link href={`/wissen?m=${mod}`} className="mt-1 inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] text-sm font-semibold text-primary-text hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
                <Icon name="book" size={17} /> {t('Wissenssammlung öffnen')}
              </Link>
            </div>
          </motion.div>
        )}
      </Page>
    );
  }

  if (started && !ready) {
    return (
      <Page title={pageT('Karteikarten')}>
        {sessionError ? (
          <div className="mx-auto max-w-md py-12 text-center">
            <p role="alert" className="text-error-text">{t('Kartenrunde konnte nicht geladen werden.')}</p>
            <Button className="mt-4" variant="secondary" onClick={backToSetup}>{t('Zur Übersicht')}</Button>
          </div>
        ) : <div className="py-16"><Spinner label={t('Karten werden geladen …')} /></div>}
      </Page>
    );
  }

  return (
    <Page title={<Link href="/train" className="flex items-center gap-1 text-xl font-bold"><Icon name="chevronLeft" /> {pageT('Karteikarten')}</Link>}>
      <CardSetup
        module={mod ?? ''}
        modules={availableModules}
        onModuleChange={selectModule}
        selectedUnit={unit}
        onSelectUnit={selectUnit}
        units={units}
        counts={counts}
        overview={overview as CardsOverview | undefined}
        loadingKnowledge={knowledgeLoading}
        loadingSession={sessionLoading}
        sessionCount={session?.cards.length ?? 0}
        error={sessionError}
        onStart={startRound}
      />
    </Page>
  );
}
