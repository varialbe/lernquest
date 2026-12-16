import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, edgesAlongPath, type GraphAnalysis, type GraphData, type GraphEdge, type GraphNode } from './graph.ts';

export type ExploreTool = 'select' | 'edge' | 'start' | 'target' | 'delete';

export interface GraphCanvasProps {
  graph: GraphData;
  analysis: GraphAnalysis;
  mode: 'explore' | 'task';
  tool?: ExploreTool;
  /** Node ID currently selected in explore mode. */
  selectedNodeId?: string | null;
  /** First node clicked when creating an edge via two clicks. */
  pendingEdgeFrom?: string | null;
  /** Path to highlight with edge-by-edge animation (shortest path in explore/reveal). */
  highlightedPath?: string[];
  /** User-constructed path to highlight (task mode). */
  userPath?: string[];
  /** Hover-synced edge ID (from canvas hover or adjacency matrix hover). */
  hoveredEdgeId?: string | null;
  /** Hover-synced node pair (from adjacency matrix cell hover). */
  hoveredPair?: { from: string; to: string } | null;
  /** Optional BFS step limit (0..maxLevel). When set, only levels <= bfsStep are lit. */
  bfsStep?: number | null;
  /** Accessible label for the SVG canvas. */
  ariaLabel: string;
  /** Badges for start/target nodes. */
  labels: {
    start: string;
    target: string;
    startTarget: string;
    clickToRemoveEdge: string;
  };
  onHoverEdge?: (edgeId: string | null) => void;
  onSelectNode?: (nodeId: string | null) => void;
  onMoveNode?: (nodeId: string, x: number, y: number) => void;
  onCommitMove?: (before: GraphData) => void;
  onEdgeDragCreate?: (from: string, to: string) => void;
  onEdgeClick?: (edgeId: string) => void;
  onNodeClick?: (nodeId: string) => void;
  /** Optional minimum height class. */
  className?: string;
}

const NODE_H_DEFAULT = 48;
const NODE_H_COMPACT = 66;

function nodeWidth(label: string, compact: boolean): number {
  const h = compact ? NODE_H_COMPACT : NODE_H_DEFAULT;
  const charW = compact ? 16 : 10.5;
  const pad = compact ? 30 : 26;
  return Math.max(h, Math.round(label.length * charW + pad));
}

/**
 * Exact intersection point of a ray from center (cx, cy) toward (tx, ty)
 * with a stadium/pill shape of total width `w` and height `h`.
 */
function pillBoundaryPoint(cx: number, cy: number, w: number, h: number, tx: number, ty: number, inset = 0): { x: number; y: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) return { x: cx, y: cy };
  const ux = dx / dist;
  const uy = dy / dist;
  const r = h / 2;

  // Circle case
  if (w <= h + 0.5) {
    const rad = Math.max(4, r + inset);
    return { x: cx + ux * rad, y: cy + uy * rad };
  }

  // Stadium (pill): rectangle [-halfFlat, +halfFlat] x [-r, +r] capped by semicircles at +/- halfFlat
  const halfFlat = (w - h) / 2;
  const halfW = w / 2;

  // Check flat top/bottom edges first
  if (Math.abs(uy) > 1e-5) {
    const tHoriz = r / Math.abs(uy);
    const hitX = ux * tHoriz;
    if (Math.abs(hitX) <= halfFlat) {
      const len = tHoriz + inset;
      return { x: cx + ux * len, y: cy + uy * len };
    }
  }

  // Otherwise ray hits left or right semicircle centered at (+/-halfFlat, 0)
  const capX = ux >= 0 ? halfFlat : -halfFlat;
  // Solve |(t*ux - capX, t*uy)|^2 = r^2
  const b = -2 * capX * ux;
  const c = capX * capX - r * r;
  const disc = Math.max(0, b * b - 4 * c);
  const tCap = (-b + Math.sqrt(disc)) / 2;
  const len = Math.max(4, Math.min(tCap, Math.abs(ux) > 1e-5 ? halfW / Math.abs(ux) : tCap) + inset);
  return { x: cx + ux * len, y: cy + uy * len };
}

interface EdgeGeometry {
  d: string;
  labelX: number;
  labelY: number;
  isSelfLoop: boolean;
}

