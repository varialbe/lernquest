import ELK from 'elkjs/lib/elk-api.js';
import type { ELK as ElkInstance, ElkNode } from 'elkjs/lib/elk-api.d.ts';
import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url';
import { plainMath } from '../../components/MathText.tsx';
import type { FoundationEdgeData, FoundationNodeData } from './graphModel.ts';

export type NodeLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type EdgePoint = { x: number; y: number };

export type EdgeSection = {
  startPoint: EdgePoint;
  bendPoints?: EdgePoint[];
  endPoint: EdgePoint;
};

export type ElkLayoutResult = {
  nodes: Map<string, NodeLayout>;
  edgeSections: Map<string, EdgeSection>;
};

let elkSingleton: ElkInstance | null = null;
let measureCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtx !== undefined) return measureCtx;
  if (typeof document === 'undefined') {
    measureCtx = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  measureCtx = canvas.getContext('2d');
  if (measureCtx) {
    measureCtx.font = '600 17px "Inter Variable", system-ui, -apple-system, sans-serif';
  }
  return measureCtx;
}

function measureTextWidth(text: string): number {
  const ctx = getMeasureCtx();
  if (ctx) return ctx.measureText(text).width;
  return text.length * 9.8;
}

function getElk(): ElkInstance | null {
  if (typeof Worker === 'undefined') return null;
  if (!elkSingleton) {
    elkSingleton = new ELK({
      workerFactory: () => new Worker(elkWorkerUrl),
    });
  }
  return elkSingleton;
}

/** Berechnet exakte Knotenmaße aus Wortlängen (mit Umbruch bei Mehrwortbegriffen, ohne Abschneiden). */
export function estimateNodeSize(term: string, extraBadgeWidth = 0): { width: number; height: number } {
  const clean = plainMath(term).trim();
  const hasMath = term.includes('$');
  const mathBuffer = hasMath ? 14 : 0;
  const chromeWidth = 94 + extraBadgeWidth + mathBuffer;

  const words = clean.split(/\s+/).filter(Boolean);
  if (!words.length) return { width: 176 + extraBadgeWidth, height: 35 };

  const wordWidths = words.map((w) => measureTextWidth(w));
  const spaceWidth = measureTextWidth(' ');
  const longestWord = Math.max(...wordWidths);
  const fullLineWidth = wordWidths.reduce((a, b) => a + b, 0) + Math.max(0, words.length - 1) * spaceWidth;

  // Einzelne lange Wörter (z. B. „Teilmengenbeziehungen“) nie umbrechen/abschneiden; Mehrwortbegriffe kompakt umbrechen
  const maxTextCol = Math.max(longestWord, 260);
  let lines = 1;
  let currentLineW = 0;
  let widestLine = 0;

  if (fullLineWidth <= maxTextCol || words.length === 1) {
    widestLine = fullLineWidth;
  } else {
    for (const ww of wordWidths) {
      if (currentLineW === 0) {
        currentLineW = ww;
      } else if (currentLineW + spaceWidth + ww <= maxTextCol) {
        currentLineW += spaceWidth + ww;
      } else {
        widestLine = Math.max(widestLine, currentLineW);
        lines += 1;
        currentLineW = ww;
      }
    }
    widestLine = Math.max(widestLine, currentLineW);
  }

  const width = Math.max(176, Math.ceil(widestLine + chromeWidth));
  const height = lines <= 1 ? 35 : lines === 2 ? 48 : 64;
  return { width, height };
}

function nodeBadgeWidth(n: FoundationNodeData): number {
  let extra = 0;
  if (n.isBackground) extra += 74;
  if (n.isTarget) extra += 38;
  if (!n.isTarget && n.isKnown) extra += n.isSelfMarked ? 98 : 20;
  if (!n.isTarget && n.visualState === 'uncertain') extra += 16;
  return extra;
}

/** Deterministischer Fallback ohne Web Worker (z. B. für 1 Knoten oder eingeschränkte Umgebungen). */
export function fallbackLayeredLayout(nodes: FoundationNodeData[]): Map<string, NodeLayout> {
  const byLayer = new Map<number, FoundationNodeData[]>();
  for (const n of nodes) {
    const arr = byLayer.get(n.layer) ?? [];
    arr.push(n);
    byLayer.set(n.layer, arr);
  }
  const layers = [...byLayer.keys()].sort((a, b) => b - a);
  const out = new Map<string, NodeLayout>();
  let y = 12;
  for (const layer of layers) {
    const row = byLayer.get(layer)!;
    const sizes = row.map((n) => estimateNodeSize(n.term, nodeBadgeWidth(n)));
    const totalW = sizes.reduce((sum, s) => sum + s.width, 0) + Math.max(0, row.length - 1) * 18;
    let x = -totalW / 2;
    let maxH = 35;
    row.forEach((n, idx) => {
      const sz = sizes[idx]!;
      out.set(n.id, { x, y, width: sz.width, height: sz.height });
      x += sz.width + 16;
      maxH = Math.max(maxH, sz.height);
    });
    y += maxH + 12;
  }
  return out;
}

