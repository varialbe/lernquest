import { Link, useLocation } from 'wouter';
import { moduleInfo, WEAK, type ConceptMastery, type ModuleId } from '@lernquest/shared';
import { useTrainT } from '../../i18n/features/train.ts';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button, Pill, ProgressBar, Skeleton } from '../../components/ui.tsx';
import { knowledgeHref } from '../../lib/knowledge.ts';
import { moduleColor } from '../../lib/theme.ts';
import { selectWeakConcepts } from './logic.ts';

export function WeaknessPanel({
  mod,
  concepts,
  untouched,
  isLoading,
}: {
  mod: ModuleId;
  concepts: ConceptMastery[];
  untouched: number;
  isLoading: boolean;
}) {
  const t = useTrainT();
  const [, navigate] = useLocation();
  const weakList = selectWeakConcepts(concepts);
  const topWeak = weakList.slice(0, 3);
  const extraCount = Math.max(0, weakList.length - topWeak.length);
  const untestedNew = concepts.filter((c) => c.answered < WEAK.minAnswers && !c.lastWrong && !c.uncertain).length;
  const totalUntested = untouched + untestedNew;
  const accent = moduleColor(mod);

  return (
    <section
      aria-labelledby="train-gaps-heading"
      className="flex flex-col justify-between rounded-[16px] border border-line bg-surface p-4"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Icon name="target" size={18} className="text-error-text" />
              <h2 id="train-gaps-heading" className="font-display text-lg font-bold text-ink">
                {t('Wissenslücken')}
              </h2>
            </div>
            <p className="mt-0.5 text-[13px] text-muted">
              {t('Unsichere oder zuletzt falsche Konzepte in {module}', { module: moduleInfo(mod).short })}
            </p>
          </div>
          {weakList.length > 0 && (
            <Pill tone="error" className="shrink-0 font-mono">
              {weakList.length}
            </Pill>
          )}
        </div>

        <div className="mt-4">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton height={44} />
              <Skeleton height={44} />
            </div>
          ) : topWeak.length > 0 ? (
            <ul className="space-y-3">
              {topWeak.map((c) => {
                const pct = Math.round(c.score * 100);
                const barColor = c.score < 0.6 ? 'var(--c-error)' : 'var(--c-warning)';
                return (
                  <li key={`${c.unitId}:${c.concept}`} className="border-b border-line pb-3 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={knowledgeHref(c.concept, mod)}
                        aria-label={t('{concept} in der Wissenssammlung nachschlagen', { concept: c.concept })}
                        className="min-w-0 flex-1 text-base font-semibold text-ink transition-colors hover:text-primary-text"
                      >
                        <span className="block truncate">
                          <MathText text={c.concept} />
                        </span>
                      </Link>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {c.lastWrong && (
                          <span className="rounded-[6px] bg-error-soft px-1.5 py-0.5 text-[11px] font-semibold text-error-text">
                            {t('Zuletzt falsch')}
                          </span>
                        )}
                        <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">{pct} %</span>
                      </div>
                    </div>
                    <ProgressBar value={Math.max(0.05, c.score)} height={6} color={barColor} className="mt-1.5" />
                    <div className="mt-1 flex items-center justify-between gap-2 text-[13px] text-muted">
                      <span className="truncate">
                        {t('Kapitel {n}', { n: c.unitNumber })} · <MathText text={c.unitTitle} />
                      </span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {t('{correct}/{answered} richtig', { correct: c.correct, answered: c.answered })}
                      </span>
                    </div>
                  </li>
                );
              })}
              {extraCount > 0 && (
                <li className="text-[13px] font-medium text-muted">
                  <Link href={`/mastery?m=${mod}`} className="hover:text-ink hover:underline">
                    {t('+{count} weitere unsichere Konzepte', { count: extraCount })}
                  </Link>
                </li>
              )}
            </ul>
          ) : (
            <div className="rounded-[12px] border border-dashed border-line bg-surface-2/60 p-3.5">
              <div className="flex items-center gap-2 text-base font-semibold text-ink">
                <Icon name="check" size={18} className="shrink-0 text-success-text" />
                <span>{t('Keine erkennbaren Schwächen')}</span>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                {concepts.length > 0
                  ? t('Alle bisher getesteten Konzepte sitzen stabil.')
                  : t('Noch keine Aufgaben in {module} gelöst — {count} Konzepte warten noch.', {
                      module: moduleInfo(mod).short,
                      count: totalUntested,
                    })}
              </p>
              {concepts.length > 0 && totalUntested > 0 && (
                <p className="mt-1 text-[13px] font-medium text-ink">
                  {t('Noch {count} Konzepte in {module} ungetestet.', {
                    count: totalUntested,
                    module: moduleInfo(mod).short,
                  })}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
        <Button
          variant={topWeak.length > 0 ? 'primary' : 'secondary'}
          size="md"
          disabled={topWeak.length === 0}
          className="flex-1"
          style={topWeak.length > 0 ? { backgroundColor: accent, borderColor: accent } : undefined}
          onClick={() => navigate(`/weak/${mod}`)}
        >
          {t('Schwächen üben')}
        </Button>
        <Link
          href={`/mastery?m=${mod}`}
          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[12px] border border-line-strong bg-surface px-3.5 text-[15px] font-semibold text-ink transition-colors hover:bg-surface-2"
        >
          <span>{t('Alle Konzepte')}</span>
          <Icon name="chevronRight" size={16} />
        </Link>
      </div>
    </section>
  );
}
