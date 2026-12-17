import { Link } from 'wouter';
import { LEAGUES, moduleInfo, type LeaderboardEntry, type UserModuleDto } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Avatar } from '../../components/Pet.tsx';
import { Pill } from '../../components/ui.tsx';
import { useCommunityT } from '../../i18n/features/community.ts';
import { formatNumber } from '../../i18n/index.tsx';
import { translateGameText } from '../../i18n/catalog.ts';

export const RANKINGS = [
  { value: 'league', label: 'Liga', icon: 'shield' },
  { value: 'alltime', label: 'Allzeit', icon: 'trophy' },
  { value: 'streak', label: 'Streaks', icon: 'flame' },
] as const;
export type RankingKind = 'league' | 'alltime' | 'streak' | (string & {});

const TIER_COLORS = ['text-muted', 'text-muted', 'text-gold', 'text-success-text', 'text-warning-text', 'text-primary-text'];

export function RankingTabs({
  value,
  onChange,
  modules = [],
}: {
  value: RankingKind;
  onChange: (kind: RankingKind) => void;
  modules?: readonly UserModuleDto[];
}) {
  const t = useCommunityT();
  const items: { value: RankingKind; label: string; icon: 'shield' | 'trophy' | 'flame' | 'book'; ariaLabel?: string }[] = [
    ...RANKINGS.map((r) => ({ ...r, label: t(r.label) })),
    ...modules.map((m) => ({ value: m.id.toLowerCase(), label: moduleInfo(m.id).short || m.id, ariaLabel: moduleInfo(m.id).name, icon: 'book' as const })),
  ];
  return (
    <div className="no-scrollbar mt-3 flex max-w-full flex-nowrap gap-1 overflow-x-auto rounded-[14px] border border-line bg-surface-2 p-1" role="tablist" aria-label={t('Rangliste auswählen')}>
      {items.map((ranking) => {
        const selected = value === ranking.value;
        return (
          <button
            key={ranking.value}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={ranking.ariaLabel}
            title={ranking.ariaLabel}
            onClick={() => onChange(ranking.value)}
            className={`flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? 'border border-line bg-surface text-ink' : 'border border-transparent text-muted hover:text-ink'}`}
          >
            <Icon name={ranking.icon} size={16} />
            <span>{ranking.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PersonalStanding({
  kind,
  title,
  rank,
  weekXp,
  locale,
}: {
  kind: RankingKind;
  title: string;
  rank?: number;
  weekXp: number;
  locale: 'de' | 'en';
}) {
  const t = useCommunityT();
  return (
    <section className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-primary/25 bg-primary-soft px-4 py-3.5 sm:px-5" aria-label={t('Dein Wochenstand')}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-primary-text"><Icon name="target" size={21} /></span>
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-muted">{t('DEIN STAND')}</p>
          <p className="truncate font-display text-lg font-semibold">{rank ? t('Platz {rank} · {title}', { rank, title: translateGameText(title, locale) }) : t('Dein Rang wird geladen')}</p>
        </div>
      </div>
      <div className="text-left sm:text-right">
        <p className="font-mono text-xl font-semibold tabular-nums">{formatNumber(weekXp, locale)} <span className="font-sans text-sm font-medium text-muted">XP</span></p>
        <p className="text-sm text-muted">{t('diese Woche')}</p>
      </div>
      {kind !== 'league' && <p className="w-full border-t border-primary/15 pt-2 text-xs text-muted sm:w-auto sm:border-0 sm:pt-0">{t('Wochenleistung')}</p>}
    </section>
  );
}

export function LeagueOverview({
  league,
  tier,
  resetsIn,
  showPodium,
  activeCount,
  podium,
  locale,
}: {
  league: string;
  tier: number;
  resetsIn: string;
  showPodium: boolean;
  activeCount: number;
  podium: LeaderboardEntry[] | null;
  locale: 'de' | 'en';
}) {
  const t = useCommunityT();
  return (
    <section className="rounded-[16px] border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] text-muted">{t('DEINE LIGA')}</p>
          <h2 className="mt-1 font-display text-xl font-semibold">{translateGameText(league, locale)}</h2>
          <p className="mt-1 text-sm text-muted">{resetsIn ? t('Wöchentlicher Reset in {time}', { time: resetsIn }) : t('Wöchentlicher Reset')}</p>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-surface-2" title={translateGameText(league, locale)}>
          <Icon name="shield" size={25} className={TIER_COLORS[Math.max(0, tier)]} fill={tier >= 2 ? 'currentColor' : 'none'} />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {LEAGUES.map((item, index) => {
          const current = index === tier;
          return (
            <div key={item} className={`flex min-w-0 items-center justify-center rounded-lg border px-1 py-1.5 ${current ? 'border-primary/30 bg-primary-soft text-ink' : 'border-line bg-surface-2 text-muted'}`} title={translateGameText(item, locale)} aria-current={current ? 'step' : undefined}>
              <span className={`truncate text-[13px] font-medium ${current ? 'text-ink' : TIER_COLORS[index]}`}>{translateGameText(item, locale)}</span>
            </div>
          );
        })}
      </div>
      {!showPodium && (
        <div className="mt-4 flex items-start gap-2 rounded-[12px] border border-line bg-surface-2 px-3 py-2.5 text-sm text-muted">
          <Icon name="users" size={17} className="mt-0.5 shrink-0" />
          <p>{activeCount === 0 ? t('Das Podium erscheint, sobald Lernende diese Woche XP sammeln.') : t('Für ein Podium brauchen mindestens drei Personen Wochen-XP.')}</p>
        </div>
      )}
      {showPodium && podium && <Podium entries={podium} locale={locale} />}
    </section>
  );
}

function Podium({ entries, locale }: { entries: LeaderboardEntry[]; locale: 'de' | 'en' }) {
  const t = useCommunityT();
  const ordered = [entries[1]!, entries[0]!, entries[2]!];
  return (
    <div className="mt-4 grid grid-cols-3 items-end gap-2" role="group" aria-label={t('Podium der Wochenliga')}>
      {ordered.map((entry) => {
        const winner = entry.rank === 1;
        return (
          <Link key={entry.userId} href={entry.me ? '/profile' : `/u/${entry.username}`} className={`flex min-w-0 flex-col items-center rounded-[13px] border px-2 pb-2.5 pt-3 text-center focus-visible:outline-2 focus-visible:outline-primary ${winner ? 'border-primary/30 bg-primary-soft' : 'border-line bg-surface-2'}`}>
            <span className={`font-mono text-xs ${winner ? 'text-primary-text' : 'text-muted'}`}>#{entry.rank}</span>
            <Avatar pet={entry.pet} petStage={entry.petStage} frame={entry.frame} size={winner ? 42 : 36} name={entry.displayName} />
            <span className="mt-1 w-full truncate text-xs font-semibold">{entry.displayName}</span>
            <span className="mt-0.5 font-mono text-[11px] tabular-nums text-muted">{formatNumber(entry.value, locale)} XP</span>
            {entry.zone === 'promote' && <Pill tone="success" className="mt-1">{t('Aufstieg')}</Pill>}
            {entry.zone === 'demote' && <Pill tone="error" className="mt-1">{t('Abstieg')}</Pill>}
          </Link>
        );
      })}
    </div>
  );
}

export function LeaderboardRow({ entry, unit, locale }: { entry: LeaderboardEntry; unit: string; locale: 'de' | 'en' }) {
  const t = useCommunityT();
  return (
    <Link href={entry.me ? '/profile' : `/u/${entry.username}`} className={`flex min-w-0 items-center gap-2.5 rounded-[13px] border px-3 py-2.5 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary ${entry.me ? 'border-primary/30 bg-primary-soft' : 'border-line bg-surface'}`}>
      <span className={`w-6 shrink-0 text-center font-mono text-sm tabular-nums ${entry.rank <= 3 ? 'text-gold' : 'text-muted'}`}>{entry.rank}</span>
      <Avatar pet={entry.pet} petStage={entry.petStage} frame={entry.frame} size={38} name={entry.displayName} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{entry.displayName}{entry.me && t(' (du)')}</span>
        <span className="block truncate text-[13px] text-muted">@{entry.username}</span>
      </span>
      {entry.zone === 'promote' && <Pill tone="success">{t('Aufstieg')}</Pill>}
      {entry.zone === 'demote' && <Pill tone="error">{t('Abstieg')}</Pill>}
      <span className="shrink-0 text-right font-mono text-sm font-semibold tabular-nums">{formatNumber(entry.value, locale)} <span className="font-sans text-[13px] font-medium text-muted">{unit}</span></span>
    </Link>
  );
}
