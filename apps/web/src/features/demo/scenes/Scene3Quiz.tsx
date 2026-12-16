import { checkAnswer } from '@lernquest/shared';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../components/icons.tsx';
import { Markdown } from '../../../components/Markdown.tsx';
import { Button, Pill } from '../../../components/ui.tsx';
import { GraphQuizCard } from '../../../features/quiz/GraphQuizCard.tsx';
import { detectGraphPathQuestion, findOptionForDistance } from '../../../features/quiz/graphQuestion.ts';
import { OptionCard, type QuizPhase } from '../../../features/quiz/OptionList.tsx';
import { QuizFeedback } from '../../../features/quiz/QuizFeedback.tsx';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useQuizT } from '../../../i18n/features/quiz.ts';
import { useDemo } from '../DemoProvider.tsx';

export function Scene3Quiz() {
  const td = useDemoT();
  const tq = useQuizT();
  const { snapshot, resetVersion, openGraphForEntry, nextScene } = useDemo();
  const q = snapshot.quizQuestion;

  const graphMatch = useMemo(() => detectGraphPathQuestion(q), [q]);
  const [markedPath, setMarkedPath] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [phase, setPhase] = useState<QuizPhase>('answering');
  const [showClassicOptions, setShowClassicOptions] = useState(false);

  const resetQuestion = () => {
    setMarkedPath([]);
    setSelected([]);
    setPhase('answering');
    setShowClassicOptions(false);
  };

  useEffect(() => {
    resetQuestion();
  }, [resetVersion, q.id]);

  const pathCompleted = Boolean(
    graphMatch && markedPath.length > 0 && markedPath[markedPath.length - 1] === graphMatch.targetId,
  );
  const matchedPathOpt = useMemo(
    () => (pathCompleted ? findOptionForDistance(q.options, Math.max(0, markedPath.length - 1)) : null),
    [pathCompleted, q.options, markedPath.length],
  );

  const handleCheck = () => {
    if (!selected.length) return;
    setPhase(checkAnswer(q, selected) ? 'correct' : 'wrong');
  };

  const simulateWrongAttempt = () => {
    const wrongPath = ['s', 'a', 'b', 't'];
    const wrongOpt = findOptionForDistance(q.options, wrongPath.length - 1) ?? q.options.find((o) => !q.correct.includes(o.id));
    setMarkedPath(wrongPath);
    setSelected(wrongOpt ? [wrongOpt.id] : []);
    setPhase('wrong');
  };

  return (
    <div className="mx-auto w-full max-w-[1240px]" data-question-id={q.id}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-[1.45rem]">
            {td('Aktives Prüfen statt passivem Lesen')}
          </h1>
          {phase === 'answering' && (
            <p className="mt-0.5 text-sm text-muted">
              {td('Klicke im Graphen einen Weg von s nach t (oder wähle eine Option) und prüfe – eine falsche Antwort deckt die Wissenslücke direkt auf.')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {phase === 'answering' ? (
            <button
              type="button"
              onClick={simulateWrongAttempt}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-error/40 bg-error-soft px-3 text-xs font-semibold text-error-text transition-colors hover:brightness-105"
            >
              <Icon name="alert" size={14} />
              {td('Fehlversuch zeigen')}
            </button>
          ) : (
            <button
              type="button"
              onClick={resetQuestion}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-line bg-surface-2 px-3 text-xs font-medium text-ink hover:border-line-strong"
            >
              <Icon name="refresh" size={14} />
              {td('Frage neu starten')}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        {/* Linke Spalte: Interaktive GraphPathTask-Aufgabe */}
        <div className="min-w-0 rounded-[16px] border border-line bg-surface p-3">
          {graphMatch && (
            <GraphQuizCard
              q={q}
              match={graphMatch}
              markedPath={markedPath}
              selected={selected}
              reveal={phase !== 'answering'}
              onPathChange={setMarkedPath}
              onSelectOption={(optId) => setSelected(optId ? [optId] : [])}
            />
          )}
        </div>

        {/* Rechte Spalte: Fragestellung + Auswahl + Feedback mit Grundlagen-Hinweis */}
        <div className="min-w-0 space-y-2.5">
          <div className={`rounded-[16px] border border-line bg-surface ${phase === 'answering' ? 'p-4' : 'px-4 py-2.5'}`}>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <Pill tone="ds">DS · VO 15</Pill>
              <span className="font-mono text-xs text-muted">{q.id}</span>
            </div>

            <Markdown
              text={q.prompt}
              className={`${phase === 'answering' ? 'mb-3 text-xl' : 'mb-1 text-lg'} font-display font-semibold leading-snug text-ink`}
            />

            {graphMatch && phase === 'answering' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5">
                <div className="min-w-0 flex-1 text-sm">
                  {matchedPathOpt ? (
                    <p className="font-medium text-ink">
                      <span className="text-muted">{tq('Gewählter Weg:')} </span>
                      <span className="font-mono font-semibold text-primary-text">
                        {markedPath.join(' → ')}
                      </span>
                      <span className="text-muted"> · </span>
                      <Markdown inline text={matchedPathOpt.text} className="font-semibold [&_p]:inline" />
                    </p>
                  ) : (
                    <p className="text-muted">
                      {tq('Markiere zuerst einen Weg von {start} nach {target} im Graphen oder zeige die Antworten.', {
                        start: graphMatch.startId,
                        target: graphMatch.targetId,
                      })}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowClassicOptions((v) => !v)}
                  className="shrink-0 rounded-[8px] border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-line-strong"
                >
                  {showClassicOptions ? tq('Antworten ausblenden') : tq('Antworten anzeigen')}
                </button>
              </div>
            )}

            {(showClassicOptions || (phase !== 'answering' && !matchedPathOpt)) && (
              <div className="mt-3 space-y-2">
                {q.options.map((o, i) => (
                  <OptionCard
                    key={o.id}
                    q={q}
                    correctOptionIds={q.correct}
                    opt={o}
                    index={i}
                    selected={selected.includes(o.id)}
                    phase={phase}
                    onToggle={() => phase === 'answering' && setSelected([o.id])}
                  />
                ))}
              </div>
            )}

            {phase === 'answering' && (
              <div className="mt-4 flex justify-end">
                <Button variant="success" disabled={!selected.length} onClick={handleCheck} className="min-w-[160px]">
                  {tq('Prüfen')}
                </Button>
              </div>
            )}
          </div>

          {phase !== 'answering' && (
            <QuizFeedback
              q={q}
              answer={{
                correct: checkAnswer(q, selected),
                correctOptionIds: q.correct,
                explanation: q.explanation,
                ...(q.slider ? { sliderAnswer: q.slider.answer } : {}),
              }}
              phase={phase}
              praise={tq('Richtig!')}
              selected={selected}
              reported={false}
              returnTo="/demo?s=3"
              onReport={() => {}}
              onNext={nextScene}
              onOpenGraph={(_mod, entryId) => openGraphForEntry(entryId)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
