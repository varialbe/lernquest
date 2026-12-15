import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { MODULE_INFO, MODULES, type ModuleId } from '@lernquest/shared';
import { useTrainT } from '../i18n/features/train.ts';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, Pill, Segmented } from '../components/ui.tsx';
import { CustomTraining } from '../features/train/CustomTraining.tsx';
import { RecommendationCard } from '../features/train/RecommendationCard.tsx';
import { WeaknessPanel } from '../features/train/WeaknessPanel.tsx';
import { useExams, useTrainingNext } from '../features/train/queries.ts';
import { useLocale } from '../i18n/index.tsx';
import { savedModule, useCardsOverview, useMastery, useMe, usePath } from '../lib/queries.ts';
import { moduleColor } from '../lib/theme.ts';

/** Training-Hub: Empfehlung, Wiederholen, Wissenslücken, Klausurtraining, Freies Training, Labs. */
export default function Train() {
  const t = useTrainT();
  const { locale } = useLocale();
  const [, navigate] = useLocation();
  const [mod, setMod] = useState<ModuleId>(savedModule);

  const { data: me } = useMe();
  const { data: nextRec, isLoading: nextLoading } = useTrainingNext();
  const { data: mastery, isLoading: masteryLoading } = useMastery();
  const { data: cardsOverview } = useCardsOverview();
  const { data: pathData } = usePath();
  const { data: examsData } = useExams();

  const dueQuestions = me?.stats.dueReviews ?? 0;
  const modMastery = mastery?.modules.find((m) => m.id === mod);
  const modCards = cardsOverview?.modules.find((m) => m.id === mod);

  const unitsByModule = {
    DS: pathData?.modules.find((m) => m.id === 'DS')?.units ?? [],
    EIP: pathData?.modules.find((m) => m.id === 'EIP')?.units ?? [],
    ERA: pathData?.modules.find((m) => m.id === 'ERA')?.units ?? [],
  } as const;

  const latestExam =
    examsData?.exams.find((e) => e.module === mod) ?? examsData?.exams[0] ?? null;

  const changeModule = (next: ModuleId) => {
    setMod(next);
    try {
      localStorage.setItem('lq.module', next);
    } catch {
      /* ignorieren */
    }
  };

  return (
    <Page
      width="wide"
      title={t('Training')}
      topLeft={<h1 className="font-display text-xl font-bold tracking-tight text-ink">{t('Training')}</h1>}
    >
      <div className="w-full space-y-4 [[class~=max-w-xl]>&]:relative [[class~=max-w-xl]>&]:left-1/2 [[class~=max-w-xl]>&]:w-[min(calc(100vw-2.5rem),1120px)] [[class~=max-w-xl]>&]:-translate-x-1/2">
        {/* Kopfzeile mit Modulumschalter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="hidden font-display text-2xl font-bold tracking-tight text-ink md:block">
              {t('Training')}
            </h1>
            <p className="text-[13px] text-muted md:text-sm">{MODULE_INFO[mod].name}</p>
          </div>
          <Segmented
            value={mod}
            onChange={changeModule}
            options={MODULES.map((m) => ({
              value: m,
              label: MODULE_INFO[m].short,
              color: moduleColor(m),
            }))}
          />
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
                        {t('Karteikarten ({module})', { module: MODULE_INFO[mod].short })}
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
                      disabled={!modCards?.total}
                      onClick={() => navigate(`/karten?m=${mod}`)}
                    >
                      {t('Karten lernen')}
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            {/* Bereich 2: Wissenslücken */}
            <WeaknessPanel
              mod={mod}
              concepts={modMastery?.concepts ?? []}
              untouched={modMastery?.untouched ?? 0}
              isLoading={masteryLoading}
            />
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
                      · {MODULE_INFO[latestExam.module].short}
                    </p>
                  )}
                </div>
                <Button
                  variant="gold"
                  size="md"
                  onClick={() => navigate(`/klausur?m=${mod}`)}
                  className="shrink-0"
                >
                  <span>{t('Klausur einrichten')}</span>
                  <Icon name="chevronRight" size={18} />
                </Button>
              </div>
            </section>

            {/* Bereich 4: Freies Training */}
            <CustomTraining defaultModule={mod} unitsByModule={unitsByModule} />
          </div>
        </div>

        {/* Schmaler Verweis auf Labs */}
        <Link
          href="/labs"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-line bg-surface px-4 py-3 transition-colors hover:border-line-strong hover:bg-surface-2/60"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-primary-soft text-primary-text">
              <Icon name="flask" size={18} />
            </span>
            <div className="min-w-0">
              <span className="font-display text-base font-semibold text-ink">{t('Interaktive Labs')}</span>
              <span className="hidden text-[13px] text-muted sm:inline">
                {' '}
                — {t('Graph-Algorithmik, Cache-Simulator & Java-Trace selbst ausprobieren')}
              </span>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[14px] font-semibold text-primary-text">
            {t('Zu den Labs')}
            <Icon name="arrowRight" size={16} />
          </span>
        </Link>
      </div>
    </Page>
  );
}
