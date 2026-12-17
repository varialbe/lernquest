import { Link } from 'wouter';
import type { ReactNode } from 'react';
import { ACHIEVEMENTS, petStage } from '@lernquest/shared';
import type { ProfileResponse } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Avatar } from '../components/Pet.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, Card, ProgressBar, SectionTitle, Spinner } from '../components/ui.tsx';
import { StudyBlocks } from '../components/StudyBlocks.tsx';
import { assetUrl } from '../lib/api.ts';
import { useMe, useProfile } from '../lib/queries.ts';
import { moduleColor } from '../lib/theme.ts';
import { formatDate, formatNumber, useLocale } from '../i18n/index.tsx';
import { localizedAchievement, moduleName, translateGameText } from '../i18n/catalog.ts';
import { useProfileT } from '../i18n/features/profile.ts';

function StatBox({ img, value, label }: { img: string; value: ReactNode; label: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3">
      <img src={assetUrl(img)} alt="" className="h-9 w-9 shrink-0" />
      <div className="min-w-0">
        <p className="truncate text-lg font-bold tabular-nums leading-tight">{value}</p>
        <p className="mt-0.5 text-[13px] font-medium leading-snug text-muted">{label}</p>
      </div>
    </div>
  );
}

function ActivityCalendar({ days }: { days: ProfileResponse['calendar'] }) {
  const t = useProfileT();
  const { locale } = useLocale();
  const dayNames = locale === 'de' ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekCount = Math.ceil(days.length / 7);
  const padded = [...days, ...Array(Math.max(0, weekCount * 7 - days.length)).fill(null)];
  const firstDay = days[0]?.day;
  const lastDay = days[days.length - 1]?.day;
  const maxXp = Math.max(1, ...days.map((day) => day.xp));
  const colors = [
    'var(--c-surface-2)',
    'color-mix(in oklab, var(--c-flame) 30%, var(--c-surface))',
    'color-mix(in oklab, var(--c-flame) 60%, var(--c-surface))',
    'var(--c-flame)',
  ];
  const level = (xp: number) => xp === 0 ? 0 : xp < maxXp * 0.34 ? 1 : xp < maxXp * 0.67 ? 2 : 3;
  const gridStyle = { gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridTemplateColumns: `repeat(${Math.max(1, weekCount)}, minmax(0, 1fr))` };

  return (
    <Card className="overflow-hidden p-3">
      {days.length === 0 ? <p className="py-4 text-sm text-muted">{t('Keine Aktivität in diesem Zeitraum.')}</p> : <>
        <div className="flex gap-2.5">
          <div className="grid shrink-0 grid-rows-7 gap-1 pt-0.5 text-[10px] font-semibold text-muted sm:text-[13px]" aria-hidden="true">
            {dayNames.map((day, index) => <span key={index} className="flex aspect-square items-center">{day}</span>)}
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto pb-1">
            <div className="mx-auto grid max-w-[460px] auto-cols-fr grid-flow-col gap-1" style={gridStyle} role="group" aria-label={`${t('Aktivität')}: ${firstDay} – ${lastDay}`}>
              {padded.map((entry, index) => {
                const xp = entry?.xp ?? 0;
                return entry ? (
                  <div key={entry.day} role="img" title={`${entry.day}: ${entry.xp} XP`} aria-label={`${entry.day}: ${entry.xp} XP`} className="aspect-square min-w-0 rounded-[3px] ring-1 ring-inset ring-line/40" style={{ backgroundColor: colors[level(xp)] }} />
                ) : <div key={`future-${index}`} aria-hidden="true" className="aspect-square min-w-0 rounded-[3px] bg-transparent" />;
              })}
            </div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted sm:text-[13px]">
          <span>{formatDate(firstDay!, { day: 'numeric', month: 'short' }, locale)} – {formatDate(lastDay!, { day: 'numeric', month: 'short', year: 'numeric' }, locale)}</span>
          <span className="flex items-center gap-1.5" aria-label={`${t('Weniger')} – ${t('Mehr')}`}>
            {t('Weniger')}
            {colors.map((color, index) => <span key={index} className="h-3 w-3 rounded-[3px] ring-1 ring-inset ring-line/40" style={{ backgroundColor: color }} />)}
            {t('Mehr')}
          </span>
        </div>
      </>}
    </Card>
  );
}

