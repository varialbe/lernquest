import { useQuizT } from '../../i18n/features/quiz.ts';
import type { ProgressSegment } from './questionLayout.ts';

const SEGMENT_CLASS: Record<ProgressSegment['state'], string> = {
  correct: 'bg-success',
  retried: 'bg-warning',
  wrong: 'bg-error',
  answered: 'bg-primary',
  open: 'bg-surface-2 border border-line',
};

/** Segmentierte Fortschrittsleiste pro Frage (richtig / falsch / offen). */
export function SegmentedProgress({ segments }: { segments: ProgressSegment[] }) {
  const t = useQuizT();
  const doneCount = segments.filter((s) => s.state !== 'open').length;

  return (
    <div
      className="flex flex-1 items-center gap-1"
      role="progressbar"
      aria-valuenow={doneCount}
      aria-valuemin={0}
      aria-valuemax={segments.length}
      aria-label={t('Fortschritt: {done} von {total} beantwortet', { done: doneCount, total: segments.length })}
    >
      {segments.map((seg) => {
        const cls =
          seg.current && seg.state === 'open'
            ? 'bg-primary/35 border border-primary/60'
            : SEGMENT_CLASS[seg.state];
        return (
          <span
            key={seg.questionId}
            data-segment-state={seg.state}
            data-segment-current={seg.current ? 'true' : undefined}
            className={`h-2.5 flex-1 rounded-full transition-colors duration-200 ${cls} ${
              seg.current ? 'ring-2 ring-primary/50 ring-offset-1 ring-offset-bg' : ''
            }`}
          />
        );
      })}
    </div>
  );
}
