import { motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import type { LiveSnapshot } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { Button, Card, Kbd, Pill, ProgressBar } from '../../components/ui.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { ConnectionBadge, useCountdown } from './ConnectionBadge.tsx';
import { LiveDiagram } from './LiveDiagram.tsx';
import { distributionStats, formatCodeSpaced, OPTION_LETTERS } from './live.ts';
import type { LiveConnectionState } from './useLiveRoom.ts';

export function HostStage({
  snapshot,
  clockOffsetMs,
  connection,
  busy,
  isFullscreen,
  onReveal,
  onNext,
  onResetToPrep,
  onRetryConnection,
  onToggleFullscreen,
  onRequestLeave,
}: {
  snapshot: LiveSnapshot;
  clockOffsetMs: number;
  connection: LiveConnectionState;
  busy: boolean;
  isFullscreen: boolean;
  onReveal: () => void;
  onNext: () => void;
  onResetToPrep: () => void;
  onRetryConnection: () => void;
  onToggleFullscreen: () => void;
  onRequestLeave: () => void;
}) {
  const t = useLiveT();
  const reduced = useReducedMotion();
  const { seconds, progress } = useCountdown(snapshot.deadline, clockOffsetMs, snapshot.durationSec);

  const question = snapshot.question;
  const result = snapshot.result;
  const isQuestion = snapshot.phase === 'question';
  const isRevealed = snapshot.phase === 'revealed' || snapshot.phase === 'finished';
  const isFinished = snapshot.phase === 'finished';

  const bars = useMemo(() => {
    if (!question || !result) return [];
    return distributionStats(question.options, result);
  }, [question, result]);

  const barByOption = useMemo(() => new Map(bars.map((b) => [b.optionId, b])), [bars]);

  const timerTone =
    !isQuestion
      ? 'text-muted'
      : seconds <= 3
        ? 'text-error-text'
        : seconds <= 7
          ? 'text-warning-text'
          : 'text-ink';

  const timerBarColor =
    seconds <= 3 ? 'var(--c-error)' : seconds <= 7 ? 'var(--c-warning)' : 'var(--c-primary)';

  const hasContext = Boolean(question?.context);

  return (
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col justify-between gap-4">
      {/* Kopfzeile für Beamer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-surface px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Pill tone="primary">
            {t('Frage {round} von {total}', { round: snapshot.round, total: snapshot.rounds })}
          </Pill>
          <span className="rounded-[8px] border border-line bg-surface-2 px-2.5 py-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
            {formatCodeSpaced(snapshot.code)}
          </span>
          <ConnectionBadge state={connection} onRetry={onRetryConnection} />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 font-mono text-base font-semibold text-ink tabular-nums">
            <Icon name="users" size={18} className="text-muted" />
            <span data-testid="host-answered-count">
              {t('{answered} / {total} Antworten', {
                answered: snapshot.answeredCount,
                total: snapshot.playerCount,
              })}
            </span>
          </div>

          {isQuestion && (
            <div className="flex items-center gap-2.5">
              <div className="hidden w-28 sm:block">
                <ProgressBar value={progress} color={timerBarColor} height={8} />
              </div>
              <span
                data-testid="host-countdown"
                className={`min-w-[3.2ch] text-right font-mono text-2xl font-bold tabular-nums ${timerTone}`}
              >
                {t('{sec} s', { sec: seconds })}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {isQuestion && (
              <Button size="sm" disabled={busy} onClick={onReveal}>
                {busy ? t('Auflösung …') : t('Jetzt auflösen')}
              </Button>
            )}
            {snapshot.phase === 'revealed' && (
              <Button size="sm" disabled={busy} onClick={onNext}>
                <span>{t('Nächste Frage')}</span>
                <Icon name="arrowRight" size={16} />
              </Button>
            )}
            {isFinished && (
              <Button size="sm" onClick={onResetToPrep}>
                <Icon name="refresh" size={16} />
                <span>{t('Neue Runde vorbereiten')}</span>
              </Button>
            )}

            <Button variant="secondary" size="sm" onClick={onToggleFullscreen} aria-label={isFullscreen ? t('Vollbild beenden') : t('Vollbild')}>
              <Icon name="expand" size={16} />
            </Button>
            {!isFinished && (
              <Button variant="danger-outline" size="sm" onClick={onRequestLeave}>
                <Icon name="x" size={16} />
                <span className="hidden sm:inline">{t('Beenden')}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Hauptbühne */}
      {question && (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <div className={hasContext ? 'space-y-4' : 'mx-auto w-full max-w-4xl space-y-5'}>
            <div className="rounded-[16px] border border-line bg-surface px-5 py-4">
              <div className="font-display text-xl font-bold leading-snug text-ink sm:text-2xl xl:text-[1.75rem]">
                <Markdown text={question.prompt} />
              </div>
            </div>

            <div className={hasContext ? 'grid grid-cols-1 items-start gap-5 lg:grid-cols-12' : 'space-y-4'}>
              {question.context && (
                <div className="lg:col-span-6">
                  <LiveDiagram
                    key={question.id}
                    context={question.context}
                    prompt={question.prompt}
                    reveal={isRevealed}
                    beamer
                  />
                </div>
              )}

              <div className={`${hasContext ? 'lg:col-span-6' : ''} flex flex-col gap-3`}>
                <div className={hasContext ? 'flex flex-col gap-2.5' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
                  {question.options.map((opt, idx) => {
                    const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                    const stat = barByOption.get(opt.id);
                    const right = Boolean(stat?.isCorrect);
                    const dimmed = isRevealed && !right;

                    return (
                      <div
                        key={opt.id}
                        className={`relative overflow-hidden rounded-[14px] border px-4 py-3 transition-colors ${
                          isRevealed && right
                            ? 'border-success bg-success-soft'
                            : 'border-line bg-surface'
                        } ${dimmed ? 'opacity-75' : ''}`}
                      >
                        {isRevealed && stat && (
                          <motion.div
                            aria-hidden
                            className={`absolute inset-y-0 left-0 ${
                              right ? 'bg-success/18' : 'bg-primary/12'
                            }`}
                            initial={{ width: 0 }}
                            animate={{ width: `${stat.pct}%` }}
                            transition={reduced ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                          />
                        )}

                        <div className="relative z-10 flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border font-mono text-sm font-bold ${
                                isRevealed && right
                                  ? 'border-success bg-success text-on-success'
                                  : 'border-line-strong bg-surface-2 text-ink'
                              }`}
                            >
                              {isRevealed && right ? <Icon name="check" size={16} /> : letter}
                            </span>
                            <div className="min-w-0 text-base font-medium text-ink sm:text-lg">
                              <Markdown text={opt.text} inline />
                            </div>
                          </div>

                          {isRevealed && stat && (
                            <div className="shrink-0 font-mono text-sm font-semibold text-ink tabular-nums">
                              {stat.count} · {stat.pct}%
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {isRevealed && result && (
                  <Card tone="primary" className="space-y-1.5 px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary-text">
                      <Icon name="info" size={14} />
                      <span>{t('Erklärung')}</span>
                    </div>
                    <div className="text-base leading-relaxed text-ink">
                      <Markdown text={result.explanation} />
                    </div>
                  </Card>
                )}

                {isRevealed && snapshot.leaderboard && snapshot.leaderboard.length > 0 && (
                  <Card className="space-y-2 px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      <Icon name="trophy" size={14} />
                      <span>{t('Bestenliste')}</span>
                    </div>
                    <ol className="space-y-1.5">
                      {snapshot.leaderboard.map((entry, idx) => (
                        <li
                          key={entry.alias}
                          className="flex items-center justify-between gap-3 rounded-[10px] border border-line bg-surface-2 px-3 py-1.5 text-sm"
                        >
                          <div className="flex items-center gap-2.5 font-medium text-ink">
                            <span className="font-mono text-xs font-bold text-muted">#{idx + 1}</span>
                            <span>{entry.alias}</span>
                          </div>
                          <div className="flex items-center gap-3 font-mono text-xs text-muted tabular-nums">
                            <span>{t('{correct} richtig', { correct: entry.correct })}</span>
                            <span className="font-semibold text-ink">{t('{points} Pkt', { points: entry.points })}</span>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </Card>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dezenter Tastaturhinweis am Rand */}
      <div className="hidden items-center justify-between gap-2 text-xs text-muted lg:flex">
        <span>{t('Keine Anmeldung · Antworten werden nach der Runde gelöscht')}</span>
        {!isFinished && (
          <span className="flex items-center gap-1.5">
            <Kbd>{t('Leertaste')}</Kbd>
            <Kbd>→</Kbd>
            <span>{t('Leertaste oder → für nächsten Schritt')}</span>
          </span>
        )}
      </div>
    </div>
  );
}