/** Berechnet das kreuzungsarme orthogonale Layered-Layout inkl. Port-Verteilung über ELK im Web Worker. */
export async function computeElkLayout(
  nodes: FoundationNodeData[],
  edges: FoundationEdgeData[],
): Promise<ElkLayoutResult> {
  if (!nodes.length) return { nodes: new Map(), edgeSections: new Map() };
  // Einzelner Zielknoten braucht keinen Worker-Roundtrip → 0ms sofort sichtbar
  if (nodes.length === 1) return { nodes: fallbackLayeredLayout(nodes), edgeSections: new Map() };

  const elk = getElk();
  if (!elk) return { nodes: fallbackLayeredLayout(nodes), edgeSections: new Map() };

  const nodeIds = new Set(nodes.map((n) => n.id));
  const sizes = new Map(nodes.map((n) => [n.id, estimateNodeSize(n.term, nodeBadgeWidth(n))]));

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'UP',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.crossingMinimization.greedySwitch.type': 'TWO_SIDED',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.thoroughness': '25',
      'elk.spacing.nodeNode': '14',
      'elk.layered.spacing.nodeNodeBetweenLayers': '10',
      'elk.spacing.edgeNode': '10',
      'elk.layered.spacing.edgeNodeBetweenLayers': '8',
      'elk.spacing.edgeEdge': '6',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '6',
      'elk.padding': '[top=4,left=6,bottom=4,right=6]',
    },
    children: nodes.map((n) => {
      const sz = sizes.get(n.id)!;
      return { id: n.id, width: sz.width, height: sz.height };
    }),
    edges: edges
      .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
      .map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
      })),
  };

  try {
    const result = await elk.layout(graph);
    const out = new Map<string, NodeLayout>();
    for (const child of result.children ?? []) {
      const sz = sizes.get(child.id) ?? { width: 210, height: 38 };
      out.set(child.id, {
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? sz.width,
        height: child.height ?? sz.height,
      });
    }
    const edgeSections = new Map<string, EdgeSection>();
    for (const edge of result.edges ?? []) {
      const sec = edge.sections?.[0];
      if (sec?.startPoint && sec.endPoint) {
        edgeSections.set(edge.id, {
          startPoint: sec.startPoint,
          bendPoints: sec.bendPoints,
          endPoint: sec.endPoint,
        });
      }
    }
    if (out.size === nodes.length) return { nodes: out, edgeSections };
  } catch {
    /* Fallback unten */
  }
  return { nodes: fallbackLayeredLayout(nodes), edgeSections: new Map() };
}

/** Wandelt einen orthogonalen ELK-Kantenpfad in einen weich abgerundeten SVG-Pfad um. */
export function buildRoundedOrthogonalPath(section: EdgeSection, radius = 8): string {
  const raw: EdgePoint[] = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
  const pts: EdgePoint[] = [];
  for (const p of raw) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= 0.5) {
      pts.push({ x: p.x, y: p.y });
    }
  }
  if (pts.length < 2) return '';

  // Endpunkt leicht nach außen (unten) versetzen, damit die Pfeilspitze nicht in den Knotenrahmen ragt
  const last = pts[pts.length - 1]!;
  const beforeLast = pts[pts.length - 2]!;
  if (beforeLast.y > last.y && Math.abs(beforeLast.x - last.x) < 1) {
    pts[pts.length - 1] = { x: last.x, y: last.y + 1.5 };
  }

  let d = `M ${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1]!;
    const curr = pts[i]!;
    const next = pts[i + 1]!;
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const d1 = Math.hypot(dx1, dy1);
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const d2 = Math.hypot(dx2, dy2);

    if (d1 < 1 || d2 < 1) {
      d += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      continue;
    }

    const r = Math.min(radius, d1 / 2, d2 / 2);
    const p1x = curr.x - (dx1 / d1) * r;
    const p1y = curr.y - (dy1 / d1) * r;
    const p2x = curr.x + (dx2 / d2) * r;
    const p2y = curr.y + (dy2 / d2) * r;
    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }

  const end = pts[pts.length - 1]!;
  d += ` L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  return d;
}
