const BOOKMARKS_KEY = 'lq.knowledge.bookmarks';
const RECENT_KEY = 'lq.knowledge.recent';
const SELF_KNOWN_KEY = 'lq.knowledge.known';
const MAX_RECENT = 15;

export type RecentKnowledgeItem = { id: string; at: number };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* privater Modus / ohne localStorage */
  }
}

export function loadBookmarks(): string[] {
  const raw = readJson<unknown>(BOOKMARKS_KEY, []);
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

export function toggleBookmark(entryId: string, current = loadBookmarks()): string[] {
  const exists = current.includes(entryId);
  const next = exists ? current.filter((id) => id !== entryId) : [entryId, ...current];
  writeJson(BOOKMARKS_KEY, next);
  return next;
}

export function loadRecentEntries(): RecentKnowledgeItem[] {
  const raw = readJson<unknown>(RECENT_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is RecentKnowledgeItem =>
      !!item && typeof item === 'object' && typeof (item as RecentKnowledgeItem).id === 'string' && typeof (item as RecentKnowledgeItem).at === 'number',
  );
}

export function recordRecentEntry(entryId: string, current = loadRecentEntries(), now = Date.now()): RecentKnowledgeItem[] {
  const filtered = current.filter((item) => item.id !== entryId);
  const next = [{ id: entryId, at: now }, ...filtered].slice(0, MAX_RECENT);
  writeJson(RECENT_KEY, next);
  return next;
}

export function loadSelfKnownIds(): string[] {
  const raw = readJson<unknown>(SELF_KNOWN_KEY, []);
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

export function toggleSelfKnownId(canonicalId: string, current = loadSelfKnownIds()): string[] {
  const exists = current.includes(canonicalId);
  const next = exists ? current.filter((id) => id !== canonicalId) : [canonicalId, ...current];
  writeJson(SELF_KNOWN_KEY, next);
  return next;
}
