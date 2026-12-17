import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Icon } from '../../components/icons.tsx';
import { Page } from '../../components/Shell.tsx';
import { PublicPage } from '../../components/PublicPage.tsx';
import { useLocale } from '../../i18n/index.tsx';
import { useLabJavaT } from '../../i18n/features/labJava.ts';
import { ArrayView, RecursionView, ReferencesView, StreamView } from './StageViews.tsx';
import {
  JAVA_LABS,
  type JavaLabDefinition,
  type JavaLabStep,
  type LabCopy,
  type LabId,
  type PredictionQuestion,
} from './simulation.ts';

const localized = (value: LabCopy, locale: 'de' | 'en') => value[locale];

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M9 6v12M15 6v12" />
    </svg>
  );
}

function CodePanel({
  lab,
  step,
  t,
}: {
  lab: JavaLabDefinition;
  step: JavaLabStep;
  t: ReturnType<typeof useLabJavaT>;
}) {
  const activeRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [step.line, lab.id]);

  return (
    <section
      aria-label={t('Programm')}
      className="flex min-h-[176px] min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:h-full"
    >
      <header className="flex h-10 shrink-0 items-center justify-between border-b border-line px-3.5">
        <h2 className="font-display text-[13px] font-bold text-ink">{t('Programm')}</h2>
        <span className="font-mono text-[13px] tabular-nums text-muted">
          {t('Zeile {line} von {total}', { line: step.line + 1, total: lab.code.length })}
        </span>
      </header>
      <ol
        className="min-h-0 flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[13px] leading-[21px] sm:text-sm sm:leading-[22px] lg:text-[15px] lg:leading-[22px]"
        aria-label={t('Programm')}
      >
        {lab.code.map((line, index) => {
          const active = index === step.line;
          return (
            <li
              key={`${index}-${line}`}
              ref={active ? activeRef : undefined}
              aria-current={active ? 'step' : undefined}
              className={`grid grid-cols-[1.75rem_minmax(0,1fr)] items-start rounded-lg px-2 py-px transition-colors ${
                active ? 'bg-primary/12 text-primary' : 'text-ink'
              }`}
            >
              <span
                className={`select-none text-right tabular-nums ${active ? 'font-bold text-primary' : 'text-muted'}`}
                aria-hidden
              >
                {index + 1}
              </span>
              <code className="min-w-0 whitespace-pre-wrap break-words pl-2.5">{line}</code>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StatePanel({
  lab,
  step,
  t,
  reducedMotion,
}: {
  lab: JavaLabDefinition;
  step: JavaLabStep;
  t: ReturnType<typeof useLabJavaT>;
  reducedMotion: boolean | null;
}) {
  const { locale } = useLocale();
  const badgeLabel =
    lab.id === 'streams'
      ? t('Ein Wert nach dem anderen')
      : lab.id === 'recursion'
        ? t('Stackframes')
        : lab.id === 'sort'
          ? t('Insertion Sort')
          : t('Stack & Heap');

  return (
    <section
      aria-label={t('Laufzeit-Zustand')}
      className="flex min-h-[248px] min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:h-full"
    >
      <header className="flex h-10 shrink-0 items-center justify-between border-b border-line px-3.5">
        <h2 className="font-display text-[13px] font-bold text-ink">{t('Laufzeit-Zustand')}</h2>
        <span className="rounded-lg bg-surface-2 px-2.5 py-0.5 text-[13px] font-semibold text-muted">
          {badgeLabel}
        </span>
      </header>
      {lab.id === 'streams' && <StreamView step={step} t={t} reducedMotion={reducedMotion} />}
      {lab.id === 'recursion' && <RecursionView step={step} t={t} reducedMotion={reducedMotion} />}
      {lab.id === 'sort' && <ArrayView step={step} t={t} reducedMotion={reducedMotion} />}
      {lab.id === 'references' && <ReferencesView step={step} t={t} reducedMotion={reducedMotion} />}
      <p
        className="min-h-[48px] shrink-0 border-t border-line px-3.5 py-2 text-[15px] leading-snug text-ink lg:text-base"
        aria-live="polite"
      >
        {localized(step.explanation, locale)}
      </p>
    </section>
  );
}

function PredictionPanel({
  question,
  response,
  onAnswer,
  onSkip,
  t,
  locale,
}: {
  question?: PredictionQuestion;
  response?: { choice?: number; skipped?: boolean };
  onAnswer: (choice: number) => void;
  onSkip: () => void;
  t: ReturnType<typeof useLabJavaT>;
  locale: 'de' | 'en';
}) {
  if (!question) {
    return (
      <div className="flex min-h-[52px] items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2 text-sm text-muted">
        <Icon name="sparkle" size={18} className="shrink-0 text-primary" />
        <span>{t('In diesem Schritt ist keine Vorhersage markiert.')}</span>
      </div>
    );
  }
  const selected = response?.choice;
  const answered = selected !== undefined;
  return (
    <section
      aria-labelledby="prediction-title"
      className="rounded-2xl border border-primary/35 bg-surface px-3.5 py-2.5"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="shrink-0 rounded-lg bg-primary-soft px-2 py-0.5 text-[13px] font-bold text-primary-text">
            {t('Vorhersage')}
          </span>
          <h2 id="prediction-title" className="font-display min-w-0 flex-1 text-[15px] font-bold leading-5 text-ink lg:text-base">
            {localized(question.prompt, locale)}
          </h2>
        </div>
        {!answered && !response?.skipped && (
          <button
            type="button"
            onClick={onSkip}
            className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-semibold text-muted hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
          >
            {t('Überspringen')}
          </button>
        )}
      </div>
      {!answered && !response?.skipped ? (
        <div className="grid gap-1.5 sm:grid-cols-3">
          {question.options.map((option, index) => (
            <button
              type="button"
              key={index}
              onClick={() => onAnswer(index)}
              aria-label={`${t('Antwort auswählen')}: ${localized(option.label, locale)}`}
              className="min-h-9 rounded-xl border border-line bg-bg px-3 py-1.5 text-left text-[13px] leading-4 text-ink transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary lg:text-sm"
            >
              {localized(option.label, locale)}
            </button>
          ))}
        </div>
      ) : (
        <p
          role="status"
          className={`text-sm leading-5 lg:text-[15px] ${
            response?.skipped
              ? 'text-muted'
              : question.options[selected!]?.correct
                ? 'text-success'
                : 'text-error'
          }`}
        >
          <span className="font-bold">
            {response?.skipped
              ? `${t('Übersprungen')}. `
              : question.options[selected!]?.correct
                ? `${t('Richtig')}. `
                : `${t('Noch nicht')}. `}
          </span>
          {localized(question.feedback, locale)}
        </p>
      )}
    </section>
  );
}

export function JavaLab({ publicPage = false }: { publicPage?: boolean }) {
  const t = useLabJavaT();
  const { locale } = useLocale();
  const reducedMotion = useReducedMotion();
  const [labId, setLabId] = useState<LabId>('streams');
  const [stepIndex, setStepIndex] = useState(0);
  const [responses, setResponses] = useState<Record<number, { choice?: number; skipped?: boolean }>>({});
  const [auto, setAuto] = useState(false);
  const [speed, setSpeed] = useState(1400);

  const lab = useMemo(() => JAVA_LABS.find((item) => item.id === labId) ?? JAVA_LABS[0]!, [labId]);
  const maxStep = lab.steps.length - 1;
  const step = lab.steps[stepIndex]!;
  const currentQuestion = lab.questions[stepIndex];
  const response = responses[stepIndex];
  const canAdvance = !currentQuestion || response?.choice !== undefined || response?.skipped === true;

  useEffect(() => {
    if (!auto) return;
    if (stepIndex >= maxStep) {
      setAuto(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (currentQuestion && !canAdvance) {
        setAuto(false);
        return;
      }
      setStepIndex((current) => Math.min(current + 1, maxStep));
    }, speed);
    return () => window.clearTimeout(timer);
  }, [auto, stepIndex, maxStep, speed, currentQuestion, canAdvance]);

  const previous = () => setStepIndex((current) => Math.max(0, current - 1));
  const next = () => {
    if (!canAdvance) return;
    setStepIndex((current) => Math.min(current + 1, maxStep));
  };
  const selectStep = (value: number) => setStepIndex(Math.max(0, Math.min(maxStep, value)));
  const restart = () => {
    setStepIndex(0);
    setResponses({});
    setAuto(false);
  };
  const selectLab = (id: LabId) => {
    setLabId(id);
    setStepIndex(0);
    setResponses({});
    setAuto(false);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement && event.target.closest('input, select, textarea'))
      ) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((current) => Math.max(0, current - 1));
      } else if (event.key === 'ArrowRight' && canAdvance) {
        event.preventDefault();
        setStepIndex((current) => Math.min(current + 1, maxStep));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canAdvance, maxStep]);

  const content = (
    <div className="w-full space-y-2">
      <header className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="rounded-md bg-primary-soft px-2 py-0.5 text-[13px] font-bold text-primary-text">
              {t('Java')}
            </span>
            {publicPage && (
              <h1 className="font-display text-xl font-bold leading-6 text-ink sm:text-2xl">{t('Java-Labor')}</h1>
            )}
            <p className={publicPage ? 'hidden text-sm text-muted 2xl:inline' : 'text-sm text-muted'}>{localized(lab.description, locale)}</p>
          </div>
        </div>

        <nav aria-label={t('Beispiel wählen')} className="flex flex-wrap gap-1.5 pb-0.5">
          {JAVA_LABS.map((item) => {
            const active = item.id === labId;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => selectLab(item.id)}
                aria-pressed={active}
                className={`min-h-9 shrink-0 rounded-xl border px-3 py-1.5 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-primary lg:text-sm ${
                  active
                    ? 'border-primary bg-primary/12 text-primary'
                    : 'border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                {localized(item.title, locale)}
              </button>
            );
          })}
        </nav>
      </header>

      <div className="grid gap-2.5 lg:h-[clamp(260px,39vh,380px)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <CodePanel lab={lab} step={step} t={t} />
        <StatePanel lab={lab} step={step} t={t} reducedMotion={reducedMotion} />
      </div>

      <PredictionPanel
        question={currentQuestion}
        response={response}
        onAnswer={(choice) => setResponses((current) => ({ ...current, [stepIndex]: { choice } }))}
        onSkip={() => setResponses((current) => ({ ...current, [stepIndex]: { skipped: true } }))}
        t={t}
        locale={locale}
      />

      <footer className="grid gap-2.5 rounded-2xl border border-line bg-surface p-2.5 sm:p-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)] lg:items-center">
        <div className="min-w-0" aria-live="polite">
          <div className="mb-1 text-[13px] font-semibold text-muted">{t('Ausgabe')}</div>
          {step.output.length ? (
            <code className="block overflow-x-auto whitespace-pre rounded-lg border border-line bg-bg px-2.5 py-1.5 font-mono text-sm text-ink lg:text-[15px]">
              {step.output.join('\n')}
            </code>
          ) : (
            <span className="text-[13px] text-muted">{t('Noch keine Ausgabe')}</span>
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-label={t('Zurück')}
              title={t('Zurück')}
              onClick={previous}
              disabled={stepIndex === 0}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-line bg-bg px-2.5 text-[13px] font-bold text-ink transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Icon name="chevronLeft" size={17} /> <span className="hidden sm:inline">{t('Zurück')}</span>
            </button>
            <button
              type="button"
              aria-label={t('Weiter')}
              title={t('Weiter')}
              onClick={next}
              disabled={!canAdvance || stepIndex === maxStep}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-primary bg-primary px-3 text-[13px] font-bold text-on-primary transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="hidden sm:inline">{t('Weiter')}</span> <Icon name="chevronRight" size={17} />
            </button>
            <button
              type="button"
              onClick={() => setAuto((playing) => !playing)}
              disabled={stepIndex === maxStep && !auto}
              aria-pressed={auto}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                auto
                  ? 'border-primary bg-primary/12 text-primary'
                  : 'border-line bg-bg text-ink hover:bg-surface-2'
              }`}
            >
              {auto ? <PauseIcon /> : <Icon name="play" size={16} />}
              {auto ? t('Pause') : t('Auto')}
            </button>
            <button
              type="button"
              aria-label={t('Zurücksetzen')}
              title={t('Zurücksetzen')}
              onClick={restart}
              disabled={stepIndex === 0 && Object.keys(responses).length === 0 && !auto}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-bg text-ink transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Icon name="refresh" size={16} />
            </button>
            <label className="ml-auto flex h-9 items-center gap-1.5 rounded-xl border border-line bg-bg px-2.5 text-[13px] text-muted">
              {t('Tempo')}
              <select
                aria-label={t('Tempo')}
                value={speed}
                onChange={(event) => setSpeed(Number(event.currentTarget.value))}
                className="max-w-[108px] bg-transparent text-[13px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <option value={2200}>{t('Langsam')}</option>
                <option value={1400}>{t('Normal')}</option>
                <option value={800}>{t('Schnell')}</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              aria-label={t('Schritt auswählen')}
              aria-valuetext={t('Schritt {current} von {total}', {
                current: stepIndex + 1,
                total: lab.steps.length,
              })}
              type="range"
              min={0}
              max={maxStep}
              value={stepIndex}
              onChange={(event) => selectStep(Number(event.currentTarget.value))}
              className="h-2 min-w-0 flex-1 accent-primary focus-visible:outline-2 focus-visible:outline-primary"
            />
            <output className="shrink-0 whitespace-nowrap text-right font-mono text-[13px] tabular-nums text-muted">
              {t('Schritt {current} von {total}', { current: stepIndex + 1, total: lab.steps.length })}
            </output>
          </div>
        </div>
      </footer>
      <p className="hidden text-center text-[13px] text-muted lg:block">
        {t('Pfeiltasten ← und → bewegen den Schritt.')}
      </p>
    </div>
  );

  return publicPage ? (
    <PublicPage width="full">{content}</PublicPage>
  ) : (
    <Page width="full" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Java-Labor')}</h1>}>
      {content}
    </Page>
  );
}
