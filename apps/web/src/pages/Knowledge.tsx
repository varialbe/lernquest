import { canonicalEntryId, moduleInfo, type KnowledgeModuleResponse, type ModuleId } from '@lernquest/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, EmptyState, Segmented, Spinner } from '../components/ui.tsx';
import {
  buildModuleIndex,
  FoundationGraph,
  LibraryView,
  loadBookmarks,
  loadRecentEntries,
  loadSelfKnownIds,
  normKnowledgeText,
  recordRecentEntry,
  searchKnowledgeList,
  toggleBookmark,
  toggleSelfKnownId,
} from '../features/knowledge/index.ts';
import { useCommonT } from '../i18n/common.ts';
import { useKnowledgeT } from '../i18n/features/knowledge.ts';
import { api } from '../lib/api.ts';
import {
  buildKnowledgeSearch,
  parseKnowledgeSearch,
  type KnowledgeSort,
  type KnowledgeUrlState,
  type KnowledgeView,
} from '../lib/knowledge.ts';
import { savedModule, useMe } from '../lib/queries.ts';
import { moduleColor } from '../lib/theme.ts';
import { ContentEmptyState } from '../features/content/ContentEmptyState.tsx';
import { useContentT } from '../i18n/features/content.ts';

export { FoundationGraph };

