import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'wouter';
import type {
  KnowledgeModuleResponse,
  ModuleId,
  ClientQuestion,
  QuestionCheckResponse,
  QuestionFoundationEntry,
  QuestionFoundationsResponse,
} from '@lernquest/shared';
import { fmtNum } from '../../components/Estimate.tsx';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button } from '../../components/ui.tsx';
import { useQuizT } from '../../i18n/features/quiz.ts';
import { api } from '../../lib/api.ts';
import { entryHref } from '../../lib/knowledge.ts';
import {
  findMatchingKnowledgeEntry,
  moduleFromQuestionId,
  parseQuestionSource,
  pickFoundationTargetId,
} from './questionLayout.ts';

function formatSelectedAnswer(q: ClientQuestion, selected: readonly string[], emptyLabel: string, tolLabel: (t: string) => string): string {
  if (q.type === 'estimate' && q.slider) {
    if (!selected.length) return emptyLabel;
    const v = Number(selected[0]);
    if (!Number.isFinite(v)) return emptyLabel;
    return `${fmtNum(v)}${q.slider.unit ? ` ${q.slider.unit}` : ''}`;
  }
  const texts = q.options.filter((o) => selected.includes(o.id)).map((o) => o.text);
  if (!texts.length) return emptyLabel;
  return texts.join(' · ');
}

function formatCorrectAnswer(q: ClientQuestion, answer: QuestionCheckResponse, tolLabel: (t: string) => string): string {
  if (q.type === 'estimate' && q.slider) {
    const base = `${fmtNum(answer.sliderAnswer ?? 0)}${q.slider.unit ? ` ${q.slider.unit}` : ''}`;
    return q.slider.tolerance > 0 ? `${base} (${tolLabel(fmtNum(q.slider.tolerance))})` : base;
  }
  return q.options
    .filter((o) => answer.correctOptionIds.includes(o.id))
    .map((o) => o.text)
    .join(' · ');
}

