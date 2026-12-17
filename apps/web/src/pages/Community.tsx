import { Link } from 'wouter';
import { Icon, type IconName } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { useCommunityT } from '../i18n/features/community.ts';
import { formatNumber, useLocale } from '../i18n/index.tsx';
import { translateGameText } from '../i18n/catalog.ts';
import { useDuels, useLeaderboard, useMe } from '../lib/queries.ts';

function CommunityCard({
  to,
  title,
  detail,
  icon,
  status,
  primaryAction,
  action,
}: {
  to: string;
  title: string;
  detail: string;
  icon: IconName;
  status?: string;
  primaryAction?: { to: string; label: string };
  action?: { to: string; label: string };
}) {
  return (
    <article className="flex min-h-[148px] flex-col rounded-[16px] border border-line bg-surface p-4 transition-colors hover:border-line-strong sm:p-5">
      <Link href={to} className="group flex flex-1 items-start gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-surface-2 text-muted" aria-hidden="true"><Icon name={icon} size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
            <Icon name="arrowRight" size={17} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
          </span>
          <span className="mt-1 block text-sm leading-5 text-muted">{detail}</span>
        </span>
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        {status ? <span className="text-sm font-medium text-muted">{status}</span> : <span aria-hidden="true" />}
        {(primaryAction || action) && (
          <div className="flex flex-wrap items-center gap-2">
            {primaryAction && (
              <Link
                href={primaryAction.to}
                className="rounded-lg border border-primary-dark/30 bg-primary px-3 py-1.5 text-[13px] font-semibold text-on-primary transition-[filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {primaryAction.label}
              </Link>
            )}
            {action && (
              <Link
                href={action.to}
                className="rounded-lg border border-line px-2.5 py-1.5 text-[13px] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {action.label}
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default function Community() {
  const t = useCommunityT();
  const { locale } = useLocale();
  const { data: duels, isLoading: duelsLoading, isError: duelsError } = useDuels();
  const { data: me, isLoading: meLoading, isError: meError } = useMe();
  const { data: league, isLoading: leagueLoading, isError: leagueError } = useLeaderboard('league');

  const openDuels = duels?.duels.filter((duel) => duel.status === 'open') ?? [];
  const hasSharedPeople = Boolean(duels && league && (duels.opponents.length > 0 || league.entries.some((entry) => !entry.me)));
  const noSharedPeople = Boolean(duels && league && !hasSharedPeople && !duelsError && !leagueError);
  const myTurn = openDuels.filter((duel) => !duel.me.played).length;
  const duelStatus = duelsLoading
    ? t('Duelle werden geladen …')
    : duelsError
      ? t('Duelle gerade nicht verfügbar')
      : !duels?.opponents.length
        ? t('Noch keine Mitlernenden')
      : myTurn > 0
        ? t('{count} offen · du bist dran', { count: myTurn })
        : openDuels.length > 0
          ? t('{count} offen · wartet auf Antwort', { count: openDuels.length })
          : t('Keine offenen Duelle');

  const leagueStatus = meLoading || leagueLoading
    ? t('Ligadaten werden geladen …')
    : meError || leagueError || !me
      ? t('Ligadaten gerade nicht verfügbar')
      : league && !league.entries.some((entry) => !entry.me)
        ? t('Noch keine Mitlernenden')
      : league?.entries.some((entry) => entry.me)
        ? t('{league} · Platz {rank} · {xp} XP diese Woche', {
            league: translateGameText(league.league ?? me.stats.league, locale),
            rank: league.entries.find((entry) => entry.me)!.rank,
            xp: formatNumber(me.stats.weekXp, locale),
          })
        : t('{league} · {xp} XP diese Woche', {
            league: translateGameText(me.stats.league, locale),
            xp: formatNumber(me.stats.weekXp, locale),
          });

  return (
    <Page title={t('Community')} width="wide">
      <div className="mb-5">
        <p className="font-mono text-xs text-muted">{t('LERNEN / AUSTAUSCH')}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{t('Community')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted sm:text-base">{t('Tritt an, vergleiche deine Woche und lerne gemeinsam.')}</p>
      </div>
      {noSharedPeople && (
        <div className="mb-4 flex flex-col gap-3 rounded-[14px] border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-sm leading-6 text-muted">{t('Duelle und Ranglisten zeigen Personen, mit denen du mindestens einen Wissensbereich teilst.')}</p>
          <Link href="/bereich" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-line bg-surface-2 px-4 text-sm font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary">
            {t('Wissensbereich öffnen')} <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      )}
      <section className="grid gap-3 sm:grid-cols-2" aria-label={t('Community-Bereiche')}>
        <CommunityCard
          to="/duels"
          title={t('Duelle')}
          detail={t('Gleiche Fragen für beide. Mehr richtige Antworten gewinnen, bei Gleichstand zählt die Zeit.')}
          icon="swords"
          status={duelStatus}
        />
        <CommunityCard
          to="/league"
          title={t('Liga')}
          detail={t('Dein Wochenstand und die Rangliste deiner Liga.')}
          icon="trophy"
          status={leagueStatus}
        />
        <CommunityCard
          to="/live/host"
          title={t('Live-Challenge')}
          detail={t('Starte eine gemeinsame Runde oder tritt mit einem Code bei.')}
          icon="live"
          primaryAction={{ to: '/live/host', label: t('Runde starten') }}
          action={{ to: '/live', label: t('Mit Code beitreten') }}
        />
        <CommunityCard
          to="/bereich"
          title={t('Wissensbereich')}
          detail={t('Teile deine Fächer per Einladungslink oder lerne in fremden Bereichen mit.')}
          icon="users"
        />
      </section>
      <div className="sr-only" aria-live="polite">{myTurn ? t('{count} offene Duelle warten auf dich.', { count: myTurn }) : ''}</div>
    </Page>
  );
}