/** Wissen: Bibliothek (3-Spalten Desktop / Sheet Mobil), interaktiver Wissensgraph und Link zu Karteikarten. */
export default function Knowledge() {
  const ct = useCommonT();
  const contentT = useContentT();
  const t = useKnowledgeT();
  const searchStr = useSearch();
  const [, navigate] = useLocation();

  const { data: me } = useMe();
  const availableModules = me?.modules ?? [];
  const moduleIds = useMemo(() => availableModules.map((m) => m.id), [availableModules]);

  const urlState = useMemo(
    () => parseKnowledgeSearch(searchStr, savedModule(availableModules)),
    [searchStr, availableModules],
  );
  const rawMod = urlState.mod;
  const mod = rawMod && moduleIds.includes(rawMod) ? rawMod : (availableModules[0]?.id ?? null);
  const { view, entryId, q, sort, lecture, returnTo } = urlState;
  const accentColor = moduleColor(mod ?? '');

  const [bookmarks, setBookmarks] = useState<string[]>(() => loadBookmarks());
  const [recent, setRecent] = useState(() => loadRecentEntries());
  const [localKnownList, setLocalKnownList] = useState<string[]>(() => loadSelfKnownIds());
  const localKnownIds = useMemo(() => new Set(localKnownList), [localKnownList]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['knowledge', mod],
    queryFn: () => api<KnowledgeModuleResponse>(`/api/knowledge/${mod}`),
    enabled: Boolean(mod),
    staleTime: 5 * 60_000,
  });

  const index = useMemo(() => (data ? buildModuleIndex(data) : null), [data]);

  const updateUrl = useCallback(
    (patch: Partial<KnowledgeUrlState>, replace = false) => {
      const next: KnowledgeUrlState = {
        mod: mod ?? '',
        view,
        entryId,
        q,
        sort,
        lecture,
        returnTo,
        ...patch,
      };
      const qs = buildKnowledgeSearch(next);
      navigate(`/wissen${qs}`, { replace });
    },
    [mod, view, entryId, q, sort, lecture, returnTo, navigate],
  );

  // Deep-Link (?q=Konzept): exakten Treffer auf Desktop direkt im Detailpanel anzeigen
  const autoOpenedQueryRef = useRef<string | null>(null);
  useEffect(() => {
    if (!data || !q.trim() || entryId || view !== 'library') return;
    const key = `${mod}:${q}`;
    if (autoOpenedQueryRef.current === key) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    const hits = searchKnowledgeList(data.units, q);
    const nq = normKnowledgeText(q).trim();
    const first = hits[0];
    if (first) {
      const termNorm = normKnowledgeText(first.e.term);
      const exactOrParen =
        termNorm === nq ||
        termNorm.includes(`(${nq})`) ||
        termNorm.startsWith(`${nq} (`) ||
        hits.length === 1;
      if (exactOrParen) {
        autoOpenedQueryRef.current = key;
        updateUrl({ entryId: first.e.id }, true);
      }
    }
  }, [data, q, entryId, view, mod, updateUrl]);

  // Zuletzt angesehene Einträge in localStorage protokollieren
  useEffect(() => {
    if (!entryId || !index?.byId.has(entryId)) return;
    setRecent((prev) => recordRecentEntry(entryId, prev));
  }, [entryId, index]);

  // Ungültige Kapitelfilterung nach Modulwechsel zurücksetzen
  useEffect(() => {
    if (data && lecture && !data.units.some((u) => u.unitId === lecture)) {
      updateUrl({ lecture: null }, true);
    }
  }, [data, lecture, updateUrl]);

  const handleChangeModule = useCallback(
    (nextMod: ModuleId) => {
      try {
        localStorage.setItem('lq.module', nextMod);
      } catch {
        /* egal */
      }
      updateUrl({
        mod: nextMod,
        entryId: null,
        lecture: null,
        q: '',
      });
    },
    [updateUrl],
  );

  const handleSelectEntry = useCallback(
    (id: string) => {
      const hit = index?.byId.get(id);
      const nextLecture = lecture && hit && lecture !== hit.unitId ? null : lecture;
      updateUrl({ entryId: id, lecture: nextLecture });
    },
    [index, lecture, updateUrl],
  );

  const handleExplain = useCallback(
    (id: string) => {
      updateUrl({ view: 'graph', entryId: id });
    },
    [updateUrl],
  );

  const handleSwitchView = useCallback(
    (nextView: KnowledgeView) => {
      updateUrl({ view: nextView });
    },
    [updateUrl],
  );

  const handleToggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) => toggleBookmark(id, prev));
  }, []);

  const handleToggleSelfKnown = useCallback((canonicalId: string) => {
    setLocalKnownList((prev) => toggleSelfKnownId(canonicalId, prev));
  }, []);

  const resolvedEntryId =
    entryId && index?.byId.has(entryId)
      ? entryId
      : entryId && index
        ? canonicalEntryId(entryId, index.aliases)
        : entryId;

  if (me && availableModules.length === 0) {
    return (
      <Page
        width="full"
        title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{ct('Wissen')}</h1>}
      >
        <ContentEmptyState
          icon={<Icon name="book" size={24} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  return (
    <Page
      width="full"
      title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{ct('Wissen')}</h1>}
    >
      <div className="w-full md:[[class~=max-w-xl]>&]:relative md:[[class~=max-w-xl]>&]:left-1/2 md:[[class~=max-w-xl]>&]:w-[min(calc(100vw-2rem),1380px)] md:[[class~=max-w-xl]>&]:-translate-x-1/2">
        {/* Obere Steuerleiste: Modul + 3 Ansichten (Bibliothek | Wissensgraph | Karteikarten) */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {returnTo && view !== 'graph' && (
              <Link
                href={returnTo}
                className="inline-flex h-9 items-center gap-1 rounded-[10px] border border-line bg-surface px-2.5 text-sm font-medium text-ink hover:border-line-strong"
              >
                <Icon name="chevronLeft" size={16} />
                {t('Zurück')}
              </Link>
            )}
            {mod && availableModules.length > 0 && (
              <Segmented
                value={mod}
                onChange={handleChangeModule}
                ariaLabel={t('Fach auswählen')}
                options={availableModules.map((m) => ({ value: m.id, label: moduleInfo(m.id).short, ariaLabel: moduleInfo(m.id).name, color: moduleColor(m.id) }))}
              />
            )}
          </div>

          <nav
            aria-label={t('Ansicht wählen')}
            className="no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[12px] border border-line bg-surface-2 p-1 sm:gap-1"
          >
            <button
              type="button"
              onClick={() => handleSwitchView('library')}
              aria-current={view === 'library' ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[13px] transition-colors sm:px-3 sm:text-sm ${
                view === 'library'
                  ? 'border border-line bg-elevated font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              <Icon name="book" size={15} />
              <span>{t('Bibliothek')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchView('graph')}
              aria-current={view === 'graph' ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[13px] transition-colors sm:px-3 sm:text-sm ${
                view === 'graph'
                  ? 'border border-line bg-elevated font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              <Icon name="graph" size={15} />
              <span>{t('Wissensgraph')}</span>
            </button>

            <Link
              href={mod ? `/karten?m=${mod}` : '/karten'}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[13px] transition-colors sm:px-3 sm:text-sm ${
                view === 'cards'
                  ? 'border border-line bg-elevated font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              <Icon name="cards" size={15} />
              <span>{t('Karteikarten')}</span>
            </Link>
          </nav>
        </div>

        {/* Inhalt je nach Ansicht */}
        {data && !isLoading && !data.units.some((unit) => unit.entries.length > 0) ? (
          <div className="mx-auto max-w-lg py-8">
            <ContentEmptyState
              icon={<Icon name="book" size={24} />}
              title={contentT(data.units.length ? 'Wissen wird noch aufgebaut' : 'Noch keine Units in diesem Fach')}
              description={contentT('Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.')}
              engine={me?.engine}
            />
          </div>
        ) : view === 'cards' ? (
          <div className="mx-auto max-w-lg py-8">
            <EmptyState
              icon={<Icon name="cards" size={24} />}
              title={t('Karteikarten')}
              description={t(
                'Aus deinem Stoff entstehen Übungen, Karteikarten und Lernpfade für {module}.',
                { module: mod ? moduleInfo(mod).short : '' },
              )}
              action={
                <Link href={mod ? `/karten?m=${mod}` : '/karten'}>
                  <Button variant="primary">
                    <Icon name="cards" size={16} />
                    {t('Karteikarten')}
                  </Button>
                </Link>
              }
            />
          </div>
        ) : view === 'graph' && mod ? (
          <FoundationGraph
            module={mod}
            entryId={resolvedEntryId}
            returnTo={returnTo}
            onSelectEntryId={(id) => updateUrl({ view: 'graph', entryId: id })}
            onOpenInLibrary={(id) => updateUrl({ view: 'library', entryId: id })}
          />
        ) : isLoading ? (
          <Spinner />
        ) : error && !data ? (
          <p className="mt-8 text-center text-sm font-medium text-muted">
            {t('Die Wissenssammlung konnte nicht geladen werden.')}
          </p>
        ) : index && mod ? (
          <LibraryView
            module={mod}
            index={index}
            accentColor={accentColor}
            q={q}
            sort={sort}
            lecture={lecture}
            selectedId={entryId}
            bookmarks={bookmarks}
            recent={recent}
            localKnownIds={localKnownIds}
            onChangeQ={(nextQ) => updateUrl({ q: nextQ }, true)}
            onChangeSort={(nextSort: KnowledgeSort) => updateUrl({ sort: nextSort })}
            onChangeLecture={(nextLecture) => updateUrl({ lecture: nextLecture })}
            onSelectEntry={handleSelectEntry}
            onClearSelected={() => updateUrl({ entryId: null })}
            onExplain={handleExplain}
            onToggleBookmark={handleToggleBookmark}
            onToggleSelfKnown={handleToggleSelfKnown}
          />
        ) : null}
      </div>
    </Page>
  );
}
