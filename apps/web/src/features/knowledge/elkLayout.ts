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

let elkSingleton: ElkInstance | null = null;

function getElk(): ElkInstance | null {
  if (typeof Worker === 'undefined') return null;
  if (!elkSingleton) {
    elkSingleton = new ELK({
      workerFactory: () => new Worker(elkWorkerUrl),
    });
  }
  return elkSingleton;
}

/** Schätzt eine kompakte ein- oder zweizeilige Knotengröße für Beamer-Lesbarkeit (≥ 14px effektiv). */
export function estimateNodeSize(term: string, extraBadgeWidth = 0): { width: number; height: number } {
  const clean = plainMath(term).trim();
  const len = clean.length;
  // Breiter für längere Begriffe und optionale Badges (Hintergrund/Ziel/Eigene Angabe)
  const width = Math.max(172, Math.min(360, Math.round(len * 8.1 + 88 + extraBadgeWidth)));
  const textBudget = width - 76 - extraBadgeWidth;
  const charsPerLine = Math.max(14, Math.floor(textBudget / 8.2));
  const lines = len > charsPerLine ? 2 : 1;
  const height = lines > 1 ? 48 : 35;
  return { width, height };
}

function nodeBadgeWidth(n: FoundationNodeData): number {
  let extra = 0;
  if (n.isBackground) extra += 68;
  if (n.isTarget) extra += 34;
  if (!n.isTarget && n.isKnown) extra += n.isSelfMarked ? 92 : 18;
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

/** Berechnet das kreuzungsarme Layered-Layout über ELK im Web Worker (oben Ziel, unten Grundlagen). */
export async function computeElkLayout(
  nodes: FoundationNodeData[],
  edges: FoundationEdgeData[],
): Promise<Map<string, NodeLayout>> {
  if (!nodes.length) return new Map();
  // Einzelner Zielknoten braucht keinen Worker-Roundtrip → 0ms sofort sichtbar
  if (nodes.length === 1) return fallbackLayeredLayout(nodes);

  const elk = getElk();
  if (!elk) return fallbackLayeredLayout(nodes);

  const nodeIds = new Set(nodes.map((n) => n.id));
  const sizes = new Map(nodes.map((n) => [n.id, estimateNodeSize(n.term, nodeBadgeWidth(n))]));

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'UP',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.thoroughness': '10',
      'elk.spacing.nodeNode': '16',
      'elk.layered.spacing.nodeNodeBetweenLayers': '10',
      'elk.spacing.edgeNode': '10',
      'elk.layered.spacing.edgeNodeBetweenLayers': '8',
      'elk.padding': '[top=6,left=8,bottom=6,right=8]',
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
    if (out.size === nodes.length) return out;
  } catch {
    /* Fallback unten */
  }
  return fallbackLayeredLayout(nodes);
}
