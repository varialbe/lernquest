import { ENTRY_ID_RE, MODULE_ID_RE, type ModuleId } from '@lernquest/shared';

export type KnowledgeView = 'library' | 'graph' | 'cards';
export type KnowledgeSort = 'lecture' | 'az' | 'kind';

export type KnowledgeUrlState = {
  mod: ModuleId | null;
  view: KnowledgeView;
  entryId: string | null;
  q: string;
  sort: KnowledgeSort;
  lecture: string | null;
  returnTo: string | null;
};

const VALID_VIEWS = new Set<KnowledgeView>(['library', 'graph', 'cards']);
const VALID_SORTS = new Set<KnowledgeSort>(['lecture', 'az', 'kind']);

/** Extrahiert das Modul aus einer Eintrags-ID wie "xkqpwmnb-01-k19" → "XKQPWMNB". */
export function moduleFromEntryId(id: string | null | undefined): ModuleId | null {
  if (!id || !ENTRY_ID_RE.test(id)) return null;
  const prefix = id.split('-')[0]?.toUpperCase();
  return prefix && MODULE_ID_RE.test(prefix) ? prefix : null;
}

/** Akzeptiert nur sichere interne Rücksprung-Pfade (z. B. "/level/ds-15-l2"). */
export function sanitizeReturnPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  return trimmed;
}

/** Link in die Wissenssammlung, z. B. von einem Konzept aus „Schwächen“ */
export const knowledgeHref = (concept: string, module?: string) =>
  `/wissen?${new URLSearchParams({ ...(module ? { m: module.toUpperCase() } : {}), q: concept })}`;

/** Direkter Link auf einen bestimmten Wissenseintrag (Bibliothek oder Graph). */
export function entryHref(
  id: string,
  opts: {
    view?: KnowledgeView;
    module?: string;
    returnTo?: string | null;
    q?: string;
    sort?: KnowledgeSort;
    lecture?: string | null;
  } = {},
): string {
  const params = new URLSearchParams();
  const mod = opts.module?.toUpperCase();
  const resolvedMod = mod && MODULE_ID_RE.test(mod) ? mod : moduleFromEntryId(id);
  if (resolvedMod) params.set('m', resolvedMod);
  if (opts.view && opts.view !== 'library') params.set('view', opts.view);
  params.set('e', id);
  if (opts.q?.trim()) params.set('q', opts.q.trim());
  if (opts.sort && opts.sort !== 'lecture') params.set('sort', opts.sort);
  if (opts.lecture) params.set('u', opts.lecture);
  const safeReturn = sanitizeReturnPath(opts.returnTo);
  if (safeReturn) params.set('return', safeReturn);
  return `/wissen?${params.toString()}`;
}

/** Parst die Query-Parameter von /wissen deterministisch (inkl. Altlinks ?q=…&m=…). */
export function parseKnowledgeSearch(search: string, fallbackMod: ModuleId | null): KnowledgeUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawEntry = params.get('e')?.trim() || null;
  const rawMod = params.get('m')?.toUpperCase();
  const mod = rawMod && MODULE_ID_RE.test(rawMod)
    ? rawMod
    : (moduleFromEntryId(rawEntry) ?? fallbackMod);

  const rawView = params.get('view') as KnowledgeView | null;
  const view: KnowledgeView = rawView && VALID_VIEWS.has(rawView) ? rawView : 'library';

  const rawSort = params.get('sort') as KnowledgeSort | null;
  const sort: KnowledgeSort = rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'lecture';

  const q = params.get('q') ?? '';
  const lecture = params.get('u')?.trim() || params.get('lecture')?.trim() || null;
  const returnTo = sanitizeReturnPath(params.get('return'));

  return { mod, view, entryId: rawEntry, q, sort, lecture, returnTo };
}

/** Serialisiert den Zustand für /wissen; Standardwerte bleiben kompakt. */
export function buildKnowledgeSearch(state: Partial<KnowledgeUrlState>): string {
  const params = new URLSearchParams();
  if (state.mod) params.set('m', state.mod);
  if (state.view && state.view !== 'library') params.set('view', state.view);
  if (state.entryId) params.set('e', state.entryId);
  if (state.q?.trim()) params.set('q', state.q);
  if (state.sort && state.sort !== 'lecture') params.set('sort', state.sort);
  if (state.lecture) params.set('u', state.lecture);
  const safeReturn = sanitizeReturnPath(state.returnTo);
  if (safeReturn) params.set('return', safeReturn);
  const s = params.toString();
  return s ? `?${s}` : '';
}
