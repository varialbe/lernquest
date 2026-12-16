import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import {
  PETS,
  type ClientQuestion,
  type FreeLevelRewardResponse,
  type LevelResponse,
  type ModuleId,
  type Question,
  type QuestionCheckResponse,
  type RewardResponse,
  type RunResult,
  type RunStart,
} from '@lernquest/shared';
import { EstimateInput } from '../components/Estimate.tsx';
import { Icon } from '../components/icons.tsx';
import { Markdown } from '../components/Markdown.tsx';
import { Mascot } from '../components/Pet.tsx';
import { QuestionContext } from '../components/QuestionContext.tsx';
import { Button, Spinner } from '../components/ui.tsx';
import { detectGraphPathQuestion, findOptionForDistance } from '../features/quiz/graphQuestion.ts';
import { GraphQuizCard } from '../features/quiz/GraphQuizCard.tsx';
import { OptionCard, TrueFalse, type QuizPhase } from '../features/quiz/OptionList.tsx';
import { computeSegmentedProgress, splitQuestionContext } from '../features/quiz/questionLayout.ts';
import { QuizFeedback } from '../features/quiz/QuizFeedback.tsx';
import { QuizHeader } from '../features/quiz/QuizHeader.tsx';
import { QuitModal, ReportDialog } from '../features/quiz/QuitReportModals.tsx';
import { useQuizT, type QuizTKey } from '../i18n/features/quiz.ts';
import { api, ApiError } from '../lib/api.ts';
import { queueSubmission } from '../lib/offline.ts';
import { fx } from '../lib/fx.ts';
import { isMuted, setMuted, sfx } from '../lib/sound.ts';
import { ExamResult } from './ExamResult.tsx';
import { Reward } from './Reward.tsx';

const FoundationGraph = lazy(() =>
  import('../features/knowledge/FoundationGraph.tsx').then((m) => ({ default: m.FoundationGraph })),
);

const TYPE_LABEL: Record<Question['type'], QuizTKey> = {
  single: 'Wähle die richtige Antwort',
  multi: 'Wähle alle richtigen Antworten',
  truefalse: 'Wahr oder falsch?',
  cloze: 'Fülle die Lücke',
  code_output: 'Was gibt dieser Code aus?',
  calc: 'Rechne nach',
  diagram: 'Schau dir das Diagramm an',
  estimate: 'Schätze!',
};

const COMBO_MILESTONES = new Set([3, 5, 10, 15, 20]);
const PRAISE: QuizTKey[] = ['Super!', 'Richtig!', 'Stark!', 'Genau so!', 'Klasse!', 'Volltreffer!'];

/** Vom Server zusammengestellte Runde (Schwächen, Klausur-Check, Duell, Freies Training) */
export type RunSpec = { key: string; url: string; body?: unknown; back: string };

