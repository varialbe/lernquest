export { buildSearchCatalog, getQuickTargets } from './catalog.ts';
export { createSearchIndex, searchIndex, type IndexedSearchDoc, type SearchDocInput, type SearchDocKind, type SearchHit, type SearchIndex } from './engine.ts';
export { GlobalSearch } from './GlobalSearch.tsx';
export { damerauDistanceBounded, normalizeSearchText, stripLatexAndCode, tokenizeNormalized } from './normalize.ts';
export { loadRecentSearchEntries, RECENT_ENTRIES_KEY, recordRecentSearchEntry, type RecentSearchEntry } from './recent.ts';
