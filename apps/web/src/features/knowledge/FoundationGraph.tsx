import { canonicalEntryId, type KnowledgeModuleResponse, type ModuleId } from '@lernquest/shared';
import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { MathText, plainMath } from '../../components/MathText.tsx';
import { Button, EmptyState, Modal, Pill, Spinner } from '../../components/ui.tsx';
import { knowledgeKindLabel } from '../../i18n/catalog.ts';
import { useKnowledgeT } from '../../i18n/features/knowledge.ts';
import { useLocale } from '../../i18n/index.tsx';
import { api } from '../../lib/api.ts';
import { moduleColor } from '../../lib/theme.ts';
import { EntryDetail } from './EntryDetail.tsx';
import {
  buildFoundationGraph,
  buildModuleIndex,
  getNodeReasons,
  getPopularEntries,
  resolveEntryKnowledgeStatus,
  type FoundationEdgeData,
  type FoundationGraphData,
  type ModuleKnowledgeIndex,
} from './graphModel.ts';
import { normKnowledgeText } from './LibraryView.tsx';
import { loadBookmarks, loadSelfKnownIds, toggleBookmark, toggleSelfKnownId } from './storage.ts';

const LazyGraphCanvas = lazy(() => import('./FoundationGraphCanvas.tsx'));

export type FoundationGraphProps = {
  module: ModuleId;
  entryId?: string | null;
  compact?: boolean;
  onClose?: () => void;
  returnTo?: string | null;
  onSelectEntryId?: (id: string) => void;
  onOpenInLibrary?: (id: string) => void;
};

