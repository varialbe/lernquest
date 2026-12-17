import { type KnowledgeModuleResponse, type ModuleId, type PathResponse } from '@lernquest/shared';
import { useQueries, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Icon, type IconName } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Kbd, Pill } from '../../components/ui.tsx';
import { knowledgeKindLabel } from '../../i18n/catalog.ts';
import { useSearchT } from '../../i18n/features/search.ts';
import { useLocale, type Locale } from '../../i18n/index.tsx';
import { api } from '../../lib/api.ts';
import { useMe } from '../../lib/queries.ts';
import { moduleColor } from '../../lib/theme.ts';
import { buildSearchCatalog, getQuickTargets } from './catalog.ts';
import { searchIndex, type IndexedSearchDoc, type SearchDocKind } from './engine.ts';
import { loadRecentSearchEntries, recordRecentSearchEntry, type RecentSearchEntry } from './recent.ts';

type DisplayRow = {
  domId: string;
  section: 'recent' | 'quick' | 'results';
  doc: IndexedSearchDoc;
  recentFallback?: RecentSearchEntry;
};

const KIND_ICON: Record<SearchDocKind, IconName> = {
  entry: 'book',
  lecture: 'flag',
  level: 'target',
  lab: 'flask',
  page: 'arrowRight',
};

function kindLabelForDoc(
  doc: IndexedSearchDoc,
  locale: Locale,
  t: ReturnType<typeof useSearchT>,
): string {
  if (doc.kind === 'entry' && doc.entryKind) return knowledgeKindLabel(doc.entryKind, locale);
  if (doc.kind === 'lecture') return t('Vorlesung');
  if (doc.kind === 'level') return doc.locked ? `${t('Level')} · ${t('Gesperrt')}` : t('Level');
  if (doc.kind === 'lab') return t('Lab');
  return t('Seite');
}

function docFromRecentFallback(recent: RecentSearchEntry): IndexedSearchDoc {
  return {
    id: `recent:${recent.id}`,
    itemId: recent.id,
    kind: recent.kind,
    entryKind: recent.entryKind,
    module: recent.module,
    title: recent.term,
    lecture: recent.lecture,
    href: recent.href,
    graphHref: recent.graphHref,
    recordRecent: true,
    normTitle: '',
    titleWords: [],
    normSubtitle: '',
    subtitleWords: [],
    normBody: '',
  };
}