function FoundationStateBadge({ entry }: { entry: QuestionFoundationEntry }) {
  const t = useQuizT();
  if (entry.state === 'known') {
    return (
      <span className="inline-flex items-center gap-1 rounded-[7px] border border-success/30 bg-success-soft px-2 py-0.5 text-xs font-medium text-success-text">
        <Icon name="check" size={12} weight={2.4} />
        {t('Beherrscht')}
      </span>
    );
  }
  if (entry.state === 'uncertain') {
    return (
      <span className="inline-flex items-center gap-1 rounded-[7px] border border-warning/35 bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-text">
        <span className="font-mono font-bold" aria-hidden>?</span>
        {t('Unsicher')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[7px] border border-line bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">
      <span className="h-2 w-2 rounded-full bg-muted" aria-hidden />
      {t('Noch nicht getestet')}
    </span>
  );
}

function InternalSourceBadge({
  q,
  foundations,
  returnTo,
}: {
  q: ClientQuestion;
  foundations: QuestionFoundationsResponse | undefined;
  returnTo: string;
}) {
  const t = useQuizT();
  const parsed = parseQuestionSource(q);
  const mod = foundations?.module ?? parsed.module ?? moduleFromQuestionId(q.id);

  const { data: moduleKnowledge } = useQuery({
    queryKey: ['knowledge', mod],
    queryFn: () => api<KnowledgeModuleResponse>(`/api/knowledge/${mod}`),
    enabled: Boolean(mod),
    staleTime: 5 * 60_000,
  });

  const match = findMatchingKnowledgeEntry(q, moduleKnowledge, foundations);
  const label =
    parsed.lectureNumber !== null
      ? parsed.heading
        ? t('Vorlesung {num} · Abschnitt {heading}', { num: parsed.lectureNumber, heading: parsed.heading })
        : t('Vorlesung {num}', { num: parsed.lectureNumber })
      : parsed.heading
        ? `${parsed.fallbackLabel} · ${parsed.heading}`
        : parsed.fallbackLabel;

  if (match && mod) {
    return (
      <Link
        href={entryHref(match.entryId, { module: mod, returnTo })}
        className="inline-flex max-w-full items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-2.5 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-primary hover:text-primary-text"
        title={t('Im Wissen nachschlagen')}
      >
        <Icon name="book" size={14} className="shrink-0 text-primary-text" />
        <span className="truncate">{label}</span>
        <Icon name="chevronRight" size={13} className="shrink-0 text-muted" />
      </Link>
    );
  }

  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-2.5 py-1.5 text-[13px] font-medium text-muted">
      <Icon name="book" size={14} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function QuizFeedback({
  q,
  answer,
  phase,
  praise,
  selected,
  reported,
  returnTo,
  onReport,
  onNext,
  onOpenGraph,
}: {
  q: ClientQuestion;
  answer: QuestionCheckResponse;
  phase: 'correct' | 'wrong';
  praise: string;
  selected: string[];
  reported: boolean;
  returnTo: string;
  onReport: () => void;
  onNext: () => void;
  onOpenGraph: (module: ModuleId, entryId: string | null) => void;
}) {
  const t = useQuizT();
  const reduced = Boolean(useReducedMotion());
  const [collapsed, setCollapsed] = useState(false);

  const isCorrect = phase === 'correct';
  const fallbackModule = moduleFromQuestionId(q.id) ?? 'DS';

  const { data: foundations, isLoading: loadingFoundations } = useQuery({
    queryKey: ['question-foundations', q.id],
    queryFn: () => api<QuestionFoundationsResponse>(`/api/questions/${q.id}/foundations`),
    enabled: !isCorrect,
    staleTime: 60_000,
  });

  const graphModule = foundations?.module ?? fallbackModule;
  const targetEntryId = pickFoundationTargetId(foundations);

  const mineText = formatSelectedAnswer(q, selected, t('Keine Auswahl'), (tol) =>
    t('± {tol} zählt als richtig', { tol }),
  );
  const rightText = formatCorrectAnswer(q, answer, (tol) => t('± {tol} zählt als richtig', { tol }));

  return (
    <motion.section
      key={`fb-${q.id}-${phase}`}
      role="status"
      aria-live="polite"
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? undefined : { opacity: 0, y: 8 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={`relative z-30 -mx-4 mt-4 w-[calc(100%+2rem)] max-w-none rounded-t-[18px] border border-b-0 bg-elevated shadow-elevated md:mx-0 md:mt-0 md:w-full md:rounded-[16px] md:border md:shadow-card ${
        isCorrect ? 'border-success/40' : 'border-error/40'
      }`}
    >
      <div className="safe-bottom mx-auto max-w-2xl px-4 py-3 md:max-w-none md:p-3.5">
        {/* Kopfzeile mit Status, Meldung, Einklappen */}
        <div className="flex items-center gap-3">
          <motion.span
            initial={reduced ? false : { scale: 0.78 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
              isCorrect
                ? 'border-success/40 bg-success-soft text-success-text'
                : 'border-error/40 bg-error-soft text-error-text'
            }`}
          >
            <Icon name={isCorrect ? 'check' : 'x'} size={18} weight={2.4} />
          </motion.span>

          <div className="min-w-0 flex-1">
            <h2
              className={`font-display text-lg font-bold leading-tight ${
                isCorrect ? 'text-success-text' : 'text-error-text'
              }`}
            >
              {isCorrect ? praise : t('Nicht ganz …')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onReport}
            disabled={reported}
            aria-label={t('Frage melden')}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-transparent text-muted transition-colors hover:border-line hover:bg-surface-2 hover:text-ink disabled:opacity-35"
          >
            <Icon name="flag" size={16} />
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('Feedback ausklappen') : t('Feedback einklappen')}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-line bg-surface-2 text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            <Icon name={collapsed ? 'chevronUp' : 'chevronDown'} size={16} />
          </button>

          {collapsed && (
            <Button size="sm" variant={isCorrect ? 'success' : 'error'} onClick={onNext}>
              {t('Weiter')}
            </Button>
          )}
        </div>

        {/* Inhalt (einklappbar) */}
        {!collapsed && (
          <>
            <div className="mt-2.5 space-y-2.5 pr-0.5">
              {/* Gegenüberstellung bei falscher Antwort */}
              {!isCorrect && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-[12px] border border-error/30 bg-error-soft px-3 py-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-error-text">
                      {t('Deine Antwort')}
                    </p>
                    <Markdown
                      text={mineText}
                      className="mt-0.5 text-[15px] font-medium text-ink [&_p]:my-0"
                    />
                  </div>
                  <div className="rounded-[12px] border border-success/30 bg-success-soft px-3 py-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-success-text">
                      {t('Richtige Antwort')}
                    </p>
                    <Markdown
                      text={rightText}
                      className="mt-0.5 text-[15px] font-semibold text-ink [&_p]:my-0"
                    />
                  </div>
                </div>
              )}

              {/* Erklärung */}
              <div className="text-[15px] leading-relaxed text-ink">
                <Markdown text={answer.explanation} className="[&_p:first-child]:mt-0 [&_p:last-child]:mb-0" />
              </div>

              {/* Grundlagen-Abschnitt bei falscher Antwort */}
              {!isCorrect && (
                <div className="rounded-[12px] border border-line bg-surface p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {t('Grundlagen')}
                      </p>
                      <p className="text-[13px] text-muted">
                        {t('Vielleicht hilft dir ein Blick auf diese Grundlagen:')}
                      </p>
                    </div>
                  </div>

                  {loadingFoundations ? (
                    <p className="mt-1.5 text-[13px] text-muted">{t('Grundlagen werden geladen …')}</p>
                  ) : foundations && foundations.entries.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {foundations.entries.map((entry) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => onOpenGraph(graphModule, entry.id)}
                            className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[9px] border border-line bg-surface-2/60 px-2.5 py-1.5 text-left transition-colors hover:border-primary"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="shrink-0 font-mono text-xs text-muted">
                                VO{entry.unitNumber}
                              </span>
                              <span className="truncate text-sm font-medium text-ink">
                                <MathText text={entry.term} />
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {entry.answered > 0 && (
                                <span className="font-mono text-xs text-muted">
                                  {t('{correct}/{answered} richtig', {
                                    correct: entry.correct,
                                    answered: entry.answered,
                                  })}
                                </span>
                              )}
                              <FoundationStateBadge entry={entry} />
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    full
                    className="mt-2"
                    onClick={() => onOpenGraph(graphModule, targetEntryId)}
                  >
                    <Icon name="graph" size={16} />
                    {t('Warum verstehe ich das noch nicht?')}
                  </Button>
                </div>
              )}

            </div>

            {/* Quelle + Weiter immer direkt erreichbar */}
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 max-w-full">
                <InternalSourceBadge q={q} foundations={foundations} returnTo={returnTo} />
              </div>
              <Button
                variant={isCorrect ? 'success' : 'error'}
                onClick={onNext}
                className="w-full shrink-0 sm:w-auto sm:min-w-[140px]"
              >
                {t('Weiter')}
                <Icon name="arrowRight" size={16} />
              </Button>
            </div>
          </>
        )}
      </div>
    </motion.section>
  );
}