function computeEdgeGeometry(
  edge: GraphEdge,
  fromNode: GraphNode,
  toNode: GraphNode,
  hasOpposite: boolean,
  directed: boolean,
  compact: boolean,
): EdgeGeometry {
  const nodeH = compact ? NODE_H_COMPACT : NODE_H_DEFAULT;
  const nodeR = nodeH / 2;
  if (edge.from === edge.to) {
    const x = fromNode.x;
    const y = fromNode.y;
    const topY = y - nodeR;
    const sx = x - (compact ? 14 : 11);
    const sy = topY + 1;
    const ex = x + (compact ? 15 : 12);
    const ey = topY - (directed ? 3 : 0);
    const loopLift = compact ? 98 : 84;
    const labelLift = compact ? 80 : 68;
    return {
      d: `M ${sx} ${sy} C ${x - 38} ${y - loopLift}, ${x + 38} ${y - loopLift}, ${ex} ${ey}`,
      labelX: x,
      labelY: y - labelLift,
      isSelfLoop: true,
    };
  }

  const wFrom = nodeWidth(fromNode.label, compact);
  const wTo = nodeWidth(toNode.label, compact);
  const dx = toNode.x - fromNode.x;
  const dy = toNode.y - fromNode.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  if (directed && hasOpposite) {
    const curveOffset = Math.min(36, Math.max(22, len * 0.16));
    const ctrlX = (fromNode.x + toNode.x) / 2 + nx * curveOffset * 1.45;
    const ctrlY = (fromNode.y + toNode.y) / 2 + ny * curveOffset * 1.45;
    const p1 = pillBoundaryPoint(fromNode.x, fromNode.y, wFrom, nodeH, ctrlX, ctrlY, 1);
    const p2 = pillBoundaryPoint(toNode.x, toNode.y, wTo, nodeH, ctrlX, ctrlY, directed ? 4 : 1);
    return {
      d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
      labelX: 0.25 * p1.x + 0.5 * ctrlX + 0.25 * p2.x,
      labelY: 0.25 * p1.y + 0.5 * ctrlY + 0.25 * p2.y,
      isSelfLoop: false,
    };
  }

  const p1 = pillBoundaryPoint(fromNode.x, fromNode.y, wFrom, nodeH, toNode.x, toNode.y, 1);
  const p2 = pillBoundaryPoint(toNode.x, toNode.y, wTo, nodeH, fromNode.x, fromNode.y, directed ? 4 : 1);
  return {
    d: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    labelX: (p1.x + p2.x) / 2 + nx * (compact ? 16 : 12),
    labelY: (p1.y + p2.y) / 2 + ny * (compact ? 16 : 12),
    isSelfLoop: false,
  };
}

