import {
  buildLearningPaths,
  canonicalEntryId,
  type KnowledgeEntryState,
  type KnowledgeEntryStateValue,
  type KnowledgeEntryView,
  type KnowledgeModuleResponse,
  type PrereqType,
} from '@lernquest/shared';

export type KnowledgeUnit = KnowledgeModuleResponse['units'][number];

export type IndexedKnowledgeEntry = {
  id: string;
  entry: KnowledgeEntryView;
  unit: KnowledgeUnit;
  unitId: string;
  unitNumber: number;
  unitTitle: string;
  order: number;
};

export type DependentLink = {
  id: string;
  term: string;
  unitId: string;
  unitNumber: number;
  type: PrereqType;
  why: string;
};

export type ModuleKnowledgeIndex = {
  units: KnowledgeUnit[];
  byId: Map<string, IndexedKnowledgeEntry>;
  aliases: Record<string, string>;
  masteredIds: Set<string>;
  entryStates: Record<string, KnowledgeEntryState>;
  /** Kanonische Eintrags-ID → abhängige Einträge (sortiert nach Vorlesung & Reihenfolge) */
  usedBy: Map<string, DependentLink[]>;
};

/** Baut den Modul-Index inkl. umgekehrter Kanten ("Baut darauf auf") und Alias-Auflösung. */
export function buildModuleIndex(data: KnowledgeModuleResponse): ModuleKnowledgeIndex {
  const byId = new Map<string, IndexedKnowledgeEntry>();
  const aliases = data.aliases ?? {};
  const masteredIds = new Set<string>((data.masteredEntryIds ?? []).map((id) => canonicalEntryId(id, aliases)));
  const entryStates = data.entryStates ?? {};

  for (const unit of data.units) {
    unit.entries.forEach((entry, order) => {
      byId.set(entry.id, {
        id: entry.id,
        entry,
        unit,
        unitId: unit.unitId,
        unitNumber: unit.unitNumber,
        unitTitle: unit.unitTitle,
        order,
      });
    });
  }

  const usedByRaw = new Map<string, Map<string, DependentLink>>();
  for (const item of byId.values()) {
    for (const link of item.entry.requires) {
      if (link.type !== 'essential' && link.type !== 'background') continue;
      const targetCanon = canonicalEntryId(link.id, aliases);
      const dependentCanon = canonicalEntryId(item.id, aliases);
      if (targetCanon === dependentCanon || !byId.has(targetCanon)) continue;
      let inner = usedByRaw.get(targetCanon);
      if (!inner) {
        inner = new Map();
        usedByRaw.set(targetCanon, inner);
      }
      const existing = inner.get(item.id);
      if (!existing || (existing.type === 'background' && link.type === 'essential')) {
        inner.set(item.id, {
          id: item.id,
          term: item.entry.term,
          unitId: item.unitId,
          unitNumber: item.unitNumber,
          type: link.type,
          why: link.why,
        });
      }
    }
  }

  const usedBy = new Map<string, DependentLink[]>();
  for (const [key, map] of usedByRaw) {
    const sorted = [...map.values()].sort((a, b) => {
      const ia = byId.get(a.id);
      const ib = byId.get(b.id);
      return a.unitNumber - b.unitNumber || (ia?.order ?? 0) - (ib?.order ?? 0);
    });
    usedBy.set(key, sorted);
  }

  return { units: data.units, byId, aliases, masteredIds, entryStates, usedBy };
}

export type PopularEntryItem = {
  item: IndexedKnowledgeEntry;
  dependentCount: number;
};

