import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { useLabGraphT } from '../../i18n/features/labGraph.ts';
import { GraphCanvas } from './GraphCanvas.tsx';
import {
  analyzeGraph,
  cloneGraph,
  evaluateUserPath,
  parseMermaidGraph,
  stepUserPath,
  type GraphData,
} from './graph.ts';
import { LECTURE_GRAPH } from './presets.ts';

export interface GraphPathTaskProps {
  /** Mermaid flowchart source (e.g. `flowchart LR\n  s --> a\n ...`). */
  mermaid?: string;
  /** Pre-built GraphData (used if `mermaid` is omitted). */
  graph?: GraphData;
  /** Start node ID (defaults to parsed startId or `'s'`). */
  start?: string;
  /** Target node ID (defaults to parsed targetId or `'t'`). */
  target?: string;
  /** Called whenever the selected path changes: `(selectedPath, edgeLength)`. */
  onAnswer?: (selectedPath: string[], length: number) => void;
  /** When true, locks editing, shows evaluation, and highlights optimal shortest path(s). */
  reveal?: boolean;
  /** Disables node interaction independently of `reveal`. */
  disabled?: boolean;
  /** Optional controlled path value. */
  value?: string[];
  /** Optional extra classes on the root container. */
  className?: string;
}

/**
 * Compact shortest-path interaction widget designed for embedding inside Quiz questions.
 */
