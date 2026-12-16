import type { LevelKind, LevelNode } from '@lernquest/shared';
import { Icon, type IconName } from '../../components/icons.tsx';
import { usePathT } from '../../i18n/features/path.ts';

export const LEVEL_KIND_ICON: Record<LevelKind, IconName> = {
  basics: 'star',
  apply: 'dumbbell',
  deepen: 'book',
  boss: 'trophy',
  bonus: 'flask',
};

export function useLevelKindLabel() {
  const t = usePathT();
  return (kind: LevelKind): string => {
    switch (kind) {
      case 'basics':
        return t('Grundlagen');
      case 'apply':
        return t('Anwenden');
      case 'deepen':
        return t('Vertiefen');
      case 'boss':
        return t('Boss');
      case 'bonus':
        return t('Praxis');
    }
  };
}

export function StarRating({ stars, label }: { stars: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={label}>
      {[1, 2, 3].map((s) => (
        <Icon
          key={s}
          name="star"
          size={14}
          weight={1.5}
          className={s <= stars ? 'text-gold' : 'text-line-strong'}
          fill={s <= stars ? 'currentColor' : 'none'}
        />
      ))}
    </span>
  );
}

export function LevelNodeBadge({
  level,
  accentColor,
  textColor,
  freeMode,
  isCurrent,
  size = 'md',
}: {
  level: Pick<LevelNode, 'kind' | 'status'>;
  accentColor: string;
  textColor: string;
  freeMode: boolean;
  isCurrent: boolean;
  size?: 'sm' | 'md';
}) {
  const done = level.status === 'done' || level.status === 'gold';
  const gold = level.status === 'gold';
  const locked = !freeMode && level.status === 'locked';
  const dim = size === 'sm' ? 'h-9 w-9 rounded-[10px]' : 'h-12 w-12 rounded-full';
  const iconSize = size === 'sm' ? 17 : 21;

  if (locked) {
    return (
      <span className={`relative z-10 inline-flex shrink-0 items-center justify-center border border-line bg-surface-2 text-muted ${dim}`}>
        <Icon name="lock" size={iconSize} weight={1.9} />
      </span>
    );
  }

  if (done) {
    return (
      <span
        className={`relative z-10 inline-flex shrink-0 items-center justify-center border ${dim}`}
        style={{
          backgroundColor: gold
            ? 'color-mix(in oklab, var(--c-gold) 18%, var(--c-surface))'
            : 'color-mix(in oklab, var(--c-success) 15%, var(--c-surface))',
          borderColor: gold
            ? 'color-mix(in oklab, var(--c-gold) 50%, var(--c-border))'
            : 'color-mix(in oklab, var(--c-success) 45%, var(--c-border))',
          color: gold ? 'var(--c-gold-dark)' : 'var(--c-success-text)',
        }}
      >
        <Icon name={gold ? 'star' : 'check'} size={iconSize} weight={2.2} fill={gold ? 'currentColor' : undefined} />
      </span>
    );
  }

  return (
    <span
      className={`relative z-10 inline-flex shrink-0 items-center justify-center border transition-colors ${dim}`}
      style={
        isCurrent
          ? {
              backgroundColor: accentColor,
              borderColor: accentColor,
              color: 'var(--c-on-primary)',
            }
          : {
              backgroundColor: `color-mix(in oklab, ${accentColor} 12%, var(--c-surface))`,
              borderColor: `color-mix(in oklab, ${accentColor} 40%, var(--c-border))`,
              color: textColor,
            }
      }
    >
      <Icon name={LEVEL_KIND_ICON[level.kind]} size={iconSize} weight={2} />
    </span>
  );
}