/** Begriffe mit den meisten abhängigen Einträgen in der gewählten Vorlesung (oder im Modul). */
export function getPopularEntries(index: ModuleKnowledgeIndex, unitId: string | null, limit = 8): PopularEntryItem[] {
  const candidates: PopularEntryItem[] = [];
  for (const item of index.byId.values()) {
    if (unitId && item.unitId !== unitId) continue;
    const canon = canonicalEntryId(item.id, index.aliases);
    if (canon !== item.id && index.byId.has(canon)) continue;
    const dependents = index.usedBy.get(canon) ?? [];
    const dependentCount = dependents.length;
    if (dependentCount > 0) candidates.push({ item, dependentCount });
  }
  candidates.sort(
    (a, b) =>
      b.dependentCount - a.dependentCount ||
      a.item.unitNumber - b.item.unitNumber ||
      a.item.order - b.item.order,
  );
  if (candidates.length > 0) return candidates.slice(0, limit);

  // Fallback nur falls noch gar keine Kanten existieren: Einträge der Vorlesung ehrlich mit 0 anzeigen
  const fallback: PopularEntryItem[] = [];
  for (const item of index.byId.values()) {
    if (unitId && item.unitId !== unitId) continue;
    fallback.push({ item, dependentCount: 0 });
  }
  return fallback.slice(0, limit);
}

export type NodeMasteryVisual = 'target' | 'known' | 'uncertain' | 'untested';

export type FoundationNodeData = {
  id: string;
  term: string;
  unitId: string;
  unitNumber: number;
  unitTitle: string;
  kind: KnowledgeEntryView['kind'];
  short: string;
  isTarget: boolean;
  isBackground: boolean;
  /** Beherrscht / bekannt laut Lernstand (Karten Box 6, entryStates) oder lokaler Markierung */
  isKnown: boolean;
  /** True, wenn ausschließlich bzw. aktiv über den lokalen „Kenne ich“-Schalter markiert */
  isSelfMarked: boolean;
  /** Zustand aus den Server-Daten */
  serverState: KnowledgeEntryStateValue;
  /** Visueller Hauptzustand */
  visualState: NodeMasteryVisual;
  /** Topologische Ebene: 1 = tiefste Grundlage, maxDepth = Ziel */
  layer: number;
  /** Schritt bei gestaffelter Entfaltung: 0 = Ziel allein, 1 = erste Ebene darunter, … */
  revealStep: number;
};

export type FoundationEdgeData = {
  id: string;
  /** Voraussetzung (unten) */
  source: string;
  /** Abhängiger Begriff (oben) */
  target: string;
  type: 'essential' | 'background';
  why: string;
};

export type FoundationGraphData = {
  targetId: string;
  coreCount: number;
  coreDepth: number;
  backgroundCount: number;
  extendedDepth: number;
  activeDepth: number;
  maxRevealStep: number;
  hiddenKnownCount: number;
  nodes: FoundationNodeData[];
  edges: FoundationEdgeData[];
  nodeById: Map<string, FoundationNodeData>;
};

export function resolveEntryKnowledgeStatus(
  id: string,
  index: ModuleKnowledgeIndex,
  localKnownIds: Set<string>,
): { serverState: KnowledgeEntryStateValue; isKnown: boolean; isSelfMarked: boolean } {
  const canon = canonicalEntryId(id, index.aliases);
  const rawState = index.entryStates[id]?.state ?? index.entryStates[canon]?.state;
  const isMastered = index.masteredIds.has(canon) || index.masteredIds.has(id);
  const serverState: KnowledgeEntryStateValue = isMastered ? 'known' : (rawState ?? 'untested');
  const isSelfMarked = localKnownIds.has(canon) || localKnownIds.has(id);
  const isKnown = serverState === 'known' || isSelfMarked;
  return { serverState, isKnown, isSelfMarked };
}

/**
 * Erzeugt das vollständige Graph-Modell aus `buildLearningPaths` + `requires` + Aliasen.
 * Es werden ausschließlich tatsächlich vorhandene Beziehungen verwendet.
 */
