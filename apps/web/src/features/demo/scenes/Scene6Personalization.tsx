import { moduleInfo, type ModuleId } from '@lernquest/shared';
import { Icon } from '../../../components/icons.tsx';
import { PetImage } from '../../../components/Pet.tsx';
import { Button, Pill, ProgressBar, Segmented } from '../../../components/ui.tsx';
import { petEvolutionProgress } from '../../../features/home/homeModel.ts';
import { RecommendationCard } from '../../../features/train/RecommendationCard.tsx';
import { useTrainingNext } from '../../../features/train/queries.ts';
import { WeaknessPanel } from '../../../features/train/WeaknessPanel.tsx';
import { localizedPet } from '../../../i18n/catalog.ts';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useLocale } from '../../../i18n/index.tsx';
import { useCardsOverview, useMastery, useMe } from '../../../lib/queries.ts';
import { moduleColor } from '../../../lib/theme.ts';
import { useDemo } from '../DemoProvider.tsx';
import { DEMO_MODULES } from '../demoData.ts';

export function Scene6Personalization() {
  const t = useDemoT();
  const { locale } = useLocale();
  const { activeModule, setActiveModule, setScene } = useDemo();

  const { data: me } = useMe();
  const { data: nextRec } = useTrainingNext();
  const { data: mastery } = useMastery();
  const { data: cardsOverview } = useCardsOverview();

  const modMastery = mastery?.modules.find((m) => m.id === activeModule);
  const modCards = cardsOverview?.modules.find((m) => m.id === activeModule);
  const dueQuestions = me?.stats.dueReviews ?? 0;

  const petState = me?.pets.find((p) => p.petId === me.settings.activePet) ?? me?.pets[0];
  const petDef = petState ? localizedPet(petState.petId, locale) : undefined;
  const evo = petEvolutionProgress(petState);

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.65rem]">
            {t('Gezielt nachschärfen statt alles wiederholen')}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {t('Wiederholungen, erkannte Wissenslücken und Begleiter wachsen aus deinen echten Antworten.')}
          </p>
        </div>

        <Segmented
          value={activeModule}
          onChange={(next: ModuleId) => setActiveModule(next)}
          options={DEMO_MODULES.map((m) => ({
            value: m.id,
            label: moduleInfo(m.id).short,
            color: moduleColor(m.id),
          }))}
        />
      </div>

      {/* Echte RecommendationCard aus /train */}
      <RecommendationCard data={nextRec} isLoading={false} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Linke Spalte: Echte Wissenslücken-Karte */}
        <div className="lg:col-span-6">
          <WeaknessPanel
            mod={activeModule}
            concepts={modMastery?.concepts ?? []}
            untouched={modMastery?.untouched ?? 0}
            isLoading={false}
          />
        </div>

        {/* Rechte Spalte: Wiederholungen + Pet-Fortschritt */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <section
            aria-labelledby="demo-review-heading"
            className="rounded-[16px] border border-line bg-surface p-4"
          >
            <div className="flex items-center gap-2">
              <Icon name="refresh" size={18} className="text-primary-text" />
              <h2 id="demo-review-heading" className="font-display text-lg font-bold text-ink">
                {t('Wiederholen')}
              </h2>
            </div>
            <p className="mt-0.5 text-[13px] text-muted">
              {t('Fällige Fragen und Karteikarten auf einen Blick')}
            </p>

            <div className="mt-3 divide-y divide-line border-t border-line">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-ink">{t('Leitner-Fragen')}</span>
                  <Pill tone="error" className="font-mono">
                    {t('{count} fällig', { count: dueQuestions })}
                  </Pill>
                </div>
                <Button size="sm" variant="primary" onClick={() => setScene(3)}>
                  {t('Im Demo-Quiz üben')}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon name="cards" size={16} className="shrink-0 text-muted" />
                    <span className="text-base font-semibold text-ink">
                      {t('Karteikarten ({module})', { module: moduleInfo(activeModule).short })}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {t('{due} fällig · {mastered}/{total} gemeistert', {
                      due: modCards?.due ?? 0,
                      mastered: modCards?.mastered ?? 0,
                      total: modCards?.total ?? 0,
                    })}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setScene(4)}>
                  <Icon name="graph" size={15} />
                  {t('4 · Wissensgraph')}
                </Button>
              </div>
            </div>
          </section>

          {/* Pet-Begleiter & Tagesziel */}
          {me && evo && (
            <section
              aria-label={t('Begleiter')}
              className="flex flex-1 items-center gap-4 rounded-[16px] border border-line bg-surface p-4"
            >
              <PetImage
                petId={evo.petId}
                stage={evo.stage}
                accessory={evo.accessory}
                size={84}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-ink">
                      {petDef ? petDef.stageNames[evo.stage - 1] : t('Begleiter')}
                    </h2>
                    <Pill tone="ds">{t('Stufe {stage} von 3', { stage: evo.stage })}</Pill>
                  </div>
                  <span className="font-mono text-xs font-semibold text-muted">{evo.xp} XP</span>
                </div>
                {petDef && <p className="mt-0.5 text-xs text-muted">{petDef.blurb}</p>}
                <ProgressBar
                  value={evo.progress}
                  height={7}
                  color={petDef?.color ?? 'var(--c-primary)'}
                  className="mt-2.5"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    {evo.nextStageIndex !== null && petDef
                      ? t('Noch {xp} XP bis {name}', {
                          xp: evo.xpToNext,
                          name: petDef.stageNames[evo.nextStageIndex]!,
                        })
                      : t('Voll entwickelt')}
                  </span>
                  <span className="font-mono text-ink">
                    {t('Tagesziel: {today} / {goal} XP · {streak} Tage Streak', {
                      today: me.stats.todayXp,
                      goal: me.stats.dailyGoal,
                      streak: me.stats.streak,
                    })}
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
