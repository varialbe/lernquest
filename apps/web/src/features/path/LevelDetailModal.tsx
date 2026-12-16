import type { LevelNode, UnitNode } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button, Modal } from '../../components/ui.tsx';
import { usePathT } from '../../i18n/features/path.ts';
import { StarRating, useLevelKindLabel } from './levelMeta.tsx';
import { isLevelDone, splitPraxisSubtitle, type PathPlayMode } from './logic.ts';

export function LevelDetailModal({
  selection,
  accentColor,
  playMode,
  onClose,
  onNavigate,
}: {
  selection: { unit: UnitNode; level: LevelNode } | null;
  accentColor: string;
  playMode: PathPlayMode;
  onClose: () => void;
  onNavigate: (href: string) => void;
}) {
  const t = usePathT();
  const kindLabel = useLevelKindLabel();

  const level = selection?.level;
  const unit = selection?.unit;
  const freeMode = playMode === 'free';
  const locked = Boolean(level && !freeMode && level.status === 'locked');
  const done = Boolean(level && isLevelDone(level));
  const praxisSub = level ? splitPraxisSubtitle(level.kind, level.title) : null;

  return (
    <Modal
      open={Boolean(selection)}
      onClose={onClose}
      title={level ? kindLabel(level.kind) : undefined}
      titleText={level ? kindLabel(level.kind) : undefined}
    >
      {unit && level && (
        <div>
          <p className="text-sm text-muted">
            <span className="font-mono font-semibold text-ink/80">
              {String(unit.number).padStart(2, '0')}
            </span>{' '}
            · <MathText text={unit.title} />
          </p>
          {praxisSub && (
            <p className="mt-1 text-[15px] font-medium text-ink">
              <MathText text={praxisSub} />
            </p>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-[12px] border border-line bg-surface-2 p-3">
              <p className="text-xs font-medium text-muted">{t('Fragen')}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">
                {level.questionCount}
              </p>
            </div>
            <div className="rounded-[12px] border border-line bg-surface-2 p-3">
              <p className="text-xs font-medium text-muted">{t('Bestwert')}</p>
              <div className="mt-1 flex items-center gap-2">
                <p className="font-mono text-2xl font-semibold tabular-nums text-ink">
                  {level.bestAccuracy != null ? `${Math.round(level.bestAccuracy * 100)} %` : '–'}
                </p>
                {done && (
                  <StarRating
                    stars={level.stars}
                    label={t('{stars} von 3 Sternen', { stars: level.stars })}
                  />
                )}
              </div>
            </div>
          </div>

          {freeMode ? (
            <div className="mt-4 space-y-3">
              <p className="flex items-start gap-2 rounded-[12px] border border-line bg-surface-2/80 p-3 text-sm text-muted">
                <Icon name="info" size={16} className="mt-0.5 shrink-0 text-primary-text" />
                <span>{t('Zählt für deine Wiederholungen, nicht für XP und Freischaltungen.')}</span>
              </p>
              <Button
                full
                onClick={() => {
                  onClose();
                  onNavigate(`/free/${level.id}`);
                }}
              >
                <Icon name="play" size={16} />
                <span>{t('Frei üben')}</span>
              </Button>
            </div>
          ) : locked ? (
            <div className="mt-4 space-y-3">
              <p className="flex items-center gap-2 rounded-[12px] border border-line bg-surface-2 p-3 text-sm font-medium text-muted">
                <Icon name="lock" size={16} className="shrink-0" />
                <span>
                  {level.kind === 'bonus'
                    ? t('Schließe zuerst „Grundlagen“ ab.')
                    : t('Schließe zuerst das vorherige Level ab.')}
                </span>
              </p>
              <Button
                full
                variant="secondary"
                onClick={() => {
                  onClose();
                  onNavigate(`/free/${level.id}`);
                }}
              >
                <Icon name="play" size={16} />
                <span>{t('Frei üben')}</span>
              </Button>
            </div>
          ) : (
            <Button
              full
              className="mt-5"
              style={
                level.status === 'open'
                  ? { backgroundColor: accentColor, borderColor: accentColor }
                  : undefined
              }
              variant={level.status === 'open' ? 'primary' : 'secondary'}
              onClick={() => {
                onClose();
                onNavigate(`/level/${level.id}`);
              }}
            >
              {level.status === 'open' ? t('Starten') : t('Wiederholen')}
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
