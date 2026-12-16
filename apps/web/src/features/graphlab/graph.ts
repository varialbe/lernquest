/**
 * Pure graph data structures, BFS / shortest-path analysis, adjacency matrix,
 * user-path validation, and simple Mermaid flowchart parser.
 * Zero React dependencies so every invariant can be unit-tested directly.
 */

export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  directed: boolean;
  startId: string | null;
  targetId: string | null;
}

export interface BfsLayer {
  level: number;
  nodes: string[];
}

export interface BfsTreeEdge {
  edgeId: string;
  from: string;
  to: string;
  level: number;
}

export interface GraphAnalysis {
  startId: string | null;
  targetId: string | null;
  directed: boolean;
  /** Distance from startId to every reachable node (0 for startId). */
  distances: Record<string, number>;
  /** BFS layers starting at level 0 = [startId]. */
  levels: BfsLayer[];
  /** All node IDs reachable from startId. */
  reachable: Set<string>;
  /** Edges used when discovering new BFS levels. */
  treeEdges: BfsTreeEdge[];
  /** Shortest distance from startId to targetId (0 if start===target, Infinity if unreachable). */
  distance: number;
  /** True iff targetId is reachable from startId. */
  isReachable: boolean;
  /** Every shortest path [startId, ..., targetId] (empty if unreachable). */
  shortestPaths: string[][];
}

export interface AdjacencyMatrixResult {
  nodeIds: string[];
  labels: string[];
  matrix: (0 | 1)[][];
  /** Matching edge ID for each cell (null if no edge). */
  edgeIds: (string | null)[][];
}

export type PathStepResult =
  | { ok: true; path: string[]; completed: boolean; edgeId: string | null }
  | {
      ok: false;
      reason: 'already-at-target' | 'no-edge' | 'reverse-edge-only' | 'already-visited' | 'invalid-start' | 'unknown-node';
      fromId: string | null;
      toId: string;
    };

export type PathEvaluation =
  | {
      status: 'optimal' | 'valid-suboptimal' | 'unreachable' | 'incomplete';
      reason?: 'empty' | 'wrong-start' | 'not-at-target' | 'invalid-edge';
      edgeCount: number;
      shortestDistance: number;
      shortestPaths: string[][];
      invalidAtIndex?: number;
    };

export const CANVAS_WIDTH = 720;
export const CANVAS_HEIGHT = 440;
const MAX_ENUMERATED_PATHS = 64;

export function cloneGraph(graph: GraphData): GraphData {
  return {
    nodes: graph.nodes.map((n) => ({ ...n })),
    edges: graph.edges.map((e) => ({ ...e })),
    directed: graph.directed,
    startId: graph.startId,
    targetId: graph.targetId,
  };
}

export function edgeMatches(edge: GraphEdge, from: string, to: string, directed: boolean): boolean {
  if (edge.from === from && edge.to === to) return true;
  if (!directed && edge.from === to && edge.to === from) return true;
  return false;
}

export function findEdge(graph: GraphData, from: string, to: string): GraphEdge | undefined {
  return graph.edges.find((e) => edgeMatches(e, from, to, graph.directed));
}

export function hasEdge(graph: GraphData, from: string, to: string): boolean {
  return findEdge(graph, from, to) !== undefined;
}

