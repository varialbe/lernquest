import { useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { moduleInfo, type ModuleId, type UnitNode } from '@lernquest/shared';
import { useTrainT } from '../i18n/features/train.ts';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, EmptyState, Pill, Segmented } from '../components/ui.tsx';
import { CustomTraining } from '../features/train/CustomTraining.tsx';
import { RecommendationCard } from '../features/train/RecommendationCard.tsx';
import { WeaknessPanel } from '../features/train/WeaknessPanel.tsx';
import { useExams, useTrainingNext } from '../features/train/queries.ts';
import { useLocale } from '../i18n/index.tsx';
import { savedModule, useCardsOverview, useMastery, useMe, usePath } from '../lib/queries.ts';
import { moduleColor } from '../lib/theme.ts';
import { ContentEmptyState } from '../features/content/ContentEmptyState.tsx';
import { ModuleContentEmptyState } from '../features/content/ModuleContentEmptyState.tsx';
import { useContentT } from '../i18n/features/content.ts';

/** Training-Hub: Empfehlung, Wiederholen, Wissenslücken, Klausurtraining und freies Training. */
export default function Train() {
  const t = useTrainT();
  const contentT = useContentT();
  const { locale } = useLocale();
  const [, navigate] = useLocation();
  const { data: me } = useMe();
  const modules = me?.modules ?? [];
  const moduleIds = useMemo(() => modules.map((m) => m.id), [modules]);
  const [selectedMod, setMod] = useState<ModuleId | null>(() => savedModule(modules));
  const mod = selectedMod && moduleIds.includes(selectedMod) ? selectedMod : (savedModule(modules) ?? null);

  const { data: nextRec, isLoading: nextLoading } = useTrainingNext();
  const { data: mastery, isLoading: masteryLoading } = useMastery();
  const { data: cardsOverview } = useCardsOverview();
  const { data: pathData, isLoading: pathLoading, error: pathError } = usePath();
  const { data: examsData } = useExams();

  const dueQuestions = me?.stats.dueReviews ?? 0;
  const modMastery = mod ? mastery?.modules.find((m) => m.id === mod) : undefined;
  const modCards = mod ? cardsOverview?.modules.find((m) => m.id === mod) : undefined;

  const unitsByModule = useMemo(() => {
    const out: Record<ModuleId, UnitNode[]> = {};
    for (const m of pathData?.modules ?? []) out[m.id] = m.units;
    return out;
  }, [pathData?.modules]);

  const latestExam =
    (mod ? examsData?.exams.find((e) => e.module === mod) : undefined) ?? examsData?.exams[0] ?? null;

  const changeModule = (next: ModuleId) => {
    setMod(next);
    try {
      localStorage.setItem('lq.module', next);
    } catch {
      /* ignorieren */
    }
  };

  if (me && modules.length === 0) {
    return (
      <Page
        width="wide"
        topLeft={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Training')}</h1>}
      >
        <ContentEmptyState
          icon={<Icon name="dumbbell" size={24} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  if (me && mod && !pathLoading && pathData && !(pathData.modules.find((item) => item.id === mod)?.units.length ?? 0)) {
    return (
      <Page
        width="wide"
        topLeft={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Training')}</h1>}
      >
        <ModuleContentEmptyState
          modules={modules}
          selectedModule={mod}
          onSelectModule={changeModule}
          icon={<Icon name="dumbbell" size={24} />}
          title={contentT('Noch keine Units in diesem Fach')}
          description={contentT('Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  if (pathError && !pathData) {
    return (
      <Page width="wide" topLeft={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Training')}</h1>}>
        <EmptyState icon={<Icon name="alert" size={22} />} title={t('Training konnte nicht geladen werden.')} />
      </Page>
    );
  }

  return (
    <Page
      width="wide"
      topLeft={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Training')}</h1>}
    >
      <div className="w-full space-y-4 [[class~=max-w-xl]>&]:relative [[class~=max-w-xl]>&]:left-1/2 [[class~=max-w-xl]>&]:w-[min(calc(100vw-2.5rem),1120px)] [[class~=max-w-xl]>&]:-translate-x-1/2">
        {/* Kopfzeile mit Modulumschalter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted">{mod ? moduleInfo(mod).name : ''}</p>
          </div>
          {mod && modules.length > 0 && (
            <Segmented
              value={mod}
              onChange={changeModule}
              ariaLabel={t('Fach auswählen')}
              options={modules.map((m) => ({
                value: m.id,
                label: moduleInfo(m.id).short,
                ariaLabel: moduleInfo(m.id).name,
                color: moduleColor(m.id),
              }))}
            />
          )}
        </div>

        {/* 1. Eine datenbasierte Empfehlung */}
        <RecommendationCard data={nextRec} isLoading={nextLoading} />

        {/* 2. Vier klar unterscheidbare Bereiche */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Linke Spalte: Wiederholen + Wissenslücken */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            {/* Bereich 1: Wiederholen (Leitner-Fragen + Karteikarten als getrennte Warteschlangen) */}
            <section
              aria-labelledby="train-review-heading"
              className="rounded-[16px] border border-line bg-surface p-4"
            >
              <div className="flex items-center gap-2">
                <Icon name="refresh" size={18} className="text-primary-text" />
                <h2 id="train-review-heading" className="font-display text-lg font-bold text-ink">
                  {t('Wiederholen')}
                </h2>
              </div>
              <p className="mt-0.5 text-[13px] text-muted">
                {t('Fällige Fragen und Karteikarten auf einen Blick')}
              </p>

              <div className="mt-3 divide-y divide-line border-t border-line">
                {/* Leitner-Fragen */}
                <div className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold text-ink">{t('Leitner-Fragen')}</span>
                      {dueQuestions > 0 ? (
                        <Pill tone="error" className="font-mono">
                          {t('{count} fällig', { count: dueQuestions })}
                        </Pill>
                      ) : (
                        <Pill tone="success">{t('Alles erledigt')}</Pill>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant={dueQuestions > 0 ? 'primary' : 'secondary'}
                    disabled={dueQuestions === 0}
                    onClick={() => navigate('/practice')}
                    className="shrink-0"
                  >
                    {t('Fragen üben')}
                  </Button>
                </div>

                {/* Karteikarten */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Icon name="cards" size={16} className="shrink-0 text-muted" />
                      <span className="text-base font-semibold text-ink">
                        {t('Karteikarten ({module})', { module: mod ? moduleInfo(mod).short : '' })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {!modCards?.total
                        ? t('Entsteht gerade')
                        : modCards.due > 0
                          ? t('{due} fällig · {mastered}/{total} gemeistert', {
                              due: modCards.due,
                              mastered: modCards.mastered,
                              total: modCards.total,
                            })
                          : t('{total} Begriffe verfügbar', { total: modCards.total })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Link
                      href={`/wissen?m=${mod}`}
                      aria-label={t('Nachschlagen')}
                      title={t('Nachschlagen')}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-line bg-surface-2 text-muted transition-colors hover:border-line-strong hover:text-ink"
                    >
                      <Icon name="book" size={16} />
                    </Link>
                    <Button
                      size="sm"
                      variant={modCards?.due ? 'primary' : 'secondary'}
                      disabled={!modCards?.total || !mod}
                      onClick={() => mod && navigate(`/karten?m=${mod}`)}
                    >
                      {t('Karten lernen')}
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            {/* Bereich 2: Wissenslücken */}
            {mod && (
              <WeaknessPanel
                mod={mod}
                concepts={modMastery?.concepts ?? []}
                untouched={modMastery?.untouched ?? 0}
                isLoading={masteryLoading}
              />
            )}
          </div>

          {/* Rechte Spalte: Klausurtraining + Freies Training */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* Bereich 3: Klausurtraining (kompakter Launcher mit Gold-/Prüfungsakzent) */}
            <section
              aria-labelledby="train-exam-heading"
              className="rounded-[16px] border border-line bg-surface p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Icon name="clock" size={18} className="text-gold-dark" />
                    <h2 id="train-exam-heading" className="font-display text-lg font-bold text-ink">
                      {t('Klausurtraining')}
                    </h2>
                    <Pill tone="gold" className="font-mono">
                      {t('10–40 Fragen · Timer · Note')}
                    </Pill>
                  </div>
                  <p className="mt-1 text-base text-muted">
                    {t('Simulation mit Zeitlimit, Themenauswahl und Note am Ende')}
                  </p>
                  {latestExam && (
                    <p className="mt-1.5 font-mono text-[13px] font-medium text-ink">
                      {t('Letzter Check: Note {grade} ({correct}/{total})', {
                        grade: latestExam.grade.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US', {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        }),
                        correct: latestExam.correct,
                        total: latestExam.total,
                      })}{' '}
                      · {moduleInfo(latestExam.module).short}
                    </p>
                  )}
                </div>
                <Button
                  variant="gold"
                  size="md"
                  disabled={!mod}
                  onClick={() => mod && navigate(`/klausur?m=${mod}`)}
                  className="shrink-0"
                >
                  <span>{t('Klausur einrichten')}</span>
                  <Icon name="chevronRight" size={18} />
                </Button>
              </div>
            </section>

            {/* Bereich 4: Freies Training */}
            <CustomTraining defaultModule={mod} modules={modules} unitsByModule={unitsByModule} />
          </div>
        </div>

        {/* Praxislevel bleiben im Üben-Bereich erreichbar. */}
        <Link
          href="/praxis"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-surface px-4 py-3 transition-colors hover:border-line-strong hover:bg-surface-2/60"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-primary-soft text-primary-text">
              <Icon name="flask" size={18} />
            </span>
            <div className="min-w-0">
              <span className="font-display text-base font-semibold text-ink">{t('Praxislevel')}</span>
              <span className="hidden text-[13px] text-muted sm:inline">
                {' '}
                — {t('Wende deine Inhalte in Alltagsszenarien an.')}
              </span>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[14px] font-semibold text-primary-text">
            {t('Praxislevel öffnen')}
            <Icon name="arrowRight" size={16} />
          </span>
        </Link>
      </div>
    </Page>
  );
}