function ProfileLinks() {
  const t = useProfileT();
  const links = [
    { href: '/pets', label: t('Sammlung'), icon: 'paw' as const },
    { href: '/shop', label: t('Shop'), icon: 'store' as const },
    { href: '/einstellungen', label: t('Einstellungen'), icon: 'settings' as const },
  ];
  const engineLinks = [
    { href: '/stoff', label: t('Mein Stoff'), icon: 'book' as const },
    { href: '/bereich', label: t('Wissensbereich'), icon: 'users' as const },
  ];
  return (
    <nav aria-label={t('Profil')} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {engineLinks.map(({ href, label, icon }) => (
          <Link key={href} href={href} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-bold text-ink transition-colors hover:border-primary/40 hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Icon name={icon} size={16} /> <span className="truncate">{label}</span>
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {links.map(({ href, label, icon }) => <Link key={href} href={href} className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-surface px-1.5 text-center text-[10px] font-bold leading-tight text-ink transition-colors hover:border-primary/40 hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm">
          <Icon name={icon} size={16} /> <span className="max-w-full truncate">{label}</span>
        </Link>)}
      </div>
    </nav>
  );
}

function ProgressByModule({ profile }: { profile: ProfileResponse }) {
  const t = useProfileT();
  const { locale } = useLocale();
  return <Card className="space-y-4">
    {profile.moduleProgress.length === 0 ? (
      <p className="text-sm text-muted">{t('Noch keine Fächer vorhanden.')}</p>
    ) : profile.moduleProgress.map((module) => {
      const ratio = module.total ? module.done / module.total : 0;
      return <div key={module.module}>
        <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 font-semibold leading-snug" title={moduleName(module.module, locale)}>{moduleName(module.module, locale)}</span>
          <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted">{module.done}/{module.total}</span>
        </div>
        <ProgressBar value={ratio} color={moduleColor(module.module)} height={10} />
      </div>;
    })}
  </Card>;
}

function EarnedAchievements({ profile }: { profile: ProfileResponse }) {
  const t = useProfileT();
  const { locale } = useLocale();
  const achieved = ACHIEVEMENTS.filter((achievement) => profile.achievements.find((item) => item.id === achievement.id)?.unlocked);
  return <Card>
    {achieved.length === 0 ? <p className="text-sm text-muted">{t('Noch keine Erfolge freigeschaltet.')}</p> : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {achieved.slice(0, 4).map((source) => {
        const achievement = localizedAchievement(source.id, locale) ?? source;
        return <div key={source.id} className="flex min-w-0 items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
          <img src={assetUrl(achievement.icon)} alt="" className="h-10 w-10 shrink-0" />
          <div className="min-w-0"><p className="truncate text-sm font-bold">{achievement.name}</p><p className="line-clamp-2 text-[13px] text-muted">{achievement.description}</p></div>
        </div>;
      })}
    </div>}
  </Card>;
}

export default function Profile({ username }: { username?: string }) {
  const t = useProfileT();
  const { locale } = useLocale();
  const { data: profile, isLoading } = useProfile(username ?? 'me');
  const { data: me } = useMe();
  if (isLoading || !profile || !me) return <Spinner />;

  const isMe = !username || username === me.user.username;
  const pet = profile.pet;
  const unlocked = profile.achievements.filter((item) => item.unlocked).length;
  const topLeft = username ? <Link href="/league" className="flex items-center gap-1 font-bold text-muted"><Icon name="chevronLeft" /> {t('Zurück')}</Link> : <span className="font-display font-bold">{t('Profil')}</span>;

  return (
    <Page width="wide" topLeft={topLeft}>
      <div className="mb-5 flex min-w-0 items-center gap-4 lg:-mt-3">
        <Avatar pet={pet?.petId ?? null} petStage={petStage(pet?.xp ?? 0)} frame={isMe ? me.settings.frame : null} size={88} name={profile.user.displayName} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-bold tracking-tight sm:text-3xl">{profile.user.displayName}</h1>
          <p className="mt-0.5 font-mono text-sm text-muted">@{profile.user.username}</p>
          <p className="mt-1 text-sm text-muted">{t('Dabei seit {date}', { date: formatDate(profile.joinedAt, { month: 'long', year: 'numeric' }, locale) })}</p>
        </div>
      </div>

      {isMe && <div className="mb-5 lg:hidden"><ProfileLinks /></div>}

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] lg:items-start">
        <div className="min-w-0 space-y-3">
          <section aria-labelledby="profile-statistics">
            <SectionTitle><span id="profile-statistics">{t('Statistik')}</span></SectionTitle>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <StatBox img="item-flame" value={profile.stats.streak} label={t('Tage Streak · Rekord {days}', { days: profile.stats.longestStreak })} />
              <StatBox img="item-xp" value={formatNumber(profile.stats.xp, locale)} label={t('XP gesamt')} />
              <StatBox img="badge-first" value={formatNumber(profile.stats.levelsDone, locale)} label={t('Level · {count} perfekt', { count: profile.stats.perfectLevels })} />
              <StatBox img="badge-perfect" value={`${Math.round(profile.stats.accuracy * 100)} %`} label={t('Trefferquote · {count} Antworten', { count: profile.stats.questionsAnswered })} />
              <StatBox img="badge-xp" value={translateGameText(profile.stats.league, locale)} label={t('Liga · {xp} XP diese Woche', { xp: profile.stats.weekXp })} />
              <StatBox img="item-streak_freeze" value={profile.stats.streakFreezes} label={t('Streak-Freezes')} />
            </div>
          </section>
          <section aria-labelledby="profile-activity">
            <SectionTitle><span id="profile-activity">{t('Aktivität')}</span></SectionTitle>
            <ActivityCalendar days={profile.calendar} />
          </section>
        </div>

        <div className="min-w-0 space-y-3">
          <section aria-labelledby="profile-progress">
            <SectionTitle><span id="profile-progress">{t('Fortschritt je Fach')}</span></SectionTitle>
            <ProgressByModule profile={profile} />
          </section>
          <section aria-labelledby="profile-achievements">
            <SectionTitle action={<span className="font-mono text-xs text-muted">{unlocked}/{profile.achievements.length}</span>}><span id="profile-achievements">{t('Erreichte Erfolge')}</span></SectionTitle>
            <EarnedAchievements profile={profile} />
          </section>
          {isMe && <StudyBlocks />}
          {!isMe && <Button full variant="secondary" onClick={() => history.back()}><Icon name="chevronLeft" /> {t('Zurück')}</Button>}
        </div>
      </div>
    </Page>
  );
}
