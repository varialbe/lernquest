import { MODULE_ID_RE, type KnowledgeKind, type ModuleId } from '@lernquest/shared';
import type { IndexedSearchDoc, SearchDocKind, SearchIndex } from './engine.ts';

/**
 * localStorage-Schlüssel für zuletzt über die globale Suche (oder Wissenssammlung)
 * angesehene Einträge.
 *
 * Gespeichertes JSON-Format unter `lq.recentEntries`:
 * ```json
 * [
 *   {
 *     "id": "ds-15-k19",
 *     "module": "XKQPWMNB",
 *     "term": "Distanz",
 *     "kind": "entry",
 *     "entryKind": "definition",
 *     "lecture": "Kapitel 15 · Graphen",
 *     "href": "/wissen?m=XKQPWMNB&e=xkqpwmnb-15-k19",
 *     "graphHref": "/wissen?m=XKQPWMNB&view=graph&e=xkqpwmnb-15-k19",
 *     "at": 1765840000000
 *   }
 * ]
 * ```
 * Maximal 8 Einträge, absteigend nach `at` sortiert (neuester zuerst).
 * Beim Laden werden ältere/minimale Einträge (`{ id, at }` oder reine String-IDs,
 * inkl. Fallback aus `lq.knowledge.recent`) anhand des Suchindex angereichert.
 */
export const RECENT_ENTRIES_KEY = 'lq.recentEntries';
const LEGACY_KNOWLEDGE_RECENT_KEY = 'lq.knowledge.recent';
const MAX_RECENT_ENTRIES = 8;

export type RecentSearchEntry = {
  id: string;
  module: ModuleId | null;
  term: string;
  kind: SearchDocKind;
  entryKind?: KnowledgeKind;
  lecture?: string;
  href: string;
  graphHref?: string;
  at: number;
};

const VALID_KINDS = new Set<SearchDocKind>(['entry', 'lecture', 'level', 'page']);

function readJsonArray(key: string): unknown[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecentEntries(items: RecentSearchEntry[]): void {
  try {
    localStorage.setItem(RECENT_ENTRIES_KEY, JSON.stringify(items));
  } catch {
    /* privater Modus / ohne localStorage */
  }
}

function isModuleId(value: unknown): value is ModuleId {
  return typeof value === 'string' && MODULE_ID_RE.test(value);
}

function inferModuleFromId(id: string): ModuleId | null {
  const prefix = id.split('-')[0]?.toUpperCase();
  return isModuleId(prefix) ? prefix : null;
}

/** Lädt und normalisiert `lq.recentEntries` (inkl. Fallback auf `lq.knowledge.recent`). */
export function loadRecentSearchEntries(index?: SearchIndex): RecentSearchEntry[] {
  const rawPrimary = readJsonArray(RECENT_ENTRIES_KEY);
  const rawLegacy = readJsonArray(LEGACY_KNOWLEDGE_RECENT_KEY);

  const byId = new Map<string, RecentSearchEntry>();

  const ingest = (raw: unknown, fallbackTimestamp: number) => {
    if (typeof raw === 'string' && raw.trim()) {
      const id = raw.trim();
      const doc = index?.byItemId.get(id) ?? index?.byId.get(id);
      if (doc) {
        if (!byId.has(doc.itemId)) {
          byId.set(doc.itemId, docToRecent(doc, fallbackTimestamp));
        }
        return;
      }
      const mod = inferModuleFromId(id);
      if (mod && !byId.has(id)) {
        byId.set(id, {
          id,
          module: mod,
          term: id,
          kind: 'entry',
          href: `/wissen?m=${mod}&e=${encodeURIComponent(id)}`,
          graphHref: `/wissen?m=${mod}&view=graph&e=${encodeURIComponent(id)}`,
          at: fallbackTimestamp,
        });
      }
      return;
    }

    if (!raw || typeof raw !== 'object') return;
    const obj = raw as Record<string, unknown>;
    if (obj.kind === 'lab') return;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!rawId) return;
    const at = typeof obj.at === 'number' && Number.isFinite(obj.at) ? obj.at : fallbackTimestamp;

    // Gegen aktuellen Index auflösen, damit Titel/Route stets zur aktiven Sprache passen
    const doc = index?.byItemId.get(rawId) ?? index?.byId.get(rawId);
    if (doc) {
      const prev = byId.get(doc.itemId);
      if (!prev || at > prev.at) {
        byId.set(doc.itemId, docToRecent(doc, at));
      }
      return;
    }

    const term = typeof obj.term === 'string' && obj.term.trim() ? obj.term.trim() : '';
    const href = typeof obj.href === 'string' && obj.href.startsWith('/') ? obj.href : '';
    const mod = isModuleId(obj.module) ? obj.module : inferModuleFromId(rawId);
    const kind: SearchDocKind = VALID_KINDS.has(obj.kind as SearchDocKind) ? (obj.kind as SearchDocKind) : 'entry';

    if (term && href) {
      const prev = byId.get(rawId);
      if (!prev || at > prev.at) {
        byId.set(rawId, {
          id: rawId,
          module: mod,
          term,
          kind,
          entryKind: typeof obj.entryKind === 'string' ? (obj.entryKind as KnowledgeKind) : undefined,
          lecture: typeof obj.lecture === 'string' ? obj.lecture : undefined,
          href,
          graphHref: typeof obj.graphHref === 'string' && obj.graphHref.startsWith('/') ? obj.graphHref : undefined,
          at,
        });
      }
      return;
    }

    // Minimal-Eintrag `{ id, at }` ohne Index (z. B. während des Ladens): erst anzeigen, wenn Index aufgelöst ist
  };

  rawPrimary.forEach((item, i) => ingest(item, Date.now() - i));
  rawLegacy.forEach((item, i) => ingest(item, i));

  return [...byId.values()]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_RECENT_ENTRIES);
}

export function docToRecent(doc: IndexedSearchDoc, at = Date.now()): RecentSearchEntry {
  return {
    id: doc.itemId,
    module: doc.module,
    term: doc.title,
    kind: doc.kind,
    entryKind: doc.entryKind,
    lecture: doc.lecture,
    href: doc.href,
    graphHref: doc.graphHref,
    at,
  };
}

/** Speichert einen ausgewählten Treffer in `lq.recentEntries` (neuester zuerst, max. 8). */
export function recordRecentSearchEntry(doc: IndexedSearchDoc, now = Date.now()): RecentSearchEntry[] {
  const existing = readJsonArray(RECENT_ENTRIES_KEY);
  const cleaned: RecentSearchEntry[] = [];
  for (const raw of existing) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    if (obj.kind === 'lab') continue;
    if (typeof obj.id !== 'string' || obj.id === doc.itemId) continue;
    if (typeof obj.term !== 'string' || typeof obj.href !== 'string') continue;
    cleaned.push({
      id: obj.id,
      module: isModuleId(obj.module) ? obj.module : null,
      term: obj.term,
      kind: VALID_KINDS.has(obj.kind as SearchDocKind) ? (obj.kind as SearchDocKind) : 'entry',
      entryKind: typeof obj.entryKind === 'string' ? (obj.entryKind as KnowledgeKind) : undefined,
      lecture: typeof obj.lecture === 'string' ? obj.lecture : undefined,
      href: obj.href,
      graphHref: typeof obj.graphHref === 'string' ? obj.graphHref : undefined,
      at: typeof obj.at === 'number' ? obj.at : 0,
    });
  }
  const next = [docToRecent(doc, now), ...cleaned].slice(0, MAX_RECENT_ENTRIES);
  writeRecentEntries(next);
  return next;
}
