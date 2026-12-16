import type { LevelNode, ModuleId, UnitNode } from '@lernquest/shared';
import { motion, useReducedMotion } from 'motion/react';
import { Icon } from '../../components/icons.tsx';
import { usePathT } from '../../i18n/features/path.ts';
import { LevelNodeBadge, StarRating, useLevelKindLabel } from './levelMeta.tsx';
import { isLevelDone, type PathPlayMode } from './logic.ts';
import { UnitHeader } from './UnitHeader.tsx';

const PATH_OFFSETS = [0, 42, 60, 42, 0, -42, -60, -42];
const STEP_HEIGHT = 112;
const NODE_CENTER_Y = 38;

export function UnitPathCard({
  unit,
  unitIndex,
  mod,
  levels,
  accentColor,
  textColor,
  completed,
  isCurrentUnit,
  currentLevelId,
  expanded,
  playMode,
  onToggleExpand,
  onSelectLevel,
}: {
  unit: UnitNode;
  unitIndex: number;
  mod: ModuleId;
  levels: LevelNode[];
  accentColor: string;
  textColor: string;
  completed: boolean;
  isCurrentUnit: boolean;
  currentLevelId: string | null;
  expanded: boolean;
  playMode: PathPlayMode;
  onToggleExpand: () => void;
  onSelectLevel: (unit: UnitNode, level: LevelNode) => void;
}) {
  const t = usePathT();
  const kindLabel = useLevelKindLabel();
  const reduced = useReducedMotion();
  const freeMode = playMode === 'free';
  const offsetFor = (idx: number) => PATH_OFFSETS[(idx + unitIndex * 2) % PATH_OFFSETS.length]!;
  const totalHeight = levels.length * STEP_HEIGHT;

  return (
    <section
      id={`unit-${unit.id}`}
      data-unit-id={unit.id}
      data-current-unit={isCurrentUnit ? '1' : undefined}
      style={{
        borderColor: isCurrentUnit ? `color-mix(in oklab, ${accentColor} 45%, var(--c-border))` : undefined,
      }}
      className="scroll-mt-24 rounded-[16px] border border-line bg-surface transition-colors"
    >
      <UnitHeader
        unit={unit}
        mod={mod}
        levels={levels}
        accentColor={accentColor}
        textColor={textColor}
        completed={completed}
        isCurrent={isCurrentUnit}
        expanded={expanded}
        onToggleExpand={onToggleExpand}
      />

      {expanded && levels.length > 0 && (
        <div className="border-t border-line px-4 pb-5 pt-4 sm:px-6">
          <div className="relative mx-auto w-full max-w-md" style={{ height: totalHeight }}>
            {/* Verbundene Pfadlinie zwischen den Knoten */}
            <svg
              aria-hidden="true"
              width="200"
              height={totalHeight}
              viewBox={`0 0 200 ${totalHeight}`}
              className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 overflow-visible"
            >
              {levels.slice(0, -1).map((lvl, idx) => {
                const x1 = 100 + offsetFor(idx);
                const y1 = idx * STEP_HEIGHT + NODE_CENTER_Y;
                const x2 = 100 + offsetFor(idx + 1);
                const y2 = (idx + 1) * STEP_HEIGHT + NODE_CENTER_Y;
                const midY = (y1 + y2) / 2;
                const activeSeg = freeMode || isLevelDone(lvl);
                return (
                  <path
                    key={`${lvl.id}-edge`}
                    d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                    fill="none"
                    stroke={activeSeg ? accentColor : 'var(--c-border-strong)'}
                    strokeWidth={activeSeg ? 2.5 : 2}
                    strokeOpacity={activeSeg ? 0.65 : 0.85}
                    strokeDasharray={activeSeg ? undefined : '5 5'}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {levels.map((level, idx) => {
              const offset = offsetFor(idx);
              const done = isLevelDone(level);
              const locked = !freeMode && level.status === 'locked';
              const isCurrentLevel = !freeMode && level.id === currentLevelId;
              const label = kindLabel(level.kind);

              return (
                <div
                  key={level.id}
                  data-current={isCurrentLevel ? '1' : undefined}
                  style={{ height: STEP_HEIGHT, transform: `translateX(${offset}px)` }}
                  className="relative flex flex-col items-center pt-[14px]"
                >
                  {isCurrentLevel && (
                    <motion.span
                      className="pointer-events-none absolute -top-2.5 z-20 rounded-full border border-line-strong bg-elevated px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider shadow-card"
                      style={{ color: textColor }}
                      animate={reduced ? undefined : { y: [0, -3, 0] }}
                      transition={reduced ? undefined : { repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
                    >
                      {t('Start')}
                    </motion.span>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectLevel(unit, level)}
                    aria-label={`${label} — ${
                      locked
                        ? t('Gesperrt')
                        : done
                          ? t('Abgeschlossen')
                          : freeMode
                            ? t('Frei üben')
                            : t('Starten')
                    }`}
                    className={`group relative flex flex-col items-center rounded-[14px] px-2 py-0.5 transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isCurrentLevel ? 'animate-ring rounded-full' : ''
                    }`}
                  >
                    <LevelNodeBadge
                      level={level}
                      accentColor={accentColor}
                      textColor={textColor}
                      freeMode={freeMode}
                      isCurrent={isCurrentLevel}
                      size="md"
                    />

                    <div className="mt-1.5 flex flex-col items-center text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[13px] font-medium leading-tight ${
                          isCurrentLevel
                            ? 'border-line-strong bg-elevated text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                            : locked
                              ? 'border-line bg-surface-2/80 text-muted'
                              : 'border-line bg-surface text-ink'
                        }`}
                      >
                        {label}
                        {locked && <Icon name="lock" size={11} className="text-muted" />}
                      </span>

                      {(done || level.bestAccuracy !== null) && (
                        <div className="mt-1 flex items-center gap-1.5">
                          <StarRating
                            stars={level.stars}
                            label={t('{stars} von 3 Sternen', { stars: level.stars })}
                          />
                          {level.bestAccuracy !== null && (
                            <span className="font-mono text-[11px] font-medium tabular-nums text-muted">
                              {Math.round(level.bestAccuracy * 100)}%
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
