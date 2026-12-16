import type { LevelNode, ModuleId, UnitNode } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button } from '../../components/ui.tsx';
import { usePathT } from '../../i18n/features/path.ts';
import { LevelNodeBadge, StarRating, useLevelKindLabel } from './levelMeta.tsx';
import { isLevelDone, levelTargetHref, splitPraxisSubtitle, type PathPlayMode } from './logic.ts';
import { UnitHeader } from './UnitHeader.tsx';

export function UnitListCard({
  unit,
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
  onNavigate,
}: {
  unit: UnitNode;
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
  onNavigate: (href: string) => void;
}) {
  const t = usePathT();
  const kindLabel = useLevelKindLabel();
  const freeMode = playMode === 'free';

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

      {expanded && (
        <div className="border-t border-line px-4 py-2 sm:px-5 sm:py-3">
          <ol className="m-0 list-none p-0">
            {levels.map((level, idx) => {
              const done = isLevelDone(level);
              const locked = !freeMode && level.status === 'locked';
              const isCurrentLevel = !freeMode && level.id === currentLevelId;
              const prevDone = idx > 0 ? isLevelDone(levels[idx - 1]!) : false;
              const href = levelTargetHref(level, playMode);
              const praxisSub = splitPraxisSubtitle(level.kind, level.title);
              const qLabel =
                level.questionCount === 1
                  ? t('{count} Frage', { count: 1 })
                  : t('{count} Fragen', { count: level.questionCount });

              return (
                <li
                  key={level.id}
                  data-current={isCurrentLevel ? '1' : undefined}
                  className="relative flex items-center justify-between gap-3 py-2.5"
                >
                  {isCurrentLevel && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-x-2 inset-y-0.5 rounded-[12px]"
                      style={{ backgroundColor: `color-mix(in oklab, ${accentColor} 7%, transparent)` }}
                    />
                  )}

                  {/* Verbundene Linie zwischen den Leveln */}
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-1/2 left-[17px] w-[2px]"
                      style={{
                        backgroundColor: freeMode || prevDone ? accentColor : 'var(--c-border-strong)',
                        opacity: freeMode || prevDone ? 0.55 : 0.7,
                      }}
                    />
                  )}
                  {idx < levels.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 bottom-0 left-[17px] w-[2px]"
                      style={{
                        backgroundColor: freeMode || done ? accentColor : 'var(--c-border-strong)',
                        opacity: freeMode || done ? 0.55 : 0.7,
                      }}
                    />
                  )}

                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <LevelNodeBadge
                      level={level}
                      accentColor={accentColor}
                      textColor={textColor}
                      freeMode={freeMode}
                      isCurrent={isCurrentLevel}
                      size="sm"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className={`text-[15px] font-semibold sm:text-base ${locked ? 'text-muted' : 'text-ink'}`}>
                          {kindLabel(level.kind)}
                        </span>
                        {level.kind === 'bonus' && praxisSub && (
                          <span className="truncate text-[13px] text-muted">
                            · <MathText text={praxisSub} />
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted">
                        <span className="tabular-nums">{qLabel}</span>
                        {(done || level.bestAccuracy !== null) && (
                          <>
                            <span aria-hidden="true" className="text-line-strong">·</span>
                            <StarRating
                              stars={level.stars}
                              label={t('{stars} von 3 Sternen', { stars: level.stars })}
                            />
                            {level.bestAccuracy !== null && (
                              <span className="font-mono font-medium tabular-nums text-ink/80">
                                {Math.round(level.bestAccuracy * 100)} %
                              </span>
                            )}
                          </>
                        )}
                        {locked && (
                          <span className="hidden items-center gap-1 text-muted sm:inline-flex">
                            <span aria-hidden="true" className="text-line-strong">·</span>
                            {t('Gesperrt')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {freeMode ? (
                      <Button
                        size="sm"
                        variant={isCurrentLevel ? 'primary' : 'secondary'}
                        onClick={() => onNavigate(`/free/${level.id}`)}
                      >
                        <Icon name="play" size={14} />
                        <span>{t('Frei üben')}</span>
                      </Button>
                    ) : href ? (
                      <Button
                        size="sm"
                        variant={level.status === 'open' ? 'primary' : 'secondary'}
                        style={
                          level.status === 'open'
                            ? { backgroundColor: accentColor, borderColor: accentColor }
                            : undefined
                        }
                        onClick={() => onNavigate(href)}
                      >
                        {level.status === 'open' ? (
                          <>
                            <span>{t('Starten')}</span>
                            <Icon name="chevronRight" size={15} />
                          </>
                        ) : (
                          <>
                            <Icon name="refresh" size={14} />
                            <span>{t('Wiederholen')}</span>
                          </>
                        )}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onNavigate(`/free/${level.id}`)}
                        title={t('Frei üben')}
                      >
                        <span>{t('Frei üben')}</span>
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
