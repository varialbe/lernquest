import { type ClientQuestion, type KnowledgeEntryQuestionsResponse, type ModuleId, type QuestionCheckResponse } from '@lernquest/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { EstimateInput } from '../../components/Estimate.tsx';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { QuestionContext } from '../../components/QuestionContext.tsx';
import { Button, Pill, Spinner } from '../../components/ui.tsx';
import { useKnowledgeT } from '../../i18n/features/knowledge.ts';
import { api } from '../../lib/api.ts';

function SinglePracticeQuestion({
  q,
  index,
  total,
  onNext,
}: {
  q: ClientQuestion;
  index: number;
  total: number;
  onNext?: () => void;
}) {
  const t = useKnowledgeT();
  const [selected, setSelected] = useState<string[]>([]);
  const [sliderVal, setSliderVal] = useState<number>(() =>
    q.slider ? (q.slider.min + q.slider.max) / 2 : 0,
  );
  const [checked, setChecked] = useState(false);
  const [answer, setAnswer] = useState<QuestionCheckResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  useEffect(() => {
    setSelected([]);
    setChecked(false);
    setAnswer(null);
    setCheckError(null);
    setSliderVal(q.slider ? (q.slider.min + q.slider.max) / 2 : 0);
  }, [q.id, q.slider]);

  const currentSelection = q.type === 'estimate' ? [String(sliderVal)] : selected;
  const isOk = answer?.correct ?? false;
  const canCheck = q.type === 'estimate' || selected.length > 0;

  const toggleOption = (optId: string) => {
    if (checked) return;
    if (q.type === 'multi') {
      setSelected((prev) =>
        prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId],
      );
    } else {
      setSelected([optId]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Pill tone="neutral">{t('Übungsfrage ohne Wertung')}</Pill>
        {total > 1 && (
          <span className="font-mono text-xs text-muted">
            {t('Frage {current} von {total}', { current: index + 1, total })}
          </span>
        )}
      </div>

      {q.context && <QuestionContext context={q.context} />}

      <div className="text-[15px] leading-relaxed text-ink">
        <Markdown text={q.prompt} />
      </div>

      {q.type === 'estimate' && q.slider ? (
        <EstimateInput
          slider={q.slider}
          value={sliderVal}
          onChange={setSliderVal}
          reveal={checked || checking}
          correct={isOk}
          answer={answer?.sliderAnswer}
        />
      ) : (
        <div className="space-y-2">
          {q.options.map((opt) => {
            const isSelected = selected.includes(opt.id);
            const isRight = answer?.correctOptionIds.includes(opt.id) ?? false;
            const cls = !checked
              ? isSelected
                ? 'border-primary bg-primary-soft'
                : 'border-line bg-surface hover:border-line-strong'
              : isRight
                ? 'border-success bg-success-soft'
                : isSelected
                  ? 'border-error bg-error-soft'
                  : 'border-line bg-surface opacity-60';
            return (
              <button
                key={opt.id}
                type="button"
                disabled={checked || checking}
                aria-pressed={isSelected}
                onClick={() => toggleOption(opt.id)}
                className={`flex w-full items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left text-sm transition-colors ${cls}`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                    isSelected ? 'border-primary bg-primary text-on-primary' : 'border-line-strong text-muted'
                  }`}
                  aria-hidden
                >
                  {checked && isRight ? (
                    <Icon name="check" size={12} weight={2.5} />
                  ) : checked && isSelected && !isRight ? (
                    <Icon name="x" size={12} weight={2.5} />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <Markdown inline text={opt.text} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {checked && (
        <div
          className={`rounded-[12px] border p-3 text-sm ${
            isOk
              ? 'border-success/35 bg-success-soft text-ink'
              : 'border-error/35 bg-error-soft text-ink'
          }`}
        >
          <p className={`font-semibold ${isOk ? 'text-success-text' : 'text-error-text'}`}>
            {isOk ? t('Richtig!') : t('Noch nicht ganz.')}
          </p>
          <div className="mt-1 text-ink">
            <Markdown text={answer?.explanation ?? ''} />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!checked ? (
          <Button
            size="sm"
            disabled={!canCheck || checking}
            onClick={async () => {
              setChecking(true);
              setCheckError(null);
              try {
                const result = await api<QuestionCheckResponse>(`/api/v2/questions/${encodeURIComponent(q.id)}/check`, {
                  method: 'POST',
                  body: { selected: currentSelection },
                });
                setAnswer(result);
                setChecked(true);
              } catch (e) {
                setCheckError((e as Error).message);
              } finally {
                setChecking(false);
              }
            }}
          >
            {t('Prüfen')}
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSelected([]);
                setChecked(false);
                setAnswer(null);
              }}
            >
              {t('Nochmal')}
            </Button>
            {onNext && (
              <Button size="sm" variant="primary" onClick={onNext}>
                {t('Nächste Frage')}
              </Button>
            )}
          </>
        )}
      </div>
      {checkError && <p role="alert" className="text-sm font-medium text-error-text">{checkError}</p>}
    </div>
  );
}

/** Eingebettete Übungsfrage(n) für einen Wissenseintrag über GET /api/knowledge/:module/entry/:id/questions. */
export function EntryPracticePanel({
  module,
  entryId,
  onClose,
}: {
  module: ModuleId;
  entryId: string;
  onClose?: () => void;
}) {
  const t = useKnowledgeT();
  const [idx, setIdx] = useState(0);
  const { data, isLoading, error } = useQuery({
    queryKey: ['knowledge-entry-questions', module, entryId],
    queryFn: () =>
      api<KnowledgeEntryQuestionsResponse>(
        `/api/knowledge/${module}/entry/${encodeURIComponent(entryId)}/questions?limit=3`,
      ),
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    setIdx(0);
  }, [entryId, module]);

  const questions = data?.questions ?? [];
  const current = questions[idx % Math.max(1, questions.length)];

  return (
    <div className="rounded-[14px] border border-line bg-surface-2 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t('Grundlagen üben')}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-muted hover:text-ink"
          >
            {t('Ausblenden')}
          </button>
        )}
      </div>

      {isLoading && (
        <div className="py-2">
          <Spinner size="sm" label={t('Frage wird geladen …')} />
        </div>
      )}

      {error && !data && (
        <p className="text-sm text-error-text">{t('Die Übungsfrage konnte nicht geladen werden.')}</p>
      )}

      {data && questions.length === 0 && (
        <div className="space-y-1.5">
          <Pill tone="neutral">{t('Übungsfrage ohne Wertung')}</Pill>
          <p className="text-sm text-muted">
            {t('Für diesen Begriff ist aktuell noch keine passende Übungsfrage hinterlegt.')}
          </p>
        </div>
      )}

      {current && (
        <SinglePracticeQuestion
          key={current.id}
          q={current}
          index={idx % questions.length}
          total={questions.length}
          onNext={
            questions.length > 1
              ? () => setIdx((prev) => (prev + 1) % questions.length)
              : undefined
          }
        />
      )}
    </div>
  );
}
