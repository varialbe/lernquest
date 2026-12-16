import { useState } from 'react';
import type { LevelNode, ModuleId, UnitNode } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Pill } from '../../components/ui.tsx';
import { usePathT } from '../../i18n/features/path.ts';
import { levelCountSummary, matchUnitMotif } from './logic.ts';
import { UnitMotif } from './motifs.tsx';

export function UnitHeader({
  unit,
  mod,
  levels,
  accentColor,
  textColor,
  completed,
  isCurrent,
  expanded,
  onToggleExpand,
}: {
  unit: UnitNode;
  mod: ModuleId;
  levels: LevelNode[];
  accentColor: string;
  textColor: string;
  completed: boolean;
  isCurrent: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const t = usePathT();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const motif = matchUnitMotif(unit);
  const counts = levelCountSummary(levels);
  const numLabel = String(unit.number).padStart(2, '0');
  const isLongSummary = Boolean(unit.summary && unit.summary.length > 140);
  const levelsSummary =
    counts.praxis > 0
      ? t('{learning} Lernlevel · {praxis} Praxislevel', { learning: counts.learning, praxis: counts.praxis })
      : t('{learning} Lernlevel', { learning: counts.learning });

  return (
    <div className="p-4 sm:p-5">
      <div className="flex items-start gap-3.5">
        <div className="flex shrink-0 items-center gap-2.5 pt-0.5">
          <span
            className="font-mono text-2xl font-bold leading-none tabular-nums tracking-tight sm:text-[26px]"
            style={{ color: isCurrent || !completed ? textColor : 'var(--c-muted)' }}
          >
            {numLabel}
          </span>
          <UnitMotif motif={motif} accentColor={accentColor} muted={completed && !isCurrent} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {isCurrent && (
              <Pill tone={mod.toLowerCase() as 'ds' | 'eip' | 'era'}>
                {t('Aktuell')}
              </Pill>
            )}
            {unit.isNew && <Pill tone="primary">{t('Neu')}</Pill>}
            {completed && (
              <Pill tone="success">
                <Icon name="check" size={12} weight={2.4} />
                {t('Abgeschlossen')}
              </Pill>
            )}
          </div>

          <h2 className="mt-1 font-display text-lg font-bold leading-snug tracking-tight text-ink sm:text-[19px]">
            <MathText text={unit.title} />
          </h2>

          {expanded && unit.summary && (
            <div className="mt-1">
              <p
                className={`text-[15px] leading-relaxed text-muted sm:text-base ${
                  isLongSummary && !summaryOpen ? 'line-clamp-3' : ''
                }`}
              >
                <MathText text={unit.summary} />
              </p>
              {isLongSummary && (
                <button
                  type="button"
                  onClick={() => setSummaryOpen((v) => !v)}
                  aria-expanded={summaryOpen}
                  className="mt-1 text-[13px] font-semibold text-primary-text hover:underline"
                >
                  {summaryOpen ? t('Weniger anzeigen') : t('Mehr anzeigen')}
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          aria-label={expanded ? t('Vorlesung einklappen') : t('Vorlesung aufklappen')}
          title={expanded ? t('Vorlesung einklappen') : t('Vorlesung aufklappen')}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-surface-2/60 text-muted transition-colors hover:border-line-strong hover:text-ink"
        >
          <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={18} />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted sm:text-sm">
          <span>{levelsSummary}</span>
          <span aria-hidden="true" className="text-line-strong">·</span>
          <span className="font-mono font-medium tabular-nums text-ink/85">
            {counts.done}/{counts.total}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href={`/wissen?m=${mod}&u=${unit.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-line bg-surface-2/70 px-2.5 text-[13px] font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <Icon name="book" size={14} className="text-muted" />
            <span>{t('Begriffe')}</span>
          </Link>
          <Link
            href={`/karten?m=${mod}&unit=${unit.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-line bg-surface-2/70 px-2.5 text-[13px] font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <Icon name="cards" size={14} className="text-muted" />
            <span>{t('Karten')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