export function Quiz({
  levelId,
  practice,
  free,
  run: spec,
}: {
  levelId?: string;
  practice?: boolean;
  free?: boolean;
  run?: RunSpec;
}) {
  const t = useQuizT();
  const reduced = Boolean(useReducedMotion());
  const [location, navigate] = useLocation();
  const qc = useQueryClient();
  const queryKey = spec ? ['run', spec.key] : practice ? ['practice-set'] : free ? ['free-level', levelId] : ['level', levelId];

  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: async (): Promise<{ level: LevelResponse['level'] | null; questions: ClientQuestion[]; run?: RunStart }> => {
      if (spec) {
        const r = await api<RunStart>(spec.url, { method: 'POST', body: spec.body ?? {} });
        return { level: null, questions: r.questions, run: r };
      }
      if (practice) {
        return { level: null, questions: (await api<{ questions: ClientQuestion[] }>('/api/v2/practice')).questions };
      }
      if (free) {
        return api<LevelResponse>(`/api/v2/free/levels/${levelId}`);
      }
      return api<LevelResponse>(`/api/v2/levels/${levelId}`);
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  const questions = data?.questions ?? [];
  const run = data?.run;
  const exam = run?.kind === 'exam';
  /** Klausur-Check und Duell: jede Frage genau einmal, falsche kommen nicht wieder */
  const onePass = exam || run?.kind === 'duel';
  const back = spec?.back ?? (practice ? '/train' : free ? '/lernpfad' : '/');

  const [queue, setQueue] = useState<number[]>([]);
  const [firstTry, setFirstTry] = useState<Record<string, string[]>>({});
  const [firstTryCorrect, setFirstTryCorrect] = useState<Record<string, boolean>>({});
  const [answerFeedback, setAnswerFeedback] = useState<Record<string, QuestionCheckResponse>>({});
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [solved, setSolved] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string[]>([]);
  const [markedPath, setMarkedPath] = useState<string[]>([]);
  const [showClassicOptions, setShowClassicOptions] = useState(false);
  const [phase, setPhase] = useState<QuizPhase>('answering');
  const [combo, setCombo] = useState(0);
  const [praise, setPraise] = useState(() => t(PRAISE[0]!));
  const [shake, setShake] = useState(0);
  const [quit, setQuit] = useState(false);
  const [report, setReport] = useState(false);
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<RewardResponse | FreeLevelRewardResponse | RunResult | 'offline' | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [muted, setMutedState] = useState(isMuted());
  const [started, setStarted] = useState(() => Date.now());
  const [graphOverlay, setGraphOverlay] = useState<{ module: ModuleId; entryId: string | null } | null>(null);

  // genau einmal befüllen – eine leere Queue heißt danach „fertig“ (auch wenn nichts richtig war)
  const initialized = useRef(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (questions.length && !initialized.current) {
      initialized.current = true;
      setQueue(questions.map((_, i) => i));
    }
  }, [questions]);

  const q = queue.length ? questions[queue[0]!] : undefined;
  const feedback = q ? answerFeedback[q.id] : undefined;

  // Pro Frage Zustand für interaktive Graph-Aufgabe zurücksetzen
  useEffect(() => {
    setMarkedPath([]);
    setShowClassicOptions(false);
  }, [q?.id, queue.length]);

  const submit = useCallback(
    async (answers: { questionId: string; selected: string[] }[]) => {
      const url = run
        ? `/api/runs/${run.runId}/complete`
        : practice
          ? '/api/practice/complete'
          : free
            ? `/api/free/levels/${levelId}/complete`
            : `/api/levels/${levelId}/complete`;
      const body = practice ? { answers } : { answers, durationSec: Math.round((Date.now() - started) / 1000) };
      try {
        const r = await api<RewardResponse | FreeLevelRewardResponse | RunResult>(url, { method: 'POST', body });
        sfx.complete();
        setResult(r);
        void qc.invalidateQueries({ queryKey: ['me'] });
        void qc.invalidateQueries({ queryKey: ['path'] });
        void qc.invalidateQueries({ queryKey: ['discover'] });
        void qc.invalidateQueries({ queryKey: ['profile'] });
        void qc.invalidateQueries({ queryKey: ['lb'] });
        void qc.invalidateQueries({ queryKey: ['quests'] });
        void qc.invalidateQueries({ queryKey: ['mastery'] });
        void qc.invalidateQueries({ queryKey: ['duels'] });
        void qc.invalidateQueries({ queryKey: ['knowledge'] });
      } catch (e) {
        submittedRef.current = false;
        // Runden werden nicht offline gepuffert (der Server wertet sie genau einmal) → „Erneut senden“
        if (e instanceof ApiError && e.status === 0 && !run) {
          queueSubmission(url, body);
          setResult('offline');
        } else {
          setSubmitError((e as Error).message);
        }
      }
    },
    [levelId, practice, free, qc, started, run],
  );

  const finish = useCallback(
    (ft: Record<string, string[]>) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setQueue([]);
      // Klausur-Check: Unbeantwortetes (Zeit abgelaufen) weglassen → zählt serverseitig als falsch
      void submit(
        questions.filter((x) => !exam || x.id in ft).map((x) => ({ questionId: x.id, selected: ft[x.id] ?? [] })),
      );
    },
    [questions, exam, submit],
  );

  const retryFree = useCallback(() => {
    submittedRef.current = false;
    setQueue(questions.map((_, i) => i));
    setFirstTry({});
    setFirstTryCorrect({});
    setAnswerFeedback({});
    setSolved(new Set());
    setSelected([]);
    setMarkedPath([]);
    setShowClassicOptions(false);
    setPhase('answering');
    setCombo(0);
    setResult(null);
    setSubmitError(null);
    setCheckError(null);
    setStarted(Date.now());
  }, [questions]);

  const check = useCallback(async () => {
    if (!q || !selected.length || phase !== 'answering' || checking) return;
    if (exam) {
      // kein Feedback während des Klausur-Checks – Auswertung kommt am Ende
      const ft = { ...firstTry, [q.id]: selected };
      setFirstTry(ft);
      setSelected([]);
      sfx.tap();
      const rest = queue.slice(1);
      if (rest.length) setQueue(rest);
      else finish(ft);
      return;
    }
    setChecking(true);
    setCheckError(null);
    let feedback: QuestionCheckResponse;
    try {
      feedback = await api<QuestionCheckResponse>(`/api/v2/questions/${encodeURIComponent(q.id)}/check`, {
        method: 'POST',
        body: { selected },
      });
    } catch (e) {
      setCheckError((e as Error).message);
      setChecking(false);
      return;
    }
    setChecking(false);
    setAnswerFeedback((current) => ({ ...current, [q.id]: feedback }));
    if (!(q.id in firstTry)) {
      setFirstTry((current) => ({ ...current, [q.id]: selected }));
      setFirstTryCorrect((current) => ({ ...current, [q.id]: feedback.correct }));
    }
    const ok = feedback.correct;
    if (ok) {
      const nextCombo = combo + 1;
      setPhase('correct');
      setCombo(nextCombo);
      setPraise(
        COMBO_MILESTONES.has(nextCombo)
          ? t('{p0}er-Combo!', { p0: nextCombo })
          : t(PRAISE[Math.floor(Math.random() * PRAISE.length)]!),
      );
      setSolved((s) => new Set(s).add(q.id));
      sfx.correct(nextCombo);
      if (COMBO_MILESTONES.has(nextCombo)) {
        setTimeout(() => {
          sfx.combo(nextCombo);
          fx.combo(document.querySelector('[data-combo]'));
        }, 160);
      }
    } else {
      setPhase('wrong');
      setCombo(0);
      setShake((n) => n + 1);
      sfx.wrong();
    }
  }, [q, selected, phase, firstTry, exam, queue, finish, combo, t, checking]);

  const next = useCallback(() => {
    if (!q) return;
    const rest = queue.slice(1);
    // falsch beantwortete Fragen kommen am Ende noch einmal
    const newQueue = phase === 'wrong' && !onePass ? [...rest, queue[0]!] : rest;
    setSelected([]);
    setMarkedPath([]);
    setShowClassicOptions(false);
    setPhase('answering');
    if (!newQueue.length) finish(firstTry);
    else {
      setQueue(newQueue);
      sfx.whoosh();
    }
  }, [q, queue, phase, firstTry, onePass, finish]);

  // Klausur-Check: Countdown, bei 0 wird automatisch abgegeben
  const ftRef = useRef(firstTry);
  ftRef.current = firstTry;
  useEffect(() => {
    if (!exam || !run?.timeLimitSec || result) return;
    const end = started + run.timeLimitSec * 1000;
    let done = false;
    let lastSec = -1;
    const timer = setInterval(() => {
      const s = Math.round((end - Date.now()) / 1000);
      // letzte 10 Sekunden: leises Ticken, jede Sekunde einmal
      if (s !== lastSec && s > 0 && s <= 10) sfx.clock(s <= 3);
      lastSec = s;
      setLeft(s);
      if (s <= 0 && !done) {
        done = true;
        clearInterval(timer);
        finish(ftRef.current);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [exam, run, started, result, finish]);

  const toggle = useCallback(
    (id: string) => {
      if (!q || phase !== 'answering') return;
      sfx.select();
      if (q.type === 'multi') setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
      else setSelected([id]);
    },
    [q, phase],
  );

  const graphMatch = useMemo(() => (q ? detectGraphPathQuestion(q) : null), [q]);
  const split = useMemo(() => (q ? splitQuestionContext(q) : null), [q]);

  // Tastatur: 1–6 wählen, Enter prüfen/weiter (nicht wenn Overlay/Modal offen)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (quit || report || result || graphOverlay !== null) return;
      const active = document.activeElement;
      const tag = active?.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Enter') {
        if (active instanceof HTMLAnchorElement) return;
        if (active instanceof HTMLButtonElement && !active.hasAttribute('data-option-id')) return;
        if (active instanceof SVGElement && phase === 'answering' && selected.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        if (phase === 'answering') check();
        else next();
        return;
      }

      const n = Number(e.key);
      if (
        q &&
        phase === 'answering' &&
        n >= 1 &&
        n <= q.options.length &&
        (!graphMatch || showClassicOptions)
      ) {
        toggle(q.options[n - 1]!.id);
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [phase, check, next, toggle, q, quit, report, result, graphOverlay, graphMatch, showClassicOptions, selected.length]);

  const gap = useMemo(() => {
    if (!q || q.type !== 'cloze') return undefined;
    const opt = q.options.find((o) => o.id === selected[0]);
    return (
      <span
        className={`mx-1 inline-flex min-w-20 items-center justify-center rounded-[8px] border-b-2 px-2.5 py-0.5 align-middle font-semibold ${
          opt
            ? 'border-primary bg-primary-soft text-primary-text'
            : 'border-line-strong bg-surface-2 text-transparent'
        }`}
      >
        {opt ? <Markdown inline text={opt.text} /> : '____'}
      </span>
    );
  }, [q, selected]);

  const segments = useMemo(
    () => computeSegmentedProgress(questions, queue, firstTry, firstTryCorrect, solved, exam),
    [questions, queue, firstTry, firstTryCorrect, solved, exam],
  );

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <Spinner label={t('Level wird geladen …')} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg p-6 text-center text-ink">
        <Mascot pose="sad" size={130} />
        <p className="max-w-sm text-[15px] font-medium text-muted">{(error as Error).message}</p>
        <Button onClick={() => navigate(back)}>{t('Zurück')}</Button>
      </div>
    );
  }

  if (practice && !questions.length) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg p-6 text-center text-ink">
        <Mascot pose="cheer" size={150} />
        <h1 className="font-display text-2xl font-bold">{t('Keine Fehler zum Üben!')}</h1>
        <p className="max-w-sm text-[15px] text-muted">
          {t('Falsch beantwortete Fragen tauchen hier in steigenden Abständen wieder auf, bis du sie sicher kannst.')}
        </p>
        <Button className="mt-3" onClick={() => navigate('/')}>
          {t('Zum Lernpfad')}
        </Button>
      </div>
    );
  }

  if (result) {
    const petName = (id: string) => PETS.find((p) => p.id === id);
    const runResult = result !== 'offline' && 'kind' in result ? result : null;
    if (runResult?.kind === 'exam') {
      return <ExamResult result={runResult} questions={questions} onDone={(to) => navigate(to ?? back)} />;
    }
    const isCustomRun = runResult?.kind === 'custom';
    const isFreeLevel = Boolean(free || (result !== 'offline' && 'free' in result && result.free));
    const rewardNote = isCustomRun
      ? t('Freies Training – ohne XP und Coins')
      : !isFreeLevel && runResult && !runResult.rewarded
        ? t('Tageskontingent erreicht – die Runde zählt für Wiederholung und Statistik, aber ohne XP und Coins.')
        : undefined;

    return (
      <Reward
        result={result}
        practice={Boolean(practice || run)}
        free={isFreeLevel}
        custom={isCustomRun}
        boss={data?.level?.kind === 'boss'}
        module={data?.level?.module ?? run?.module ?? null}
        heading={
          runResult?.kind === 'duel'
            ? t('Runde gespielt!')
            : runResult?.kind === 'weak'
              ? t('Schwächen trainiert!')
              : runResult?.kind === 'custom'
                ? t('Freies Training')
                : undefined
        }
        note={rewardNote}
        duel={runResult?.duel ?? null}
        petName={petName}
        onRetry={isFreeLevel ? retryFree : undefined}
        onContinue={(to) => navigate(run && to === '/' ? back : to === '/' && data?.level?.kind === 'bonus' ? '/praxis' : to)}
      />
    );
  }

  if (!q || !split) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg p-6 text-center text-ink">
        {submitError ? (
          <>
            <Mascot pose="sad" size={130} />
            <p className="text-[15px] font-medium text-error-text">{submitError}</p>
            <Button
              onClick={() => {
                submittedRef.current = false;
                finish(firstTry);
              }}
            >
              {t('Erneut senden')}
            </Button>
          </>
        ) : (
          <Spinner label={t('Wird ausgewertet …')} />
        )}
      </div>
    );
  }

  const retry = q.id in firstTry && phase === 'answering';
  const hasContext = Boolean(graphMatch || split.isRichContext);
  const twoColFeedback = !hasContext && phase !== 'answering';
  const wideLayout = hasContext || twoColFeedback;
  const currentStepNumber = questions.length - queue.length + 1;
  const matchedPathOpt =
    graphMatch && markedPath.length > 0 && markedPath[markedPath.length - 1] === graphMatch.targetId
      ? findOptionForDistance(q.options, Math.max(0, markedPath.length - 1))
      : null;

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <QuizHeader
        segments={segments}
        exam={Boolean(exam)}
        leftSec={left}
        combo={combo}
        muted={muted}
        free={free}
        wide={wideLayout}
        onQuit={() => setQuit(true)}
        onToggleMute={() => {
          setMuted(!muted);
          setMutedState(!muted);
        }}
      />

      <main
        data-question-id={q.id}
        className={`mx-auto w-full flex-1 px-4 ${phase === 'answering' ? 'pb-36' : 'pb-6'} pt-3 sm:px-6 md:pb-6 lg:py-4 ${
          hasContext ? 'max-w-[1280px]' : twoColFeedback ? 'max-w-[1140px]' : 'max-w-[760px]'
        }`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${q.id}-${queue.length}`}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={
              hasContext
                ? 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8'
                : twoColFeedback
                  ? 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-start lg:gap-8'
                  : 'space-y-4'
            }
          >
            {/* Linke Spalte bei Diagramm / Code / Tabelle */}
            {hasContext && (
              <div className="min-w-0 lg:sticky lg:top-20">
                {graphMatch ? (
                  <GraphQuizCard
                    q={q}
                    match={graphMatch}
                    markedPath={markedPath}
                    selected={selected}
                    reveal={phase !== 'answering'}
                    onPathChange={setMarkedPath}
                    onSelectOption={(optId) => setSelected(optId ? [optId] : [])}
                  />
                ) : split.context ? (
                  <QuestionContext context={split.context} />
                ) : null}
              </div>
            )}

            {/* Rechte Spalte (bzw. ruhige Einzelspalte) */}
            <div className="min-w-0">
              {/* Meta-Zeile */}
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                {free && (
                  <span className="inline-flex rounded-[7px] border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted sm:hidden">
                    {t('Freies Üben – ohne XP')}
                  </span>
                )}
                {retry && (
                  <span className="inline-flex rounded-[7px] border border-error/30 bg-error-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-error-text">
                    {t('Noch mal')}
                  </span>
                )}
                {data?.level?.kind === 'bonus' && (
                  <span className="inline-flex rounded-[7px] border border-gold/40 bg-warning-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-gold-dark">
                    {t('Praxis')}
                  </span>
                )}
                {practice && (
                  <span className="inline-flex rounded-[7px] border border-primary/25 bg-primary-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary-text">
                    {t('Wiederholung')}
                  </span>
                )}
                {run && (
                  <span className="inline-flex rounded-[7px] border border-primary/25 bg-primary-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary-text">
                    {exam
                      ? t('Klausur-Check')
                      : run.kind === 'duel'
                        ? t('Duell')
                        : run.kind === 'custom'
                          ? t('Freies Training')
                          : t('Schwächen')}
                  </span>
                )}
                <h1 className="text-[11px] font-semibold uppercase tracking-wider text-primary-text">
                  {t(TYPE_LABEL[q.type])}
                </h1>
                <span className="ml-auto font-mono text-xs font-medium text-muted">
                  {exam ? t('Frage {p0}/{p1}', { p0: currentStepNumber, p1: questions.length }) : `${solved.size}/${questions.length}`}
                </span>
              </div>

              <div key={shake} className={phase === 'wrong' ? 'animate-shake' : ''}>
                <Markdown
                  text={split.prompt}
                  gap={gap}
                  className="mb-3.5 font-display text-[1.2rem] font-semibold leading-snug text-ink sm:text-[1.35rem]"
                />

                {/* Interaktiver Graph-Modus: Pfad-Zusammenfassung + Umschalter */}
                {graphMatch ? (
                  <div className="space-y-3">
                    {phase === 'answering' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-surface px-3.5 py-2.5">
                        <div className="min-w-0 flex-1 text-[14px]">
                          {matchedPathOpt ? (
                            <p className="font-medium text-ink">
                              <span className="text-muted">{t('Gewählter Weg:')} </span>
                              <span className="font-mono font-semibold text-primary-text">
                                {markedPath.join(graphMatch.graph.directed ? ' → ' : ' – ')}
                              </span>
                              <span className="text-muted"> · </span>
                              <Markdown inline text={matchedPathOpt.text} className="font-semibold [&_p]:inline" />
                            </p>
                          ) : (
                            <p className="text-muted">
                              {t('Markiere zuerst einen Weg von {start} nach {target} im Graphen oder zeige die Antworten.', {
                                start: graphMatch.startId,
                                target: graphMatch.targetId,
                              })}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowClassicOptions((v) => !v)}
                          className="shrink-0 rounded-[9px] border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-line-strong"
                        >
                          {showClassicOptions ? t('Antworten ausblenden') : t('Antworten anzeigen')}
                        </button>
                      </div>
                    )}

                    {(showClassicOptions || (phase !== 'answering' && !matchedPathOpt)) && (
                      <div className="space-y-2.5">
                        {q.options.map((o, i) => (
                          <OptionCard
                            key={o.id}
                            q={q}
                            correctOptionIds={feedback?.correctOptionIds}
                            disabled={checking}
                            opt={o}
                            index={i}
                            selected={selected.includes(o.id)}
                            phase={phase}
                            onToggle={() => toggle(o.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : q.type === 'estimate' && q.slider ? (
                  <EstimateInput
                    slider={q.slider}
                    value={selected.length ? Number(selected[0]) : null}
                    onChange={(v) => phase === 'answering' && setSelected([String(v)])}
                    reveal={phase !== 'answering'}
                    correct={phase === 'correct'}
                    answer={feedback?.sliderAnswer}
                  />
                ) : q.type === 'truefalse' ? (
                  <TrueFalse q={q} correctOptionIds={feedback?.correctOptionIds} selected={selected} phase={phase} onPick={toggle} disabled={checking} />
                ) : (
                  <div className="space-y-2.5">
                    {q.options.map((o, i) => (
                      <OptionCard
                        key={o.id}
                        q={q}
                        correctOptionIds={feedback?.correctOptionIds}
                        disabled={checking}
                        opt={o}
                        index={i}
                        selected={selected.includes(o.id)}
                        phase={phase}
                        onToggle={() => toggle(o.id)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {checkError && phase === 'answering' && (
                <p role="alert" className="mt-3 text-sm font-medium text-error-text">{checkError}</p>
              )}

              {/* Desktop Inline Prüfen-Leiste */}
              {phase === 'answering' && (
                <div className="mt-5 hidden items-center justify-between gap-3 md:flex">
                  <span className="text-[13px] text-muted">
                    {q.type !== 'estimate' && (!graphMatch || showClassicOptions) && q.options.length > 0
                      ? t('Tastatur: 1–{max} wählen · Enter prüfen', { max: q.options.length })
                      : ''}
                  </span>
                  <Button
                    variant={exam ? 'primary' : 'success'}
                    disabled={!selected.length || checking}
                    onClick={check}
                    className="min-w-[160px]"
                  >
                    {exam ? (queue.length > 1 ? t('Weiter') : t('Abgeben')) : t('Prüfen')}
                  </Button>
                </div>
              )}

              {/* Feedback in 2-Spalten-Kontext-Layout: direkt unter Frage/Antworten */}
              {hasContext && (
                <div className="md:mt-3">
                  <AnimatePresence mode="wait">
                    {phase !== 'answering' && (
                      <QuizFeedback
                        q={q}
                        answer={feedback!}
                        phase={phase}
                        praise={praise}
                        selected={selected}
                        reported={reported.has(q.id)}
                        returnTo={location}
                        onReport={() => setReport(true)}
                        onNext={next}
                        onOpenGraph={(module, entryId) => setGraphOverlay({ module, entryId })}
                      />
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Feedback bei Einzelspalte: Desktop rechts neben Frage/Antworten, Tablet/Handy darunter/Sheet */}
            {!hasContext && (
              <div className="min-w-0 md:mt-4 lg:mt-0">
                <AnimatePresence mode="wait">
                  {phase !== 'answering' && (
                    <QuizFeedback
                      q={q}
                      answer={feedback!}
                      phase={phase}
                      praise={praise}
                      selected={selected}
                      reported={reported.has(q.id)}
                      returnTo={location}
                      onReport={() => setReport(true)}
                      onNext={next}
                      onOpenGraph={(module, entryId) => setGraphOverlay({ module, entryId })}
                    />
                  )}
                </AnimatePresence>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile: fixierte Prüfen-Leiste nur während der Beantwortung */}
      {phase === 'answering' && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur-md md:hidden">
          <Button full variant={exam ? 'primary' : 'success'} disabled={!selected.length || checking} onClick={check}>
            {exam ? (queue.length > 1 ? t('Weiter') : t('Abgeben')) : t('Prüfen')}
          </Button>
        </div>
      )}

      <QuitModal
        open={quit}
        runKind={run?.kind}
        free={free}
        onClose={() => setQuit(false)}
        onConfirm={() => navigate(back)}
      />

      <ReportDialog
        q={q}
        open={report}
        onClose={(sent) => {
          setReport(false);
          if (sent) setReported((s) => new Set(s).add(q.id));
        }}
      />

      {graphOverlay !== null && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg">
              <Spinner />
            </div>
          }
        >
          <FoundationGraph
            module={graphOverlay.module}
            entryId={graphOverlay.entryId}
            onClose={() => setGraphOverlay(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
