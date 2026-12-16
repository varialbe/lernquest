import confetti from 'canvas-confetti';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { EXAM, type ClientQuestion, type RunResult } from '@lernquest/shared';
import { useExamT } from '../i18n/features/exam.ts';
import { useLocale } from '../i18n/index.tsx';
import { fmtNum } from '../components/Estimate.tsx';
import { Icon } from '../components/icons.tsx';
import { Markdown } from '../components/Markdown.tsx';
import { MathText } from '../components/MathText.tsx';
import { Mascot } from '../components/Pet.tsx';
import { QuestionContext } from '../components/QuestionContext.tsx';
import { Button, Pill, ProgressBar, Stat } from '../components/ui.tsx';
import { inferExamModule, isWeakConcept, weakestExamTopic } from '../features/train/logic.ts';
import { assetUrl } from '../lib/api.ts';
import { knowledgeHref } from '../lib/knowledge.ts';
import { useMastery } from '../lib/queries.ts';
import { sfx } from '../lib/sound.ts';

const gradeClass = (g: number) =>
  g <= 1.7 ? 'text-success-text' : g <= 2.7 ? 'text-primary-text' : g <= 4.0 ? 'text-gold-dark' : 'text-error-text';

/** Antworttext einer Auswahl (Optionen bzw. Schätzwert) */
function answerText(q: ClientQuestion, ids: string[]) {
  if (q.type === 'estimate') return ids[0] !== undefined ? `${fmtNum(Number(ids[0]))} ${q.slider?.unit ?? ''}` : '–';
  const t = q.options.filter((o) => ids.includes(o.id)).map((o) => o.text);
  return t.length ? t.join(' · ') : '–';
}

