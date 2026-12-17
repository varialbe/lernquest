import { useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { EXAM, moduleInfo, type ModuleId } from '@lernquest/shared';
import { useExamT } from '../i18n/features/exam.ts';
import { formatDate, useLocale } from '../i18n/index.tsx';
import { Icon } from '../components/icons.tsx';
import { MathText } from '../components/MathText.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, EmptyState, Pill, Segmented, Spinner } from '../components/ui.tsx';
import {
  buildExamHref,
  countAvailableExamQuestions,
  defaultExamMinutes,
  EXAM_QUESTION_COUNTS,
  examRewardStatus,
  type ExamQuestionCount,
} from '../features/train/logic.ts';
import { useExams } from '../features/train/queries.ts';
import { savedModule, useMe, usePath } from '../lib/queries.ts';
import { moduleColor, moduleTextColor } from '../lib/theme.ts';
import { ContentEmptyState } from '../features/content/ContentEmptyState.tsx';
import { ModuleContentEmptyState } from '../features/content/ModuleContentEmptyState.tsx';
import { useContentT } from '../i18n/features/content.ts';

const fmtDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const gradeTone = (g: number) => (g <= 2.3 ? 'text-success-text' : g <= 4.0 ? 'text-primary-text' : 'text-error-text');

export default function ExamSetup() {
  const t = useExamT();
  const contentT = useContentT();
  const { locale } = useLocale();
  const [, navigate] = useLocation();
  const search = useSearch();
  const { data: me } = useMe();
  const modules = me?.modules ?? [];
  const moduleIds = useMemo(() => modules.map((m) => m.id), [modules]);

  const initialMod = useMemo(() => {
    const m = new URLSearchParams(search).get('m')?.toUpperCase();
    return m && moduleIds.includes(m) ? m : savedModule(modules);
  }, [search, moduleIds, modules]);

  const [selectedMod, setMod] = useState<ModuleId | null>(initialMod);
  const mod = selectedMod && moduleIds.includes(selectedMod) ? selectedMod : initialMod;
  const [allUnits, setAllUnits] = useState(true);
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
  const [questions, setQuestions] = useState<ExamQuestionCount>(20);
  const [minutes, setMinutes] = useState<number>(() => defaultExamMinutes(20));

  const { data: pathData, isLoading: pathLoading, error: pathError } = usePath();
  const { data: examsData, isLoading: examsLoading } = useExams();

  const units = mod ? (pathData?.modules.find((m) => m.id === mod)?.units ?? []) : [];

  const changeModule = (next: ModuleId) => {
    setMod(next);
    setAllUnits(true);
    setSelectedUnitIds([]);
    try {
      localStorage.setItem('lq.module', next);
    } catch {
      /* ignorieren */
    }
  };

  const toggleUnit = (id: string) => {
    if (allUnits) {
      setAllUnits(false);
      setSelectedUnitIds([id]);
      return;
    }
    setSelectedUnitIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (units.length > 0 && next.length === units.length) {
        setAllUnits(true);
        return [];
      }
      return next;
    });
  };

  const chooseCount = (n: ExamQuestionCount) => {
    setQuestions(n);
    setMinutes(defaultExamMinutes(n));
  };

  const adjustMinutes = (delta: number) => {
    setMinutes((m) => Math.max(5, Math.min(90, m + delta)));
  };

  const availableQuestions = useMemo(
    () => countAvailableExamQuestions(units, allUnits ? null : selectedUnitIds),
    [units, allUnits, selectedUnitIds],
  );
  const selectedLectureCount = allUnits ? units.length : selectedUnitIds.length;
  const stdMinutes = defaultExamMinutes(questions);
  const rewardStatus = examRewardStatus(questions, minutes);
  const enoughQuestions = availableQuestions >= 10 && selectedLectureCount > 0;
  const maxXp = questions * EXAM.xpPerCorrect + EXAM.passBonusXp;

  const startExam = () => {
    if (!enoughQuestions || !mod) return;
    navigate(
      buildExamHref({
        module: mod,
        unitIds: selectedUnitIds,
        allUnits,
        questions,
        minutes,
      }),
    );
  };

  const exams = examsData?.exams ?? [];

  if (me && modules.length === 0) {
    return (
      <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Klausur vorbereiten')}</h1>}>
        <ContentEmptyState
          icon={<Icon name="clock" size={22} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  if (pathError && !pathData) {
    return (
      <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Klausur vorbereiten')}</h1>}>
        <EmptyState icon={<Icon name="alert" size={22} />} title={t('Die Themen konnten nicht geladen werden.')} />
      </Page>
    );
  }

  if (me && mod && !pathLoading && pathData && units.length === 0) {
    return (
      <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Klausur vorbereiten')}</h1>}>
        <ModuleContentEmptyState
          modules={modules}
          selectedModule={mod}
          onSelectModule={changeModule}
          icon={<Icon name="clock" size={22} />}
          title={contentT('Noch keine Units in diesem Fach')}
          description={contentT('Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  return (
    <Page
      width="wide"
      title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Klausur vorbereiten')}</h1>}
    >
      <div className="w-full space-y-4 [[class~=max-w-xl]>&]:relative [[class~=max-w-xl]>&]:left-1/2 [[class~=max-w-xl]>&]:w-[min(calc(100vw-2.5rem),1080px)] [[class~=max-w-xl]>&]:-translate-x-1/2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/train"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted transition-colors hover:text-ink"
          >
            <Icon name="chevronLeft" size={16} />
            {t('Zurück zum Training')}
          </Link>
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Einrichtung */}
          <section className="space-y-5 rounded-[16px] border border-line bg-surface p-4 sm:p-5 lg:col-span-7">
            {/* Themenauswahl */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-ink">{t('Themenauswahl')}</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAllUnits(true);
                      setSelectedUnitIds([]);
                    }}
                    className={`rounded-[8px] border px-2.5 py-1 text-[13px] font-semibold transition-colors ${
                      allUnits
                        ? 'border-primary/40 bg-primary-soft text-primary-text'
                        : 'border-line bg-surface-2 text-muted hover:text-ink'
                    }`}
                  >
                    {t('Alle Kapitel')}
                  </button>
                  {!allUnits && selectedUnitIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedUnitIds([])}
                      className="rounded-[8px] border border-line bg-surface-2 px-2.5 py-1 text-[13px] font-medium text-muted hover:text-ink"
                    >
                      {t('Auswahl leeren')}
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                {t('{count} von {total} Kapiteln · {questions} Fragen verfügbar', {
                  count: selectedLectureCount,
                  total: units.length,
                  questions: availableQuestions,
                })}
              </p>

              {pathLoading ? (
                <Spinner size="sm" />
              ) : (
                <div className="mt-3 grid max-h-[168px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {units.map((u) => {
                    const active = allUnits || selectedUnitIds.includes(u.id);
                    const qCount = u.levels.filter((l) => l.kind !== 'bonus').reduce((acc, l) => acc + l.questionCount, 0);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleUnit(u.id)}
                        className={`flex items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-primary/40 bg-primary-soft/60 text-ink'
                            : 'border-line bg-surface-2/60 text-muted hover:text-ink'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-mono text-[12px] font-semibold text-muted">
                            {t('Kapitel {n}', { n: u.number })}
                          </span>
                          <p className="truncate text-[14px] font-semibold text-ink">
                            <MathText text={u.title} />
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[12px] text-muted">
                          {t('{count} Fragen', { count: qCount })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Umfang */}
            <div>
              <h2 className="font-display text-lg font-bold text-ink">{t('Umfang')}</h2>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {EXAM_QUESTION_COUNTS.map((n) => {
                  const active = questions === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseCount(n)}
                      className={`rounded-[12px] border p-3 text-left transition-colors ${
                        active
                          ? 'border-primary bg-primary-soft text-ink'
                          : 'border-line bg-surface-2/60 text-muted hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {n === 10 ? t('Kurztest') : t('Probeklausur')}
                      </span>
                      <span className="mt-0.5 block font-mono text-xl font-bold leading-tight text-ink">
                        {n}
                      </span>
                      <span className="block text-[13px] font-medium text-muted">
                        {t('Fragen', {})}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Zeitlimit */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-ink">{t('Zeitlimit')}</h2>
                <span className="text-[13px] text-muted">
                  {t('Standardzeit: {min} Min. (45 Sek./Frage)', { min: stdMinutes })}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center rounded-[12px] border border-line bg-surface-2 p-1">
                  <button
                    type="button"
                    aria-label={t('Zeit verkürzen')}
                    disabled={minutes <= 5}
                    onClick={() => adjustMinutes(-5)}
                    className="flex h-9 w-9 items-center justify-center rounded-[8px] text-ink transition-colors hover:bg-surface disabled:opacity-40"
                  >
                    <Icon name="minus" size={16} />
                  </button>
                  <span className="min-w-[84px] text-center font-mono text-base font-bold tabular-nums text-ink">
                    {t('{min} Min.', { min: minutes })}
                  </span>
                  <button
                    type="button"
                    aria-label={t('Zeit verlängern')}
                    disabled={minutes >= 90}
                    onClick={() => adjustMinutes(5)}
                    className="flex h-9 w-9 items-center justify-center rounded-[8px] text-ink transition-colors hover:bg-surface disabled:opacity-40"
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[stdMinutes, Math.min(90, stdMinutes + 10), Math.min(90, stdMinutes + 20)]
                    .filter((v, i, arr) => arr.indexOf(v) === i)
                    .map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={minutes === preset}
                        onClick={() => setMinutes(preset)}
                        className={`rounded-[8px] border px-2.5 py-1.5 font-mono text-[13px] font-semibold transition-colors ${
                          minutes === preset
                            ? 'border-primary/40 bg-primary-soft text-primary-text'
                            : 'border-line bg-surface-2 text-muted hover:text-ink'
                        }`}
                      >
                        {t('{min} Min.', { min: preset })}
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {/* Hinweis zur Wertung */}
            <div className="rounded-[12px] border border-line bg-surface-2/70 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Icon name="info" size={16} className="shrink-0 text-primary-text" />
                <span>{t('Hinweis zur Wertung')}</span>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                {t('Kein Feedback zwischendurch. Bestanden ab 50 % (Note 1,0–4,0). Alle Fehler landen automatisch in deiner Wiederholung.')}
              </p>
              <p
                className={`mt-1.5 text-[13px] font-semibold ${
                  rewardStatus === 'rewarded' ? 'text-success-text' : 'text-warning-text'
                }`}
              >
                {rewardStatus === 'rewarded'
                  ? t('Gewertete Klausur: bis zu +{xp} XP & +{coins} Coins (max. {limit}× pro Tag).', {
                      xp: maxXp,
                      coins: EXAM.passCoins,
                      limit: EXAM.rewardedPerDay,
                    })
                  : rewardStatus === 'too_short'
                    ? t('Kurztest (unter 20 Fragen): zählt für Statistik & Wiederholung, ohne XP und Coins.')
                    : t('Verlängerte Zeit: zählt für Statistik & Wiederholung, ohne XP und Coins.')}
              </p>
            </div>

            {!enoughQuestions && !pathLoading && (
              <p className="rounded-[10px] border border-error/30 bg-error-soft px-3 py-2 text-[13px] font-semibold text-error-text">
                {t('In den gewählten Kapiteln gibt es nur {count} Fragen — mindestens 10 nötig.', {
                  count: availableQuestions,
                })}
              </p>
            )}
            {enoughQuestions && availableQuestions < questions && (
              <p className="text-[13px] text-muted">
                {t('In dieser Auswahl sind {available} Fragen verfügbar (es werden {actual} gezogen).', {
                  available: availableQuestions,
                  actual: availableQuestions,
                })}
              </p>
            )}

            <Button full size="lg" variant="primary" disabled={!enoughQuestions} onClick={startExam}>
              <Icon name="play" size={18} />
              <span>{t('Klausur starten')}</span>
            </Button>
          </section>

          {/* Verlauf */}
          <section className="rounded-[16px] border border-line bg-surface p-4 sm:p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ink">{t('Bisherige Klausuren')}</h2>
              {exams.length > 0 && (
                <span className="font-mono text-[13px] text-muted">{exams.length}</span>
              )}
            </div>

            {examsLoading && <Spinner size="sm" />}

            {!examsLoading && exams.length === 0 && (
              <EmptyState
                className="mt-4"
                icon={<Icon name="clock" size={22} />}
                title={t('Noch keine Klausur abgeschlossen')}
                description={t('Nach deinem ersten Klausur-Check siehst du hier Note, Trefferquote und Dauer.')}
              />
            )}

            {!examsLoading && exams.length > 0 && (
              <ul className="mt-3 divide-y divide-line">
                {exams.map((ex) => {
                  const pct = ex.total ? Math.round((ex.correct / ex.total) * 100) : 0;
                  const formattedGrade = ex.grade.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  });
                  return (
                    <li key={ex.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Pill className="border border-line bg-surface-2 font-mono">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: moduleColor(ex.module) }}
                              aria-hidden
                            />
                            <span style={{ color: moduleTextColor(ex.module) }}>
                              {moduleInfo(ex.module).short}
                            </span>
                          </Pill>
                          <span className="font-mono text-[14px] font-semibold text-ink">
                            {t('{correct}/{total} ({pct} %)', {
                              correct: ex.correct,
                              total: ex.total,
                              pct,
                            })}
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-muted">
                          {formatDate(ex.completedAt, { dateStyle: 'medium', timeStyle: 'short' }, locale)} ·{' '}
                          <span className="font-mono">{fmtDuration(ex.durationSec)}</span>
                        </p>
                      </div>

                      <span className={`shrink-0 font-mono text-base font-bold tabular-nums ${gradeTone(ex.grade)}`}>
                        {t('Note {grade}', { grade: formattedGrade })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Page>
  );
}
