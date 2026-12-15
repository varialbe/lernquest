import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { useLabGraphT } from '../../i18n/features/labGraph.ts';
import { sfx } from '../../lib/sound.ts';
import { moduleColor } from '../../lib/theme.ts';
import { AdjacencyMatrix } from './AdjacencyMatrix.tsx';
import { GraphCanvas, type ExploreTool } from './GraphCanvas.tsx';
import {
  addEdge,
  addNode,
  analyzeGraph,
  cloneGraph,
  evaluateUserPath,
  hasEdge,
  removeEdge,
  removeNode,
  setDirected,
  setStartNode,
  setTargetNode,
  stepUserPath,
  type GraphData,
  type PathEvaluation,
} from './graph.ts';
import { GRAPH_PRESETS, LECTURE_GRAPH, getPreset, type PresetId } from './presets.ts';

export interface GraphPlaygroundProps {
  /** Initial graph data or built-in preset ID (defaults to `'lecture'`). */
  initial?: GraphData | PresetId;
  /** Initial mode: `'explore'` (free editing & analysis) or `'task'` (shortest-path challenge). */
  mode?: 'explore' | 'task';
  /** Called in task mode when the user submits an optimal shortest path. */
  onSolved?: (result: { path: string[]; length: number }) => void;
}

interface HistoryState {
  past: GraphData[];
  present: GraphData;
  future: GraphData[];
}

function resolveInitial(initial?: GraphData | PresetId): { presetId: PresetId | null; graph: GraphData } {
  if (!initial) return { presetId: 'lecture', graph: cloneGraph(LECTURE_GRAPH) };
  if (typeof initial === 'string') {
    return { presetId: initial, graph: cloneGraph(getPreset(initial).graph) };
  }
  return { presetId: null, graph: cloneGraph(initial) };
}

/** Small 18px outline icons for graph editing tools (24px grid, matches components/icons.tsx). */
function ToolGlyph({ kind }: { kind: 'cursor' | 'edge' | 'plus' | 'undo' | 'redo' | 'trash' | 'flag' | 'target' }) {
  const paths: Record<typeof kind, string> = {
    cursor: 'M5 4l6.5 16 2.3-5.8L19.5 12z',
    edge: 'M6 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm12-12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 14l8-6',
    plus: 'M12 5v14M5 12h14',
    undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19l1-12M9 7V4.5h6V7',
    flag: 'M5 20V4m0 0h11l-2 4 2 4H5',
    target: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0',
  };
  return (
    <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={paths[kind]} />
    </svg>
  );
}

/**
 * Interactive DS Graph Playground supporting Explore (live editing, BFS,
 * shortest paths, synchronized adjacency matrix) and Task (guided shortest-path check).
 */
