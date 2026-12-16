import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { QuestionContext as QuestionContextType } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { useLiveT } from '../../i18n/features/live.ts';
import { GraphCanvas } from '../graphlab/GraphCanvas.tsx';
import { parseLiveGraphContext } from './live.ts';

const LazyMermaid = lazy(() => import('../../components/Mermaid.tsx'));

export function LiveDiagram({
  context,
  prompt,
  reveal = false,
  beamer = false,
  className = '',
}: {
  context: QuestionContextType;
  prompt: string;
  reveal?: boolean;
  beamer?: boolean;
  className?: string;
}) {
  const t = useLiveT();
  const parsed = useMemo(() => parseLiveGraphContext(context, prompt), [context, prompt]);
  const [pathIndex, setPathIndex] = useState(0);

  useEffect(() => {
    setPathIndex(0);
  }, [context.content, prompt]);

  if (parsed) {
    const shortestPaths = parsed.analysis.shortestPaths;
    const safeIdx = shortestPaths.length > 0 ? pathIndex % shortestPaths.length : 0;
    const activePath = reveal && parsed.hasShortestPath ? (shortestPaths[safeIdx] ?? []) : [];
    const labelMap = new Map(parsed.graph.nodes.map((n) => [n.id, n.label]));

    return (
      <figure className={`flex flex-col gap-2 ${className}`}>
        <GraphCanvas
          graph={parsed.graph}
          analysis={parsed.analysis}
          mode="task"
          userPath={[]}
          highlightedPath={activePath}
          ariaLabel={context.caption ?? t('Diagramm')}
          labels={{
            start: t('Start'),
            target: t('Ziel'),
            startTarget: `${t('Start')} / ${t('Ziel')}`,
            clickToRemoveEdge: '',
          }}
          className={`aspect-[720/440] w-full ${beamer ? 'max-h-[460px]' : 'max-h-[380px]'}`}
        />
        {reveal && parsed.hasShortestPath && activePath.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-success/30 bg-success-soft px-3 py-1.5 text-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-success-text">{t('Kürzester Weg')}:</span>
              <span className="font-mono text-sm font-semibold text-ink">
                {activePath.map((id) => labelMap.get(id) ?? id).join(parsed.graph.directed ? ' → ' : ' – ')}
              </span>
            </div>
            {shortestPaths.length > 1 && (
              <div className="flex items-center gap-1 text-xs text-ink">
                <span className="font-mono text-muted">
                  {t('Weg {index} von {total}', { index: safeIdx + 1, total: shortestPaths.length })}
                </span>
                <button
                  type="button"
                  aria-label={t('Vorheriger Weg')}
                  onClick={() => setPathIndex((i) => (i - 1 + shortestPaths.length) % shortestPaths.length)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-surface text-ink hover:border-line-strong"
                >
                  <Icon name="chevronLeft" size={14} />
                </button>
                <button
                  type="button"
                  aria-label={t('Nächster Weg')}
                  onClick={() => setPathIndex((i) => (i + 1) % shortestPaths.length)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-surface text-ink hover:border-line-strong"
                >
                  <Icon name="chevronRight" size={14} />
                </button>
              </div>
            )}
          </div>
        )}
        {context.caption && (
          <figcaption className="px-1 text-xs font-medium text-muted">{context.caption}</figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure className={`flex flex-col gap-1.5 ${className}`}>
      {context.type === 'mermaid' ? (
        <Suspense fallback={<div className="h-44 animate-pulse rounded-[14px] border border-line bg-surface-2 motion-reduce:animate-none" />}>
          <LazyMermaid
            code={context.content}
            caption={context.caption}
            frames={context.frames?.length ? [{ content: context.content, caption: context.caption ?? t('Start') }, ...context.frames] : undefined}
          />
        </Suspense>
      ) : context.type === 'code' ? (
        <Markdown text={`\`\`\`\`${context.language ?? ''}\n${context.content}\n\`\`\`\``} className={beamer ? '[&_pre]:text-base' : ''} />
      ) : (
        <div className="overflow-x-auto rounded-[14px] border border-line bg-surface p-2.5">
          <Markdown text={context.content} className="[&_table]:my-0 [&_table]:w-full" />
        </div>
      )}
      {context.caption && context.type !== 'mermaid' && (
        <figcaption className="px-1 text-xs font-medium text-muted">{context.caption}</figcaption>
      )}
    </figure>
  );
}