export function buildFoundationGraph(
  targetId: string,
  index: ModuleKnowledgeIndex,
  options: { includeBackground: boolean; hideKnown: boolean; localKnownIds: Set<string> },
): FoundationGraphData | null {
  if (!index.byId.has(targetId)) return null;

  const canonicalTarget = canonicalEntryId(targetId, index.aliases);
  const resolvedTarget = index.byId.has(canonicalTarget) ? canonicalTarget : targetId;

  const pathEntries = [...index.byId.values()].map((item) => ({
    id: item.id,
    unitNumber: item.unitNumber,
    order: item.order,
    requires: item.entry.requires,
  }));

  const paths = buildLearningPaths(resolvedTarget, pathEntries, index.aliases);
  const coreCount = Math.max(0, paths.core.ids.length - 1);
  const coreDepth = paths.core.depth;
  const backgroundCount = paths.extended.backgroundIds.length;
  const extendedDepth = paths.extended.depth;

  const activeIds = options.includeBackground ? paths.extended.ids : paths.core.ids;
  const activeSet = new Set(activeIds);
  const backgroundSet = new Set(paths.extended.backgroundIds);
  const allowedType = (type: PrereqType) => type === 'essential' || (options.includeBackground && type === 'background');

  // Topologische Ebene (1 = Fundament, maxLayer = Ziel) für ebenenweise Entfaltung
  const layerMap = new Map<string, number>();
  for (const id of activeIds) {
    const item = index.byId.get(id);
    if (!item) continue;
    const prereqLayers = item.entry.requires
      .filter((l) => allowedType(l.type))
      .map((l) => canonicalEntryId(l.id, index.aliases))
      .filter((pid) => pid !== id && activeSet.has(pid))
      .map((pid) => layerMap.get(pid) ?? 0);
    layerMap.set(id, (prereqLayers.length ? Math.max(...prereqLayers) : 0) + 1);
  }
  const activeDepth = Math.max(1, ...layerMap.values());
  const targetLayer = layerMap.get(resolvedTarget) ?? activeDepth;

  let hiddenKnownCount = 0;
  const visibleIds: string[] = [];
  for (const id of activeIds) {
    if (!index.byId.has(id)) continue;
    const status = resolveEntryKnowledgeStatus(id, index, options.localKnownIds);
    if (options.hideKnown && id !== resolvedTarget && status.isKnown) {
      hiddenKnownCount++;
      continue;
    }
    visibleIds.push(id);
  }
  const visibleSet = new Set(visibleIds);

  const nodes: FoundationNodeData[] = visibleIds.map((id) => {
    const item = index.byId.get(id)!;
    const isTarget = id === resolvedTarget;
    const isBackground = backgroundSet.has(id);
    const { serverState, isKnown, isSelfMarked } = resolveEntryKnowledgeStatus(id, index, options.localKnownIds);
    const visualState: NodeMasteryVisual = isTarget
      ? 'target'
      : isKnown
        ? 'known'
        : serverState === 'uncertain'
          ? 'uncertain'
          : 'untested';
    const layer = layerMap.get(id) ?? 1;
    const revealStep = isTarget ? 0 : Math.max(1, targetLayer - layer);
    return {
      id,
      term: item.entry.term,
      unitId: item.unitId,
      unitNumber: item.unitNumber,
      unitTitle: item.unitTitle,
      kind: item.entry.kind,
      short: item.entry.short,
      isTarget,
      isBackground,
      isKnown,
      isSelfMarked,
      serverState,
      visualState,
      layer,
      revealStep,
    };
  });

  // Kanten nur zwischen sichtbaren Knoten, dedupliziert (essential > background)
  const edgeMap = new Map<string, FoundationEdgeData>();
  for (const dependentId of visibleIds) {
    const item = index.byId.get(dependentId)!;
    for (const link of item.entry.requires) {
      if (!allowedType(link.type)) continue;
      const prereqId = canonicalEntryId(link.id, index.aliases);
      if (prereqId === dependentId || !visibleSet.has(prereqId)) continue;
      const edgeKey = `${prereqId}->${dependentId}`;
      const existing = edgeMap.get(edgeKey);
      if (!existing || (existing.type === 'background' && link.type === 'essential')) {
        edgeMap.set(edgeKey, {
          id: edgeKey,
          source: prereqId,
          target: dependentId,
          type: link.type === 'background' ? 'background' : 'essential',
          why: link.why,
        });
      }
    }
  }

  const edges = [...edgeMap.values()];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const maxRevealStep = nodes.reduce((max, n) => Math.max(max, n.revealStep), 0);

  return {
    targetId: resolvedTarget,
    coreCount,
    coreDepth,
    backgroundCount,
    extendedDepth,
    activeDepth,
    maxRevealStep,
    hiddenKnownCount,
    nodes,
    edges,
    nodeById,
  };
}

