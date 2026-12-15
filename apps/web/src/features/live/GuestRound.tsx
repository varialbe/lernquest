import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import type { LiveSnapshot } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { Button, Card, Pill, ProgressBar } from '../../components/ui.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { ConnectionBadge, useCountdown } from './ConnectionBadge.tsx';
import { LiveDiagram } from './LiveDiagram.tsx';
import { distributionStats, evaluateGuestRound, OPTION_LETTERS } from './live.ts';
import type { LiveConnectionState } from './useLiveRoom.ts';

export function GuestRound({
  alias,
  snapshot,
  clockOffsetMs,
  connection,
  submittedSelection,
  submitting,
  submitError,
  onSubmitAnswer,
  onRetryConnection,
}: {
  alias: string;
  snapshot: LiveSnapshot;
  clockOffsetMs: number;
  connection: LiveConnectionState;
  submittedSelection: string[] | null;
  submitting: boolean;
  submitError: string | null;
  onSubmitAnswer: (round: number, selected: string[]) => void;
  onRetryConnection: () => void;
}) {
  const t = useLiveT();
  const { seconds, progress } = useCountdown(snapshot.deadline, clockOffsetMs, snapshot.durationSec);
  const [draftSelection, setDraftSelection] = useState<string[]>([]);

  const question = snapshot.question;
  const result = snapshot.result;
  const isQuestion = snapshot.phase === 'question';
  const isRevealed = snapshot.phase === 'revealed' || snapshot.phase === 'finished';
  const isFinished = snapshot.phase === 'finished';
  const isMulti = question?.type === 'multi';
  const hasSubmitted = Boolean(submittedSelection && submittedSelection.length > 0);

  useEffect(() => {
    setDraftSelection([]);
  }, [snapshot.round, question?.id]);

  const evalResult = useMemo(() => {
    if (!result) return null;
    return evaluateGuestRound(result, submittedSelection ?? []);
  }, [result, submittedSelection]);

  const bars = useMemo(() => {
    if (!question || !result) return new Map<string, { count: number; pct: number; isCorrect: boolean }>();
    return new Map(distributionStats(question.options, result).map((b) => [b.optionId, b]));
  }, [question, result]);

  const activeSelected = useMemo(
    () => new Set(submittedSelection ?? draftSelection),
    [submittedSelection, draftSelection],
  );

  const selectedLetters = useMemo(() => {
    if (!question || !submittedSelection) return '';
    return submittedSelection
      .map((id) => {
        const idx = question.options.findIndex((o) => o.id === id);
        return idx >= 0 ? (OPTION_LETTERS[idx] ?? String(idx + 1)) : id;
      })
      .join(', ');
  }, [question, submittedSelection]);

  const handleOptionTap = (optionId: string) => {
    if (!question || !isQuestion || hasSubmitted || submitting) return;
    if (!isMulti) {
      setDraftSelection([optionId]);
      onSubmitAnswer(snapshot.round, [optionId]);
      return;
    }
    setDraftSelection((prev) =>
      prev.includes(optionId) ? prev.filter((x) => x !== optionId) : [...prev, optionId],
    );
  };

  const timerColor =
    seconds <= 3 ? 'var(--c-error)' : seconds <= 7 ? 'var(--c-warning)' : 'var(--c-primary)';

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3.5 pb-6">
      {/* Kopfzeile */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Pill tone="primary">
            {t('Frage {round} von {total}', { round: snapshot.round, total: snapshot.rounds })}
          </Pill>
          <span className="truncate text-xs font-semibold text-muted">{alias}</span>
        </div>
        <div className="flex items-center gap-2">
          {isQuestion && (
            <span
              data-testid="guest-countdown"
              className={`font-mono text-base font-bold tabular-nums ${
                seconds <= 3 ? 'text-error-text' : seconds <= 7 ? 'text-warning-text' : 'text-ink'
              }`}
            >
              {t('{sec} s', { sec: seconds })}
            </span>
          )}
          <ConnectionBadge state={connection} onRetry={onRetryConnection} />
        </div>
      </div>

      {isQuestion && <ProgressBar value={progress} color={timerColor} height={6} />}

      {/* Sofortige Bestätigung oder Ergebnisbanner */}
      {isQuestion && hasSubmitted && (
        <Card tone="success" className="flex items-start gap-3 px-4 py-3" aria-live="polite">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success text-on-success">
            <Icon name="check" size={14} />
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-display text-base font-bold text-ink">{t('Antwort ist da')}</p>
            <p className="text-muted">
              {t('Du hast gewählt: {choices}', { choices: selectedLetters })} · {t('Auflösung folgt nach Ablauf der Zeit.')}
            </p>
          </div>
        </Card>
      )}

      {isRevealed && evalResult && (
        <Card
          tone={evalResult.isCorrect ? 'success' : evalResult.answered ? 'error' : 'muted'}
          className="flex items-start gap-3 px-4 py-3"
          aria-live="polite"
        >
          <span
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
              evalResult.isCorrect
                ? 'bg-success text-on-success'
                : evalResult.answered
                  ? 'bg-error text-on-error'
                  : 'bg-surface text-muted border border-line'
            }`}
          >
            <Icon name={evalResult.isCorrect ? 'check' : evalResult.answered ? 'x' : 'clock'} size={15} />
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-display text-base font-bold text-ink">
              {evalResult.isCorrect
                ? t('Richtig!')
                : evalResult.answered
                  ? t('Leider falsch')
                  : t('Keine Antwort abgegeben')}
            </p>
            {!evalResult.answered && (
              <p className="text-muted">{t('Zeit abgelaufen – die Auflösung läuft.')}</p>
            )}
          </div>
        </Card>
      )}

      {question && (
        <>
          <Card className="space-y-3 p-4">
            <div className="font-display text-lg font-bold leading-snug text-ink">
              <Markdown text={question.prompt} />
            </div>
            {isQuestion && isMulti && !hasSubmitted && (
              <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">
                {t('Mehrere Antworten möglich')}
              </p>
            )}
            {question.context && (
              <LiveDiagram
                key={question.id}
                context={question.context}
                prompt={question.prompt}
                reveal={isRevealed}
              />
            )}
          </Card>

          <div className="flex flex-col gap-2.5">
            {question.options.map((opt, idx) => {
              const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
              const selected = activeSelected.has(opt.id);
              const stat = bars.get(opt.id);
              const isRight = Boolean(stat?.isCorrect);
              const isOwnWrong = isRevealed && selected && !isRight;

              let styleCls = 'border-line bg-surface hover:border-line-strong';
              if (isQuestion && selected) {
                styleCls = 'border-primary bg-primary-soft';
              } else if (isRevealed && isRight) {
                styleCls = 'border-success bg-success-soft';
              } else if (isOwnWrong) {
                styleCls = 'border-error bg-error-soft';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isQuestion || hasSubmitted || submitting}
                  aria-pressed={selected}
                  onClick={() => handleOptionTap(opt.id)}
                  className={`flex min-h-[58px] w-full touch-manipulation items-center justify-between gap-3 rounded-[14px] border px-3.5 py-3 text-left transition-colors active:scale-[0.99] disabled:cursor-default ${styleCls}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border font-mono text-sm font-bold ${
                        isRevealed && isRight
                          ? 'border-success bg-success text-on-success'
                          : isOwnWrong
                            ? 'border-error bg-error text-on-error'
                            : selected
                              ? 'border-primary bg-primary text-on-primary'
                              : 'border-line-strong bg-surface-2 text-ink'
                      }`}
                    >
                      {isRevealed && isRight ? (
                        <Icon name="check" size={16} />
                      ) : isOwnWrong ? (
                        <Icon name="x" size={16} />
                      ) : (
                        letter
                      )}
                    </span>
                    <div className="min-w-0 text-base font-medium text-ink">
                      <Markdown text={opt.text} inline />
                    </div>
                  </div>

                  {isRevealed && stat && (
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="font-mono text-xs font-semibold text-muted tabular-nums">
                        {stat.pct}%
                      </span>
                      {selected && (
                        <span className="text-[11px] font-semibold text-ink">{t('Deine Wahl')}</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {submitError && (
            <p role="alert" className="rounded-[10px] border border-error/30 bg-error-soft px-3 py-2 text-sm font-medium text-error-text">
              {submitError}
            </p>
          )}

          {isQuestion && isMulti && !hasSubmitted && (
            <Button
              size="lg"
              full
              disabled={draftSelection.length === 0 || submitting}
              onClick={() => onSubmitAnswer(snapshot.round, draftSelection)}
            >
              {submitting ? t('Wird gesendet …') : t('Antwort absenden')}
            </Button>
          )}

          {isRevealed && result && (
            <Card tone="muted" className="space-y-1.5 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <Icon name="info" size={14} />
                <span>{t('Erklärung')}</span>
              </div>
              <div className="text-sm leading-relaxed text-ink">
                <Markdown text={result.explanation} />
              </div>
            </Card>
          )}

          {isFinished && snapshot.leaderboard && snapshot.leaderboard.length > 0 && (
            <Card className="space-y-2 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <Icon name="trophy" size={14} />
                <span>{t('Bestenliste')}</span>
              </div>
              <ol className="space-y-1.5">
                {snapshot.leaderboard.map((entry, idx) => {
                  const isMe = entry.alias === alias;
                  return (
                    <li
                      key={entry.alias}
                      className={`flex items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-sm ${
                        isMe ? 'border-primary bg-primary-soft font-semibold' : 'border-line bg-surface-2'
                      }`}
                    >
                      <span className="truncate text-ink">
                        <span className="mr-2 font-mono text-xs text-muted">#{idx + 1}</span>
                        {entry.alias}
                      </span>
                      <span className="shrink-0 font-mono text-xs font-semibold text-ink tabular-nums">
                        {t('{points} Pkt', { points: entry.points })}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </Card>
          )}

          {isFinished && (
            <div className="space-y-2 pt-2 text-center">
              <p className="text-xs text-muted">
                {t('Keine Anmeldung. Deine Antworten werden nach der Runde gelöscht.')}
              </p>
              <Link
                href="/"
                className="inline-block text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                {t('LernQuest ausprobieren')}
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
