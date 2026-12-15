import { Link } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { ShellIcon, type ShellIconName } from '../features/shell/ShellIcons.tsx';
import { translateGameText } from '../i18n/catalog.ts';
import { useCommunityT } from '../i18n/features/community.ts';
import { formatNumber, useLocale } from '../i18n/index.tsx';
import { useDuels, useMe } from '../lib/queries.ts';

function CommunityRow({
  to,
  title,
  detail,
  icon,
  action,
}: {
  to: string;
  title: string;
  detail: string;
  icon: ShellIconName;
  action?: { to: string; label: string };
}) {
  return (
    <div className="flex min-h-[76px] items-center gap-3 border-b border-line px-1 py-3 first:border-t">
      <Link
        href={to}
        aria-label={`${title}: ${detail}`}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted" aria-hidden="true">
          <ShellIcon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">{title}</span>
          <span className="mt-0.5 block text-sm leading-5 text-muted">{detail}</span>
        </span>
        {!action && <Icon name="chevronRight" size={18} className="shrink-0 text-muted" />}
      </Link>
      {action && (
        <Link
          href={action.to}
          className="shrink-0 rounded-lg border border-line px-2.5 py-2 text-xs font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export default function Community() {
  const t = useCommunityT();
  const { locale } = useLocale();
  const { data: duels, isLoading: duelsLoading, isError: duelsError } = useDuels();
  const { data: me, isLoading: meLoading, isError: meError } = useMe();

  const openDuels = duels?.duels.filter((duel) => duel.status === 'open') ?? [];
  const myTurn = openDuels.filter((duel) => !duel.me.played).length;
  const duelStatus = duelsLoading
    ? t('Duelle werden geladen …')
    : duelsError
      ? t('Duelle gerade nicht verfügbar')
      : myTurn > 0
        ? t('{count} offen · du bist dran', { count: myTurn })
        : openDuels.length > 0
          ? t('{count} offen · wartet auf Antwort', { count: openDuels.length })
          : t('Keine offenen Duelle');

  const leagueStatus = meLoading
    ? t('Ligadaten werden geladen …')
    : meError || !me
      ? t('Ligadaten gerade nicht verfügbar')
      : t('{league} · {xp} XP diese Woche', {
          league: translateGameText(me.stats.league, locale),
          xp: formatNumber(me.stats.weekXp, locale),
        });

  return (
    <Page title={t('Community')} width="narrow">
      <section aria-label={t('Community')}>
        <CommunityRow to="/duels" title={t('Duelle')} detail={duelStatus} icon="duel" />
        <CommunityRow to="/league" title={t('Liga')} detail={leagueStatus} icon="trophy" />
        <CommunityRow
          to="/live/host"
          title={t('Live-Challenge')}
          detail={t('Starte eine Runde oder tritt mit einem Code bei.')}
          icon="live"
          action={{ to: '/live', label: t('Mit Code beitreten') }}
        />
      </section>
    </Page>
  );
}
