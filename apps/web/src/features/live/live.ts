import { isCorrect, type LiveQuestion, type LiveResult, type QuestionContext } from '@lernquest/shared';
import { analyzeGraph, parseMermaidGraph, type GraphAnalysis, type GraphData, type GraphNode } from '../graphlab/graph.ts';

export const PRESET_SHORTEST_PATH_ID = 'ds-15-l3-q07';
export const PRESET_SHORTEST_PATH_LEVEL = 'ds-15-l3';
export const DEFAULT_DURATION_SEC = 20;
export const DURATION_OPTIONS = [15, 20, 30, 45, 60] as const;
export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function normalizeBasePath(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

export function buildJoinUrl(origin: string, baseUrl: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const base = normalizeBasePath(baseUrl);
  return `${cleanOrigin}${base}live/${code}`;
}

export function formatJoinDisplay(origin: string, baseUrl: string, code: string): string {
  return buildJoinUrl(origin, baseUrl, code).replace(/^https?:\/\//i, '');
}

export function normalizeRoomCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^\d{6}$/.test(code);
}

export function formatCodeSpaced(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

/** Löst den Raumcode aus `/live/:code`, `/live/join?code=…` oder `/live?code=…` auf. */
export function resolveLiveJoinCode(paramCode: string | undefined, search: string): string {
  const raw = paramCode?.trim() ?? '';
  const queryCode = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('code')?.trim() ?? '';
  if (!raw || raw.toLowerCase() === 'join') return queryCode;
  return raw;
}

export function computeClockOffset(serverTime: number, localNow = Date.now()): number {
  return serverTime - localNow;
}

export function computeRemainingMs(deadline: number | null, clockOffset: number, localNow = Date.now()): number {
  if (deadline === null) return 0;
  return Math.max(0, deadline - (localNow + clockOffset));
}

export function remainingSeconds(deadline: number | null, clockOffset: number, localNow = Date.now()): number {
  return Math.ceil(computeRemainingMs(deadline, clockOffset, localNow) / 1000);
}

export function isSimpleGraphMermaid(code: string): boolean {
  const trimmed = code.trim();
  if (!/^(?:flowchart|graph)\s+/i.test(trimmed)) return false;
  // Flowcharts mit Entscheidungsrauten ({…}), Subgraphen oder Styling rendern wir über Mermaid.
  if (/\{[^}]*\}/.test(trimmed)) return false;
  if (/^\s*(?:subgraph|classDef|class|style|linkStyle|click)\b/im.test(trimmed)) return false;
  if (/:::/.test(trimmed)) return false;
  return true;
}

function findGraphNode(nodes: GraphNode[], token: string): GraphNode | undefined {
  const clean = token.trim();
  return (
    nodes.find((n) => n.id === clean || n.label === clean) ??
    nodes.find((n) => n.id.toLowerCase() === clean.toLowerCase() || n.label.toLowerCase() === clean.toLowerCase())
  );
}

export function extractShortestPathEndpoints(
  prompt: string,
  nodes: GraphNode[],
): { startId: string; targetId: string } | null {
  const isShortestPrompt = /distanz|distance|kürzest|shortest|teleporter|\bd\s*\(/i.test(prompt);
  if (!isShortestPrompt) return null;

  const patterns = [
    /(?:von|from)\s+[`*$]*([A-Za-z0-9_-]+)[`*$]*\s+(?:nach|zu|bis|to)\s+[`*$]*([A-Za-z0-9_-]+)[`*$]*/i,
    /(?:bei|at)\s+[`*$]*([A-Za-z0-9_-]+)[`*$]*[^.\n]*?\b(?:zu|nach|to)\s+[`*$]*([A-Za-z0-9_-]+)[`*$]*/i,
  ];
  for (const rx of patterns) {
    const m = rx.exec(prompt);
    if (m) {
      const start = findGraphNode(nodes, m[1]!);
      const target = findGraphNode(nodes, m[2]!);
      if (start && target && start.id !== target.id) {
        return { startId: start.id, targetId: target.id };
      }
    }
  }

  const sNode = findGraphNode(nodes, 's');
  const tNode = findGraphNode(nodes, 't');
  if (sNode && tNode) {
    return { startId: sNode.id, targetId: tNode.id };
  }
  return null;
}

export interface LiveGraphParsed {
  graph: GraphData;
  analysis: GraphAnalysis;
  hasShortestPath: boolean;
}

export function parseLiveGraphContext(
  context: QuestionContext | undefined,
  prompt: string,
): LiveGraphParsed | null {
  if (!context || context.type !== 'mermaid') return null;
  if (!isSimpleGraphMermaid(context.content)) return null;

  const preview = parseMermaidGraph(context.content, { startId: null, targetId: null });
  if (preview.nodes.length === 0) return null;

  const endpoints = extractShortestPathEndpoints(prompt, preview.nodes);
  const graph = endpoints
    ? parseMermaidGraph(context.content, { startId: endpoints.startId, targetId: endpoints.targetId })
    : preview;
  const analysis = analyzeGraph(graph);
  const hasShortestPath = Boolean(endpoints && analysis.isReachable && analysis.shortestPaths.length > 0);
  return { graph, analysis, hasShortestPath };
}

export interface GuestRoundEvaluation {
  answered: boolean;
  isCorrect: boolean;
  selectedSet: Set<string>;
  correctSet: Set<string>;
}

export function evaluateGuestRound(
  result: LiveResult,
  selected: readonly string[],
): GuestRoundEvaluation {
  const answered = selected.length > 0;
  return {
    answered,
    isCorrect: answered && isCorrect(result.correctOptionIds, selected),
    selectedSet: new Set(selected),
    correctSet: new Set(result.correctOptionIds),
  };
}

export interface DistributionBar {
  optionId: string;
  count: number;
  pct: number;
  isCorrect: boolean;
}

export function distributionStats(
  options: LiveQuestion['options'],
  result: LiveResult,
): DistributionBar[] {
  const countMap = new Map(result.distribution.map((d) => [d.optionId, d.count]));
  const total = result.distribution.reduce((sum, d) => sum + d.count, 0);
  const correctSet = new Set(result.correctOptionIds);
  return options.map((opt) => {
    const count = countMap.get(opt.id) ?? 0;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return { optionId: opt.id, count, pct, isCorrect: correctSet.has(opt.id) };
  });
}

// ---------- SessionStorage-Persistenz ----------

export interface StoredHostSession {
  code: string;
  hostKey: string;
}

export interface StoredGuestSession {
  code: string;
  playerId: string;
  playerKey: string;
  alias: string;
  answers: Record<number, { selected: string[]; submitted: boolean }>;
}

const HOST_STORAGE_KEY = 'lq.live.host';
const guestStorageKey = (code: string) => `lq.live.guest.${code}`;

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function loadHostSession(storage = defaultStorage()): StoredHostSession | null {
  try {
    const raw = storage?.getItem(HOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredHostSession>;
    if (parsed.code && isValidRoomCode(parsed.code) && typeof parsed.hostKey === 'string' && parsed.hostKey.length >= 32) {
      return { code: parsed.code, hostKey: parsed.hostKey };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveHostSession(session: StoredHostSession, storage = defaultStorage()): void {
  try {
    storage?.setItem(HOST_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* sessionStorage blockiert */
  }
}

export function clearHostSession(storage = defaultStorage()): void {
  try {
    storage?.removeItem(HOST_STORAGE_KEY);
  } catch {
    /* sessionStorage blockiert */
  }
}

export function loadGuestSession(code: string, storage = defaultStorage()): StoredGuestSession | null {
  if (!isValidRoomCode(code)) return null;
  try {
    const raw = storage?.getItem(guestStorageKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredGuestSession>;
    if (
      parsed.code === code &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.playerKey === 'string' &&
      parsed.playerKey.length >= 32 &&
      typeof parsed.alias === 'string'
    ) {
      return {
        code,
        playerId: parsed.playerId,
        playerKey: parsed.playerKey,
        alias: parsed.alias,
        answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGuestSession(session: StoredGuestSession, storage = defaultStorage()): void {
  try {
    storage?.setItem(guestStorageKey(session.code), JSON.stringify(session));
  } catch {
    /* sessionStorage blockiert */
  }
}

export function clearGuestSession(code: string, storage = defaultStorage()): void {
  try {
    storage?.removeItem(guestStorageKey(code));
  } catch {
    /* sessionStorage blockiert */
  }
}
