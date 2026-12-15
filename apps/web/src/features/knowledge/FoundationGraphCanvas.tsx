import '@xyflow/react/dist/style.css';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  getBezierPath,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { MathText, plainMath } from '../../components/MathText.tsx';
import { IconButton } from '../../components/ui.tsx';
import { useKnowledgeT } from '../../i18n/features/knowledge.ts';
import { computeElkLayout, estimateNodeSize, fallbackLayeredLayout, type NodeLayout } from './elkLayout.ts';
import { computeDependencyHighlight, type FoundationEdgeData, type FoundationGraphData, type FoundationNodeData } from './graphModel.ts';

type RfNodeData = FoundationNodeData & {
  selected: boolean;
  dimmed: boolean;
  highlighted: boolean;
  isUnfolding: boolean;
  accentColor: string;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onArrowNav: (id: string, key: string) => void;
};

type RfEdgeData = {
  edgeType: 'essential' | 'background';
  why: string;
  selected: boolean;
  highlighted: boolean;
  dimmed: boolean;
};

type KnowledgeRfNode = Node<RfNodeData, 'knowledgeNode'>;
type KnowledgeRfEdge = Edge<RfEdgeData, 'knowledgeEdge'>;

const KnowledgeGraphNode = memo(function KnowledgeGraphNode({ data }: NodeProps<KnowledgeRfNode>) {
  const t = useKnowledgeT();
  const stateClasses = data.isTarget
    ? 'border-primary bg-primary-soft shadow-card ring-2 ring-primary/25'
    : data.visualState === 'known'
      ? 'border-success bg-success-soft/85'
      : data.visualState === 'uncertain'
        ? 'border-warning bg-warning-soft/85'
        : 'border-line-strong bg-surface';

  const dashedClass = data.isBackground ? 'border-dashed' : '';
  const selectedRing = data.selected ? 'ring-2 ring-ink/70 shadow-elevated' : '';
  const highlightRing = data.highlighted && !data.selected ? 'ring-2 ring-primary/50' : '';
  const dimClass = data.dimmed ? 'opacity-20' : 'opacity-100';

  const stateLabel = data.isTarget
    ? t('Zielbegriff')
    : data.isKnown
      ? data.isSelfMarked
        ? t('Als eigene Angabe markiert')
        : t('Beherrscht')
      : data.visualState === 'uncertain'
        ? t('Unsicher')
        : t('Noch nicht getestet');

  return (
    <div
      role="button"
      tabIndex={0}
      data-graph-node={data.id}
      aria-label={`${plainMath(data.term)}, ${t('VO {num}', { num: data.unitNumber })}, ${stateLabel}${data.isBackground ? `, ${t('Hintergrund')}` : ''}`}
      aria-pressed={data.selected}
      onClick={(e) => {
        e.stopPropagation();
        data.onSelect(data.id);
      }}
      onMouseEnter={() => data.onHover(data.id)}
      onMouseLeave={() => data.onHover(null)}
      onFocus={() => data.onHover(data.id)}
      onBlur={() => data.onHover(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          data.onSelect(data.id);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          data.onArrowNav(data.id, e.key);
        }
      }}
      className={`pointer-events-auto group relative flex h-full w-full cursor-pointer items-center justify-between gap-2 rounded-[11px] border-[1.5px] px-2.5 py-1 text-left transition-[opacity,border-color,box-shadow,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${stateClasses} ${dashedClass} ${selectedRing} ${highlightRing} ${dimClass}`}
    >
      <Handle type="target" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" isConnectable={false} />
      <Handle type="source" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" isConnectable={false} />

      <div className="min-w-0 flex-1 line-clamp-2 text-[16.5px] font-semibold leading-[1.18] text-ink">
        <MathText text={data.term} />
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {data.isBackground && (
          <span className="rounded-[5px] border border-line bg-surface-2 px-1 py-px text-[9.5px] font-medium text-muted" title={t('Hintergrund')}>
            {t('Hintergrund')}
          </span>
        )}
        {data.isTarget && (
          <span className="rounded-[5px] bg-primary px-1.5 py-px text-[10px] font-semibold text-on-primary">
            {t('Ziel')}
          </span>
        )}
        {!data.isTarget && data.isKnown && (
          <span className="inline-flex items-center gap-0.5 text-success-text" title={data.isSelfMarked ? t('Eigene Angabe') : t('Beherrscht')}>
            <Icon name="check" size={14} weight={2.5} />
            {data.isSelfMarked && (
              <span className="rounded-[4px] border border-success/30 bg-surface/85 px-1 text-[9px] font-semibold text-success-text">
                {t('Eigene Angabe')}
              </span>
            )}
          </span>
        )}
        {!data.isTarget && data.visualState === 'uncertain' && (
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-warning" title={t('Unsicher')} aria-hidden />
        )}
        <span className="rounded-[5px] bg-surface-2/85 px-1.5 py-px font-mono text-[10.5px] font-semibold tracking-tight text-muted">
          {t('VO {num}', { num: data.unitNumber })}
        </span>
      </div>
    </div>
  );
});

