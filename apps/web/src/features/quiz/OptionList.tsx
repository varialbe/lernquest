import { motion, useReducedMotion } from 'motion/react';
import type { ClientQuestion } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';

export type QuizPhase = 'answering' | 'correct' | 'wrong';

export function OptionCard({
  q,
  correctOptionIds,
  disabled = false,
  opt,
  index,
  selected,
  phase,
  onToggle,
}: {
  q: ClientQuestion;
  correctOptionIds?: string[];
  disabled?: boolean;
  opt: ClientQuestion['options'][number];
  index: number;
  selected: boolean;
  phase: QuizPhase;
  onToggle: () => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const isRight = correctOptionIds?.includes(opt.id) ?? false;
  const reveal = phase !== 'answering';
  const multi = q.type === 'multi';

  let cardCls = 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/50';
  let badgeCls = 'border-line-strong bg-surface-2 text-muted';

  if (selected && !reveal) {
    cardCls = 'border-primary bg-primary-soft';
    badgeCls = 'border-primary bg-primary text-on-primary';
  }
  if (reveal && isRight) {
    cardCls = 'border-success bg-success-soft';
    badgeCls = 'border-success bg-success text-on-success';
  }
  if (reveal && selected && !isRight) {
    cardCls = 'border-error bg-error-soft';
    badgeCls = 'border-error bg-error text-on-error';
  }

  return (
    <motion.button
      type="button"
      onClick={onToggle}
      disabled={reveal || disabled}
      whileTap={reveal || reduced ? undefined : { scale: 0.99 }}
      animate={reveal && isRight && !reduced ? { scale: [1, 1.015, 1] } : { scale: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={`flex w-full items-center gap-3.5 rounded-[14px] border px-3.5 py-3 text-left transition-colors duration-150 ${cardCls} ${
        reveal && !isRight && !selected ? 'opacity-60' : ''
      }`}
      aria-pressed={selected}
      data-option-id={opt.id}
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center border font-mono text-xs font-semibold ${
          multi ? 'rounded-[7px]' : 'rounded-[8px]'
        } ${badgeCls}`}
        aria-hidden
      >
        {reveal && isRight ? (
          <Icon name="check" size={14} weight={2.4} />
        ) : reveal && selected && !isRight ? (
          <Icon name="x" size={14} weight={2.4} />
        ) : multi && selected ? (
          <Icon name="check" size={14} weight={2.4} />
        ) : (
          index + 1
        )}
      </span>
      <Markdown text={opt.text} className="min-w-0 flex-1 text-[16px] font-medium leading-snug text-ink [&_p]:my-0" />
    </motion.button>
  );
}

export function TrueFalse({
  q,
  correctOptionIds,
  disabled = false,
  selected,
  phase,
  onPick,
}: {
  q: ClientQuestion;
  correctOptionIds?: string[];
  disabled?: boolean;
  selected: string[];
  phase: QuizPhase;
  onPick: (id: string) => void;
}) {
  const reduced = Boolean(useReducedMotion());

  return (
    <div className="grid grid-cols-2 gap-3">
      {q.options.map((o, idx) => {
        const sel = selected.includes(o.id);
        const reveal = phase !== 'answering';
        const right = correctOptionIds?.includes(o.id) ?? false;

        let cls = 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/50';
        if (sel && !reveal) cls = 'border-primary bg-primary-soft';
        if (reveal && right) cls = 'border-success bg-success-soft';
        if (reveal && sel && !right) cls = 'border-error bg-error-soft';

        return (
          <motion.button
            key={o.id}
            type="button"
            whileTap={reveal || reduced ? undefined : { scale: 0.985 }}
            disabled={reveal || disabled}
            onClick={() => onPick(o.id)}
            aria-pressed={sel}
            data-option-id={o.id}
            className={`relative flex min-h-28 flex-col items-center justify-center gap-2 rounded-[16px] border p-4 transition-colors duration-150 ${cls} ${
              reveal && !right && !sel ? 'opacity-60' : ''
            }`}
          >
            <span
              className={`absolute left-3 top-3 flex h-6 w-6 items-center justify-center rounded-[7px] border font-mono text-xs font-semibold ${
                sel ? 'border-primary bg-primary text-on-primary' : 'border-line-strong bg-surface-2 text-muted'
              }`}
              aria-hidden
            >
              {idx + 1}
            </span>
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full ${
                o.id === 'true' ? 'bg-success-soft text-success-text border border-success/30' : 'bg-error-soft text-error-text border border-error/30'
              }`}
            >
              <Icon name={o.id === 'true' ? 'check' : 'x'} size={20} weight={2.4} />
            </span>
            <span className="text-base font-semibold text-ink">{o.text}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
