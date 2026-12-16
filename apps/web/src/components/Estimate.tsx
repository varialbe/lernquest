import { motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import type { ClientSlider } from '@lernquest/shared';
import { currentLocale } from '../i18n/common.ts';
import { useQuizT } from '../i18n/features/quiz.ts';
import { sfx } from '../lib/sound.ts';
import { Icon } from './icons.tsx';

/** Zahl hübsch formatieren (de-DE, große Zahlen kompakt lesbar). */
export function fmtNum(v: number): string {
  const abs = Math.abs(v);
  const digits = abs >= 100 || Number.isInteger(v) ? 0 : abs >= 10 ? 1 : 2;
  return v.toLocaleString(currentLocale(), { maximumFractionDigits: digits });
}

/** Regler-Mapping: Position 0…1000 ↔ Wert (linear oder logarithmisch, auf step bzw. 2 signifikante Stellen gerundet). */
export function useSliderScale(s: ClientSlider) {
  return useMemo(() => {
    const STEPS = 1000;
    const clamp = (v: number) => Math.min(s.max, Math.max(s.min, v));
    if (s.scale === 'log') {
      const a = Math.log(s.min);
      const b = Math.log(s.max);
      const nice = (v: number) => {
        const p = 10 ** (Math.floor(Math.log10(v)) - 1);
        return clamp(Math.max(s.step, Math.round(v / p) * p));
      };
      return {
        toValue: (pos: number) => nice(Math.exp(a + (pos / STEPS) * (b - a))),
        toPos: (v: number) => ((Math.log(clamp(v)) - a) / (b - a)) * STEPS,
        STEPS,
      };
    }
    const n = Math.round((s.max - s.min) / s.step);
    return {
      toValue: (pos: number) => clamp(+(s.min + Math.round((pos / STEPS) * n) * s.step).toFixed(6)),
      toPos: (v: number) => ((clamp(v) - s.min) / (s.max - s.min)) * STEPS,
      STEPS,
    };
  }, [s]);
}

/** Schätz-/Zahlenfrage mit großem, gut lesbarem Schieberegler und ± Feinjustierung. */
export function EstimateInput({
  slider,
  answer,
  value,
  onChange,
  reveal,
  correct,
}: {
  slider: ClientSlider;
  answer?: number;
  value: number | null;
  onChange: (v: number) => void;
  reveal: boolean;
  correct: boolean;
}) {
  const t = useQuizT();
  const reduced = Boolean(useReducedMotion());
  const scale = useSliderScale(slider);
  const start = scale.toValue(scale.STEPS / 2);
  const v = value ?? start;
  const pos = scale.toPos(v);

  const nudge = (dir: 1 | -1) => {
    sfx.tick();
    if (slider.scale === 'log') {
      onChange(scale.toValue(Math.min(scale.STEPS, Math.max(0, pos + dir * 10))));
    } else {
      onChange(Math.min(slider.max, Math.max(slider.min, +(v + dir * slider.step).toFixed(6))));
    }
  };

  const lo = answer === undefined ? 0 : scale.toPos(answer - slider.tolerance) / 10;
  const hi = answer === undefined ? 0 : scale.toPos(answer + slider.tolerance) / 10;
  const ans = answer === undefined ? 0 : scale.toPos(answer) / 10;

  return (
    <div className="rounded-[16px] border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          aria-label={t('weniger')}
          disabled={reveal}
          onClick={() => nudge(-1)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-line bg-surface-2 text-ink transition-colors hover:border-line-strong active:scale-95 disabled:opacity-40 sm:h-14 sm:w-14"
        >
          <Icon name="minus" size={22} weight={2.2} />
        </button>

        <motion.div
          key={reveal ? 'reveal' : 'edit'}
          initial={reduced ? false : { scale: 0.96, opacity: 0.85 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.16 }}
          className={`min-w-0 flex-1 text-center ${
            value === null
              ? 'text-muted'
              : reveal
                ? correct
                  ? 'text-success-text'
                  : 'text-error-text'
                : 'text-primary-text'
          }`}
        >
          <span className="font-mono text-4xl font-bold tabular-nums tracking-tight sm:text-5xl" aria-live="polite">
            {value === null ? '?' : fmtNum(v)}
          </span>
          {slider.unit && (
            <span className="ml-2 inline-block rounded-[8px] border border-line bg-surface-2 px-2 py-0.5 align-middle font-mono text-base font-medium text-muted sm:text-lg">
              {slider.unit}
            </span>
          )}
        </motion.div>

        <button
          type="button"
          aria-label={t('mehr')}
          disabled={reveal}
          onClick={() => nudge(1)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-line bg-surface-2 text-ink transition-colors hover:border-line-strong active:scale-95 disabled:opacity-40 sm:h-14 sm:w-14"
        >
          <Icon name="plus" size={22} weight={2.2} />
        </button>
      </div>

      <div className="relative mt-6 h-11">
        <div className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 rounded-full bg-surface-2 ring-1 ring-inset ring-line" />
        <div
          className={`absolute left-0 top-1/2 h-4 -translate-y-1/2 rounded-full transition-colors ${
            reveal ? (correct ? 'bg-success/80' : 'bg-error/70') : 'bg-primary/80'
          }`}
          style={{ width: `${pos / 10}%` }}
        />
        {reveal && answer !== undefined && (
          <>
            <motion.div
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute top-1/2 h-6 -translate-y-1/2 rounded-full border border-success/50 bg-success/35"
              style={{ left: `${lo}%`, width: `${Math.max(1.5, hi - lo)}%` }}
            />
            <motion.div
              initial={reduced ? false : { y: -6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="absolute -top-1.5 -translate-x-1/2 text-success-text"
              style={{ left: `${ans}%` }}
              aria-hidden
            >
              <Icon name="star" size={18} fill="currentColor" weight={1.5} />
            </motion.div>
          </>
        )}
        <input
          type="range"
          min={0}
          max={scale.STEPS}
          step={1}
          value={pos}
          disabled={reveal}
          aria-label={t('Schätzwert')}
          aria-valuetext={`${fmtNum(v)}${slider.unit ? ` ${slider.unit}` : ''}`}
          onChange={(e) => {
            sfx.tick();
            onChange(scale.toValue(Number(e.target.value)));
          }}
          className="lq-range absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent"
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[13px] font-medium text-muted">
        <span>{fmtNum(slider.min)}</span>
        <span className="text-center font-sans">
          {reveal && slider.tolerance > 0
            ? t('Toleranz ± {tol}', { tol: fmtNum(slider.tolerance) })
            : slider.scale === 'log'
              ? t('logarithmisch')
              : ''}
        </span>
        <span>{fmtNum(slider.max)}</span>
      </div>
    </div>
  );
}