export function GraphPlayground({ initial, mode: initialMode = 'explore', onSolved }: GraphPlaygroundProps) {
  const t = useLabGraphT();
  const resolved = useMemo(() => resolveInitial(initial), [initial]);

  const [mode, setMode] = useState<'explore' | 'task'>(initialMode);
  const [activePreset, setActivePreset] = useState<PresetId | null>(resolved.presetId);
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: resolved.graph,
    future: [],
  });
  const [tool, setTool] = useState<ExploreTool>('select');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [pendingEdgeFrom, setPendingEdgeFrom] = useState<string | null>(null);
  const [pathIndex, setPathIndex] = useState(0);
  const [bfsStep, setBfsStep] = useState<number | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredPair, setHoveredPair] = useState<{ from: string; to: string } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Task mode state
  const taskGraph = useMemo(
    () => (initial && typeof initial !== 'string' ? resolved.graph : LECTURE_GRAPH),
    [initial, resolved.graph],
  );
  const [userPath, setUserPath] = useState<string[]>([]);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<PathEvaluation | null>(null);
  const [taskPathIndex, setTaskPathIndex] = useState(0);

  const activeGraph = mode === 'explore' ? history.present : taskGraph;
  const analysis = useMemo(() => analyzeGraph(activeGraph), [activeGraph]);

  // Keep selected shortest-path index in bounds
  const safePathIndex = analysis.shortestPaths.length > 0 ? pathIndex % analysis.shortestPaths.length : 0;
  const safeTaskPathIndex =
    evaluation && evaluation.shortestPaths.length > 0 ? taskPathIndex % evaluation.shortestPaths.length : 0;

  const commitGraph = useCallback((next: GraphData, prevOverride?: GraphData) => {
    setHistory((h) => ({
      past: [...h.past.slice(-39), cloneGraph(prevOverride ?? h.present)],
      present: next,
      future: [],
    }));
  }, []);

  const updateLiveGraph = useCallback((updater: (g: GraphData) => GraphData) => {
    setHistory((h) => ({ ...h, present: updater(h.present) }));
  }, []);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1]!;
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future],
      };
    });
    setPendingEdgeFrom(null);
    setSelectedNodeId(null);
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0]!;
      return {
        past: [...h.past, h.present],
        present: next,
        future: h.future.slice(1),
      };
    });
    setPendingEdgeFrom(null);
    setSelectedNodeId(null);
  }, []);

  const resetExplore = useCallback(() => {
    const base = activePreset ? cloneGraph(getPreset(activePreset).graph) : cloneGraph(resolved.graph);
    commitGraph(base);
    setPendingEdgeFrom(null);
    setSelectedNodeId(null);
    setBfsStep(null);
    setPathIndex(0);
    setStatusMessage(null);
  }, [activePreset, resolved.graph, commitGraph]);

  const applyPreset = (id: PresetId) => {
    setActivePreset(id);
    commitGraph(cloneGraph(getPreset(id).graph));
    setPendingEdgeFrom(null);
    setSelectedNodeId(null);
    setBfsStep(null);
    setPathIndex(0);
    setStatusMessage(null);
  };

  // Keyboard shortcuts in explore mode (Delete selected node, Cmd/Ctrl+Z undo)
  useEffect(() => {
    if (mode !== 'explore') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeId) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (history.present.nodes.length <= 1) {
          setStatusMessage(t('Mindestens ein Knoten muss bleiben.'));
          return;
        }
        const lbl = history.present.nodes.find((n) => n.id === selectedNodeId)?.label ?? selectedNodeId;
        commitGraph(removeNode(history.present, selectedNodeId));
        setSelectedNodeId(null);
        setStatusMessage(t('Knoten {label} entfernt.', { label: lbl }));
      } else if (e.key === 'Escape') {
        setPendingEdgeFrom(null);
        setSelectedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, selectedNodeId, history.present, commitGraph, undo, redo, t]);

  const nodeLabel = useCallback(
    (id: string | null) => {
      if (!id) return '?';
      return activeGraph.nodes.find((n) => n.id === id)?.label ?? id;
    },
    [activeGraph.nodes],
  );

  // Explore node/edge handlers
  const createEdgeBetween = useCallback(
    (fromId: string, toId: string) => {
      const fromLbl = nodeLabel(fromId);
      const toLbl = nodeLabel(toId);
      if (hasEdge(history.present, fromId, toId)) {
        setStatusMessage(
          history.present.directed
            ? t('Kante {from} → {to} existiert bereits.', { from: fromLbl, to: toLbl })
            : t('Kante {from} – {to} existiert bereits.', { from: fromLbl, to: toLbl }),
        );
        return;
      }
      commitGraph(addEdge(history.present, fromId, toId));
      setPathIndex(0);
      setStatusMessage(
        history.present.directed
          ? t('Kante {from} → {to} erstellt.', { from: fromLbl, to: toLbl })
          : t('Kante {from} – {to} erstellt.', { from: fromLbl, to: toLbl }),
      );
    },
    [history.present, commitGraph, nodeLabel, t],
  );

  const handleExploreEdgeClick = useCallback(
    (edgeId: string) => {
      const edge = history.present.edges.find((e) => e.id === edgeId);
      if (!edge) return;
      commitGraph(removeEdge(history.present, edgeId));
      setHoveredEdgeId(null);
      setHoveredPair(null);
      setPathIndex(0);
      const fromLbl = nodeLabel(edge.from);
      const toLbl = nodeLabel(edge.to);
      setStatusMessage(
        history.present.directed
          ? t('Kante {from} → {to} entfernt.', { from: fromLbl, to: toLbl })
          : t('Kante {from} – {to} entfernt.', { from: fromLbl, to: toLbl }),
      );
    },
    [history.present, commitGraph, nodeLabel, t],
  );

  const handleExploreNodeClick = useCallback(
    (nodeId: string) => {
      if (tool === 'edge') {
        if (!pendingEdgeFrom) {
          setPendingEdgeFrom(nodeId);
          setStatusMessage(t('Quelle gewählt: {label}. Klicke jetzt auf das Ziel.', { label: nodeLabel(nodeId) }));
        } else {
          createEdgeBetween(pendingEdgeFrom, nodeId);
          setPendingEdgeFrom(null);
        }
        return;
      }
      if (tool === 'start') {
        commitGraph(setStartNode(history.present, nodeId));
        setBfsStep(null);
        setPathIndex(0);
        setTool('select');
        return;
      }
      if (tool === 'target') {
        commitGraph(setTargetNode(history.present, nodeId));
        setPathIndex(0);
        setTool('select');
        return;
      }
      if (tool === 'delete') {
        if (history.present.nodes.length <= 1) {
          setStatusMessage(t('Mindestens ein Knoten muss bleiben.'));
          return;
        }
        const lbl = nodeLabel(nodeId);
        commitGraph(removeNode(history.present, nodeId));
        setSelectedNodeId(null);
        setPathIndex(0);
        setStatusMessage(t('Knoten {label} entfernt.', { label: lbl }));
      }
    },
    [tool, pendingEdgeFrom, history.present, commitGraph, createEdgeBetween, nodeLabel, t],
  );

  const handleToggleMatrixCell = useCallback(
    (from: string, to: string) => {
      const existing = history.present.edges.find((e) =>
        history.present.directed
          ? e.from === from && e.to === to
          : (e.from === from && e.to === to) || (e.from === to && e.to === from),
      );
      if (existing) {
        handleExploreEdgeClick(existing.id);
      } else {
        createEdgeBetween(from, to);
      }
    },
    [history.present, handleExploreEdgeClick, createEdgeBetween],
  );

  // Task mode handlers
  const handleTaskNodeClick = useCallback(
    (nodeId: string) => {
      if (evaluation) {
        // Clicking while evaluated starts a fresh attempt from s if clicking s, or clears evaluation
        setEvaluation(null);
        setTaskPathIndex(0);
      }
      const res = stepUserPath(taskGraph, userPath, nodeId);
      if (res.ok) {
        setUserPath(res.path);
        setTaskError(null);
      } else {
        const fromLbl = nodeLabel(res.fromId);
        const toLbl = nodeLabel(res.toId);
        if (res.reason === 'invalid-start') {
          setTaskError(t('Beginne beim Startknoten {start}.', { start: nodeLabel(taskGraph.startId) }));
        } else if (res.reason === 'reverse-edge-only') {
          setTaskError(t('Keine Kante von {from} nach {to} (nur in Gegenrichtung {to} → {from}).', { from: fromLbl, to: toLbl }));
        } else if (res.reason === 'already-at-target') {
          setTaskError(
            t('Ziel {target} ist bereits erreicht. Prüfe deinen Weg oder klicke einen früheren Knoten zum Zurückspringen.', {
              target: nodeLabel(taskGraph.targetId),
            }),
          );
        } else {
          setTaskError(t('Keine Kante von {from} nach {to}.', { from: fromLbl, to: toLbl }));
        }
      }
    },
    [evaluation, taskGraph, userPath, nodeLabel, t],
  );

  const handleTaskCheck = () => {
    const res = evaluateUserPath(taskGraph, userPath);
    setEvaluation(res);
    setTaskError(null);
    setTaskPathIndex(0);
    if (res.status === 'optimal') {
      sfx.correct(0);
      onSolved?.({ path: userPath, length: res.edgeCount });
    }
  };

  const resetTask = () => {
    setUserPath([]);
    setTaskError(null);
    setEvaluation(null);
    setTaskPathIndex(0);
  };

  // Highlighted shortest path
  const exploreHighlightedPath = useMemo(() => {
    if (bfsStep !== null) {
      // Only show shortest path once BFS reaches target level
      if (!analysis.isReachable || bfsStep < analysis.distance) return [];
    }
    return analysis.shortestPaths[safePathIndex] ?? [];
  }, [analysis, safePathIndex, bfsStep]);

  const taskHighlightedPath = useMemo(() => {
    if (!evaluation || evaluation.shortestPaths.length === 0) return [];
    return evaluation.shortestPaths[safeTaskPathIndex] ?? [];
  }, [evaluation, safeTaskPathIndex]);

  const activeHighlightedPath = mode === 'explore' ? exploreHighlightedPath : taskHighlightedPath;

  const maxBfsLevel = analysis.levels.length > 0 ? analysis.levels[analysis.levels.length - 1]!.level : 0;

  const toolHint =
    tool === 'edge'
      ? pendingEdgeFrom
        ? t('Quelle gewählt: {label}. Klicke jetzt auf das Ziel.', { label: nodeLabel(pendingEdgeFrom) })
        : t('Klicke zwei Knoten an oder ziehe von Knoten zu Knoten.')
      : tool === 'start'
        ? t('Klicke auf einen Knoten, um ihn als Start festzulegen.')
        : tool === 'target'
          ? t('Klicke auf einen Knoten, um ihn als Ziel festzulegen.')
          : tool === 'delete'
            ? t('Klicke auf einen Knoten oder eine Kante zum Entfernen.')
            : t('Knoten ziehen, Kante anklicken zum Entfernen.');

  const taskEdgeCount = Math.max(0, userPath.length - 1);
  const startLbl = nodeLabel(activeGraph.startId);
  const targetLbl = nodeLabel(activeGraph.targetId);
  const dsAccent = moduleColor('DS');

  return (
    <div className="flex flex-col gap-2.5">
      {/* Top control bar: Mode switch + Presets (in Explore) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-[10px] border border-line bg-surface p-0.5"
          role="tablist"
          aria-label={t('Graph-Labor')}
        >
          {(['explore', 'task'] as const).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(m);
                  setPendingEdgeFrom(null);
                  setSelectedNodeId(null);
                  setHoveredEdgeId(null);
                  setHoveredPair(null);
                }}
                className={`rounded-[8px] px-3 py-1 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active ? 'text-on-primary' : 'text-muted hover:text-ink'
                }`}
                style={active ? { backgroundColor: dsAccent } : undefined}
              >
                {m === 'explore' ? t('Erkunden') : t('Aufgabe')}
              </button>
            );
          })}
        </div>

        {mode === 'explore' && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label={t('Vorlagen')}>
            {GRAPH_PRESETS.map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  title={t(p.subtitleKey)}
                  className={`rounded-[9px] border px-2.5 py-1 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    active
                      ? 'border-primary bg-primary-soft font-semibold text-primary-text'
                      : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {t(p.titleKey)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main responsive Beamer / Mobile grid: Left >= 60% Graph, Right <= 40% Distance + Tools + Matrix */}
      <div className="grid grid-cols-1 items-start gap-2.5 lg:grid-cols-[minmax(0,1.62fr)_minmax(340px,1fr)]">
        {/* Left column: Graph SVG + contextual action bar */}
        <div className="flex flex-col gap-2">
          <GraphCanvas
            graph={activeGraph}
            analysis={analysis}
            mode={mode}
            tool={tool}
            selectedNodeId={selectedNodeId}
            pendingEdgeFrom={pendingEdgeFrom}
            highlightedPath={activeHighlightedPath}
            userPath={mode === 'task' ? userPath : []}
            hoveredEdgeId={hoveredEdgeId}
            hoveredPair={hoveredPair}
            bfsStep={mode === 'explore' ? bfsStep : null}
            ariaLabel={t('DS Graph-Labor')}
            labels={{
              start: t('Start'),
              target: t('Ziel'),
              startTarget: `${t('Start')} / ${t('Ziel')}`,
              clickToRemoveEdge: t('Klicke auf eine Kante zum Entfernen'),
            }}
            onHoverEdge={(id) => {
              setHoveredEdgeId(id);
              if (!id) setHoveredPair(null);
            }}
            onSelectNode={(id) => setSelectedNodeId(id)}
            onMoveNode={(id, x, y) => {
              updateLiveGraph((g) => ({
                ...g,
                nodes: g.nodes.map((n) =>
                  n.id === id
                    ? { ...n, x: Math.max(42, Math.min(678, Math.round(x))), y: Math.max(36, Math.min(404, Math.round(y))) }
                    : n,
                ),
              }));
            }}
            onCommitMove={(before) => {
              commitGraph(history.present, before);
            }}
            onEdgeDragCreate={(from, to) => {
              createEdgeBetween(from, to);
              setPendingEdgeFrom(null);
            }}
            onEdgeClick={mode === 'explore' ? handleExploreEdgeClick : undefined}
            onNodeClick={mode === 'explore' ? handleExploreNodeClick : handleTaskNodeClick}
            className="aspect-[720/550] w-full sm:aspect-[720/440] lg:max-h-[min(490px,calc(100dvh-295px))]"
          />

          {/* Compact single-line footer under canvas: hint + selected node actions */}
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[13px]">
            {mode === 'explore' ? (
              <>
                <span className="text-muted">
                  {statusMessage ?? toolHint}
                </span>
                {selectedNodeId && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-ink">{nodeLabel(selectedNodeId)}:</span>
                    <button
                      type="button"
                      onClick={() => {
                        commitGraph(setStartNode(history.present, selectedNodeId));
                        setBfsStep(null);
                        setPathIndex(0);
                      }}
                      className="rounded-[8px] border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-primary hover:border-primary"
                    >
                      {t('Start')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        commitGraph(setTargetNode(history.present, selectedNodeId));
                        setPathIndex(0);
                      }}
                      className="rounded-[8px] border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-success hover:border-success"
                    >
                      {t('Ziel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (history.present.nodes.length <= 1) {
                          setStatusMessage(t('Mindestens ein Knoten muss bleiben.'));
                          return;
                        }
                        const lbl = nodeLabel(selectedNodeId);
                        commitGraph(removeNode(history.present, selectedNodeId));
                        setSelectedNodeId(null);
                        setStatusMessage(t('Knoten {label} entfernt.', { label: lbl }));
                      }}
                      className="rounded-[8px] border border-line bg-surface-2 px-2 py-0.5 text-xs font-semibold text-error hover:border-error"
                    >
                      {t('Knoten löschen')}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <span className="text-muted">
                {t('Finde einen kürzesten Weg von {start} nach {target}. Klicke die Knoten der Reihe nach an.', {
                  start: startLbl,
                  target: targetLbl,
                })}
              </span>
            )}
          </div>
        </div>

        {/* Right column: Distance hero + Tools/Task + Adjacency Matrix */}
        <div className="flex flex-col gap-2">
          {mode === 'explore' ? (
            <>
              {/* Live Distance Card */}
              <section
                aria-live="polite"
                className="rounded-[14px] border border-line bg-surface px-3.5 py-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      {activeGraph.directed
                        ? t('Distanz {from} → {to}', { from: startLbl, to: targetLbl })
                        : t('Distanz {from} – {to}', { from: startLbl, to: targetLbl })}
                    </div>
                    {!activeGraph.startId || !activeGraph.targetId ? (
                      <p className="mt-0.5 text-sm text-muted">{t('Kein Start/Ziel gewählt')}</p>
                    ) : !analysis.isReachable ? (
                      <p className="mt-0.5 text-[13px] font-medium text-error">
                        {t('Unerreichbar von {from}', { from: startLbl })}
                      </p>
                    ) : analysis.distance === 0 ? (
                      <p className="mt-0.5 text-[13px] text-muted">
                        {t('Start und Ziel sind identisch (0 Kanten).')}
                      </p>
                    ) : (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-sm font-semibold text-ink">
                        {(analysis.shortestPaths[safePathIndex] ?? []).map((id, idx) => (
                          <span key={`${id}-${idx}`} className="inline-flex items-center gap-1">
                            {idx > 0 && <span className="text-muted">{activeGraph.directed ? '→' : '–'}</span>}
                            <span className="rounded-[6px] bg-success-soft px-1.5 py-0.5 text-success">
                              {nodeLabel(id)}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    data-testid="distance-value"
                    className={`shrink-0 font-mono text-3xl font-bold tabular-nums leading-none sm:text-4xl ${
                      !analysis.isReachable ? 'text-error' : 'text-success'
                    }`}
                  >
                    {!activeGraph.startId || !activeGraph.targetId
                      ? '–'
                      : analysis.isReachable
                        ? analysis.distance
                        : '∞'}
                  </div>
                </div>

                {/* Multiple shortest paths switcher */}
                {analysis.shortestPaths.length > 1 && (
                  <div className="mt-1.5 flex items-center justify-between border-t border-line pt-1.5 text-[13px]">
                    <span className="font-medium text-muted">
                      {t('Weg {index} von {total}', {
                        index: safePathIndex + 1,
                        total: analysis.shortestPaths.length,
                      })}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={t('Vorheriger Weg')}
                        onClick={() =>
                          setPathIndex((i) => (i - 1 + analysis.shortestPaths.length) % analysis.shortestPaths.length)
                        }
                        className="flex h-6 w-6 items-center justify-center rounded-[7px] border border-line bg-surface-2 text-ink hover:border-line-strong"
                      >
                        <Icon name="chevronLeft" size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('Nächster Weg')}
                        onClick={() => setPathIndex((i) => (i + 1) % analysis.shortestPaths.length)}
                        className="flex h-6 w-6 items-center justify-center rounded-[7px] border border-line bg-surface-2 text-ink hover:border-line-strong"
                      >
                        <Icon name="chevronRight" size={15} />
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Tools Card */}
              <section className="rounded-[14px] border border-line bg-surface p-2.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-ink">{t('Werkzeuge')}</h2>
                  <div className="inline-flex rounded-[8px] border border-line bg-surface-2 p-0.5 text-xs">
                    {([true, false] as const).map((dir) => {
                      const active = history.present.directed === dir;
                      return (
                        <button
                          key={String(dir)}
                          type="button"
                          onClick={() => {
                            if (history.present.directed !== dir) {
                              commitGraph(setDirected(history.present, dir));
                              setPathIndex(0);
                            }
                          }}
                          className={`rounded-[6px] px-2 py-0.5 font-semibold transition-colors ${
                            active ? 'border border-line bg-surface text-ink' : 'text-muted hover:text-ink'
                          }`}
                        >
                          {dir ? t('Gerichtet') : t('Ungerichtet')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Primary tool grid */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    aria-pressed={tool === 'select'}
                    onClick={() => {
                      setTool('select');
                      setPendingEdgeFrom(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-[9px] border px-2 py-1 text-[13px] font-medium transition-colors ${
                      tool === 'select'
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-line bg-surface-2 text-ink hover:border-line-strong'
                    }`}
                  >
                    <ToolGlyph kind="cursor" />
                    <span>{t('Auswählen')}</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={tool === 'edge'}
                    onClick={() => {
                      setTool('edge');
                      setSelectedNodeId(null);
                      setPendingEdgeFrom(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-[9px] border px-2 py-1 text-[13px] font-medium transition-colors ${
                      tool === 'edge'
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-line bg-surface-2 text-ink hover:border-line-strong'
                    }`}
                  >
                    <ToolGlyph kind="edge" />
                    <span>{t('Kante')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const beforeIds = new Set(history.present.nodes.map((n) => n.id));
                      const next = addNode(history.present);
                      const added = next.nodes.find((n) => !beforeIds.has(n.id));
                      commitGraph(next);
                      setTool('select');
                      setPendingEdgeFrom(null);
                      if (added) {
                        setSelectedNodeId(added.id);
                        setStatusMessage(t('Knoten {label} hinzugefügt.', { label: added.label }));
                      }
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-[9px] border border-line bg-surface-2 px-2 py-1 text-[13px] font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                  >
                    <ToolGlyph kind="plus" />
                    <span>{t('+ Knoten').replace('+ ', '')}</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={tool === 'start'}
                    onClick={() => {
                      setTool(tool === 'start' ? 'select' : 'start');
                      setPendingEdgeFrom(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-[9px] border px-2 py-1 text-[13px] font-medium transition-colors ${
                      tool === 'start'
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-line bg-surface-2 text-ink hover:border-line-strong'
                    }`}
                  >
                    <ToolGlyph kind="flag" />
                    <span>{t('Start')}</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={tool === 'target'}
                    onClick={() => {
                      setTool(tool === 'target' ? 'select' : 'target');
                      setPendingEdgeFrom(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-[9px] border px-2 py-1 text-[13px] font-medium transition-colors ${
                      tool === 'target'
                        ? 'border-success bg-success text-on-success'
                        : 'border-line bg-surface-2 text-ink hover:border-line-strong'
                    }`}
                  >
                    <ToolGlyph kind="target" />
                    <span>{t('Ziel')}</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={tool === 'delete'}
                    onClick={() => {
                      setTool(tool === 'delete' ? 'select' : 'delete');
                      setPendingEdgeFrom(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-[9px] border px-2 py-1 text-[13px] font-medium transition-colors ${
                      tool === 'delete'
                        ? 'border-error bg-error text-on-error'
                        : 'border-line bg-surface-2 text-ink hover:border-line-strong'
                    }`}
                  >
                    <ToolGlyph kind="trash" />
                    <span>{t('Löschen')}</span>
                  </button>
                </div>

                {/* History & BFS step-by-step row */}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-line pt-1.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={undo}
                      disabled={!canUndo}
                      aria-label={t('Rückgängig')}
                      title={t('Rückgängig')}
                      className="flex h-7 items-center gap-1 rounded-[8px] border border-line bg-surface-2 px-2 text-xs font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 hover:border-line-strong"
                    >
                      <ToolGlyph kind="undo" />
                      <span className="hidden sm:inline">{t('Rückgängig')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={redo}
                      disabled={!canRedo}
                      aria-label={t('Wiederholen')}
                      title={t('Wiederholen')}
                      className="flex h-7 items-center gap-1 rounded-[8px] border border-line bg-surface-2 px-2 text-xs font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 hover:border-line-strong"
                    >
                      <ToolGlyph kind="redo" />
                    </button>
                    <button
                      type="button"
                      onClick={resetExplore}
                      aria-label={t('Zurücksetzen')}
                      title={t('Zurücksetzen')}
                      className="flex h-7 items-center gap-1 rounded-[8px] border border-line bg-surface-2 px-2 text-xs font-medium text-ink hover:border-line-strong"
                    >
                      <Icon name="refresh" size={14} />
                      <span>{t('Zurücksetzen')}</span>
                    </button>
                  </div>

                  {/* Optional BFS step-by-step control */}
                  {bfsStep === null ? (
                    <button
                      type="button"
                      disabled={!activeGraph.startId}
                      onClick={() => setBfsStep(0)}
                      className="h-7 rounded-[8px] border border-line bg-surface-2 px-2.5 text-xs font-semibold text-primary-text hover:border-primary disabled:opacity-40"
                    >
                      {t('BFS Schritt für Schritt')}
                    </button>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={t('Vorheriger Schritt')}
                        disabled={bfsStep <= 0}
                        onClick={() => setBfsStep((s) => Math.max(0, (s ?? 0) - 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-line bg-surface-2 text-ink disabled:opacity-40"
                      >
                        <Icon name="chevronLeft" size={14} />
                      </button>
                      <span className="px-1 font-mono text-xs font-semibold text-primary">
                        {t('Ebene {level}', { level: bfsStep })} / {maxBfsLevel}
                      </span>
                      <button
                        type="button"
                        aria-label={t('Nächster Schritt')}
                        disabled={bfsStep >= maxBfsLevel}
                        onClick={() => setBfsStep((s) => Math.min(maxBfsLevel, (s ?? 0) + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-line bg-surface-2 text-ink disabled:opacity-40"
                      >
                        <Icon name="chevronRight" size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('BFS zurücksetzen')}
                        onClick={() => setBfsStep(null)}
                        className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-line bg-surface-2 text-muted hover:text-ink"
                      >
                        <Icon name="x" size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* BFS level pills when BFS stepping is active */}
                {bfsStep !== null && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-1.5 text-xs">
                    {analysis.levels
                      .filter((l) => l.level <= bfsStep)
                      .map((l) => (
                        <span
                          key={l.level}
                          className="rounded-[7px] border border-primary/30 bg-primary-soft px-2 py-0.5 font-mono text-primary"
                        >
                          L{l.level}: {l.nodes.map((id) => nodeLabel(id)).join(', ')}
                        </span>
                      ))}
                  </div>
                )}
              </section>

              {/* Synchronized Adjacency Matrix */}
              <AdjacencyMatrix
                graph={history.present}
                hoveredEdgeId={hoveredEdgeId}
                hoveredPair={hoveredPair}
                onHoverCell={(pair, edgeId) => {
                  setHoveredPair(pair);
                  setHoveredEdgeId(edgeId);
                }}
                onToggleCell={handleToggleMatrixCell}
                title={t('Adjazenzmatrix')}
                subtitle={
                  history.present.directed
                    ? t('Zeile = von, Spalte = nach')
                    : t('Symmetrisch (ungerichtet)')
                }
              />
            </>
          ) : (
            /* Task Mode Right Column */
            <section className="flex flex-col gap-3 rounded-[14px] border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    {t('Kürzester Weg')}
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-bold text-ink">
                    {startLbl} → {targetLbl}
                  </h2>
                </div>
                <span
                  data-testid="task-edge-count"
                  className="rounded-[9px] border border-line bg-surface-2 px-2.5 py-1 font-mono text-sm font-bold text-ink"
                >
                  {taskEdgeCount === 1 ? t('1 Kante') : t('{count} Kanten', { count: taskEdgeCount })}
                </span>
              </div>

              {/* Selected path display */}
              <div className="border-t border-line pt-2.5">
                <div className="mb-1 text-xs font-medium text-muted">{t('Dein Weg')}</div>
                {userPath.length === 0 ? (
                  <p className="text-sm text-muted">{t('Noch kein Knoten gewählt')}</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-base font-bold text-ink">
                    {userPath.map((id, idx) => (
                      <span key={`${id}-${idx}`} className="inline-flex items-center gap-1.5">
                        {idx > 0 && <span className="text-muted">→</span>}
                        <span className="rounded-[7px] bg-primary-soft px-2 py-0.5 text-primary-text">
                          {nodeLabel(id)}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Invalid click explanation */}
              {taskError && (
                <div
                  role="alert"
                  className="rounded-[10px] bg-error-soft px-3 py-2 text-sm font-medium text-error"
                >
                  {taskError}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                <button
                  type="button"
                  disabled={userPath.length === 0}
                  onClick={() => {
                    setUserPath((p) => p.slice(0, -1));
                    setTaskError(null);
                    setEvaluation(null);
                  }}
                  className="rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-sm font-medium text-ink hover:border-line-strong disabled:opacity-40"
                >
                  {t('Schritt zurück')}
                </button>
                <button
                  type="button"
                  disabled={userPath.length === 0 && !evaluation && !taskError}
                  onClick={resetTask}
                  className="rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-sm font-medium text-ink hover:border-line-strong disabled:opacity-40"
                >
                  {t('Zurücksetzen')}
                </button>
                <button
                  type="button"
                  onClick={handleTaskCheck}
                  className="ml-auto rounded-[10px] bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {t('Prüfen')}
                </button>
              </div>

              {/* Evaluation Feedback */}
              {evaluation && (
                <div
                  aria-live="polite"
                  className={`rounded-[10px] p-3 ${
                    evaluation.status === 'optimal'
                      ? 'bg-success-soft'
                      : evaluation.status === 'valid-suboptimal'
                        ? 'bg-primary-soft'
                        : 'bg-error-soft'
                  }`}
                >
                  {evaluation.status === 'optimal' && (
                    <p className="text-base font-semibold text-success">
                      {evaluation.edgeCount === 0
                        ? t('Optimal! Start und Ziel sind gleich (0 Kanten).')
                        : evaluation.edgeCount === 1
                          ? t('Optimal! Kürzester Weg mit 1 Kante.')
                          : t('Optimal! Kürzester Weg mit {count} Kanten.', { count: evaluation.edgeCount })}
                    </p>
                  )}

                  {evaluation.status === 'valid-suboptimal' && (
                    <div>
                      <p className="text-base font-semibold text-ink">
                        {t('Dein Weg ist gültig. Es gibt aber einen kürzeren.')}
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {t('Kürzeste Länge: {count}', { count: evaluation.shortestDistance })}
                      </p>
                    </div>
                  )}

                  {evaluation.status === 'incomplete' && (
                    <p className="text-sm font-semibold text-error">
                      {evaluation.reason === 'empty' || evaluation.reason === 'wrong-start'
                        ? t('Bitte wähle zuerst den Startknoten {start}.', { start: startLbl })
                        : t('Der Weg endet noch nicht bei {target}.', { target: targetLbl })}
                    </p>
                  )}

                  {evaluation.status === 'unreachable' && (
                    <p className="text-sm font-semibold text-error">
                      {t('Von {start} nach {target} gibt es keinen Weg.', { start: startLbl, target: targetLbl })}
                    </p>
                  )}

                  {/* Switch between all optimal paths when revealed */}
                  {evaluation.shortestPaths.length > 0 &&
                    (evaluation.status === 'optimal' || evaluation.status === 'valid-suboptimal') && (
                      <div className="mt-2.5 border-t border-line/50 pt-2">
                        <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
                          <span>
                            {t('Kürzeste Wege ({total}):', { total: evaluation.shortestPaths.length })}
                          </span>
                          {evaluation.shortestPaths.length > 1 && (
                            <div className="flex items-center gap-1">
                              <span>
                                {t('Weg {index} von {total}', {
                                  index: safeTaskPathIndex + 1,
                                  total: evaluation.shortestPaths.length,
                                })}
                              </span>
                              <button
                                type="button"
                                aria-label={t('Vorheriger Weg')}
                                onClick={() =>
                                  setTaskPathIndex(
                                    (i) => (i - 1 + evaluation.shortestPaths.length) % evaluation.shortestPaths.length,
                                  )
                                }
                                className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-surface text-ink"
                              >
                                <Icon name="chevronLeft" size={14} />
                              </button>
                              <button
                                type="button"
                                aria-label={t('Nächster Weg')}
                                onClick={() =>
                                  setTaskPathIndex((i) => (i + 1) % evaluation.shortestPaths.length)
                                }
                                className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-surface text-ink"
                              >
                                <Icon name="chevronRight" size={14} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {evaluation.shortestPaths.map((p, idx) => {
                            const active = idx === safeTaskPathIndex;
                            return (
                              <button
                                key={p.join('-')}
                                type="button"
                                onClick={() => setTaskPathIndex(idx)}
                                className={`rounded-[8px] border px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                                  active
                                    ? 'border-success bg-success-soft text-success ring-1 ring-success/40'
                                    : 'border-line bg-surface text-ink hover:border-line-strong'
                                }`}
                              >
                                {p.map((id) => nodeLabel(id)).join(' → ')}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
