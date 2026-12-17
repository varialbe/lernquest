import { moduleInfo, type LevelNode, type ModuleId, type UnitNode } from '@lernquest/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, EmptyState, ProgressBar, Segmented, Skeleton } from '../components/ui.tsx';
import {
  buildPathSearch,
  findCurrentLevelId,
  findCurrentUnitId,
  isUnitCompleted,
  LectureJumpSheet,
  LectureSidebar,
  LevelDetailModal,
  loadCollapsedOverrides,
  loadPathViewMode,
  mergeUnitLevels,
  parsePathSearch,
  resolveUnitExpanded,
  saveCollapsedOverrides,
  saveModuleChoice,
  savePathViewMode,
  UnitListCard,
  UnitPathCard,
  useDiscover,
  type PathPlayMode,
  type PathViewMode,
} from '../features/path/index.ts';
import { moduleName } from '../i18n/catalog.ts';
import { usePathT } from '../i18n/features/path.ts';
import { useLocale } from '../i18n/index.tsx';
import { savedModule, useMe, usePath } from '../lib/queries.ts';
import { moduleColor, moduleTextColor } from '../lib/theme.ts';

function PathSkeleton() {
  return (
    <div className="space-y-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-[16px] border border-line bg-surface p-5">
          <div className="flex items-start gap-3.5">
            <Skeleton width={40} height={40} />
            <div className="flex-1 space-y-2">
              <Skeleton width="45%" height={20} />
              <Skeleton width="80%" height={14} />
            </div>
          </div>
          <div className="mt-4 space-y-2.5 border-t border-line pt-3">
            <Skeleton width="100%" height={36} />
            <Skeleton width="100%" height={36} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function LearningPathContent({ standalone = false }: { standalone?: boolean }) {
  const { locale } = useLocale();
  const t = usePathT();
  const searchStr = useSearch();
  const [, navigate] = useLocation();
  const { data: pathData, isLoading: pathLoading, error: pathError } = usePath();
  const { data: discoverData } = useDiscover();

  const { data: me } = useMe();
  const availableModules = me?.modules ?? [];
  const moduleIds = useMemo(() => availableModules.map((m) => m.id), [availableModules]);

  const urlState = useMemo(
    () => (standalone ? parsePathSearch(searchStr, savedModule(availableModules), moduleIds) : null),
    [standalone, searchStr, availableModules, moduleIds],
  );
  const [embeddedMod, setEmbeddedMod] = useState<ModuleId | null>(() => savedModule(availableModules));
  const rawMod = urlState ? urlState.mod : embeddedMod;
  const mod = rawMod && moduleIds.includes(rawMod) ? rawMod : (moduleIds[0] ?? null);
  const focusedUnitId = urlState?.unitId ?? null;

  const [viewMode, setViewMode] = useState<PathViewMode>(loadPathViewMode);
  const [playMode, setPlayMode] = useState<PathPlayMode>('guided');
  const [collapsedOverrides, setCollapsedOverrides] = useState<Record<string, boolean>>(loadCollapsedOverrides);
  const [activeUnitId, setActiveUnitId] = useState<string | null>(focusedUnitId);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<{ unit: UnitNode; level: LevelNode } | null>(null);

  const ignoreSpyUntilRef = useRef(0);
  const didInitialScrollRef = useRef<string | null>(null);

  const module = useMemo(() => pathData?.modules.find((m) => m.id === mod), [pathData, mod]);
  const units = module?.units ?? [];
  const discoverItems = useMemo(
    () => discoverData?.modules.find((m) => m.id === mod)?.items ?? [],
    [discoverData, mod],
  );

  const accentColor = moduleColor(mod ?? '');
  const textColor = moduleTextColor(mod ?? '');

  const currentUnitId = useMemo(() => findCurrentUnitId(units), [units]);
  const currentLevelId = useMemo(
    () => findCurrentLevelId(units, discoverItems),
    [units, discoverItems],
  );

  // Modulwechsel (inkl. URL-Sync auf /lernpfad und localStorage)
  const handleChangeModule = useCallback(
    (nextMod: ModuleId) => {
      saveModuleChoice(nextMod);
      setSelectedLevel(null);
      setActiveUnitId(null);
      didInitialScrollRef.current = null;
      if (standalone) {
        navigate(`/lernpfad${buildPathSearch(nextMod)}`);
      } else {
        setEmbeddedMod(nextMod);
      }
    },
    [standalone, navigate],
  );

  const handleChangeView = useCallback((next: PathViewMode) => {
    setViewMode(next);
    savePathViewMode(next);
  }, []);

  const handleToggleExpand = useCallback((unit: UnitNode, currentlyExpanded: boolean) => {
    setCollapsedOverrides((prev) => {
      const next = { ...prev, [unit.id]: !currentlyExpanded };
      saveCollapsedOverrides(next);
      return next;
    });
  }, []);

  const scrollToUnit = useCallback((unitId: string, instant = false) => {
    const el = document.querySelector<HTMLElement>(`[data-unit-id="${CSS.escape(unitId)}"]`);
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const farJump = Math.abs(el.getBoundingClientRect().top) > 1600;
    el.scrollIntoView({
      block: 'start',
      behavior: instant || reduced || farJump ? 'instant' : 'smooth',
    });
  }, []);

  const handleJumpToUnit = useCallback(
    (unitId: string) => {
      ignoreSpyUntilRef.current = Date.now() + 650;
      didInitialScrollRef.current = `${mod}:${unitId}`;
      setActiveUnitId(unitId);
      setCollapsedOverrides((prev) => {
        if (prev[unitId] === true) return prev;
        const next = { ...prev, [unitId]: true };
        saveCollapsedOverrides(next);
        return next;
      });
      if (standalone) {
        navigate(`/lernpfad${buildPathSearch(mod, unitId)}`, { replace: true });
      }
      requestAnimationFrame(() => scrollToUnit(unitId));
    },
    [mod, standalone, navigate, scrollToUnit],
  );

  // Deep-Link ?u=<unitId> oder automatischer Sprung bei späteren aktuellen Vorlesungen
  useEffect(() => {
    if (!standalone || !units.length) return;
    const key = `${mod}:${focusedUnitId ?? ''}`;
    if (didInitialScrollRef.current === key) return;
    didInitialScrollRef.current = key;

    if (focusedUnitId && units.some((u) => u.id === focusedUnitId)) {
      setActiveUnitId(focusedUnitId);
      setCollapsedOverrides((prev) => {
        if (prev[focusedUnitId] === true) return prev;
        const next = { ...prev, [focusedUnitId]: true };
        saveCollapsedOverrides(next);
        return next;
      });
      requestAnimationFrame(() => scrollToUnit(focusedUnitId, true));
      return;
    }

    const currentIdx = currentUnitId ? units.findIndex((u) => u.id === currentUnitId) : -1;
    setActiveUnitId(currentUnitId ?? units[0]!.id);
    if (currentIdx >= 2 && currentUnitId) {
      requestAnimationFrame(() => scrollToUnit(currentUnitId, true));
    }
  }, [standalone, mod, units, focusedUnitId, currentUnitId, scrollToUnit]);

  // Scroll-Spy für die linke Vorlesungsübersicht
  useEffect(() => {
    if (!units.length) return;
    let rafId = 0;

    const updateActive = () => {
      rafId = 0;
      if (Date.now() < ignoreSpyUntilRef.current) return;
      const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-unit-id]'));
      if (!sections.length) return;

      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (nearBottom) {
        const lastId = sections[sections.length - 1]!.dataset.unitId ?? null;
        if (lastId) setActiveUnitId(lastId);
        return;
      }

      let candidate = sections[0]!.dataset.unitId ?? null;
      for (const section of sections) {
        const top = section.getBoundingClientRect().top;
        if (top <= 148) {
          candidate = section.dataset.unitId ?? candidate;
        } else {
          break;
        }
      }
      if (candidate) setActiveUnitId(candidate);
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateActive);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [units]);

  const progressPct = module ? Math.round(module.progress * 100) : 0;

  if (me && availableModules.length === 0) {
    return (
      <EmptyState
        icon={<Icon name="route" size={24} />}
        title={t('Noch keine Fächer vorhanden')}
        description={t('Lege unter „Mein Stoff“ dein erstes Fach an oder tritt einem Wissensbereich bei.')}
        action={
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link
              href="/stoff"
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-primary bg-primary px-4 text-sm font-semibold text-on-primary transition-[filter] hover:brightness-105"
            >
              {t('Mein Stoff')}
              <Icon name="arrowRight" size={16} />
            </Link>
            <Link
              href="/bereich"
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-2"
            >
              {t('Wissensbereich')}
            </Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Steuerleiste: Modul, Fortschritt, Liste/Pfad, Geführt/Frei, Mobil-Sprung */}
      <div className="rounded-[16px] border border-line bg-surface p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {mod && availableModules.length > 0 && (
                <Segmented
                  value={mod}
                  onChange={handleChangeModule}
                  options={availableModules.map((m) => ({
                    value: m.id,
                    label: moduleInfo(m.id).short,
                    color: moduleColor(m.id),
                  }))}
                />
              )}
              {module && (
                <span className="font-mono text-sm font-semibold tabular-nums text-muted">
                  {t('{pct} % geschafft', { pct: progressPct })}
                </span>
              )}
            </div>
            {mod && (
              <p className="mt-1.5 truncate text-sm text-muted">
                {moduleName(mod, locale)}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              value={viewMode}
              onChange={handleChangeView}
              options={[
                { value: 'list', label: t('Liste') },
                { value: 'path', label: t('Pfad') },
              ]}
            />
            <Segmented
              value={playMode}
              onChange={setPlayMode}
              options={[
                { value: 'guided', label: t('Geführt') },
                { value: 'free', label: t('Frei') },
              ]}
            />
            {units.length > 0 && (
              <div className={standalone ? 'lg:hidden' : ''}>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setJumpOpen(true)}
                >
                  <Icon name="search" size={15} />
                  <span>{t('Vorlesungen ({count})', { count: units.length })}</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {module && (
          <div className="mt-3">
            <ProgressBar value={module.progress} color={accentColor} height={6} />
          </div>
        )}
      </div>

      {playMode === 'free' && (
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-[12px] border border-primary/25 bg-primary-soft px-3.5 py-2.5 text-sm text-ink"
        >
          <Icon name="info" size={17} className="shrink-0 text-primary-text" />
          <span>{t('Zählt für deine Wiederholungen, nicht für XP und Freischaltungen.')}</span>
        </div>
      )}

      {pathLoading && <PathSkeleton />}

      {pathError && !pathData && (
        <EmptyState
          icon={<Icon name="alert" size={22} />}
          title={t('Lernpfad konnte nicht geladen werden.')}
        />
      )}

      {module && units.length === 0 && (
        <EmptyState
          icon={<Icon name="route" size={22} />}
          title={t('Noch keine Vorlesungen')}
          description={t(
            'Aus Vorlesungsmitschriften und den dazugehörigen Folien entstehen hier interaktive Übungen, Karteikarten und Lernpfade.',
          )}
        />
      )}

      {module && units.length > 0 && (
        <div
          className={
            standalone
              ? 'grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)]'
              : 'space-y-4'
          }
        >
          {standalone && (
            <LectureSidebar
              units={units}
              discoverItems={discoverItems}
              activeUnitId={activeUnitId}
              currentUnitId={currentUnitId}
              accentColor={accentColor}
              textColor={textColor}
              onSelectUnit={handleJumpToUnit}
            />
          )}

          <div className="min-w-0 space-y-4">
            {units.map((unit, idx) => {
              const levels = mergeUnitLevels(unit, discoverItems);
              const completed = isUnitCompleted(unit);
              const isCurrentUnit = unit.id === currentUnitId;
              const expanded = resolveUnitExpanded(
                unit,
                currentUnitId,
                focusedUnitId,
                collapsedOverrides,
              );

              return viewMode === 'list' ? (
                <UnitListCard
                  key={unit.id}
                  unit={unit}
                  mod={mod}
                  levels={levels}
                  accentColor={accentColor}
                  textColor={textColor}
                  completed={completed}
                  isCurrentUnit={isCurrentUnit}
                  currentLevelId={currentLevelId}
                  expanded={expanded}
                  playMode={playMode}
                  onToggleExpand={() => handleToggleExpand(unit, expanded)}
                  onNavigate={(href) => navigate(href)}
                />
              ) : (
                <UnitPathCard
                  key={unit.id}
                  unit={unit}
                  unitIndex={idx}
                  mod={mod}
                  levels={levels}
                  accentColor={accentColor}
                  textColor={textColor}
                  completed={completed}
                  isCurrentUnit={isCurrentUnit}
                  currentLevelId={currentLevelId}
                  expanded={expanded}
                  playMode={playMode}
                  onToggleExpand={() => handleToggleExpand(unit, expanded)}
                  onSelectLevel={(u, l) => setSelectedLevel({ unit: u, level: l })}
                />
              );
            })}
          </div>
        </div>
      )}

      <LectureJumpSheet
        open={jumpOpen}
        onClose={() => setJumpOpen(false)}
        units={units}
        discoverItems={discoverItems}
        activeUnitId={activeUnitId}
        currentUnitId={currentUnitId}
        accentColor={accentColor}
        textColor={textColor}
        onSelectUnit={handleJumpToUnit}
      />

      <LevelDetailModal
        selection={selectedLevel}
        accentColor={accentColor}
        playMode={playMode}
        onClose={() => setSelectedLevel(null)}
        onNavigate={(href) => navigate(href)}
      />
    </div>
  );
}

export default function LearningPath() {
  const t = usePathT();
  return (
    <Page
      width="wide"
      topLeft={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Lernpfad')}</h1>}
    >
      <LearningPathContent standalone />
    </Page>
  );
}