const SearchRow = memo(function SearchRow({
  row,
  active,
  locale,
  onSelect,
  onActivate,
}: {
  row: DisplayRow;
  active: boolean;
  locale: Locale;
  onSelect: (doc: IndexedSearchDoc, openGraph: boolean) => void;
  onActivate: () => void;
}) {
  const t = useSearchT();
  const { doc } = row;
  const modDotColor = doc.module ? moduleColor(doc.module) : null;
  const typeLabel = kindLabelForDoc(doc, locale, t);
  const subText = doc.module && doc.lecture
    ? `${doc.module} · ${doc.lecture}`
    : doc.module ?? doc.lecture;

  return (
    <div
      id={row.domId}
      role="option"
      aria-selected={active}
      onMouseMove={onActivate}
      onClick={(e) => onSelect(doc, Boolean((e.ctrlKey || e.metaKey) && doc.graphHref))}
      className={`group flex cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-2.5 transition-colors duration-150 ${
        active
          ? 'border-primary/40 bg-primary-soft text-ink'
          : 'border-transparent text-ink hover:bg-surface-2/70'
      }`}
    >
      {/* Modulpunkt oder neutrales Icon */}
      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
        {modDotColor ? (
          <span
            className="h-2.5 w-2.5 rounded-full ring-2 ring-surface"
            style={{ backgroundColor: modDotColor }}
            aria-hidden="true"
          />
        ) : (
          <Icon
            name={KIND_ICON[doc.kind]}
            size={17}
            className={active ? 'text-primary-text' : 'text-muted'}
          />
        )}
      </span>

      {/* Begriff (KaTeX) + Vorlesung/Unterzeile */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="min-w-0 truncate text-base font-semibold leading-snug text-ink">
            <MathText text={doc.title} />
          </span>
          {doc.locked && (
            <Icon name="lock" size={14} className="shrink-0 text-muted" />
          )}
        </div>
        {subText && (
          <p className="mt-0.5 truncate text-[13px] leading-snug text-muted">
            <MathText text={subText} />
          </p>
        )}
      </div>

      {/* Art + optionaler Graph-Hinweis */}
      <div className="flex shrink-0 items-center gap-2">
        {active && doc.graphHref && (
          <span
            className="hidden items-center gap-1 rounded-[7px] border border-primary/25 bg-surface/90 px-1.5 py-0.5 text-[11px] font-medium text-primary-text sm:inline-flex"
            aria-hidden="true"
          >
            <Icon name="graph" size={12} />
            <span>{t('Strg+Enter')}</span>
          </span>
        )}
        <Pill tone={doc.kind === 'lab' ? 'primary' : 'neutral'} className="shrink-0">
          {typeLabel}
        </Pill>
      </div>
    </div>
  );
});

export function GlobalSearch() {
  const t = useSearchT();
  const { locale } = useLocale();
  const [, navigate] = useLocation();
  const { data: me } = useMe();
  const reduced = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentVersion, setRecentVersion] = useState(0);

  const listboxId = useId();
  const optionPrefix = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const keyboardNavRef = useRef(false);

  const openSearch = useCallback(() => {
    if (!open) {
      prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    setHasOpened(true);
    setOpen(true);
    setActiveIndex(0);
  }, [open]);

  const closeSearch = useCallback((restoreFocus = true) => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
    if (restoreFocus && prevFocusRef.current) {
      const target = prevFocusRef.current;
      prevFocusRef.current = null;
      requestAnimationFrame(() => target.focus({ preventScroll: true }));
    } else {
      prevFocusRef.current = null;
    }
  }, []);

  // Globales Event (`lq:search` aus Shell) & Strg/⌘+K
  useEffect(() => {
    const onEvent = () => openSearch();
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        event.stopPropagation();
        if (open) {
          closeSearch(true);
        } else {
          openSearch();
        }
      }
    };
    window.addEventListener('lq:search', onEvent);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('lq:search', onEvent);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, openSearch, closeSearch]);

  // Body-Scroll sperren und Eingabefeld fokussieren, solange Dialog offen ist
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const moduleIds = useMemo(() => me?.modules.map((m) => m.id) ?? [], [me?.modules]);

  // Bestehende Queries erst beim Öffnen laden, danach aus dem React-Query-Cache
  const knowledgeQueries = useQueries({
    queries: moduleIds.map((mod) => ({
      queryKey: ['knowledge', mod] as const,
      queryFn: () => api<KnowledgeModuleResponse>(`/api/knowledge/${mod}`),
      enabled: hasOpened,
      staleTime: 5 * 60_000,
    })),
  });

  const pathQuery = useQuery({
    queryKey: ['path'] as const,
    queryFn: () => api<PathResponse>('/api/path'),
    enabled: hasOpened,
    staleTime: 30_000,
  });

  const isLoading = hasOpened && (
    knowledgeQueries.some((q) => q.isLoading) || pathQuery.isLoading
  );
  const hasError = hasOpened && (
    knowledgeQueries.some((q) => q.isError) || pathQuery.isError
  );

  const knowledgeByMod = useMemo(() => {
    const map: Partial<Record<ModuleId, KnowledgeModuleResponse>> = {};
    moduleIds.forEach((mod, i) => {
      const data = knowledgeQueries[i]?.data;
      if (data) map[mod] = data;
    });
    return map;
  }, [knowledgeQueries, moduleIds]);

  const index = useMemo(
    () =>
      buildSearchCatalog({
        knowledge: knowledgeByMod,
        path: pathQuery.data,
        locale,
        isAdmin: me?.user.role === 'admin',
      }),
    [knowledgeByMod, pathQuery.data, locale, me?.user.role],
  );

  const recentEntries = useMemo(
    () => (open ? loadRecentSearchEntries(index) : []),
    // recentVersion sorgt nach Auswahl für Aktualisierung bei erneutem Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, index, recentVersion],
  );

  const quickTargets = useMemo(() => getQuickTargets(index), [index]);

  const trimmedQuery = query.trim();

  const rows: DisplayRow[] = useMemo(() => {
    if (!open) return [];
    if (!trimmedQuery) {
      const out: DisplayRow[] = [];
      const recentSlice = recentEntries.slice(0, 5);
      for (const r of recentSlice) {
        const resolved = index.byItemId.get(r.id) ?? index.byId.get(r.id) ?? docFromRecentFallback(r);
        out.push({
          domId: `${optionPrefix}-recent-${r.id}`,
          section: 'recent',
          doc: resolved,
          recentFallback: r,
        });
      }
      for (const q of quickTargets) {
        out.push({
          domId: `${optionPrefix}-quick-${q.id}`,
          section: 'quick',
          doc: q,
        });
      }
      return out;
    }

    const hits = searchIndex(index, trimmedQuery, 40);
    return hits.map((h) => ({
      domId: `${optionPrefix}-hit-${h.doc.id}`,
      section: 'results' as const,
      doc: h.doc,
    }));
  }, [open, trimmedQuery, recentEntries, quickTargets, index, optionPrefix]);

  // Auswahlindex bei neuer Trefferliste im gültigen Bereich halten
  const safeActiveIndex = rows.length === 0 ? -1 : Math.min(activeIndex, rows.length - 1);
  const activeRow = safeActiveIndex >= 0 ? rows[safeActiveIndex] : undefined;

  useEffect(() => {
    if (!open || !keyboardNavRef.current || !activeRow) return;
    keyboardNavRef.current = false;
    document.getElementById(activeRow.domId)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeRow]);

  const handleSelect = useCallback(
    (doc: IndexedSearchDoc, openGraph: boolean) => {
      if (doc.recordRecent) {
        recordRecentSearchEntry(doc);
        setRecentVersion((v) => v + 1);
      }
      if (doc.locked && doc.module) {
        try {
          localStorage.setItem('lq.module', doc.module);
        } catch {
          /* privater Modus */
        }
      }
      const targetHref = openGraph && doc.graphHref ? doc.graphHref : doc.href;
      closeSearch(false);
      navigate(targetHref);
    },
    [closeSearch, navigate],
  );

  // Tastaturnavigation (Pfeiltasten, Enter, Strg+Enter, Esc) + Fokusfalle
  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSearch(true);
      return;
    }

    if (event.key === 'Tab') {
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      if (rows.length === 0) return;
      event.preventDefault();
      keyboardNavRef.current = true;
      setActiveIndex((prev) => (prev + 1) % rows.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (rows.length === 0) return;
      event.preventDefault();
      keyboardNavRef.current = true;
      setActiveIndex((prev) => (prev - 1 + rows.length) % rows.length);
      return;
    }

    if (event.key === 'Enter' && activeRow) {
      // Nur abfangen, wenn Fokus im Suchfeld liegt (nicht auf Abbrechen/Löschen-Button)
      if (document.activeElement === inputRef.current) {
        event.preventDefault();
        const openGraph = Boolean((event.ctrlKey || event.metaKey) && activeRow.doc.graphHref);
        handleSelect(activeRow.doc, openGraph);
      }
    }
  };

  const recentRows = rows.filter((r) => r.section === 'recent');
  const quickRows = rows.filter((r) => r.section === 'quick');
  const resultRows = rows.filter((r) => r.section === 'results');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-start sm:px-4 sm:pt-[min(12vh,96px)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => closeSearch(true)}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" aria-hidden="true" />

          {/* Dialog: Handy Vollbild, Desktop oben mittig */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('Globale Suche')}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleDialogKeyDown}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.985 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="safe-top safe-bottom relative flex h-dvh w-full flex-col overflow-hidden bg-surface sm:h-auto sm:max-h-[min(74vh,600px)] sm:max-w-2xl sm:rounded-[18px] sm:border sm:border-line-strong sm:shadow-elevated"
          >
            {/* Suchleiste */}
            <div className="flex shrink-0 items-center gap-2.5 border-b border-line px-3.5 py-3 sm:px-4">
              <Icon name="search" size={19} className="shrink-0 text-muted" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={true}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={activeRow?.domId}
                aria-label={t('Suchfeld')}
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={t('Begriffe, Vorlesungen, Level, Labs oder Seiten suchen …')}
                className="min-w-0 flex-1 bg-transparent text-base font-medium text-ink placeholder:text-muted focus:outline-none"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  aria-label={t('Eingabe löschen')}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <Icon name="x" size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => closeSearch(true)}
                aria-label={t('Suche schließen')}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-[9px] px-2.5 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink sm:hidden"
              >
                {t('Abbrechen')}
              </button>
              <button
                type="button"
                onClick={() => closeSearch(true)}
                aria-label={t('Suche schließen')}
                className="hidden shrink-0 items-center justify-center rounded-[6px] sm:inline-flex"
              >
                <Kbd className="cursor-pointer hover:border-primary hover:text-ink">{t('Esc')}</Kbd>
              </button>
            </div>

            {/* Lade-/Fehlerhinweis ohne Blockieren */}
            {(isLoading || hasError) && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-2/50 px-4 py-1.5 text-[13px] text-muted">
                <span>
                  {isLoading
                    ? t('Lade Module …')
                    : t('Daten konnten nicht vollständig geladen werden.')}
                </span>
                {isLoading && (
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-primary" aria-hidden="true" />
                )}
              </div>
            )}

            {/* Trefferliste */}
            <div
              id={listboxId}
              role="listbox"
              aria-label={t('Suchergebnisse')}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-2.5"
            >
              {!trimmedQuery ? (
                <div className="space-y-3">
                  {recentRows.length > 0 && (
                    <section aria-label={t('Zuletzt angesehen')}>
                      <div className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {t('Zuletzt angesehen')}
                      </div>
                      <div className="space-y-0.5">
                        {recentRows.map((row) => {
                          const idx = rows.indexOf(row);
                          return (
                            <SearchRow
                              key={row.domId}
                              row={row}
                              active={idx === safeActiveIndex}
                              locale={locale}
                              onSelect={handleSelect}
                              onActivate={() => setActiveIndex(idx)}
                            />
                          );
                        })}
                      </div>
                    </section>
                  )}

                  <section aria-label={t('Schnelle Ziele')}>
                    <div className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {t('Schnelle Ziele')}
                    </div>
                    <div className="space-y-0.5">
                      {quickRows.map((row) => {
                        const idx = rows.indexOf(row);
                        return (
                          <SearchRow
                            key={row.domId}
                            row={row}
                            active={idx === safeActiveIndex}
                            locale={locale}
                            onSelect={handleSelect}
                            onActivate={() => setActiveIndex(idx)}
                          />
                        );
                      })}
                    </div>
                  </section>
                </div>
              ) : resultRows.length > 0 ? (
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <span>{t('Treffer')}</span>
                    <span className="font-mono tabular-nums">
                      {resultRows.length === 1
                        ? t('1 Treffer')
                        : t('{count} Treffer', { count: resultRows.length })}
                    </span>
                  </div>
                  {resultRows.map((row, idx) => (
                    <SearchRow
                      key={row.domId}
                      row={row}
                      active={idx === safeActiveIndex}
                      locale={locale}
                      onSelect={handleSelect}
                      onActivate={() => setActiveIndex(idx)}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-surface-2 text-muted">
                    <Icon name="search" size={20} />
                  </div>
                  <p className="font-display text-base font-semibold text-ink">
                    {t('Keine Treffer für „{query}“', { query: trimmedQuery })}
                  </p>
                  <p className="mt-1 max-w-sm text-sm text-muted">
                    {t('Versuche einen anderen Begriff, eine Vorlesungsnummer oder ein Lab.')}
                  </p>
                </div>
              )}
            </div>

            {/* Tastatur-Legende (Desktop) */}
            <div className="hidden shrink-0 items-center justify-between gap-4 border-t border-line bg-surface-2/50 px-4 py-2 text-[13px] text-muted sm:flex">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd>
                  <span>{t('Auswählen')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>{t('Enter')}</Kbd>
                  <span>{t('Öffnen')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>{t('Strg+Enter')}</Kbd>
                  <span>{t('Graph')}</span>
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5">
                <Kbd>{t('Esc')}</Kbd>
                <span>{t('Schließen')}</span>
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default GlobalSearch;
