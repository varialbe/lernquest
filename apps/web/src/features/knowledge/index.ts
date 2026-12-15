export { FoundationGraph, type FoundationGraphProps } from './FoundationGraph.tsx';
export { EntryDetail } from './EntryDetail.tsx';
export { EntryPracticePanel } from './EntryPracticePanel.tsx';
export { LibraryView, normKnowledgeText, searchKnowledgeList } from './LibraryView.tsx';
export {
  buildFoundationGraph,
  buildModuleIndex,
  computeDependencyHighlight,
  getNodeReasons,
  getPopularEntries,
  resolveEntryKnowledgeStatus,
  type DependentLink,
  type FoundationEdgeData,
  type FoundationGraphData,
  type FoundationNodeData,
  type IndexedKnowledgeEntry,
  type KnowledgeUnit,
  type ModuleKnowledgeIndex,
  type NodeMasteryVisual,
  type NodeReasonItem,
  type PopularEntryItem,
} from './graphModel.ts';
export {
  loadBookmarks,
  loadRecentEntries,
  loadSelfKnownIds,
  recordRecentEntry,
  toggleBookmark,
  toggleSelfKnownId,
  type RecentKnowledgeItem,
} from './storage.ts';
