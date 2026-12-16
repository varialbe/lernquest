import type { DiscoverItem, UnitNode } from '@lernquest/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Modal } from '../../components/ui.tsx';
import { usePathT } from '../../i18n/features/path.ts';
import {
  filterUnitsByQuery,
  isUnitCompleted,
  levelCountSummary,
  mergeUnitLevels,
} from './logic.ts';

function LectureNavList({
  units,
  discoverItems,
  activeUnitId,
  currentUnitId,
  accentColor,
  textColor,
  query,
  onQueryChange,
  onSelectUnit,
  syncScrollInside,
}: {
  units: UnitNode[];
  discoverItems: DiscoverItem[];
  activeUnitId: string | null;
  currentUnitId: string | null;
  accentColor: string;
  textColor: string;
  query: string;
  onQueryChange: (next: string) => void;
  onSelectUnit: (unitId: string) => void;
  syncScrollInside?: boolean;
}) {
  const t = usePathT();
  const listRef = useRef<HTMLUListElement>(null);
  const filtered = useMemo(() => filterUnitsByQuery(units, query), [units, query]);

  useEffect(() => {
    if (!syncScrollInside || !activeUnitId || !listRef.current) return;
    const container = listRef.current;
    const target = container.querySelector<HTMLElement>(`[data-nav-unit="${CSS.escape(activeUnitId)}"]`);
    if (!target) return;
    const top = target.offsetTop;
    const bottom = top + target.offsetHeight;
    if (top < container.scrollTop + 8) {
      container.scrollTop = Math.max(0, top - 8);
    } else if (bottom > container.scrollTop + container.clientHeight - 8) {
      container.scrollTop = bottom - container.clientHeight + 8;
    }
  }, [activeUnitId, syncScrollInside]);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="relative mb-2.5">
        <Icon
          name="search"
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t('Vorlesung suchen …')}
          aria-label={t('Vorlesung suchen …')}
          className="h-9 w-full rounded-[10px] border border-line bg-surface-2 pl-8 pr-8 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label={t('Suche zurücksetzen')}
            className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink"
          >
            <Icon name="x" size={14} />
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-line px-3 py-5 text-center text-[13px] text-muted">
          {t('Keine passende Vorlesung')}
        </p>
      ) : (
        <ul
          ref={listRef}
          className="m-0 max-h-[calc(100dvh-16rem)] list-none space-y-0.5 overflow-y-auto p-0 pr-0.5"
        >
          {filtered.map((unit) => {
            const active = unit.id === activeUnitId;
            const current = unit.id === currentUnitId;
            const done = isUnitCompleted(unit);
            const merged = mergeUnitLevels(unit, discoverItems);
            const counts = levelCountSummary(merged);

            return (
              <li key={unit.id} data-nav-unit={unit.id}>
                <button
                  type="button"
                  onClick={() => onSelectUnit(unit.id)}
                  aria-current={active ? 'location' : undefined}
                  className={`flex w-full items-center gap-2 rounded-[10px] border px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                    active
                      ? 'border-line-strong bg-elevated font-semibold text-ink shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                      : 'border-transparent text-muted hover:bg-surface-2/80 hover:text-ink'
                  }`}
                >
                  <span
                    className="w-5 shrink-0 font-mono text-xs font-semibold tabular-nums"
                    style={{ color: active || current ? textColor : undefined }}
                  >
                    {String(unit.number).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <MathText text={unit.title} />
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {done ? (
                      <Icon name="check" size={13} weight={2.4} className="text-success-text" />
                    ) : current ? (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: accentColor }}
                        aria-label={t('Aktuell')}
                      />
                    ) : (
                      <span className="font-mono text-[11px] tabular-nums text-muted">
                        {counts.done}/{counts.total}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Desktop: links klebende Vorlesungsübersicht mit Suche und Scroll-Spy. */
export function LectureSidebar({
  units,
  discoverItems,
  activeUnitId,
  currentUnitId,
  accentColor,
  textColor,
  onSelectUnit,
}: {
  units: UnitNode[];
  discoverItems: DiscoverItem[];
  activeUnitId: string | null;
  currentUnitId: string | null;
  accentColor: string;
  textColor: string;
  onSelectUnit: (unitId: string) => void;
}) {
  const t = usePathT();
  const [query, setQuery] = useState('');
  const doneCount = useMemo(() => units.filter(isUnitCompleted).length, [units]);

  return (
    <aside
      aria-label={t('Vorlesungsübersicht')}
      className="sticky top-20 hidden rounded-[16px] border border-line bg-surface p-3.5 lg:block"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
        <span className="font-display text-sm font-bold text-ink">{t('Vorlesungsübersicht')}</span>
        <span className="font-mono text-xs tabular-nums text-muted">
          {doneCount}/{units.length}
        </span>
      </div>
      <LectureNavList
        units={units}
        discoverItems={discoverItems}
        activeUnitId={activeUnitId}
        currentUnitId={currentUnitId}
        accentColor={accentColor}
        textColor={textColor}
        query={query}
        onQueryChange={setQuery}
        onSelectUnit={onSelectUnit}
        syncScrollInside
      />
    </aside>
  );
}

/** Mobil/Tablet: Sprung-Auswahl als Bottom-Sheet. */
export function LectureJumpSheet({
  open,
  onClose,
  units,
  discoverItems,
  activeUnitId,
  currentUnitId,
  accentColor,
  textColor,
  onSelectUnit,
}: {
  open: boolean;
  onClose: () => void;
  units: UnitNode[];
  discoverItems: DiscoverItem[];
  activeUnitId: string | null;
  currentUnitId: string | null;
  accentColor: string;
  textColor: string;
  onSelectUnit: (unitId: string) => void;
}) {
  const t = usePathT();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={t('Vorlesung wählen')} size="md">
      <LectureNavList
        units={units}
        discoverItems={discoverItems}
        activeUnitId={activeUnitId}
        currentUnitId={currentUnitId}
        accentColor={accentColor}
        textColor={textColor}
        query={query}
        onQueryChange={setQuery}
        onSelectUnit={(id) => {
          onClose();
          onSelectUnit(id);
        }}
      />
    </Modal>
  );
}
