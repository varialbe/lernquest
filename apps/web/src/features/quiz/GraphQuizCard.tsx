import { useMemo } from 'react';
import { Link } from 'wouter';
import type { ClientQuestion } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { useQuizT } from '../../i18n/features/quiz.ts';
import { GraphPathTask } from '../graphlab/index.ts';
import { findOptionForDistance, graphPlaygroundHref, type GraphPathQuestionMatch } from './graphQuestion.ts';

function formatPath(nodes: readonly string[], directed: boolean): string {
  return nodes.join(directed ? ' → ' : ' – ');
}

export function GraphQuizCard({
  q,
  match,
  markedPath,
  selected,
  reveal,
  onPathChange,
  onSelectOption,
}: {
  q: ClientQuestion;
  match: GraphPathQuestionMatch;
  markedPath: string[];
  selected: string[];
  reveal: boolean;
  onPathChange: (path: string[]) => void;
  onSelectOption: (optionId: string | null) => void;
}) {
  const t = useQuizT();

  const pathCompleted = markedPath.length > 0 && markedPath[markedPath.length - 1] === match.targetId;
  const edgeCount = Math.max(0, markedPath.length - 1);
  const matchedOption = useMemo(
    () => (pathCompleted ? findOptionForDistance(q.options, edgeCount) : null),
    [pathCompleted, q.options, edgeCount],
  );
  const noMatchingOption = pathCompleted && !matchedOption;

  const selectedOption = q.options.find((o) => o.id === selected[0]) ?? null;
  const shortestPath = match.analysis.shortestPaths[0] ?? [];
  const shortestEdges = match.analysis.distance;
  const playgroundUrl = useMemo(() => graphPlaygroundHref(match), [match]);

  const handleAnswer = (nextPath: string[], len: number) => {
    onPathChange(nextPath);
    const done = nextPath.length > 0 && nextPath[nextPath.length - 1] === match.targetId;
    if (!done) {
      onSelectOption(null);
      return;
    }
    const opt = findOptionForDistance(q.options, len);
    onSelectOption(opt ? opt.id : null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary-text">
          <Icon name="graph" size={14} />
          {t('Weg im Graph markieren')}
        </span>
        <span className="font-mono text-xs text-muted">
          {match.startId} {match.graph.directed ? '→' : '–'} {match.targetId}
        </span>
      </div>

      <GraphPathTask
        mermaid={match.mermaid}
        start={match.startId}
        target={match.targetId}
        value={markedPath}
        onAnswer={handleAnswer}
        reveal={reveal && markedPath.length > 0}
        disabled={reveal}
      />

      {!reveal && noMatchingOption && (
        <p role="alert" className="mt-2.5 rounded-[10px] border border-warning/40 bg-warning-soft px-3 py-2 text-xs font-medium text-warning-text">
          {t('Keine Antwortoption passt zu {count} Kanten. Suche einen kürzeren Weg oder zeige die Antworten.', {
            count: edgeCount,
          })}
        </p>
      )}

      {reveal && (
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('Dein Weg')}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink">
                {markedPath.length > 0 ? (
                  <>
                    {formatPath(markedPath, match.graph.directed)}{' '}
                    <span className="text-muted">
                      ({edgeCount === 1 ? t('{count} Kante', { count: 1 }) : t('{count} Kanten', { count: edgeCount })})
                    </span>
                  </>
                ) : selectedOption ? (
                  <Markdown inline text={selectedOption.text} className="[&_p]:inline" />
                ) : (
                  '–'
                )}
              </p>
            </div>
            <div className="rounded-[10px] border border-success/30 bg-success-soft px-3 py-2 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-success-text">{t('Kürzester Weg:')}</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink">
                {formatPath(shortestPath, match.graph.directed)}{' '}
                <span className="text-success-text">
                  ({shortestEdges === 1 ? t('{count} Kante', { count: 1 }) : t('{count} Kanten', { count: shortestEdges })})
                </span>
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              href={playgroundUrl}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary-text"
            >
              <Icon name="flask" size={15} />
              {t('Im Playground öffnen')}
              <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