/**
 * Berechnet den hervorgehobenen Abhängigkeitspfad für Hover/Fokus auf einem Knoten:
 * alle Voraussetzungen dieses Knotens (abwärts) sowie alle Pfade zum Ziel (aufwärts).
 */
export function computeDependencyHighlight(
  focusNodeId: string | null,
  edges: FoundationEdgeData[],
): { activeNodeIds: Set<string>; activeEdgeIds: Set<string> } {
  const activeNodeIds = new Set<string>();
  const activeEdgeIds = new Set<string>();
  if (!focusNodeId) return { activeNodeIds, activeEdgeIds };

  activeNodeIds.add(focusNodeId);

  // Voraussetzungen von focusNodeId (Kanten mit target === cur)
  const downQueue = [focusNodeId];
  const downSeen = new Set<string>([focusNodeId]);
  while (downQueue.length) {
    const cur = downQueue.shift()!;
    for (const edge of edges) {
      if (edge.target === cur) {
        activeEdgeIds.add(edge.id);
        activeNodeIds.add(edge.source);
        if (!downSeen.has(edge.source)) {
          downSeen.add(edge.source);
          downQueue.push(edge.source);
        }
      }
    }
  }

  // Abhängige von focusNodeId bis zum Ziel (Kanten mit source === cur)
  const upQueue = [focusNodeId];
  const upSeen = new Set<string>([focusNodeId]);
  while (upQueue.length) {
    const cur = upQueue.shift()!;
    for (const edge of edges) {
      if (edge.source === cur) {
        activeEdgeIds.add(edge.id);
        activeNodeIds.add(edge.target);
        if (!upSeen.has(edge.target)) {
          upSeen.add(edge.target);
          upQueue.push(edge.target);
        }
      }
    }
  }

  return { activeNodeIds, activeEdgeIds };
}

export type NodeReasonItem = {
  otherId: string;
  otherTerm: string;
  otherUnitNumber: number;
  type: 'essential' | 'background';
  why: string;
};

/** Liefert die echten `why`-Begründungen im aktiven Graph ("Warum brauche ich das?" + direkte Voraussetzungen). */
export function getNodeReasons(
  nodeId: string,
  graph: FoundationGraphData,
): { usedFor: NodeReasonItem[]; requires: NodeReasonItem[] } {
  const usedFor: NodeReasonItem[] = [];
  const requires: NodeReasonItem[] = [];

  for (const edge of graph.edges) {
    if (edge.source === nodeId) {
      const other = graph.nodeById.get(edge.target);
      if (other) {
        usedFor.push({
          otherId: other.id,
          otherTerm: other.term,
          otherUnitNumber: other.unitNumber,
          type: edge.type,
          why: edge.why,
        });
      }
    }
    if (edge.target === nodeId) {
      const other = graph.nodeById.get(edge.source);
      if (other) {
        requires.push({
          otherId: other.id,
          otherTerm: other.term,
          otherUnitNumber: other.unitNumber,
          type: edge.type,
          why: edge.why,
        });
      }
    }
  }

  return { usedFor, requires };
}