/** Einstiegsansicht ohne gewählten Zielbegriff: Suche + „Beliebt in dieser Vorlesung“. */
function GraphEntryPicker({
  index,
  accentColor,
  onPick,
}: {
  index: ModuleKnowledgeIndex;
  accentColor: string;
  onPick: (id: string) => void;
}) {
  const { locale } = useLocale();
  const t = useKnowledgeT();
  const [search, setSearch] = useState('');
  const [unitId, setUnitId] = useState<string | null>(null);
  const lectures = useMemo(() => index.units.filter((u) => u.entries.length > 0), [index.units]);

  const popular = useMemo(() => getPopularEntries(index, unitId, 8), [index, unitId]);

  const searchHits = useMemo(() => {
    const words = normKnowledgeText(search).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const out: { id: string; term: string; unitNumber: number; kind: string; dependentCount: number }[] = [];
    for (const item of index.byId.values()) {
      if (unitId && item.unitId !== unitId) continue;
      const text = normKnowledgeText(`${item.entry.term} ${item.entry.short}`);
      if (!words.every((w) => text.includes(w))) continue;
      const canon = canonicalEntryId(item.id, index.aliases);
      out.push({
        id: item.id,
        term: item.entry.term,
        unitNumber: item.unitNumber,
        kind: knowledgeKindLabel(item.entry.kind, locale),
        dependentCount: (index.usedBy.get(canon) ?? []).length,
      });
    }
    return out.slice(0, 24);
  }, [search, unitId, index, locale]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-3">
      <div className="rounded-[16px] border border-line bg-surface p-5">
        <h2 className="font-display text-xl font-bold text-ink">{t('Einstieg in den Wissensgraph')}</h2>
        <p className="mt-1 text-sm text-muted">
          {t('Wähle einen Begriff – dann siehst du Schritt für Schritt, welche Grundlagen aus früheren Vorlesungen du dafür brauchst.')}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_220px]">
          <div className="relative">
            <Icon name="search" size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(ev) => setSearch(ev.target.value)}
              placeholder={t('Begriff suchen …')}
              aria-label={t('Begriff suchen …')}
              className="w-full rounded-[12px] border border-line bg-surface-2 py-2.5 pl-10 pr-3 text-[15px] text-ink outline-none focus:border-primary"
            />
          </div>
          <select
            value={unitId ?? ''}
            onChange={(ev) => setUnitId(ev.target.value || null)}
            aria-label={t('Vorlesung auswählen')}
            className="rounded-[12px] border border-line bg-surface-2 px-3 py-2.5 text-sm font-medium text-ink outline-none focus:border-primary"
          >
            <option value="">{t('Alle Vorlesungen')}</option>
            {lectures.map((u) => (
              <option key={u.unitId} value={u.unitId}>
                {t('Vorlesung {num} · {title}', { num: u.unitNumber, title: plainMath(u.unitTitle) })}
              </option>
            ))}
          </select>
        </div>

        {search.trim() && (
          <div className="mt-4 space-y-1.5">
            {searchHits.length === 0 ? (
              <p className="text-sm text-muted">{t('Nichts gefunden für „{q}“.', { q: search })}</p>
            ) : (
              searchHits.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onPick(h.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-left transition-colors hover:border-primary"
                >
                  <span className="min-w-0">
                    <span className="font-semibold text-ink">
                      <MathText text={h.term} />
                    </span>
                    <span className="ml-2 text-xs text-muted">{h.kind}</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted">{t('VO {num}', { num: h.unitNumber })}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {!search.trim() && (
        <section className="rounded-[16px] border border-line bg-surface p-5">
          <div className="mb-3">
            <h3 className="font-display text-base font-bold text-ink">{t('Beliebt in dieser Vorlesung')}</h3>
            <p className="text-xs text-muted">{t('Begriffe mit den meisten abhängigen Einträgen')}</p>
          </div>
          {popular.length === 0 ? (
            <p className="text-sm text-muted">{t('Keine abhängigen Begriffe in dieser Auswahl.')}</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {popular.map(({ item, dependentCount }) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPick(item.id)}
                  className="flex items-start justify-between gap-2 rounded-[12px] border border-line bg-surface-2 p-3 text-left transition-colors hover:border-primary"
                >
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug text-ink">
                      <MathText text={item.entry.term} />
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {t(dependentCount === 1 ? '{count} aufbauender Begriff' : '{count} aufbauende Begriffe', {
                        count: dependentCount,
                      })}
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-[6px] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('VO {num}', { num: item.unitNumber })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Mobile Schrittpfad-Listenansicht (umschaltbar zum vertikalen Graph). */
function MobileStepList({
  graph,
  index,
  localKnownIds,
  onToggleSelfKnown,
  onSelectNode,
}: {
  graph: FoundationGraphData;
  index: ModuleKnowledgeIndex;
  localKnownIds: Set<string>;
  onToggleSelfKnown: (canonicalId: string) => void;
  onSelectNode: (id: string) => void;
}) {
  const t = useKnowledgeT();
  const ordered = useMemo(() => [...graph.nodes].reverse(), [graph.nodes]);

  return (
    <ol className="space-y-2.5 py-2">
      {ordered.map((node, idx) => {
        const reasons = getNodeReasons(node.id, graph);
        const status = resolveEntryKnowledgeStatus(node.id, index, localKnownIds);
        return (
          <li
            key={node.id}
            className={`rounded-[14px] border p-3.5 ${
              node.isTarget
                ? 'border-primary bg-primary-soft'
                : node.isBackground
                  ? 'border-dashed border-line-strong bg-surface'
                  : status.isKnown
                    ? 'border-success/50 bg-success-soft/40'
                    : 'border-line bg-surface'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectNode(node.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs text-muted">#{idx + 1}</span>
                  <span className="font-mono text-xs text-muted">{t('VO {num}', { num: node.unitNumber })}</span>
                  {node.isTarget && <Pill tone="primary">{t('Ziel')}</Pill>}
                  {node.isBackground && <Pill tone="neutral">{t('Hintergrund')}</Pill>}
                  {status.isKnown && (
                    <Pill tone="success">
                      <Icon name="check" size={11} weight={2.4} />
                      {status.isSelfMarked ? t('Eigene Angabe') : t('Beherrscht')}
                    </Pill>
                  )}
                </div>
                <p className="mt-1 font-display text-base font-bold text-ink">
                  <MathText text={node.term} />
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  <Markdown inline text={node.short} />
                </p>
                {reasons.usedFor[0]?.why && (
                  <p className="mt-1.5 text-xs text-primary-text">
                    → {plainMath(reasons.usedFor[0].otherTerm)}: <Markdown inline text={reasons.usedFor[0].why} />
                  </p>
                )}
              </button>
              <button
                type="button"
                onClick={() => onToggleSelfKnown(canonicalEntryId(node.id, index.aliases))}
                className="shrink-0 rounded-[8px] border border-line bg-surface-2 px-2 py-1 text-xs font-medium text-ink"
              >
                {status.isSelfMarked ? t('Markierung entfernen') : t('Kenne ich')}
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Interaktiver Wissensgraph („Von Grund auf erklären“).
 * Mit `onClose` als Vollbild-Overlay über dem Quiz einbettbar, ohne den Quizzustand zu verlieren.
 */
export function FoundationGraph({
  module,
  entryId: initialEntryId = null,
  compact = false,
  onClose,
  returnTo = null,
  onSelectEntryId,
  onOpenInLibrary,
}: FoundationGraphProps) {
  const t = useKnowledgeT();
  const reducedMotion = Boolean(useReducedMotion());
  const accentColor = moduleColor(module);

  const { data, isLoading, error } = useQuery({
    queryKey: ['knowledge', module],
    queryFn: () => api<KnowledgeModuleResponse>(`/api/knowledge/${module}`),
    staleTime: 5 * 60_000,
  });

  const index = useMemo(() => (data ? buildModuleIndex(data) : null), [data]);

  const [internalTargetId, setInternalTargetId] = useState<string | null>(initialEntryId);
  useEffect(() => {
    setInternalTargetId(initialEntryId);
  }, [initialEntryId]);

  const activeTargetId = onSelectEntryId ? (initialEntryId ?? null) : internalTargetId;

  const [includeBackground, setIncludeBackground] = useState(false);
  const [hideKnown, setHideKnown] = useState(false);
  const [revealedStep, setRevealedStep] = useState(0);
  const [isUnfolding, setIsUnfolding] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<FoundationEdgeData | null>(null);
  const [mobileMode, setMobileMode] = useState<'graph' | 'list'>(() => (onClose ? 'graph' : 'list'));
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadBookmarks());
  const [localKnownList, setLocalKnownList] = useState<string[]>(() => loadSelfKnownIds());
  const localKnownIds = useMemo(() => new Set(localKnownList), [localKnownList]);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const unfoldTimerRef = useRef<number | null>(null);

  const clearUnfoldTimer = useCallback(() => {
    if (unfoldTimerRef.current !== null) {
      window.clearInterval(unfoldTimerRef.current);
      unfoldTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearUnfoldTimer, [clearUnfoldTimer]);

  const graph = useMemo(() => {
    if (!index || !activeTargetId) return null;
    return buildFoundationGraph(activeTargetId, index, {
      includeBackground,
      hideKnown,
      localKnownIds,
    });
  }, [index, activeTargetId, includeBackground, hideKnown, localKnownIds]);

  const prevTargetRef = useRef<string | null>(null);

  // Bei neuem Zielbegriff: Zielbegriff allein (Step 0) und auf Desktop direkt im Detail vorauswählen
  useEffect(() => {
    const nextTarget = graph?.targetId ?? null;
    if (prevTargetRef.current === nextTarget) return;
    prevTargetRef.current = nextTarget;
    clearUnfoldTimer();
    setRevealedStep(0);
    setIsUnfolding(false);
    setSelectedEdge(null);
    setIncludeBackground(false);
    const desktopNow = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
    setSelectedNodeId(desktopNow ? nextTarget : null);
  }, [graph?.targetId, clearUnfoldTimer]);

  // Escape schließt Overlay (wenn über onClose eingebettet) oder bricht Entfaltung ab
  useEffect(() => {
    if (!onClose) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const startUnfold = useCallback(() => {
    if (!graph) return;
    if (!isDesktop && mobileMode === 'list') {
      setMobileMode('graph');
    }
    clearUnfoldTimer();
    const maxStep = graph.maxRevealStep;
    if (maxStep <= 0 || reducedMotion) {
      setRevealedStep(maxStep);
      setIsUnfolding(false);
      return;
    }

    setRevealedStep(0);
    setIsUnfolding(true);
    const intervalMs = Math.max(90, Math.min(260, Math.floor(2200 / maxStep)));
    let current = 0;
    unfoldTimerRef.current = window.setInterval(() => {
      current += 1;
      setRevealedStep(current);
      if (current >= maxStep) {
        clearUnfoldTimer();
        setIsUnfolding(false);
      }
    }, intervalMs);
  }, [graph, reducedMotion, clearUnfoldTimer, isDesktop, mobileMode]);

  const cancelUnfold = useCallback(() => {
    clearUnfoldTimer();
    if (graph) setRevealedStep(graph.maxRevealStep);
    setIsUnfolding(false);
  }, [clearUnfoldTimer, graph]);

  const collapseToTarget = useCallback(() => {
    clearUnfoldTimer();
    setRevealedStep(0);
    setIsUnfolding(false);
  }, [clearUnfoldTimer]);

  const handleSetTarget = useCallback(
    (id: string) => {
      if (onSelectEntryId) onSelectEntryId(id);
      else setInternalTargetId(id);
    },
    [onSelectEntryId],
  );

  const handleToggleSelfKnown = useCallback((canonicalId: string) => {
    setLocalKnownList((prev) => toggleSelfKnownId(canonicalId, prev));
  }, []);

  const handleToggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) => toggleBookmark(id, prev));
  }, []);

  const selectedItem = selectedNodeId && index ? index.byId.get(selectedNodeId) ?? null : null;
  const selectedReasons = selectedNodeId && graph ? getNodeReasons(selectedNodeId, graph) : null;

  const isFullyUnfolded = graph ? revealedStep >= graph.maxRevealStep : true;
  const hasPrereqs = graph ? graph.coreCount > 0 || graph.backgroundCount > 0 : false;
  const hasAnySelfMarks = useMemo(
    () => (graph ? graph.nodes.some((n) => n.isSelfMarked) : false),
    [graph],
  );

  const wrapperClass = onClose
    ? 'fixed inset-0 z-50 flex flex-col bg-bg text-ink'
    : 'flex flex-col';

  const canvasHeightClass = onClose
    ? 'h-[calc(100dvh-11rem)] min-h-[420px]'
    : compact
      ? 'h-[450px]'
      : 'h-[450px] md:h-[calc(100dvh-15.5rem)] md:min-h-[430px]';

  return (
    <div className={wrapperClass} role={onClose ? 'dialog' : undefined} aria-modal={onClose ? true : undefined}>
      {/* Oberer Rücksprung-Balken bei Overlay oder ?return= */}
      {(onClose || returnTo) && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5">
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 py-1.5 text-sm font-semibold text-ink hover:border-line-strong"
            >
              <Icon name="chevronLeft" size={16} />
              {t('Zurück zur Frage')}
            </button>
          ) : returnTo ? (
            <Link
              href={returnTo}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 py-1.5 text-sm font-semibold text-ink hover:border-line-strong"
            >
              <Icon name="chevronLeft" size={16} />
              {t('Zurück')}
            </Link>
          ) : null}

          {graph && (
            <span className="truncate font-display text-sm font-semibold text-ink">
              <MathText text={graph.nodeById.get(graph.targetId)?.term ?? ''} />
            </span>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Schließen')}
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-line text-muted hover:text-ink"
            >
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
      )}

      <div className={onClose ? 'mx-auto flex w-full max-w-[1380px] flex-1 flex-col overflow-hidden px-3 py-3 md:px-4' : 'w-full'}>
        {isLoading && <Spinner label={t('Graph wird geladen …')} />}
        {error && !data && (
          <p className="py-8 text-center text-sm font-medium text-error-text">
            {t('Die Wissenssammlung konnte nicht geladen werden.')}
          </p>
        )}

        {index && !activeTargetId && (
          <GraphEntryPicker index={index} accentColor={accentColor} onPick={handleSetTarget} />
        )}

        {index && activeTargetId && !graph && (
          <EmptyState
            icon={<Icon name="graph" size={22} />}
            title={t('Noch keine Einträge')}
            description={t('Keine Voraussetzungen für diesen Begriff hinterlegt.')}
          />
        )}

        {index && graph && (
          <div className="flex flex-1 flex-col gap-3">
            {/* Steuerleiste: Kennzahlen, Entfaltung, Hintergrund- und Bekannt-Schalter */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-surface px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-[7px] px-2 py-0.5 font-mono text-xs font-semibold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {module}
                </span>
                <span className="font-display text-base font-bold text-ink">
                  <MathText text={graph.nodeById.get(graph.targetId)?.term ?? ''} />
                </span>
                <span className="font-mono text-xs text-muted">
                  {t(graph.coreCount === 1 ? '{core} Grundlage · {depth} Ebene' : '{core} Grundlagen · {depth} Ebenen', {
                    core: graph.coreCount,
                    depth: graph.coreDepth,
                  })}
                </span>
                {graph.backgroundCount > 0 && (
                  <Pill tone="neutral">
                    {t(graph.backgroundCount === 1 ? '{count} Hintergrundkonzept' : '{count} Hintergrundkonzepte', {
                      count: graph.backgroundCount,
                    })}
                  </Pill>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Entfaltungssteuerung */}
                {hasPrereqs && !isUnfolding && !isFullyUnfolded && (
                  <Button size="sm" variant="primary" onClick={startUnfold}>
                    <Icon name="sparkle" size={15} />
                    {t('Von Grund auf erklären')}
                  </Button>
                )}
                {isUnfolding && (
                  <Button size="sm" variant="secondary" onClick={cancelUnfold}>
                    <Icon name="x" size={15} />
                    {t('Alle sofort zeigen')}
                  </Button>
                )}
                {hasPrereqs && !isUnfolding && isFullyUnfolded && (
                  <button
                    type="button"
                    onClick={collapseToTarget}
                    className="inline-flex h-8 items-center gap-1 rounded-[9px] border border-line bg-surface-2 px-2.5 text-xs font-medium text-muted hover:border-line-strong hover:text-ink"
                  >
                    <Icon name="refresh" size={13} />
                    {t('Nur Ziel')}
                  </button>
                )}

                {/* Grundlagen / Mit Hintergrund */}
                {graph.backgroundCount > 0 && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeBackground}
                    onClick={() => setIncludeBackground((v) => !v)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-xs font-medium transition-colors ${
                      includeBackground
                        ? 'border-primary bg-primary-soft text-primary-text'
                        : 'border-line bg-surface-2 text-muted hover:text-ink'
                    }`}
                  >
                    <span>
                      {includeBackground
                        ? t('Mit Hintergrund (+{count})', { count: graph.backgroundCount })
                        : t('Grundlagen')}
                    </span>
                  </button>
                )}

                {/* Bekanntes ausblenden */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={hideKnown}
                  onClick={() => setHideKnown((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-xs font-medium transition-colors ${
                    hideKnown
                      ? 'border-success/40 bg-success-soft text-success-text'
                      : 'border-line bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  <Icon name={hideKnown ? 'eyeOff' : 'eye'} size={14} />
                  <span>{t('Bekanntes ausblenden')}</span>
                  {hideKnown && graph.hiddenKnownCount > 0 && (
                    <span className="font-mono">({graph.hiddenKnownCount})</span>
                  )}
                </button>

                {/* Mobil: Umschalter Schrittpfad / Graph */}
                <div className="inline-flex rounded-[9px] border border-line bg-surface-2 p-0.5 md:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileMode('list')}
                    className={`rounded-[7px] px-2 py-1 text-xs font-medium ${
                      mobileMode === 'list' ? 'bg-surface text-ink shadow-card' : 'text-muted'
                    }`}
                  >
                    {t('Schrittpfad')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileMode('graph')}
                    className={`rounded-[7px] px-2 py-1 text-xs font-medium ${
                      mobileMode === 'graph' ? 'bg-surface text-ink shadow-card' : 'text-muted'
                    }`}
                  >
                    {t('Graph')}
                  </button>
                </div>
              </div>
            </div>

            {/* Hauptbereich: Graph-Canvas + Rechtes Detailpanel */}
            <div className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_296px] lg:grid-cols-[minmax(0,1fr)_308px] xl:grid-cols-[minmax(0,1fr)_340px]">
              {/* Canvas oder Mobile Schrittpfad */}
              <div className="relative flex flex-col overflow-hidden rounded-[16px] border border-line bg-surface">
                {mobileMode === 'list' ? (
                  <div className="max-h-[70dvh] overflow-y-auto px-3 py-2 md:hidden">
                    <MobileStepList
                      graph={graph}
                      index={index}
                      localKnownIds={localKnownIds}
                      onToggleSelfKnown={handleToggleSelfKnown}
                      onSelectNode={(id) => {
                        setSelectedEdge(null);
                        setSelectedNodeId(id);
                      }}
                    />
                  </div>
                ) : null}

                <div className={`${mobileMode === 'list' ? 'hidden md:block' : 'block'} relative ${canvasHeightClass}`}>
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center">
                        <Spinner size="md" label={t('Graph wird geladen …')} />
                      </div>
                    }
                  >
                    <LazyGraphCanvas
                      graph={graph}
                      revealedStep={revealedStep}
                      isUnfolding={isUnfolding}
                      selectedNodeId={selectedNodeId}
                      selectedEdgeId={selectedEdge?.id ?? null}
                      accentColor={accentColor}
                      reducedMotion={reducedMotion}
                      onSelectNode={(id) => {
                        setSelectedEdge(null);
                        setSelectedNodeId(id);
                      }}
                      onSelectEdge={(edge) => {
                        setSelectedNodeId(null);
                        setSelectedEdge(edge);
                      }}
                      onClearSelection={() => {
                        setSelectedNodeId(null);
                        setSelectedEdge(null);
                      }}
                    />
                  </Suspense>

                  {/* Zielbegriff-Start-Callout direkt auf dem Canvas, solange noch eingeklappt */}
                  {hasPrereqs && !isUnfolding && revealedStep === 0 && (
                    <div className="pointer-events-none absolute inset-x-4 bottom-16 z-20 flex justify-center">
                      <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-[14px] border border-line-strong bg-elevated/95 px-4 py-3 shadow-elevated backdrop-blur-md">
                        <div className="text-sm">
                          <p className="font-semibold text-ink">{t('Zielbegriff zuerst')}</p>
                          <p className="text-xs text-muted">
                            {t('Schau dir an, worauf „{term}“ aufbaut.', {
                              term: plainMath(graph.nodeById.get(graph.targetId)?.term ?? ''),
                            })}
                          </p>
                        </div>
                        <Button size="sm" variant="primary" onClick={startUnfold}>
                          <Icon name="sparkle" size={15} />
                          {t('Von Grund auf erklären')}
                        </Button>
                      </div>
                    </div>
                  )}

                  {!hasPrereqs && (
                    <div className="pointer-events-none absolute inset-x-4 bottom-14 z-10 flex justify-center">
                      <div className="rounded-[12px] border border-line bg-surface/95 px-3.5 py-2 text-xs text-muted shadow-card">
                        {t('Keine Voraussetzungen für diesen Begriff hinterlegt.')}
                      </div>
                    </div>
                  )}

                  {/* Kanten-Begründungs-Karte auf Mobilgeräten (auf Desktop steht sie rechts im Detailpanel) */}
                  {selectedEdge && !isDesktop && (
                    <div className="absolute inset-x-3 bottom-3 z-20 rounded-[14px] border border-primary/40 bg-elevated/95 p-3 shadow-elevated backdrop-blur-md">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-text">
                            {selectedEdge.type === 'background'
                              ? t('Hilfreicher Hintergrund')
                              : t('Wesentliche Grundlage')}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-ink">
                            <MathText text={graph.nodeById.get(selectedEdge.source)?.term ?? ''} />
                            {' → '}
                            <MathText text={graph.nodeById.get(selectedEdge.target)?.term ?? ''} />
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedEdge(null)}
                          aria-label={t('Schließen')}
                          className="rounded-[6px] p-1 text-muted hover:text-ink"
                        >
                          <Icon name="x" size={14} />
                        </button>
                      </div>
                      <div className="mt-1.5 text-sm text-ink">
                        {selectedEdge.why ? (
                          <Markdown inline text={selectedEdge.why} />
                        ) : (
                          <span className="text-muted">{t('Keine eigene Begründung hinterlegt.')}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Kleine Legende */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line bg-surface-2/70 px-3.5 py-2 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] border border-primary bg-primary-soft" aria-hidden />
                    {t('Ziel')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border border-success bg-success-soft text-success-text" aria-hidden>
                      <Icon name="check" size={9} weight={2.6} />
                    </span>
                    {t('Beherrscht')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] border border-warning bg-warning-soft" aria-hidden />
                    {t('Unsicher')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] border border-line-strong bg-surface" aria-hidden />
                    {t('Noch nicht getestet')}
                  </span>
                  {graph.backgroundCount > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-[3px] border border-dashed border-line-strong bg-surface" aria-hidden />
                      {t('Hintergrund')}
                    </span>
                  )}
                  {hasAnySelfMarks && (
                    <span className="inline-flex items-center gap-1 text-success-text">
                      · {t('Eigene Angabe')}
                    </span>
                  )}
                  <span className="ml-auto hidden lg:inline text-[11px] text-muted">
                    {t('Tastatur: Tab/Pfeile wechseln Knoten, Enter öffnet.')}
                  </span>
                </div>
              </div>

              {/* Rechtes Detailpanel (Desktop & Tablet) */}
              {isDesktop && (
                <aside className="md:max-h-[calc(100dvh-12.5rem)] md:overflow-y-auto md:rounded-[16px] md:border md:border-line md:bg-surface md:p-4">
                {selectedItem ? (
                  <EntryDetail
                    item={selectedItem}
                    module={module}
                    index={index}
                    accentColor={accentColor}
                    bookmarked={bookmarks.includes(selectedItem.id)}
                    localKnownIds={localKnownIds}
                    onToggleBookmark={handleToggleBookmark}
                    onToggleSelfKnown={handleToggleSelfKnown}
                    onSelectEntry={(id) => {
                      if (graph.nodeById.has(id)) {
                        setSelectedNodeId(id);
                      } else {
                        handleSetTarget(id);
                      }
                    }}
                    onSetGraphTarget={handleSetTarget}
                    onOpenInLibrary={onOpenInLibrary}
                    graphReasons={selectedReasons}
                    isTargetInGraph={canonicalEntryId(selectedItem.id, index.aliases) === graph.targetId}
                    onStartUnfold={hasPrereqs && !isUnfolding && !isFullyUnfolded ? startUnfold : undefined}
                  />
                ) : selectedEdge ? (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
                      {t('Beziehung im Graph')}
                    </p>
                    <h3 className="font-display text-lg font-bold text-ink">
                      <MathText text={graph.nodeById.get(selectedEdge.source)?.term ?? ''} />
                      {' → '}
                      <MathText text={graph.nodeById.get(selectedEdge.target)?.term ?? ''} />
                    </h3>
                    <div className="rounded-[12px] border border-line bg-surface-2 p-3 text-sm text-ink">
                      {selectedEdge.why ? (
                        <Markdown text={selectedEdge.why} />
                      ) : (
                        t('Keine eigene Begründung hinterlegt.')
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <EmptyState
                      icon={<Icon name="graph" size={20} />}
                      title={t('Warum brauche ich das?')}
                      description={t('Klicke auf einen Knoten oder eine Kante, um die Begründung zu sehen.')}
                    />
                    {index.byId.has(graph.targetId) && (
                      <Button
                        full
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedNodeId(graph.targetId)}
                      >
                        <Icon name="target" size={15} />
                        {plainMath(graph.nodeById.get(graph.targetId)?.term ?? '')}
                      </Button>
                    )}
                  </div>
                )}
              </aside>
              )}
            </div>

            {/* Handy: Detail als Bottom-Sheet */}
            {!isDesktop && (
              <Modal
                open={Boolean(selectedItem)}
                onClose={() => setSelectedNodeId(null)}
                title={selectedItem ? selectedItem.entry.term : undefined}
                titleText={selectedItem ? plainMath(selectedItem.entry.term) : undefined}
                size="lg"
              >
                {selectedItem && (
                  <EntryDetail
                    item={selectedItem}
                    module={module}
                    index={index}
                    accentColor={accentColor}
                    bookmarked={bookmarks.includes(selectedItem.id)}
                    localKnownIds={localKnownIds}
                    onToggleBookmark={handleToggleBookmark}
                    onToggleSelfKnown={handleToggleSelfKnown}
                    onSelectEntry={(id) => {
                      if (graph.nodeById.has(id)) {
                        setSelectedNodeId(id);
                      } else {
                        setSelectedNodeId(null);
                        handleSetTarget(id);
                      }
                    }}
                    onSetGraphTarget={(id) => {
                      setSelectedNodeId(null);
                      handleSetTarget(id);
                    }}
                    onOpenInLibrary={onOpenInLibrary}
                    graphReasons={selectedReasons}
                    isTargetInGraph={canonicalEntryId(selectedItem.id, index.aliases) === graph.targetId}
                  />
                )}
              </Modal>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
