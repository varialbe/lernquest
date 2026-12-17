import { useMemo } from 'react';
import { Page } from '../components/Shell.tsx';
import {
  buildHomeContext,
  ContinueHero,
  ExploreSection,
  getGreetingKey,
  HomeAside,
  MobileTodayBar,
  ModulesGrid,
  NewLecturesSection,
  selectContinueTarget,
  selectLatestUnits,
  selectModuleOverviews,
  totalDueCardsCount,
  type HomeContextSpec,
} from '../features/home/index.ts';
import { useHomeT } from '../i18n/features/home.ts';
import { savedModule, useCardsOverview, useMe, usePath, useProfile } from '../lib/queries.ts';

function renderContextLine(spec: HomeContextSpec, t: ReturnType<typeof useHomeT>): string {
  switch (spec.kind) {
    case 'goal_done_due':
      return t('Tagesziel erreicht · {due} fällig', { due: spec.due });
    case 'goal_done_streak':
      return t('Tagesziel erreicht · {streak} Tage Streak', { streak: spec.streak });
    case 'goal_done_plain':
      return t('Tagesziel von {goal} XP heute erreicht', { goal: spec.goal });
    case 'remaining_streak_due':
      return t('Noch {remaining} XP bis zum Tagesziel · {due} fällig', {
        remaining: spec.remaining,
        due: spec.due,
      });
    case 'remaining_streak':
      return t('Noch {remaining} XP bis zum Tagesziel · {streak} Tage Streak', {
        remaining: spec.remaining,
        streak: spec.streak,
      });
    case 'today_progress':
      return t('Heute {today} von {goal} XP gesammelt', { today: spec.today, goal: spec.goal });
    case 'due_only':
      return t('{due} Wiederholungen und Karten warten auf dich', { due: spec.due });
    case 'start_fresh':
      return t('Wähle ein Fach und starte die nächste Runde');
  }
}

export function Home() {
  const t = useHomeT();
  const { data: me } = useMe();
  const { data: path, isLoading: pathLoading, error: pathError } = usePath();
  const { data: cardsOverview } = useCardsOverview();
  const { data: profile } = useProfile('me');

  const activeModule = savedModule(me?.modules);
  const dueCards = useMemo(() => totalDueCardsCount(cardsOverview), [cardsOverview]);

  const greeting = useMemo(() => {
    const key = getGreetingKey(new Date().getHours());
    const name = me?.user.displayName ?? 'LernQuest';
    return t(key, { name });
  }, [me?.user.displayName, t]);

  const contextLine = useMemo(
    () => renderContextLine(buildHomeContext(me?.stats, dueCards), t),
    [me?.stats, dueCards, t],
  );

  const continueTarget = useMemo(
    () => selectContinueTarget(path, activeModule),
    [path, activeModule],
  );
  const moduleOverviews = useMemo(() => selectModuleOverviews(path), [path]);
  const latestUnits = useMemo(() => selectLatestUnits(path), [path]);

  return (
    <Page
      aside={
        <HomeAside
          me={me}
          profile={profile}
          dueCards={dueCards}
          activeModule={activeModule}
        />
      }
    >
      <header className="mb-4">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
          {greeting}
        </h1>
        <p className="mt-1 text-[15px] text-muted sm:text-base">{contextLine}</p>
      </header>

      <div className="space-y-4">
        <ContinueHero
          target={continueTarget}
          loading={pathLoading || !me}
          hasModules={Boolean(me?.modules.length)}
          hasUnits={Boolean(path?.modules.some((module) => module.units.length > 0))}
          engine={me?.engine}
          pathError={Boolean(pathError)}
        />

        {me && (
          <MobileTodayBar
            todayXp={me.stats.todayXp}
            dailyGoal={me.stats.dailyGoal}
            dueReviews={me.stats.dueReviews}
            dueCards={dueCards}
            activeModule={activeModule}
          />
        )}
      </div>

      <ModulesGrid modules={moduleOverviews} activeModule={activeModule} />
      <NewLecturesSection items={latestUnits} />
      {activeModule && <ExploreSection activeModule={activeModule} />}
    </Page>
  );
}
