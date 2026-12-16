import type { Question } from '@lernquest/shared';
import {
  analyzeGraph,
  parseMermaidGraph,
  type GraphAnalysis,
  type GraphData,
  type GraphNode,
} from '../graphlab/graph.ts';

export type GraphPathQuestionMatch = {
  mermaid: string;
  startId: string;
  targetId: string;
  graph: GraphData;
  analysis: GraphAnalysis;
};

const DISTANCE_INTENT_RE =
  /(?:\bdistanz\b|\bdistance\b|kürzeste[rn]?\s+(?:gerichtete[rn]?\s+)?(?:weg|pfad)|shortest\s+(?:directed\s+)?path)/i;
const FORBIDDEN_INTENT_RE =
  /(?:längste[rn]?|longest|schaltkreis|gatter|circuit|gate|zustand|state\s*machine|hasse|zyklus|cycle|relationale[ns]?\s+produkt)/i;
const PAIR_RE =
  /(?:\bvon|\bfrom)\s+\$?([A-Za-z0-9_]+)\$?\s+(?:nach|zu|to)\s+\$?([A-Za-z0-9_]+)\$?/i;
const MERMAID_FENCE_RE = /```mermaid[ \t]*\n([\s\S]+?)\n?```/;

/** Parst den Zahlenwert einer Antwortoption wie `"2"`, `"$2$"` oder `"2 Kanten"`. */
export function parseOptionDistance(text: string): number | null {
  const cleaned = text
    .replace(/\$/g, '')
    .replace(/\b(?:kanten?|edges?|schritte?)\b/gi, '')
    .trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) ? n : null;
}

/** Findet die Antwortoption, die exakt zur Kantenanzahl `distance` passt. */
export function findOptionForDistance(
  options: readonly Question['options'][number][],
  distance: number,
): Question['options'][number] | null {
  if (!Number.isInteger(distance) || distance < 0) return null;
  const matches = options.filter((o) => parseOptionDistance(o.text) === distance);
  return matches.length === 1 ? matches[0]! : null;
}

function resolveNode(nodes: readonly GraphNode[], token: string): GraphNode | null {
  const exact = nodes.find((n) => n.id === token || n.label === token);
  if (exact) return exact;
  const lower = token.toLowerCase();
  const ci = nodes.filter((n) => n.id.toLowerCase() === lower || n.label.toLowerCase() === lower);
  return ci.length === 1 ? ci[0]! : null;
}

function extractMermaidSource(q: Pick<Question, 'prompt' | 'context'>): string | null {
  if (q.context) {
    if (q.context.type !== 'mermaid' || (q.context.frames?.length ?? 0) > 0) return null;
    return q.context.content;
  }
  const m = MERMAID_FENCE_RE.exec(q.prompt);
  return m ? m[1]!.trim() : null;
}

/**
 * Strenge Erkennung für interaktive Graph-Aufgaben (`GraphPathTask`):
 * Nur `diagram`-Fragen nach Distanz / kürzestem Weg zwischen zwei Knoten mit ungewichteter,
 * vom Graph-Lab-Parser verstandener Mermaid-Quelle, deren kürzeste Distanz eindeutig auf die richtige Option passt.
 */
export function detectGraphPathQuestion(
  q: Pick<Question, 'type' | 'prompt' | 'context' | 'options' | 'correct'>,
): GraphPathQuestionMatch | null {
  if (q.type !== 'diagram' || q.correct.length !== 1 || q.options.length < 2) return null;
  if (!DISTANCE_INTENT_RE.test(q.prompt) || FORBIDDEN_INTENT_RE.test(q.prompt)) return null;

  const pair = PAIR_RE.exec(q.prompt);
  if (!pair) return null;
  const startToken = pair[1]!;
  const targetToken = pair[2]!;

  const mermaid = extractMermaidSource(q);
  if (!mermaid) return null;

  const lines = mermaid
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));
  if (!lines.length || !/^(?:flowchart|graph)\b/i.test(lines[0]!)) return null;
  if (lines.some((l) => /^(?:subgraph|classDef|class|style|linkStyle|click)\b/i.test(l))) return null;

  const rawParsed = parseMermaidGraph(mermaid);
  if (rawParsed.nodes.length < 2 || rawParsed.edges.length < 1) return null;
  if (rawParsed.edges.some((e) => Boolean(e.label?.trim()))) return null;

  const startNode = resolveNode(rawParsed.nodes, startToken);
  const targetNode = resolveNode(rawParsed.nodes, targetToken);
  if (!startNode || !targetNode || startNode.id === targetNode.id) return null;

  const graph = parseMermaidGraph(mermaid, { startId: startNode.id, targetId: targetNode.id });
  const analysis = analyzeGraph(graph);
  if (!analysis.isReachable) return null;

  const expectedOption = findOptionForDistance(q.options, analysis.distance);
  if (!expectedOption || expectedOption.id !== q.correct[0]) return null;

  return {
    mermaid,
    startId: startNode.id,
    targetId: targetNode.id,
    graph,
    analysis,
  };
}

/** Erzeugt den Link ins Graph-Labor mit exakt diesem Graphen. */
export function graphPlaygroundHref(match: Pick<GraphPathQuestionMatch, 'mermaid' | 'startId' | 'targetId'>): string {
  const params = new URLSearchParams({
    mermaid: match.mermaid,
    start: match.startId,
    target: match.targetId,
  });
  return `/labs/graph?${params.toString()}`;
}
