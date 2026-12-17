import { useEffect, useState } from 'react';
import { LEAGUES } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { EmptyState, Spinner } from '../components/ui.tsx';
import { LeagueOverview, LeaderboardRow, PersonalStanding, RankingTabs, type RankingKind } from '../features/community/LeagueComponents.tsx';
import { useCommunityT } from '../i18n/features/community.ts';
import { useLocale } from '../i18n/index.tsx';
import { translateGameText } from '../i18n/catalog.ts';
import { useLeaderboard, useMe } from '../lib/queries.ts';
import { activeLeagueEntries, leaguePodium } from '../features/community/leagueView.ts';

function useCountdown(iso?: string) {
  const t = useCommunityT();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  if (!iso) return '';
  const ms = Math.max(0, Date.parse(iso) - now);
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  return days > 0 ? t('{days} T {hours} Std', { days, hours }) : t('{hours} Std {minutes} Min', { hours, minutes: Math.floor((ms % 3_600_000) / 60_000) });
}

export default function League() {
  const t = useCommunityT();
  const { locale } = useLocale();
  const [kind, setKind] = useState<RankingKind>('league');
  const { data, isLoading } = useLeaderboard(kind);
  const { data: me } = useMe();
  const countdown = useCountdown(data?.resetsAt);
  const tier = data?.league ? LEAGUES.indexOf(data.league as (typeof LEAGUES)[number]) : -1;
  const myEntry = data?.entries.find((entry) => entry.me);
  const hasPeers = data?.entries.some((entry) => !entry.me) ?? false;
  const active = kind === 'league' ? activeLeagueEntries(data?.entries ?? []) : [];
  const podium = kind === 'league' ? leaguePodium(data?.entries ?? []) : null;
  const unit = kind === 'streak' ? t('Tage') : 'XP';
  const remainingEntries = podium ? data?.entries.filter((entry) => !podium.some((top) => top.userId === entry.userId)) ?? [] : data?.entries ?? [];

  return (
    <Page width="wide">
      <div className="mb-4">
        <p className="font-mono text-xs text-muted">{t('COMMUNITY / RANGLISTEN')}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{t('Bestenlisten')}</h1>
      </div>

      <PersonalStanding kind={kind} title={data?.title ?? t('Deine Rangliste')} rank={myEntry?.rank} weekXp={me?.stats.weekXp ?? 0} locale={locale} />
      {data && !hasPeers ? (
        <EmptyState
          className="mt-4"
          icon={<Icon name="users" size={23} />}
          title={t('Noch keine Mitlernenden in deiner Rangliste')}
          description={t('Die Liga zeigt nur Personen, mit denen du mindestens einen Wissensbereich teilst.')}
          action={(
            <Link href="/bereich" className="inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-line bg-surface-2 px-4 text-sm font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary">
              {t('Wissensbereich öffnen')} <Icon name="arrowRight" size={16} />
            </Link>
          )}
        />
      ) : (
        <>
          <RankingTabs value={kind} onChange={setKind} modules={me?.modules} />
          {isLoading && <Spinner label={t('Rangliste wird geladen …')} />}

      {kind === 'league' && data?.league && (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(300px,0.9fr)_minmax(0,1.1fr)]">
          <LeagueOverview
            league={data.league}
            tier={tier}
            resetsIn={countdown}
            showPodium={Boolean(podium)}
            activeCount={active.length}
            podium={podium}
            locale={locale}
          />
          <section aria-labelledby="league-table-title">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
              <h2 id="league-table-title" className="font-display text-lg font-semibold">{t('Wochenrangliste')}</h2>
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-success" />{t('Aufstieg')}</span>
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-error" />{t('Abstieg')}</span>
              </div>
            </div>
            {remainingEntries.length > 0 ? (
              <div className="space-y-1.5">
                {remainingEntries.map((entry) => <LeaderboardRow key={entry.userId} entry={entry} unit={unit} locale={locale} />)}
              </div>
            ) : (
              <div className="rounded-[14px] border border-dashed border-line-strong bg-surface px-4 py-5 text-sm text-muted">
                {t('Alle aktiven Personen stehen auf dem Podium. Deine Position und Wochen-XP bleiben oben im Blick.')}
              </div>
            )}
          </section>
        </div>
      )}

          {kind !== 'league' && data && (
        <section className="mt-4" aria-labelledby="ranking-table-title">
          <h2 id="ranking-table-title" className="mb-2 px-0.5 font-display text-lg font-semibold">{translateGameText(data.title, locale)}</h2>
          {data.entries.length > 0 ? (
            <div className="space-y-1.5">{data.entries.map((entry) => <LeaderboardRow key={entry.userId} entry={entry} unit={unit} locale={locale} />)}</div>
          ) : (
            <div className="rounded-[14px] border border-dashed border-line-strong bg-surface px-4 py-6 text-center text-sm text-muted">{t('Hier gibt es noch keine Einträge.')}</div>
          )}
        </section>
          )}
        </>
      )}
    </Page>
  );
}