const KnowledgeGraphEdge = memo(function KnowledgeGraphEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
}: EdgeProps<KnowledgeRfEdge>) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isSelected = data?.selected;
  const isHighlighted = data?.highlighted;
  const isDimmed = data?.dimmed;
  const isBg = data?.edgeType === 'background';

  const stroke = isSelected || isHighlighted ? 'var(--c-primary)' : 'var(--c-border-strong)';
  const strokeWidth = isSelected ? 2.8 : isHighlighted ? 2.4 : 1.7;
  const opacity = isDimmed ? 0.14 : isSelected || isHighlighted ? 1 : isBg ? 0.72 : 0.9;

  return (
    <BaseEdge
      id={id}
      path={edgePath}
      markerEnd={markerEnd}
      interactionWidth={18}
      style={{
        stroke,
        strokeWidth,
        opacity,
        strokeDasharray: isBg ? '5 4' : undefined,
        transition: 'opacity 180ms ease, stroke 180ms ease, stroke-width 180ms ease',
      }}
    />
  );
});

const NODE_TYPES = { knowledgeNode: KnowledgeGraphNode };
const EDGE_TYPES = { knowledgeEdge: KnowledgeGraphEdge };

function GraphInner({
  graph,
  revealedStep,
  isUnfolding,
  selectedNodeId,
  selectedEdgeId,
  accentColor,
  reducedMotion,
  onSelectNode,
  onSelectEdge,
  onClearSelection,
}: {
  graph: FoundationGraphData;
  revealedStep: number;
  isUnfolding: boolean;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  accentColor: string;
  reducedMotion: boolean;
  onSelectNode: (id: string) => void;
  onSelectEdge: (edge: FoundationEdgeData) => void;
  onClearSelection: () => void;
}) {
  const t = useKnowledgeT();
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [layouts, setLayouts] = useState<Map<string, NodeLayout>>(() => fallbackLayeredLayout(graph.nodes));
  const [layoutBusy, setLayoutBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLayouts(fallbackLayeredLayout(graph.nodes));
    if (graph.nodes.length <= 1) {
      setLayoutBusy(false);
      return;
    }
    setLayoutBusy(true);
    void computeElkLayout(graph.nodes, graph.edges).then((map) => {
      if (cancelled) return;
      setLayouts(map);
      setLayoutBusy(false);
    });
    return () => {
      cancelled = true;
    };
  }, [graph]);

  const visibleNodes = useMemo(
    () => graph.nodes.filter((n) => n.revealStep <= revealedStep),
    [graph.nodes, revealedStep],
  );
  const visibleNodeSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () => graph.edges.filter((e) => visibleNodeSet.has(e.source) && visibleNodeSet.has(e.target)),
    [graph.edges, visibleNodeSet],
  );

  const activeFocusId = hoveredNodeId ?? selectedNodeId;
  const highlight = useMemo(
    () => computeDependencyHighlight(activeFocusId, visibleEdges),
    [activeFocusId, visibleEdges],
  );
  const hasFocus = Boolean(activeFocusId);

  // Pfeiltasten-Navigation zwischen sichtbaren Knoten anhand der Layout-Koordinaten
  const handleArrowNav = useCallback(
    (fromId: string, key: string) => {
      const fromPos = layouts.get(fromId);
      if (!fromPos) return;
      const fx = fromPos.x + fromPos.width / 2;
      const fy = fromPos.y + fromPos.height / 2;
      let bestId: string | null = null;
      let bestScore = Infinity;

      for (const n of visibleNodes) {
        if (n.id === fromId) continue;
        const pos = layouts.get(n.id);
        if (!pos) continue;
        const nx = pos.x + pos.width / 2;
        const ny = pos.y + pos.height / 2;
        const dx = nx - fx;
        const dy = ny - fy;

        if (key === 'ArrowUp' && dy >= -10) continue;
        if (key === 'ArrowDown' && dy <= 10) continue;
        if (key === 'ArrowLeft' && dx >= -10) continue;
        if (key === 'ArrowRight' && dx <= 10) continue;

        const primary = key === 'ArrowUp' || key === 'ArrowDown' ? Math.abs(dy) : Math.abs(dx);
        const cross = key === 'ArrowUp' || key === 'ArrowDown' ? Math.abs(dx) : Math.abs(dy);
        const score = primary + cross * 1.8;
        if (score < bestScore) {
          bestScore = score;
          bestId = n.id;
        }
      }

      if (bestId) {
        const el = containerRef.current?.querySelector<HTMLElement>(`[data-graph-node="${CSS.escape(bestId)}"]`);
        el?.focus();
      }
    },
    [layouts, visibleNodes],
  );

  const rfNodes: KnowledgeRfNode[] = useMemo(
    () =>
      visibleNodes.map((n) => {
        const pos = layouts.get(n.id);
        const fallback = estimateNodeSize(n.term, n.isBackground ? 68 : 0);
        return {
          id: n.id,
          type: 'knowledgeNode',
          position: pos ? { x: pos.x, y: pos.y } : { x: 0, y: 0 },
          width: pos?.width ?? fallback.width,
          height: pos?.height ?? fallback.height,
          draggable: false,
          selectable: true,
          data: {
            ...n,
            selected: selectedNodeId === n.id,
            highlighted: hasFocus && highlight.activeNodeIds.has(n.id),
            dimmed: hasFocus && !highlight.activeNodeIds.has(n.id),
            isUnfolding,
            accentColor,
            onSelect: onSelectNode,
            onHover: setHoveredNodeId,
            onArrowNav: handleArrowNav,
          },
        };
      }),
    [visibleNodes, layouts, selectedNodeId, hasFocus, highlight.activeNodeIds, isUnfolding, accentColor, onSelectNode, handleArrowNav],
  );

  const rfEdges: KnowledgeRfEdge[] = useMemo(
    () =>
      visibleEdges.map((e) => {
        const isSel = selectedEdgeId === e.id;
        const isHl = hasFocus && highlight.activeEdgeIds.has(e.id);
        return {
          id: e.id,
          type: 'knowledgeEdge',
          source: e.source,
          target: e.target,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 14,
            height: 14,
            color: isSel || isHl ? 'var(--c-primary)' : 'var(--c-border-strong)',
          },
          data: {
            edgeType: e.type,
            why: e.why,
            selected: isSel,
            highlighted: isHl,
            dimmed: hasFocus && !isHl && !isSel,
          },
        };
      }),
    [visibleEdges, selectedEdgeId, hasFocus, highlight.activeEdgeIds],
  );

  const doFitView = useCallback(
    (duration = reducedMotion ? 0 : 220) => {
      window.requestAnimationFrame(() => {
        void fitView({ padding: 0.055, duration, maxZoom: 1.05, minZoom: 0.35 });
      });
    },
    [fitView, reducedMotion],
  );

  useEffect(() => {
    if (!layoutBusy && layouts.size > 0) {
      doFitView(reducedMotion ? 0 : 240);
    }
  }, [layoutBusy, layouts, revealedStep, doFitView, reducedMotion]);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {layoutBusy && graph.nodes.length > 1 && (
        <div className="pointer-events-none absolute left-3 bottom-3 z-10 rounded-[8px] border border-line bg-surface/90 px-2.5 py-1 text-xs font-medium text-muted shadow-card">
          {t('Layout wird berechnet …')}
        </div>
      )}

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onPaneClick={onClearSelection}
        onNodeClick={(_ev, node) => onSelectNode(node.id)}
        onEdgeClick={(_ev, edge) => {
          const found = graph.edges.find((item) => item.id === edge.id);
          if (found) onSelectEdge(found);
        }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        minZoom={0.35}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
        className="bg-transparent"
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--c-border)" />
      </ReactFlow>

      {/* Zoom- & Einpassen-Steuerung */}
      <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-[12px] border border-line bg-surface/95 p-1 shadow-card backdrop-blur-sm">
        <IconButton
          label={t('Verkleinern')}
          size="sm"
          variant="ghost"
          onClick={() => void zoomOut({ duration: reducedMotion ? 0 : 180 })}
        >
          <Icon name="minus" size={16} />
        </IconButton>
        <IconButton
          label={t('Vergrößern')}
          size="sm"
          variant="ghost"
          onClick={() => void zoomIn({ duration: reducedMotion ? 0 : 180 })}
        >
          <Icon name="plus" size={16} />
        </IconButton>
        <button
          type="button"
          onClick={() => doFitView()}
          className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-line bg-surface-2 px-2.5 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
        >
          <Icon name="expand" size={14} />
          {t('Einpassen')}
        </button>
      </div>
    </div>
  );
}

export function FoundationGraphCanvas(props: {
  graph: FoundationGraphData;
  revealedStep: number;
  isUnfolding: boolean;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  accentColor: string;
  reducedMotion: boolean;
  onSelectNode: (id: string) => void;
  onSelectEdge: (edge: FoundationEdgeData) => void;
  onClearSelection: () => void;
}) {
  return (
    <ReactFlowProvider>
      <GraphInner {...props} />
    </ReactFlowProvider>
  );
}

export default FoundationGraphCanvas;