function nextEdgeId(edges: GraphEdge[], from: string, to: string): string {
  const existing = new Set(edges.map((e) => e.id));
  const base = `e_${from}_${to}`;
  if (!existing.has(base)) return base;
  let i = 2;
  while (existing.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export function nextNodeIdAndLabel(nodes: GraphNode[]): { id: string; label: string } {
  const usedIds = new Set(nodes.map((n) => n.id));
  const usedLabels = new Set(nodes.map((n) => n.label));
  const letters = 'abcdefghijklmnpqruvwxyz'.split('');
  for (const ch of letters) {
    if (!usedIds.has(ch) && !usedLabels.has(ch)) {
      return { id: ch, label: ch };
    }
  }
  let idx = 1;
  while (usedIds.has(`v${idx}`) || usedLabels.has(`v${idx}`)) idx++;
  return { id: `v${idx}`, label: `v${idx}` };
}

export function addNode(graph: GraphData, pos?: { x: number; y: number }, customLabel?: string): GraphData {
  const next = cloneGraph(graph);
  const auto = nextNodeIdAndLabel(next.nodes);
  const id = auto.id;
  const label = customLabel?.trim() ? customLabel.trim() : auto.label;
  // Place near center with slight deterministic offset to avoid stacking directly on existing nodes
  let x = pos?.x ?? CANVAS_WIDTH / 2;
  let y = pos?.y ?? CANVAS_HEIGHT / 2;
  if (!pos) {
    const count = next.nodes.length;
    const angle = (count * 2.39996) % (Math.PI * 2);
    const radius = 65 + (count % 3) * 38;
    x = Math.round(Math.max(64, Math.min(CANVAS_WIDTH - 64, CANVAS_WIDTH / 2 + Math.cos(angle) * radius)));
    y = Math.round(Math.max(56, Math.min(CANVAS_HEIGHT - 56, CANVAS_HEIGHT / 2 + Math.sin(angle) * radius)));
  }
  next.nodes.push({ id, label, x, y });
  if (!next.startId) next.startId = id;
  else if (!next.targetId && id !== next.startId) next.targetId = id;
  return next;
}

export function removeNode(graph: GraphData, nodeId: string): GraphData {
  const next = cloneGraph(graph);
  next.nodes = next.nodes.filter((n) => n.id !== nodeId);
  next.edges = next.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
  if (next.startId === nodeId) {
    next.startId = next.nodes.find((n) => n.id !== next.targetId)?.id ?? next.nodes[0]?.id ?? null;
  }
  if (next.targetId === nodeId) {
    next.targetId = next.nodes.find((n) => n.id !== next.startId)?.id ?? null;
  }
  return next;
}

export function moveNode(graph: GraphData, nodeId: string, x: number, y: number): GraphData {
  const clampedX = Math.max(42, Math.min(CANVAS_WIDTH - 42, x));
  const clampedY = Math.max(36, Math.min(CANVAS_HEIGHT - 36, y));
  return {
    ...graph,
    nodes: graph.nodes.map((n) => (n.id === nodeId ? { ...n, x: clampedX, y: clampedY } : n)),
  };
}

export function addEdge(graph: GraphData, from: string, to: string, label?: string): GraphData {
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  if (!nodeIds.has(from) || !nodeIds.has(to)) return graph;
  if (hasEdge(graph, from, to)) return graph;
  const next = cloneGraph(graph);
  next.edges.push({
    id: nextEdgeId(next.edges, from, to),
    from,
    to,
    ...(label ? { label } : {}),
  });
  return next;
}

export function removeEdge(graph: GraphData, edgeId: string): GraphData {
  const target = graph.edges.find((e) => e.id === edgeId);
  if (!target) return graph;
  const next = cloneGraph(graph);
  if (next.directed) {
    next.edges = next.edges.filter((e) => e.id !== edgeId);
  } else {
    // In undirected mode, remove any edge connecting the same pair of vertices
    next.edges = next.edges.filter((e) => !edgeMatches(e, target.from, target.to, false));
  }
  return next;
}

export function setStartNode(graph: GraphData, nodeId: string): GraphData {
  if (!graph.nodes.some((n) => n.id === nodeId)) return graph;
  return { ...graph, startId: nodeId };
}

export function setTargetNode(graph: GraphData, nodeId: string): GraphData {
  if (!graph.nodes.some((n) => n.id === nodeId)) return graph;
  return { ...graph, targetId: nodeId };
}

export function setDirected(graph: GraphData, directed: boolean): GraphData {
  return { ...graph, directed };
}

/** Deduplicated neighbor list in deterministic node order. */
export function getNeighbors(graph: GraphData): Record<string, { to: string; edgeId: string }[]> {
  const order = new Map(graph.nodes.map((n, idx) => [n.id, idx]));
  const map: Record<string, { to: string; edgeId: string }[]> = {};
  const seen: Record<string, Set<string>> = {};
  for (const n of graph.nodes) {
    map[n.id] = [];
    seen[n.id] = new Set();
  }

  const pushUnique = (from: string, to: string, edgeId: string) => {
    if (!map[from] || !order.has(to)) return;
    if (seen[from]!.has(to)) return;
    seen[from]!.add(to);
    map[from]!.push({ to, edgeId });
  };

  for (const e of graph.edges) {
    pushUnique(e.from, e.to, e.id);
    if (!graph.directed && e.from !== e.to) {
      pushUnique(e.to, e.from, e.id);
    }
  }

  for (const id of Object.keys(map)) {
    map[id]!.sort((a, b) => (order.get(a.to) ?? 0) - (order.get(b.to) ?? 0));
  }
  return map;
}

/**
 * Runs BFS from startId and computes distances, BFS layers, reachability,
 * and all shortest paths to targetId.
 */
export function analyzeGraph(
  graph: GraphData,
  startId: string | null = graph.startId,
  targetId: string | null = graph.targetId,
): GraphAnalysis {
  const nodeSet = new Set(graph.nodes.map((n) => n.id));
  const validStart = startId && nodeSet.has(startId) ? startId : null;
  const validTarget = targetId && nodeSet.has(targetId) ? targetId : null;

  if (!validStart) {
    return {
      startId: validStart,
      targetId: validTarget,
      directed: graph.directed,
      distances: {},
      levels: [],
      reachable: new Set(),
      treeEdges: [],
      distance: Infinity,
      isReachable: false,
      shortestPaths: [],
    };
  }

  const neighbors = getNeighbors(graph);
  const distances: Record<string, number> = { [validStart]: 0 };
  const parents: Record<string, string[]> = { [validStart]: [] };
  const levelsMap = new Map<number, string[]>([[0, [validStart]]]);
  const treeEdges: BfsTreeEdge[] = [];
  const queue: string[] = [validStart];
  let head = 0;

  while (head < queue.length) {
    const u = queue[head++]!;
    const d = distances[u]!;
    for (const { to: v, edgeId } of neighbors[u] ?? []) {
      if (distances[v] === undefined) {
        distances[v] = d + 1;
        parents[v] = [u];
        treeEdges.push({ edgeId, from: u, to: v, level: d + 1 });
        const arr = levelsMap.get(d + 1) ?? [];
        arr.push(v);
        levelsMap.set(d + 1, arr);
        queue.push(v);
      } else if (distances[v] === d + 1) {
        // Record additional shortest-path predecessor (skip duplicates just in case)
        if (!parents[v]!.includes(u)) parents[v]!.push(u);
      }
    }
  }

  const levels: BfsLayer[] = Array.from(levelsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([level, nodes]) => ({ level, nodes }));

  const reachable = new Set(Object.keys(distances));

  if (!validTarget || distances[validTarget] === undefined) {
    return {
      startId: validStart,
      targetId: validTarget,
      directed: graph.directed,
      distances,
      levels,
      reachable,
      treeEdges,
      distance: Infinity,
      isReachable: false,
      shortestPaths: [],
    };
  }

  const distance = distances[validTarget]!;
  const shortestPaths: string[][] = [];

  if (validStart === validTarget) {
    shortestPaths.push([validStart]);
  } else {
    const order = new Map(graph.nodes.map((n, idx) => [n.id, idx]));
    const reverseBuild = (curr: string, acc: string[]) => {
      if (shortestPaths.length >= MAX_ENUMERATED_PATHS) return;
      if (curr === validStart) {
        shortestPaths.push([...acc].reverse());
        return;
      }
      const preds = [...(parents[curr] ?? [])].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
      for (const p of preds) {
        acc.push(p);
        reverseBuild(p, acc);
        acc.pop();
        if (shortestPaths.length >= MAX_ENUMERATED_PATHS) break;
      }
    };
    reverseBuild(validTarget, [validTarget]);
  }

  return {
    startId: validStart,
    targetId: validTarget,
    directed: graph.directed,
    distances,
    levels,
    reachable,
    treeEdges,
    distance,
    isReachable: true,
    shortestPaths,
  };
}

/**
 * Returns the sequence of edges along a node path [v0, v1, ..., vk].
 */
export function edgesAlongPath(
  graph: GraphData,
  path: string[],
): { edgeId: string; from: string; to: string; reversed: boolean }[] {
  const out: { edgeId: string; from: string; to: string; reversed: boolean }[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const u = path[i]!;
    const v = path[i + 1]!;
    const e = findEdge(graph, u, v);
    if (e) {
      out.push({ edgeId: e.id, from: u, to: v, reversed: e.from !== u || e.to !== v });
    }
  }
  return out;
}

/**
 * Computes the binary adjacency matrix synchronized with node order.
 */
export function buildAdjacencyMatrix(graph: GraphData): AdjacencyMatrixResult {
  const n = graph.nodes.length;
  const nodeIds = graph.nodes.map((node) => node.id);
  const labels = graph.nodes.map((node) => node.label);
  const idxById = new Map(nodeIds.map((id, i) => [id, i]));
  const matrix: (0 | 1)[][] = Array.from({ length: n }, () => Array<0 | 1>(n).fill(0));
  const edgeIds: (string | null)[][] = Array.from({ length: n }, () => Array<string | null>(n).fill(null));

  for (const e of graph.edges) {
    const r = idxById.get(e.from);
    const c = idxById.get(e.to);
    if (r === undefined || c === undefined) continue;
    matrix[r]![c] = 1;
    edgeIds[r]![c] ??= e.id;
    if (!graph.directed) {
      matrix[c]![r] = 1;
      edgeIds[c]![r] ??= e.id;
    }
  }

  return { nodeIds, labels, matrix, edgeIds };
}

/**
 * Validates clicking the next node while interactively building a path in Task mode.
 */
export function stepUserPath(
  graph: GraphData,
  currentPath: string[],
  nextNodeId: string,
  startId: string | null = graph.startId,
  targetId: string | null = graph.targetId,
): PathStepResult {
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  if (!nodeIds.has(nextNodeId)) {
    return { ok: false, reason: 'unknown-node', fromId: currentPath.at(-1) ?? null, toId: nextNodeId };
  }

  if (currentPath.length === 0) {
    if (startId && nextNodeId !== startId) {
      return { ok: false, reason: 'invalid-start', fromId: null, toId: nextNodeId };
    }
    return { ok: true, path: [nextNodeId], completed: nextNodeId === targetId, edgeId: null };
  }

  const last = currentPath[currentPath.length - 1]!;
  // Clicking the current tip steps back one node (except the start node itself)
  if (nextNodeId === last) {
    if (currentPath.length > 1) {
      const trimmed = currentPath.slice(0, -1);
      return { ok: true, path: trimmed, completed: trimmed.at(-1) === targetId && trimmed.length > 1, edgeId: null };
    }
    return { ok: true, path: currentPath, completed: last === targetId, edgeId: null };
  }

  // Clicking an earlier node in the current path steps back to that node
  const earlierIdx = currentPath.indexOf(nextNodeId);
  if (earlierIdx >= 0) {
    const trimmed = currentPath.slice(0, earlierIdx + 1);
    return { ok: true, path: trimmed, completed: trimmed.at(-1) === targetId && trimmed.length > 1, edgeId: null };
  }

  if (targetId && last === targetId) {
    return { ok: false, reason: 'already-at-target', fromId: last, toId: nextNodeId };
  }

  const edge = findEdge(graph, last, nextNodeId);
  if (edge) {
    const nextPath = [...currentPath, nextNodeId];
    return { ok: true, path: nextPath, completed: nextNodeId === targetId, edgeId: edge.id };
  }

  // Check if there's an edge in the opposite direction (directed graphs)
  if (graph.directed && graph.edges.some((e) => e.from === nextNodeId && e.to === last)) {
    return { ok: false, reason: 'reverse-edge-only', fromId: last, toId: nextNodeId };
  }

  return { ok: false, reason: 'no-edge', fromId: last, toId: nextNodeId };
}

/**
 * Evaluates a user-submitted path against the graph's true shortest paths.
 */
export function evaluateUserPath(
  graph: GraphData,
  path: string[],
  startId: string | null = graph.startId,
  targetId: string | null = graph.targetId,
): PathEvaluation {
  const analysis = analyzeGraph(graph, startId, targetId);
  const edgeCount = Math.max(0, path.length - 1);

  if (!analysis.isReachable) {
    return {
      status: 'unreachable',
      edgeCount,
      shortestDistance: Infinity,
      shortestPaths: [],
    };
  }

  if (path.length === 0) {
    return {
      status: 'incomplete',
      reason: 'empty',
      edgeCount: 0,
      shortestDistance: analysis.distance,
      shortestPaths: analysis.shortestPaths,
    };
  }

  if (analysis.startId && path[0] !== analysis.startId) {
    return {
      status: 'incomplete',
      reason: 'wrong-start',
      edgeCount,
      shortestDistance: analysis.distance,
      shortestPaths: analysis.shortestPaths,
      invalidAtIndex: 0,
    };
  }

  for (let i = 0; i < path.length - 1; i++) {
    if (!hasEdge(graph, path[i]!, path[i + 1]!)) {
      return {
        status: 'incomplete',
        reason: 'invalid-edge',
        edgeCount,
        shortestDistance: analysis.distance,
        shortestPaths: analysis.shortestPaths,
        invalidAtIndex: i + 1,
      };
    }
  }

  if (analysis.targetId && path[path.length - 1] !== analysis.targetId) {
    return {
      status: 'incomplete',
      reason: 'not-at-target',
      edgeCount,
      shortestDistance: analysis.distance,
      shortestPaths: analysis.shortestPaths,
    };
  }

  if (edgeCount === analysis.distance) {
    return {
      status: 'optimal',
      edgeCount,
      shortestDistance: analysis.distance,
      shortestPaths: analysis.shortestPaths,
    };
  }

  return {
    status: 'valid-suboptimal',
    edgeCount,
    shortestDistance: analysis.distance,
    shortestPaths: analysis.shortestPaths,
  };
}

// ---------- Simple Mermaid Flowchart Parser + Layout ----------

type Direction = 'LR' | 'RL' | 'TD' | 'TB' | 'BT';

const NODE_SHAPES: [string, string][] = [
  ['(((', ')))'],
  ['((', '))'],
  ['([', '])'],
  ['[[', ']]'],
  ['[(', ')]'],
  ['{{', '}}'],
  ['[', ']'],
  ['(', ')'],
  ['{', '}'],
];

function stripQuotes(text: string): string {
  const t = text.trim();
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) {
    return t.slice(1, -1).replace(/#quot;/g, '"');
  }
  return t;
}

/** Parses one node token starting at `pos`: returns `{ id, label?, nextPos }` or null. */
function parseNodeToken(line: string, pos: number): { id: string; label?: string; nextPos: number } | null {
  let i = pos;
  while (i < line.length && /\s/.test(line[i]!)) i++;
  const idMatch = /^([\p{L}\p{N}_-]+)/u.exec(line.slice(i));
  if (!idMatch) return null;
  const id = idMatch[1]!;
  i += id.length;

  for (const [open, close] of NODE_SHAPES) {
    if (line.startsWith(open, i)) {
      const start = i + open.length;
      if (line[start] === '"') {
        const q = line.indexOf('"', start + 1);
        if (q >= 0 && line.startsWith(close, q + 1)) {
          return {
            id,
            label: line.slice(start + 1, q).replace(/#quot;/g, '"'),
            nextPos: q + 1 + close.length,
          };
        }
      }
      const end = line.indexOf(close, start);
      if (end >= 0) {
        return {
          id,
          label: stripQuotes(line.slice(start, end)),
          nextPos: end + close.length,
        };
      }
    }
  }

  return { id, nextPos: i };
}

/** Parses one edge connector starting at `pos`: returns `{ directed, label?, nextPos }` or null. */
function parseEdgeConnector(line: string, pos: number): { directed: boolean; label?: string; nextPos: number } | null {
  let i = pos;
  while (i < line.length && /\s/.test(line[i]!)) i++;
  const rest = line.slice(i);

  // Pipe syntax: -->|label|, ---|label|, -.->|label|, ==>|label|
  const pipeMatch = /^(-{2,}>|={2,}>|-\.+->|-{3,}|={3,}|-\.+-)\s*\|([^|\n]*)\|/.exec(rest);
  if (pipeMatch) {
    const op = pipeMatch[1]!;
    return {
      directed: op.endsWith('>'),
      label: stripQuotes(pipeMatch[2]!),
      nextPos: i + pipeMatch[0].length,
    };
  }

  // Inline text syntax: -- text --> or -- text ---
  const inlineTextMatch = /^(--|==)\s+([^\n]*?\S)\s+(-{2,}>|={2,}>|-{3,}|={3,})/.exec(rest);
  if (inlineTextMatch) {
    const op = inlineTextMatch[3]!;
    return {
      directed: op.endsWith('>'),
      label: stripQuotes(inlineTextMatch[2]!),
      nextPos: i + inlineTextMatch[0].length,
    };
  }

  // Plain connector: -->, -.->, ==>, ---, -.-, ===
  const plainMatch = /^(-{2,}>|={2,}>|-\.+->|-{3,}|={3,}|-\.+-)/.exec(rest);
  if (plainMatch) {
    const op = plainMatch[1]!;
    return {
      directed: op.endsWith('>'),
      nextPos: i + plainMatch[0].length,
    };
  }

  return null;
}

/**
 * Parses simple Mermaid flowchart strings (e.g. `flowchart LR\n  s --> a\n  a((A)) --- b`)
 * into a positioned GraphData object.
 */
export function parseMermaidGraph(
  code: string,
  options?: { startId?: string | null; targetId?: string | null },
): GraphData {
  let direction: Direction = 'LR';
  const nodeOrder: string[] = [];
  const labels = new Map<string, string>();
  const rawEdges: { from: string; to: string; directed: boolean; label?: string }[] = [];

  const ensureNode = (id: string, label?: string) => {
    if (!labels.has(id)) {
      nodeOrder.push(id);
      labels.set(id, label ?? id);
    } else if (label !== undefined && labels.get(id) === id) {
      labels.set(id, label);
    }
  };

  for (const rawLine of code.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%')) continue;
    const header = /^(?:flowchart|graph)\s+(LR|RL|TD|TB|BT)\b/i.exec(line);
    if (header) {
      direction = header[1]!.toUpperCase() as Direction;
      continue;
    }
    if (/^(?:flowchart|graph)\b/i.test(line)) continue;
    if (/^(?:classDef|class|style|linkStyle|click|direction|subgraph|end)\b/i.test(line)) continue;

    // Support semicolon-separated statements on a single line as well
    for (const stmt of line.split(';')) {
      const s = stmt.trim();
      if (!s) continue;
      let cursor = 0;
      const first = parseNodeToken(s, cursor);
      if (!first) continue;
      ensureNode(first.id, first.label);
      cursor = first.nextPos;
      let prevId = first.id;

      while (cursor < s.length) {
        const conn = parseEdgeConnector(s, cursor);
        if (!conn) break;
        const next = parseNodeToken(s, conn.nextPos);
        if (!next) break;
        ensureNode(next.id, next.label);
        rawEdges.push({
          from: prevId,
          to: next.id,
          directed: conn.directed,
          ...(conn.label ? { label: conn.label } : {}),
        });
        prevId = next.id;
        cursor = next.nextPos;
      }
    }
  }

  const hasDirected = rawEdges.some((e) => e.directed);
  const hasUndirected = rawEdges.some((e) => !e.directed);
  const directed = hasDirected || !hasUndirected;

  const nodes: GraphNode[] = nodeOrder.map((id) => ({
    id,
    label: labels.get(id) ?? id,
    x: CANVAS_WIDTH / 2,
    y: CANVAS_HEIGHT / 2,
  }));

  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (const e of rawEdges) {
    const key = directed ? `${e.from}->${e.to}` : [e.from, e.to].sort().join('--');
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: nextEdgeId(edges, e.from, e.to),
      from: e.from,
      to: e.to,
      ...(e.label ? { label: e.label } : {}),
    });
  }

  const startId =
    options?.startId !== undefined
      ? options.startId
      : nodeOrder.includes('s')
        ? 's'
        : (nodeOrder[0] ?? null);

  const targetId =
    options?.targetId !== undefined
      ? options.targetId
      : nodeOrder.includes('t')
        ? 't'
        : nodeOrder.length > 1
          ? nodeOrder[nodeOrder.length - 1]!
          : null;

  const positioned = autoLayoutNodes(nodes, edges, direction, startId);
  return {
    nodes: positioned,
    edges,
    directed,
    startId,
    targetId,
  };
}

function autoLayoutNodes(
  nodes: GraphNode[],
  edges: GraphEdge[],
  direction: Direction,
  preferredStart: string | null,
): GraphNode[] {
  if (nodes.length === 0) return [];
  if (nodes.length === 1) {
    return [{ ...nodes[0]!, x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2 }];
  }

  const adj = new Map<string, string[]>();
  const inDeg = new Map<string, number>();
  for (const n of nodes) {
    adj.set(n.id, []);
    inDeg.set(n.id, 0);
  }
  for (const e of edges) {
    if (e.from === e.to) continue;
    adj.get(e.from)?.push(e.to);
    inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
  }

  // BFS layering starting from preferredStart (if source) or zero-indegree nodes
  const layer = new Map<string, number>();
  const queue: string[] = [];
  const seeds = nodes.filter((n) => (inDeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  if (preferredStart && !seeds.includes(preferredStart)) {
    seeds.unshift(preferredStart);
  }
  for (const s of seeds) {
    if (!layer.has(s)) {
      layer.set(s, 0);
      queue.push(s);
    }
  }
  // Fallback for pure cycles with no zero-indegree nodes
  if (queue.length === 0) {
    layer.set(nodes[0]!.id, 0);
    queue.push(nodes[0]!.id);
  }

  let head = 0;
  while (head < queue.length) {
    const u = queue[head++]!;
    const l = layer.get(u)!;
    for (const v of adj.get(u) ?? []) {
      if (!layer.has(v)) {
        layer.set(v, l + 1);
        queue.push(v);
      }
    }
    // Cover disconnected components
    if (head === queue.length) {
      const nextUnvisited = nodes.find((n) => !layer.has(n.id));
      if (nextUnvisited) {
        layer.set(nextUnvisited.id, 0);
        queue.push(nextUnvisited.id);
      }
    }
  }

  const buckets = new Map<number, GraphNode[]>();
  for (const n of nodes) {
    const l = layer.get(n.id) ?? 0;
    const arr = buckets.get(l) ?? [];
    arr.push(n);
    buckets.set(l, arr);
  }

  const sortedLayers = Array.from(buckets.keys()).sort((a, b) => a - b);
  const numLayers = sortedLayers.length;
  const padX = 95;
  const padY = 76;
  const horizontal = direction === 'LR' || direction === 'RL';
  const reversed = direction === 'RL' || direction === 'BT';

  const out: GraphNode[] = [];
  sortedLayers.forEach((lKey, li) => {
    const group = buckets.get(lKey)!;
    const majorT = numLayers === 1 ? 0.5 : li / (numLayers - 1);
    const tMajor = reversed ? 1 - majorT : majorT;
    group.forEach((node, gi) => {
      const minorT = group.length === 1 ? 0.5 : (gi + 0.5) / group.length;
      const x = horizontal
        ? Math.round(padX + tMajor * (CANVAS_WIDTH - padX * 2))
        : Math.round(padX + minorT * (CANVAS_WIDTH - padX * 2));
      const y = horizontal
        ? Math.round(padY + minorT * (CANVAS_HEIGHT - padY * 2))
        : Math.round(padY + tMajor * (CANVAS_HEIGHT - padY * 2));
      out.push({ ...node, x, y });
    });
  });

  // Preserve original node ordering
  const byId = new Map(out.map((n) => [n.id, n]));
  return nodes.map((n) => byId.get(n.id)!);
}