function ReviewItem({
  q,
  selected,
  answer,
  mod,
  onNavigate,
}: {
  q: ClientQuestion;
  selected: string[];
  answer: RunResult['review'][number];
  mod: string | null;
  onNavigate: (to: string) => void;
}) {
  const t = useExamT();
  const [open, setOpen] = useState(false);
  const right = q.type === 'estimate' && q.slider ? [String(answer.sliderAnswer ?? 0)] : answer.correctOptionIds;
  const mainConcept = q.concepts[0];

  return (
    <li className="rounded-[14px] border border-line bg-surface p-3.5 text-left">
      <button
        type="button"
        className="flex w-full items-start gap-2.5 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-error text-on-error">
          <Icon name="x" size={14} weight={2.8} />
        </span>
        <Markdown text={q.prompt} className="min-w-0 flex-1 text-[15px] font-semibold text-ink" />
        <Icon
          name="chevronRight"
          size={18}
          className={`mt-0.5 shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>

      {open && (
        <div className="mt-3 space-y-2 border-t border-line pt-3 pl-8 text-[14px]">
          {q.context && <QuestionContext context={q.context} />}
          <div className="font-semibold text-error-text">
            {t('Deine Antwort:')}{' '}
            <Markdown
              text={selected.length ? answerText(q, selected) : t('keine (Zeit abgelaufen)')}
              className="inline [&_p]:inline"
            />
          </div>
          <div className="font-semibold text-success-text">
            {t('Richtig:')} <Markdown text={answerText(q, right)} className="inline [&_p]:inline" />
          </div>
          <Markdown text={answer.explanation} className="text-muted" />
          {mainConcept && mod && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onNavigate(knowledgeHref(mainConcept, mod))}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-line bg-surface-2 px-2.5 py-1 text-[13px] font-semibold text-primary-text transition-colors hover:border-primary/40"
              >
                <Icon name="book" size={14} />
                <span>{t('Im Wissen nachschlagen')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function ExamResult({
  result: r,
  questions,
  onDone,
}: {
  result: RunResult;
  questions: ClientQuestion[];
  onDone: (to?: string) => void;
}) {
  const t = useExamT();
  const { locale } = useLocale();
  const reduced = useReducedMotion();
  const { data: mastery } = useMastery();

  const passed = r.accuracy >= EXAM.passAt;
  const grade = r.grade ?? 5;
  const accuracyPct = Math.round(r.accuracy * 100);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const wrong = r.review.filter((x) => !x.correct);
  const mod = inferExamModule(r, questions);
  const weakestTopic = weakestExamTopic(r.topics);

  // Gezielte Aufgaben (/weak/:mod) nur anbieten, wenn Fehler vorliegen und ein unsicheres Konzept existiert
  const modConcepts = mod ? mastery?.modules.find((m) => m.id === mod)?.concepts ?? [] : [];
  const hasWeakConcepts = modConcepts.some(isWeakConcept);
  const canStartTargeted = wrong.length > 0 && Boolean(mod) && hasWeakConcepts;

  useEffect(() => {
    sfx.complete();
    if (grade <= 2 && !reduced) {
      void confetti({ particleCount: 70, spread: 75, origin: { y: 0.35 }, disableForReducedMotion: true });
    }
  }, [grade, reduced]);

  const formattedGrade = grade.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className="safe-top min-h-dvh bg-bg">
      <main className="mx-auto w-full max-w-3xl px-4 pb-36 pt-6 sm:px-6">
        {/* Kopf: Note, Punkte, Status */}
        <section className="rounded-[18px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <Mascot pose={passed ? 'cheer' : 'think'} size={84} className="shrink-0" />
              <div>
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {t('Klausur-Check')}
                  </span>
                  <Pill tone={passed ? 'success' : 'error'}>
                    {passed ? t('Bestanden') : t('Noch nicht bestanden')}
                  </Pill>
                </div>
                <div className="mt-1 flex items-baseline justify-center gap-3 sm:justify-start">
                  <motion.span
                    initial={reduced ? false : { scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: reduced ? 0 : 0.25 }}
                    className={`font-display text-5xl font-bold tabular-nums sm:text-6xl ${gradeClass(grade)}`}
                  >
                    {formattedGrade}
                  </motion.span>
                  <span className="text-base text-muted">
                    {t('{correct} von {total}', { correct: r.correctFirstTry, total: r.total })} ·{' '}
                    <span className="font-mono font-semibold text-ink">{accuracyPct} %</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2 sm:justify-end">
              <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 py-2 font-mono text-sm font-semibold text-primary-text">
                <img src={assetUrl('item-xp')} alt="" className="h-5 w-5" />
                +{r.xp} XP
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 py-2 font-mono text-sm font-semibold text-gold-dark">
                <img src={assetUrl('item-coin')} alt="" className="h-5 w-5" />
                +{r.coins} Coins
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Stat label={t('Note')} value={formattedGrade} accent={passed ? 'var(--c-success)' : 'var(--c-error)'} />
            <Stat
              label={t('Punkte')}
              value={t('{correct} von {total}', { correct: r.correctFirstTry, total: r.total })}
              hint={t('{accuracy} % Trefferquote', { accuracy: accuracyPct })}
            />
          </div>

          {!r.rewarded && (
            <p className="mt-3 text-[13px] font-medium text-muted">
              {t('Ohne XP/Coins (Tageslimit, Kurztest oder verlängerte Zeit).')}
            </p>
          )}
        </section>

        {/* Themenübersicht + Konkreter nächster Schritt */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {r.topics.length > 0 && (
            <section className="rounded-[16px] border border-line bg-surface p-4">
              <h2 className="font-display text-lg font-bold text-ink">{t('Themenübersicht')}</h2>
              <ul className="mt-3 space-y-3">
                {r.topics.map((topic) => {
                  const pct = topic.total ? Math.round((topic.correct / topic.total) * 100) : 0;
                  const barColor =
                    pct >= 85 ? 'var(--c-success)' : pct >= 50 ? 'var(--c-warning)' : 'var(--c-error)';
                  return (
                    <li key={topic.unitId}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-[14px] font-semibold text-ink">
                          <span className="font-mono text-[12px] text-muted">VO {topic.unitNumber}</span> ·{' '}
                          <MathText text={topic.unitTitle} />
                        </span>
                        <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-ink">
                          {topic.correct}/{topic.total} ({pct} %)
                        </span>
                      </div>
                      <ProgressBar value={pct / 100} height={6} color={barColor} className="mt-1.5" />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className={`rounded-[16px] border border-line bg-surface p-4 ${r.topics.length === 0 ? 'md:col-span-2' : ''}`}>
            <div className="flex items-center gap-2">
              <Icon name="target" size={18} className="text-primary-text" />
              <h2 className="font-display text-lg font-bold text-ink">{t('Nächster Schritt')}</h2>
            </div>
            {wrong.length === 0 ? (
              <p className="mt-2 text-base text-muted">
                {t('Alle Themen sitzen — starte eine größere Simulation oder wechsle ins nächste Modul.')}
              </p>
            ) : (
              <div className="mt-2 space-y-2 text-[14px] text-muted">
                {weakestTopic && (
                  <p className="text-base font-medium text-ink">
                    {t('Schwerpunkt: Vorlesung {n} ({title}) — {wrong} von {total} falsch.', {
                      n: weakestTopic.unitNumber,
                      title: weakestTopic.unitTitle,
                      wrong: weakestTopic.wrong,
                      total: weakestTopic.total,
                    })}
                  </p>
                )}
                <p>{t('Alle falschen Fragen sind jetzt in deiner Leitner-Wiederholung gespeichert.')}</p>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2">
              {canStartTargeted && mod && (
                <Button full variant="primary" onClick={() => onDone(`/weak/${mod}`)}>
                  <Icon name="target" size={17} />
                  <span>{t('Gezielte Aufgaben starten')}</span>
                </Button>
              )}
              {wrong.length > 0 && (
                <Button full variant={canStartTargeted ? 'secondary' : 'primary'} onClick={() => onDone('/practice')}>
                  <Icon name="refresh" size={17} />
                  <span>{t('Fehler jetzt wiederholen')}</span>
                </Button>
              )}
            </div>
          </section>
        </div>

        {/* Falsche Fragen mit Lösung */}
        <section className="mt-5">
          {wrong.length > 0 ? (
            <>
              <h2 className="font-display text-lg font-bold text-ink">
                {t('Falsche Fragen mit Lösung ({count})', { count: wrong.length })}
              </h2>
              <p className="mb-3 mt-0.5 text-[14px] text-muted">
                {t('Tippe eine Frage an für deine Antwort, die Lösung und Erklärung.')}
              </p>
              <ul className="space-y-2.5">
                {wrong.map((x) =>
                  byId.has(x.questionId) ? (
                    <ReviewItem
                      key={x.questionId}
                      q={byId.get(x.questionId)!}
                      selected={x.selected}
                      answer={x}
                      mod={mod}
                      onNavigate={(to) => onDone(to)}
                    />
                  ) : null,
                )}
              </ul>
            </>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-[14px] border border-success/30 bg-success-soft px-4 py-3.5 font-semibold text-success-text">
              <Icon name="check" size={18} />
              <span>{t('Alles richtig — starke Leistung!')}</span>
            </div>
          )}
        </section>
      </main>

      <div className="safe-bottom fixed inset-x-0 bottom-0 border-t border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-end gap-2 px-4 py-3 sm:px-6">
          {wrong.length > 0 && (
            <Button variant="secondary" onClick={() => onDone('/practice')}>
              {t('Fehler jetzt wiederholen')}
            </Button>
          )}
          <Button variant={wrong.length ? 'ghost' : 'primary'} onClick={() => onDone()}>
            {t('Fertig')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ExamResult;
