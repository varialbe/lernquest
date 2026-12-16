import { useMemo } from 'react';
import {
  ContinueHero,
  HomeAside,
  MobileTodayBar,
  ModulesGrid,
  selectContinueTarget,
  selectModuleOverviews,
  totalDueCardsCount,
} from '../../../features/home/index.ts';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useCardsOverview, useMe, usePath, useProfile } from '../../../lib/queries.ts';
import { useDemo } from '../DemoProvider.tsx';

export function Scene2Product() {
  const t = useDemoT();
  const { activeModule } = useDemo();
  const { data: me } = useMe();
  const { data: path, isLoading: pathLoading } = usePath();
  const { data: cardsOverview } = useCardsOverview();
  const { data: profile } = useProfile('me');

  const dueCards = useMemo(() => totalDueCardsCount(cardsOverview), [cardsOverview]);
  const continueTarget = useMemo(
    () => selectContinueTarget(path, activeModule),
    [path, activeModule],
  );
  const moduleOverviews = useMemo(() => selectModuleOverviews(path), [path]);

  return (
    <div className="mx-auto w-full max-w-[1240px]">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_310px] lg:items-start">
        <div className="min-w-0 space-y-3">
          <header>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.6rem]">
              {t('Drei Module, ein Lernsystem')}
            </h1>
            <p className="mt-0.5 text-sm text-muted sm:text-[15px]">
              {t('Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade.')}
            </p>
          </header>

          <ContinueHero target={continueTarget} loading={pathLoading} />

          {me && (
            <MobileTodayBar
              todayXp={me.stats.todayXp}
              dailyGoal={me.stats.dailyGoal}
              dueReviews={me.stats.dueReviews}
              dueCards={dueCards}
              activeModule={activeModule}
            />
          )}

          <ModulesGrid modules={moduleOverviews} activeModule={activeModule} />
        </div>

        <aside className="min-w-0">
          <HomeAside
            me={me}
            profile={profile}
            dueCards={dueCards}
            activeModule={activeModule}
            compact
          />
        </aside>
      </div>
    </div>
  );
}
