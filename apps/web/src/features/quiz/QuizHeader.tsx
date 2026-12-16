import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Icon } from '../../components/icons.tsx';
import { useQuizT } from '../../i18n/features/quiz.ts';
import type { ProgressSegment } from './questionLayout.ts';
import { SegmentedProgress } from './SegmentedProgress.tsx';

const COMBO_MILESTONES = new Set([3, 5, 10, 15, 20]);

const fmtClock = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

export function QuizHeader({
  segments,
  exam,
  leftSec,
  combo,
  muted,
  free,
  wide,
  onQuit,
  onToggleMute,
}: {
  segments: ProgressSegment[];
  exam: boolean;
  leftSec: number | null;
  combo: number;
  muted: boolean;
  free?: boolean;
  wide: boolean;
  onQuit: () => void;
  onToggleMute: () => void;
}) {
  const t = useQuizT();
  const reduced = Boolean(useReducedMotion());

  return (
    <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur-md">
      <div className={`mx-auto flex h-14 items-center gap-3 px-4 sm:px-6 ${wide ? 'max-w-[1280px]' : 'max-w-[760px]'}`}>
        <button
          type="button"
          onClick={onQuit}
          aria-label={t('Beenden')}
          className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-transparent text-muted transition-colors hover:border-line hover:bg-surface-2 hover:text-ink"
        >
          <Icon name="x" size={20} weight={2} />
        </button>

        <SegmentedProgress segments={segments} />

        {free && (
          <span className="hidden shrink-0 rounded-[8px] border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted sm:inline-flex">
            {t('Freies Üben – ohne XP')}
          </span>
        )}

        {exam && leftSec !== null && (
          <span
            className={`shrink-0 rounded-[9px] border px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
              leftSec <= 60
                ? 'border-error/40 bg-error-soft text-error-text'
                : 'border-line bg-surface-2 text-ink'
            }`}
            aria-label={t('Restzeit')}
          >
            {fmtClock(leftSec)}
          </span>
        )}

        <AnimatePresence>
          {combo >= 2 && (
            <motion.span
              key={combo}
              data-combo
              initial={reduced ? false : { scale: 0.75, opacity: 0 }}
              animate={
                !reduced && COMBO_MILESTONES.has(combo)
                  ? { scale: [0.8, 1.2, 1], opacity: 1 }
                  : { scale: 1, opacity: 1 }
              }
              transition={{ duration: 0.2 }}
              exit={reduced ? undefined : { scale: 0.75, opacity: 0 }}
              className="flex shrink-0 items-center gap-1 rounded-[9px] border border-warning/30 bg-warning-soft px-2 py-1 font-mono text-xs font-semibold text-flame"
              aria-label={t('{p0}er-Combo', { p0: combo })}
            >
              <Icon name="flame" size={14} weight={2} />
              ×{combo}
            </motion.span>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? t('Ton an') : t('Ton aus')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-transparent text-muted transition-colors hover:border-line hover:bg-surface-2 hover:text-ink"
        >
          <Icon name={muted ? 'mute' : 'sound'} size={18} />
        </button>
      </div>
    </header>
  );
}
