import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { ProgressBar } from '../../components/ui.tsx';
import { useHomeT } from '../../i18n/features/home.ts';

/** Kompakte Ein-Zeilen-Leiste für Mobil & Tablet direkt nach „Weiterlernen“. */
export function MobileTodayBar({
  todayXp,
  dailyGoal,
  dueReviews,
  dueCards,
  activeModule,
}: {
  todayXp: number;
  dailyGoal: number;
  dueReviews: number;
  dueCards: number;
  activeModule: string | null;
}) {
  const t = useHomeT();
  const ratio = dailyGoal > 0 ? Math.min(1, todayXp / dailyGoal) : 0;
  const done = todayXp >= dailyGoal;
  const totalDue = dueReviews + dueCards;
  const dueHref = dueReviews > 0 ? '/practice' : dueCards > 0 ? (activeModule ? `/karten?m=${activeModule}` : '/karten') : '/train';

  return (
    <section
      aria-label={t('Heute')}
      className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface px-3.5 py-2.5 min-[1280px]:hidden"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-primary-soft text-primary-text">
          <Icon name="target" size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-semibold text-ink">{t('Heute')}</span>
            <span className="font-mono font-semibold tabular-nums text-muted">
              {t('{today}/{goal} XP', { today: todayXp, goal: dailyGoal })}
            </span>
          </div>
          <ProgressBar
            value={ratio}
            height={5}
            color={done ? 'var(--c-gold)' : 'var(--c-success)'}
            className="mt-1 max-w-[140px]"
          />
        </div>
      </div>

      <Link
        href={dueHref}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-[13px] font-semibold transition-colors ${
          totalDue > 0
            ? 'border-line-strong bg-surface-2 text-ink hover:border-primary/40'
            : 'border-line bg-surface text-muted hover:text-ink'
        }`}
      >
        <Icon name={totalDue > 0 ? 'dumbbell' : 'check'} size={15} className={totalDue > 0 ? 'text-primary-text' : 'text-success-text'} />
        <span className="font-mono tabular-nums">
          {totalDue > 0 ? t('{count} fällig', { count: totalDue }) : t('Alles erledigt')}
        </span>
      </Link>
    </section>
  );
}