export function GraphCanvas({
  graph,
  analysis,
  mode,
  tool = 'select',
  selectedNodeId = null,
  pendingEdgeFrom = null,
  highlightedPath = [],
  userPath = [],
  hoveredEdgeId = null,
  hoveredPair = null,
  bfsStep = null,
  ariaLabel,
  labels,
  onHoverEdge,
  onSelectNode,
  onMoveNode,
  onCommitMove,
  onEdgeDragCreate,
  onEdgeClick,
  onNodeClick,
  className = '',
}: GraphCanvasProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [compact, setCompact] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setCompact(el.clientWidth > 0 && el.clientWidth < 520);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const nodeH = compact ? NODE_H_COMPACT : NODE_H_DEFAULT;
  const nodeR = nodeH / 2;
  const viewBoxY = compact ? -55 : 0;
  const viewBoxH = compact ? 550 : CANVAS_HEIGHT;

  const [dragNode, setDragNode] = useState<{
    id: string;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    before: GraphData;
  } | null>(null);

  const [edgeDraft, setEdgeDraft] = useState<{
    fromId: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    dragged: boolean;
  } | null>(null);

  const [localHoverEdge, setLocalHoverEdge] = useState<string | null>(null);

  const nodeMap = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2 };
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      return { x: pt.x, y: pt.y };
    }
    const r = svg.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / Math.max(1, r.width)) * CANVAS_WIDTH,
      y: viewBoxY + ((clientY - r.top) / Math.max(1, r.height)) * viewBoxH,
    };
  };

  const findNodeAt = (x: number, y: number): GraphNode | undefined => {
    for (let i = graph.nodes.length - 1; i >= 0; i--) {
      const n = graph.nodes[i]!;
      const halfW = nodeWidth(n.label, compact) / 2 + 8;
      const halfH = nodeH / 2 + 8;
      if (Math.abs(x - n.x) <= halfW && Math.abs(y - n.y) <= halfH) {
        return n;
      }
    }
    return undefined;
  };

  const highlightedEdgeOrder = useMemo(() => {
    const map = new Map<string, { order: number; reversed: boolean }>();
    const list = edgesAlongPath(graph, highlightedPath);
    list.forEach((item, idx) => {
      map.set(item.edgeId, { order: idx, reversed: item.reversed });
    });
    return map;
  }, [graph, highlightedPath]);

  const userEdgeSet = useMemo(() => {
    return new Set(edgesAlongPath(graph, userPath).map((e) => e.edgeId));
  }, [graph, userPath]);

  const bfsActiveEdges = useMemo(() => {
    if (bfsStep === null) return new Set<string>();
    return new Set(analysis.treeEdges.filter((e) => e.level <= bfsStep).map((e) => e.edgeId));
  }, [analysis.treeEdges, bfsStep]);

  const edgeDirections = useMemo(() => {
    const pairs = new Set(graph.edges.map((e) => `${e.from}->${e.to}`));
    return new Set(
      graph.edges.filter((e) => e.from !== e.to && pairs.has(`${e.to}->${e.from}`)).map((e) => e.id),
    );
  }, [graph.edges]);

  // Deduplicate undirected display if both a->b and b->a exist while undirected
  const visibleEdges = useMemo(() => {
    if (graph.directed) return graph.edges;
    const seen = new Set<string>();
    return graph.edges.filter((e) => {
      const key = [e.from, e.to].sort().join('--');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [graph.edges, graph.directed]);

  const activeHoverEdgeId = hoveredEdgeId ?? localHoverEdge;
  const pathKey = highlightedPath.join('>');

  const handleSvgPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (dragNode) {
      const pt = toSvgCoords(e.clientX, e.clientY);
      const nx = pt.x - dragNode.offsetX;
      const ny = pt.y - dragNode.offsetY;
      const threshold = e.pointerType === 'touch' ? 6 : 2;
      const totalDist = Math.hypot(nx - dragNode.startX, ny - dragNode.startY);
      if (dragNode.moved || totalDist > threshold) {
        if (!dragNode.moved) {
          setDragNode((prev) => (prev ? { ...prev, moved: true } : null));
        }
        onMoveNode?.(dragNode.id, nx, ny);
      }
      return;
    }
    if (edgeDraft) {
      const pt = toSvgCoords(e.clientX, e.clientY);
      const dragged = edgeDraft.dragged || Math.hypot(pt.x - edgeDraft.startX, pt.y - edgeDraft.startY) > 10;
      setEdgeDraft((prev) => (prev ? { ...prev, x: pt.x, y: pt.y, dragged } : null));
    }
  };

  const handleSvgPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (dragNode) {
      if (dragNode.moved) {
        onCommitMove?.(dragNode.before);
      } else {
        onSelectNode?.(selectedNodeId === dragNode.id ? null : dragNode.id);
        onNodeClick?.(dragNode.id);
      }
      setDragNode(null);
      return;
    }
    if (edgeDraft) {
      const pt = toSvgCoords(e.clientX, e.clientY);
      const target = findNodeAt(pt.x, pt.y);
      if (edgeDraft.dragged) {
        if (target) {
          onEdgeDragCreate?.(edgeDraft.fromId, target.id);
        }
      } else {
        // Short click: pass to two-click edge creation handler
        onNodeClick?.(edgeDraft.fromId);
      }
      setEdgeDraft(null);
    }
  };

  const handleNodePointerDown = (e: PointerEvent<SVGGElement>, node: GraphNode) => {
    e.stopPropagation();
    if (mode === 'task') {
      onNodeClick?.(node.id);
      return;
    }
    if (tool === 'select') {
      const pt = toSvgCoords(e.clientX, e.clientY);
      try {
        svgRef.current?.setPointerCapture?.(e.pointerId);
      } catch {
        /* ignore synthetic pointer capture errors */
      }
      setDragNode({
        id: node.id,
        startX: node.x,
        startY: node.y,
        offsetX: pt.x - node.x,
        offsetY: pt.y - node.y,
        moved: false,
        before: graph,
      });
      return;
    }
    if (tool === 'edge') {
      const pt = toSvgCoords(e.clientX, e.clientY);
      try {
        svgRef.current?.setPointerCapture?.(e.pointerId);
      } catch {
        /* ignore synthetic pointer capture errors */
      }
      setEdgeDraft({
        fromId: node.id,
        startX: pt.x,
        startY: pt.y,
        x: pt.x,
        y: pt.y,
        dragged: false,
      });
      return;
    }
    onNodeClick?.(node.id);
  };

  const handleNodeKeyDown = (e: KeyboardEvent<SVGGElement>, node: GraphNode) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (mode === 'explore' && tool === 'select') {
        onSelectNode?.(selectedNodeId === node.id ? null : node.id);
      }
      onNodeClick?.(node.id);
    }
  };

  const canDeleteEdgeOnClick = mode === 'explore' && (tool === 'select' || tool === 'delete');

  return (
    <div ref={containerRef} className={`relative select-none overflow-hidden rounded-[16px] border border-line bg-surface ${className}`}>
      <style>{`
        @keyframes lqEdgeFlow {
          from { stroke-dashoffset: 1; }
          to { stroke-dashoffset: 0; }
        }
        .lq-edge-flow {
          stroke-dasharray: 1;
          stroke-dashoffset: 1;
          animation: lqEdgeFlow 240ms ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .lq-edge-flow {
            animation: none !important;
            stroke-dashoffset: 0 !important;
          }
        }
      `}</style>
      <svg
        ref={svgRef}
        viewBox={`0 ${viewBoxY} ${CANVAS_WIDTH} ${viewBoxH}`}
        className="block h-full w-full touch-none"
        role="img"
        aria-label={ariaLabel}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={() => {
          setDragNode(null);
          setEdgeDraft(null);
        }}
        onClick={() => {
          if (mode === 'explore' && tool === 'select') {
            onSelectNode?.(null);
          }
        }}
      >
        <defs>
          <pattern id={`${uid}-grid`} width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="12" cy="12" r="1" fill="var(--c-border)" opacity="0.65" />
          </pattern>
          {(
            [
              ['muted', 'var(--c-muted)'],
              ['primary', 'var(--c-primary)'],
              ['success', 'var(--c-success)'],
              ['error', 'var(--c-error)'],
              ['dim', 'var(--c-border-strong)'],
            ] as const
          ).map(([name, color]) => (
            <marker
              key={name}
              id={`${uid}-arrow-${name}`}
              viewBox="0 0 10 10"
              refX="8.2"
              refY="5"
              markerWidth="10"
              markerHeight="10"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M 0 1.6 L 9.2 5 L 0 8.4 L 2.2 5 z" fill={color} />
            </marker>
          ))}
        </defs>

        <rect x={0} y={viewBoxY} width={CANVAS_WIDTH} height={viewBoxH} fill={`url(#${uid}-grid)`} />

        {/* Edges */}
        <g>
          {visibleEdges.map((edge) => {
            const fromNode = nodeMap.get(edge.from);
            const toNode = nodeMap.get(edge.to);
            if (!fromNode || !toNode) return null;

            const geom = computeEdgeGeometry(
              edge,
              fromNode,
              toNode,
              edgeDirections.has(edge.id),
              graph.directed,
              compact,
            );
            const shortestInfo = highlightedEdgeOrder.get(edge.id);
            const isUserEdge = userEdgeSet.has(edge.id);
            const isBfsEdge = bfsActiveEdges.has(edge.id);
            const isHovered =
              activeHoverEdgeId === edge.id ||
              (hoveredPair !== null &&
                ((edge.from === hoveredPair.from && edge.to === hoveredPair.to) ||
                  (!graph.directed && edge.from === hoveredPair.to && edge.to === hoveredPair.from)));

            let stroke = 'var(--c-muted)';
            let marker = 'muted';
            let width = 2.4;
            let opacity = bfsStep !== null && !isBfsEdge && !shortestInfo ? 0.35 : 0.88;

            if (isUserEdge) {
              stroke = 'var(--c-primary)';
              marker = 'primary';
              width = 3.8;
              opacity = 1;
            }
            if (isBfsEdge && !shortestInfo) {
              stroke = 'var(--c-primary)';
              marker = 'primary';
              width = 3.4;
              opacity = 1;
            }
            if (isHovered) {
              stroke = canDeleteEdgeOnClick && localHoverEdge === edge.id ? 'var(--c-error)' : 'var(--c-primary)';
              marker = canDeleteEdgeOnClick && localHoverEdge === edge.id ? 'error' : 'primary';
              width = 4;
              opacity = 1;
            }

            return (
              <g
                key={edge.id}
                className={canDeleteEdgeOnClick ? 'cursor-pointer' : undefined}
                onPointerEnter={() => {
                  setLocalHoverEdge(edge.id);
                  onHoverEdge?.(edge.id);
                }}
                onPointerLeave={() => {
                  setLocalHoverEdge(null);
                  onHoverEdge?.(null);
                }}
                onPointerDown={(ev) => {
                  if (canDeleteEdgeOnClick) ev.stopPropagation();
                }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (canDeleteEdgeOnClick) {
                    onEdgeClick?.(edge.id);
                  }
                }}
              >
                {/* Wide invisible hit path for effortless touch/mouse interaction */}
                <path
                  d={geom.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={20}
                  strokeLinecap="round"
                >
                  {canDeleteEdgeOnClick && (
                    <title>{`${fromNode.label} ${graph.directed ? '→' : '–'} ${toNode.label} · ${labels.clickToRemoveEdge}`}</title>
                  )}
                </path>

                {/* Base edge */}
                <path
                  d={geom.d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={width}
                  strokeLinecap="round"
                  opacity={opacity}
                  markerEnd={graph.directed ? `url(#${uid}-arrow-${marker})` : undefined}
                />

                {/* Animated shortest-path overlay */}
                {shortestInfo && (
                  <path
                    key={`${pathKey}-${edge.id}`}
                    d={geom.d}
                    pathLength={1}
                    fill="none"
                    stroke="var(--c-success)"
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    className="lq-edge-flow pointer-events-none"
                    style={{ animationDelay: `${shortestInfo.order * 180}ms` }}
                    markerEnd={graph.directed ? `url(#${uid}-arrow-success)` : undefined}
                  />
                )}

                {/* Edge label pill (e.g. from Mermaid diagrams) */}
                {edge.label && (
                  <g transform={`translate(${geom.labelX}, ${geom.labelY})`} className="pointer-events-none">
                    <rect
                      x={-Math.max(compact ? 22 : 14, edge.label.length * (compact ? 8 : 4.5) + (compact ? 12 : 8))}
                      y={compact ? -16 : -11}
                      width={Math.max(compact ? 44 : 28, edge.label.length * (compact ? 16 : 9) + (compact ? 24 : 16))}
                      height={compact ? 32 : 22}
                      rx={compact ? 10 : 8}
                      fill="var(--c-surface)"
                      stroke="var(--c-border-strong)"
                      strokeWidth={1.2}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={compact ? 26 : 12}
                      fontWeight="700"
                      className="font-mono"
                      fill="var(--c-text)"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Interactive edge-creation preview line */}
          {edgeDraft && edgeDraft.dragged && (
            <line
              x1={nodeMap.get(edgeDraft.fromId)?.x ?? edgeDraft.startX}
              y1={nodeMap.get(edgeDraft.fromId)?.y ?? edgeDraft.startY}
              x2={edgeDraft.x}
              y2={edgeDraft.y}
              stroke="var(--c-primary)"
              strokeWidth={3}
              strokeDasharray="6 4"
              strokeLinecap="round"
              markerEnd={graph.directed ? `url(#${uid}-arrow-primary)` : undefined}
              className="pointer-events-none"
            />
          )}
        </g>

        {/* Nodes */}
        <g>
          {graph.nodes.map((node) => {
            const w = nodeWidth(node.label, compact);
            const isStart = graph.startId === node.id;
            const isTarget = graph.targetId === node.id;
            const isSelected = selectedNodeId === node.id || pendingEdgeFrom === node.id;
            const inUserPath = userPath.includes(node.id);
            const isCurrentTip = userPath.length > 0 && userPath[userPath.length - 1] === node.id;
            const inShortest = highlightedPath.includes(node.id);
            const dist = analysis.distances[node.id];
            const isReachable = dist !== undefined;

            const dimmedByBfs =
              bfsStep !== null && (dist === undefined || dist > bfsStep);

            let fill = 'var(--c-surface-2)';
            let stroke = 'var(--c-border-strong)';
            let strokeWidth = 2;
            let textFill = 'var(--c-text)';
            let dashArray: string | undefined;

            if (isStart) {
              fill = 'var(--c-primary-soft)';
              stroke = 'var(--c-primary)';
              strokeWidth = 2.6;
            }
            if (isTarget) {
              fill = isStart ? 'var(--c-primary-soft)' : 'var(--c-success-soft)';
              stroke = isStart ? 'var(--c-primary)' : 'var(--c-success)';
              strokeWidth = 2.6;
              if (!isReachable && !isStart) {
                fill = 'var(--c-error-soft)';
                stroke = 'var(--c-error)';
                dashArray = '5 3';
              }
            }
            if (inShortest && !isStart && !isTarget) {
              fill = 'var(--c-success-soft)';
              stroke = 'var(--c-success)';
              strokeWidth = 2.6;
            }
            if (inUserPath && !inShortest) {
              fill = 'var(--c-primary-soft)';
              stroke = 'var(--c-primary)';
              strokeWidth = 2.8;
            }
            if (isSelected || isCurrentTip) {
              stroke = 'var(--c-primary)';
              strokeWidth = 3.2;
            }
            if (hoveredPair && (hoveredPair.from === node.id || hoveredPair.to === node.id)) {
              stroke = 'var(--c-primary)';
              strokeWidth = 3;
            }

            const roleTag = isStart && isTarget ? labels.startTarget : isStart ? labels.start : isTarget ? labels.target : null;
            const tagColor = isTarget && !isStart ? (isReachable ? 'var(--c-success)' : 'var(--c-error)') : 'var(--c-primary)';

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className={`${mode === 'explore' && tool === 'select' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} focus:outline-none`}
                opacity={dimmedByBfs ? 0.35 : 1}
                tabIndex={0}
                role="button"
                aria-label={`${node.label}${roleTag ? ` (${roleTag})` : ''}`}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                onKeyDown={(e) => handleNodeKeyDown(e, node)}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Outer focus/active halo */}
                {(isSelected || isCurrentTip) && (
                  <rect
                    x={-w / 2 - 5}
                    y={-nodeH / 2 - 5}
                    width={w + 10}
                    height={nodeH + 10}
                    rx={nodeR + 5}
                    ry={nodeR + 5}
                    fill="none"
                    stroke="var(--c-primary)"
                    strokeWidth={2}
                    opacity={0.45}
                  />
                )}

                <rect
                  x={-w / 2}
                  y={-nodeH / 2}
                  width={w}
                  height={nodeH}
                  rx={nodeR}
                  ry={nodeR}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                />

                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={compact ? (node.label.length > 3 ? 27 : 28) : node.label.length > 3 ? 16 : 18}
                  fontWeight="700"
                  fill={textFill}
                  className="pointer-events-none font-mono"
                >
                  {node.label}
                </text>

                {/* Start / Target badge cleanly centered below the node */}
                {roleTag && (
                  <g transform={`translate(0, ${nodeH / 2 + (compact ? 21 : 13)})`} className="pointer-events-none">
                    <rect
                      x={-Math.max(compact ? 38 : 22, roleTag.length * (compact ? 7.6 : 4.2) + (compact ? 14 : 10))}
                      y={compact ? -16 : -10}
                      width={Math.max(compact ? 76 : 44, roleTag.length * (compact ? 15.2 : 8.4) + (compact ? 28 : 20))}
                      height={compact ? 32 : 20}
                      rx={compact ? 14 : 10}
                      fill="var(--c-surface)"
                      stroke={tagColor}
                      strokeWidth={1.4}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={compact ? 27 : 11}
                      fontWeight="700"
                      fill={tagColor}
                    >
                      {roleTag}
                    </text>
                  </g>
                )}

                {/* BFS distance level badge at top-right when BFS step-by-step is active */}
                {bfsStep !== null && dist !== undefined && dist <= bfsStep && (
                  <g transform={`translate(${w / 2 - 2}, ${-nodeH / 2 + 2})`} className="pointer-events-none">
                    <circle r={compact ? 17 : 11} fill="var(--c-primary)" stroke="var(--c-surface)" strokeWidth="2" />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={compact ? 22 : 11}
                      fontWeight="700"
                      className="fill-on-primary font-mono"
                    >
                      {dist}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