export function GraphPathTask({
  mermaid,
  graph,
  start,
  target,
  onAnswer,
  reveal = false,
  disabled = false,
  value,
  className = '',
}: GraphPathTaskProps) {
  const t = useLabGraphT();

  const resolvedGraph = useMemo<GraphData>(() => {
    if (mermaid) {
      return parseMermaidGraph(mermaid, {
        startId: start,
        targetId: target,
      });
    }
    const base = graph ? cloneGraph(graph) : cloneGraph(LECTURE_GRAPH);
    if (start !== undefined) base.startId = start;
    if (target !== undefined) base.targetId = target;
    return base;
  }, [mermaid, graph, start, target]);

  const analysis = useMemo(() => analyzeGraph(resolvedGraph), [resolvedGraph]);
  const [internalPath, setInternalPath] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [optimalIndex, setOptimalIndex] = useState(0);

  // Reset internal path when underlying question graph changes
  useEffect(() => {
    setInternalPath([]);
    setErrorMsg(null);
    setOptimalIndex(0);
  }, [resolvedGraph]);

  const path = value ?? internalPath;
  const locked = reveal || disabled;

  const nodeLabel = (id: string | null) => {
    if (!id) return '?';
    return resolvedGraph.nodes.find((n) => n.id === id)?.label ?? id;
  };

  const updatePath = (next: string[]) => {
    if (value === undefined) setInternalPath(next);
    onAnswer?.(next, Math.max(0, next.length - 1));
  };

  const handleNodeClick = (nodeId: string) => {
    if (locked) return;
    const step = stepUserPath(resolvedGraph, path, nodeId);
    if (step.ok) {
      setErrorMsg(null);
      updatePath(step.path);
    } else {
      const fromLbl = nodeLabel(step.fromId);
      const toLbl = nodeLabel(step.toId);
      if (step.reason === 'invalid-start') {
        setErrorMsg(t('Beginne beim Startknoten {start}.', { start: nodeLabel(resolvedGraph.startId) }));
      } else if (step.reason === 'reverse-edge-only') {
        setErrorMsg(t('Keine Kante von {from} nach {to} (nur in Gegenrichtung {to} → {from}).', { from: fromLbl, to: toLbl }));
      } else if (step.reason === 'already-at-target') {
        setErrorMsg(
          t('Ziel {target} ist bereits erreicht. Prüfe deinen Weg oder klicke einen früheren Knoten zum Zurückspringen.', {
            target: nodeLabel(resolvedGraph.targetId),
          }),
        );
      } else {
        setErrorMsg(t('Keine Kante von {from} nach {to}.', { from: fromLbl, to: toLbl }));
      }
    }
  };

  const evaluation = useMemo(
    () => (reveal ? evaluateUserPath(resolvedGraph, path) : null),
    [reveal, resolvedGraph, path],
  );

  const safeOptIdx =
    evaluation && evaluation.shortestPaths.length > 0 ? optimalIndex % evaluation.shortestPaths.length : 0;
  const highlightedPath = evaluation ? evaluation.shortestPaths[safeOptIdx] ?? [] : [];
  const edgeCount = Math.max(0, path.length - 1);
  const startLbl = nodeLabel(resolvedGraph.startId);
  const targetLbl = nodeLabel(resolvedGraph.targetId);

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <GraphCanvas
        graph={resolvedGraph}
        analysis={analysis}
        mode="task"
        userPath={path}
        highlightedPath={highlightedPath}
        ariaLabel={t('Kürzester Weg')}
        labels={{
          start: t('Start'),
          target: t('Ziel'),
          startTarget: `${t('Start')} / ${t('Ziel')}`,
          clickToRemoveEdge: '',
        }}
        onNodeClick={handleNodeClick}
        className="aspect-[720/550] w-full max-h-[360px] sm:aspect-[720/440]"
      />

      {/* Compact status + controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3 py-2 text-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {path.length === 0 ? (
            <span className="text-muted">
              {t('Finde einen kürzesten Weg von {start} nach {target}. Klicke die Knoten der Reihe nach an.', {
                start: startLbl,
                target: targetLbl,
              })}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1 font-mono text-sm font-bold text-ink">
              {path.map((id, idx) => (
                <span key={`${id}-${idx}`} className="inline-flex items-center gap-1">
                  {idx > 0 && <span className="text-muted">{resolvedGraph.directed ? '→' : '–'}</span>}
                  <span className="rounded-[6px] bg-primary-soft px-1.5 py-0.5 text-primary-text">
                    {nodeLabel(id)}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="rounded-[8px] border border-line bg-surface-2 px-2 py-0.5 font-mono text-xs font-bold text-ink">
            {edgeCount === 1 ? t('1 Kante') : t('{count} Kanten', { count: edgeCount })}
          </span>
          {!locked && path.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  updatePath(path.slice(0, -1));
                }}
                className="rounded-[8px] border border-line bg-surface-2 px-2 py-1 text-xs font-medium text-ink hover:border-line-strong"
              >
                {t('Schritt zurück')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  updatePath([]);
                }}
                className="rounded-[8px] border border-line bg-surface-2 px-2 py-1 text-xs font-medium text-ink hover:border-line-strong"
              >
                {t('Zurücksetzen')}
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && !reveal && (
        <div role="alert" className="rounded-[10px] border border-error/40 bg-error-soft px-3 py-1.5 text-xs font-medium text-error">
          {errorMsg}
        </div>
      )}

      {evaluation && (
        <div
          aria-live="polite"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-3 py-2 text-sm ${
            evaluation.status === 'optimal'
              ? 'border-success/40 bg-success-soft text-success'
              : evaluation.status === 'valid-suboptimal'
                ? 'border-primary/40 bg-primary-soft text-ink'
                : 'border-error/40 bg-error-soft text-error'
          }`}
        >
          <span className="font-semibold">
            {evaluation.status === 'optimal'
              ? evaluation.edgeCount === 0
                ? t('Optimal! Start und Ziel sind gleich (0 Kanten).')
                : evaluation.edgeCount === 1
                  ? t('Optimal! Kürzester Weg mit 1 Kante.')
                  : t('Optimal! Kürzester Weg mit {count} Kanten.', { count: evaluation.edgeCount })
              : evaluation.status === 'valid-suboptimal'
                ? t('Dein Weg ist gültig. Es gibt aber einen kürzeren.')
                : evaluation.status === 'unreachable'
                  ? t('Von {start} nach {target} gibt es keinen Weg.', { start: startLbl, target: targetLbl })
                  : evaluation.reason === 'empty' || evaluation.reason === 'wrong-start'
                    ? t('Bitte wähle zuerst den Startknoten {start}.', { start: startLbl })
                    : t('Der Weg endet noch nicht bei {target}.', { target: targetLbl })}
          </span>

          {evaluation.shortestPaths.length > 1 && (
            <div className="flex items-center gap-1 text-xs text-ink">
              <span>
                {t('Weg {index} von {total}', {
                  index: safeOptIdx + 1,
                  total: evaluation.shortestPaths.length,
                })}
              </span>
              <button
                type="button"
                aria-label={t('Vorheriger Weg')}
                onClick={() =>
                  setOptimalIndex((i) => (i - 1 + evaluation.shortestPaths.length) % evaluation.shortestPaths.length)
                }
                className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-surface"
              >
                <Icon name="chevronLeft" size={14} />
              </button>
              <button
                type="button"
                aria-label={t('Nächster Weg')}
                onClick={() => setOptimalIndex((i) => (i + 1) % evaluation.shortestPaths.length)}
                className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-surface"
              >
                <Icon name="chevronRight" size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
