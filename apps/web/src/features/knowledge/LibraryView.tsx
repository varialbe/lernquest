import {
  KNOWLEDGE_KIND_LABEL,
  MODULE_INFO,
  type KnowledgeEntryView,
  type ModuleId,
} from '@lernquest/shared';
import { memo, useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { MathText, plainMath } from '../../components/MathText.tsx';
import { Mascot } from '../../components/Pet.tsx';
import { EmptyState, Modal, Pill } from '../../components/ui.tsx';
import { knowledgeKindLabel } from '../../i18n/catalog.ts';
import { commonText, currentLocale } from '../../i18n/common.ts';
import { useKnowledgeT } from '../../i18n/features/knowledge.ts';
import { useLocale } from '../../i18n/index.tsx';
import type { KnowledgeSort } from '../../lib/knowledge.ts';
import { EntryDetail } from './EntryDetail.tsx';
import {
  resolveEntryKnowledgeStatus,
  type IndexedKnowledgeEntry,
  type KnowledgeUnit,
  type ModuleKnowledgeIndex,
} from './graphModel.ts';
import type { RecentKnowledgeItem } from './storage.ts';

const KIND_ORDER = Object.keys(KNOWLEDGE_KIND_LABEL) as KnowledgeEntryView['kind'][];

const SORTS: { value: KnowledgeSort; label: string }[] = [
  { value: 'lecture', label: 'Vorlesung' },
  { value: 'az', label: 'A–Z' },
  { value: 'kind', label: 'Art' },
];

export const normKnowledgeText = (s: string) =>
  plainMath(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');

const sortKey = (term: string) => plainMath(term).replace(/^[^\p{L}\p{N}]+/u, '');
const byTerm = (a: IndexedKnowledgeEntry, b: IndexedKnowledgeEntry) =>
  sortKey(a.entry.term).localeCompare(sortKey(b.entry.term), currentLocale(), {
    sensitivity: 'base',
    numeric: true,
  });

const letterOf = (term: string) => {
  const c = normKnowledgeText(sortKey(term)).charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

export function searchKnowledgeList(units: KnowledgeUnit[], q: string): { e: KnowledgeEntryView; unit: KnowledgeUnit; score: number }[] {
  const words = normKnowledgeText(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: { e: KnowledgeEntryView; unit: KnowledgeUnit; score: number }[] = [];
  for (const unit of units) {
    for (const e of unit.entries) {
      const term = normKnowledgeText(e.term);
      const body = normKnowledgeText(`${e.short} ${e.explanation} ${e.example ?? ''} ${e.related.join(' ')}`);
      if (!words.every((w) => term.includes(w) || body.includes(w))) continue;
      const full = words.join(' ');
      const score =
        (term === full ? 100 : 0) +
        (term.startsWith(full) ? 50 : 0) +
        words.filter((w) => term.includes(w)).length * 10;
      hits.push({ e, unit, score });
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.unit.unitNumber - b.unit.unitNumber).slice(0, 80);
}

/** Schlanke, performante Listenzeile (bis 653 Einträge ohne Ruckeln). */
const EntryRow = memo(function EntryRow({
  item,
  selected,
  bookmarked,
  isKnown,
  isUncertain,
  kindLabel,
  lectureShortLabel,
  onSelect,
}: {
  item: IndexedKnowledgeEntry;
  selected: boolean;
  bookmarked: boolean;
  isKnown: boolean;
  isUncertain: boolean;
  kindLabel: string;
  lectureShortLabel?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      aria-current={selected ? 'true' : undefined}
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 68px' }}
      className={`w-full rounded-[12px] border px-3 py-2.5 text-left transition-colors ${
        selected
          ? 'border-primary bg-primary-soft'
          : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[15px] font-semibold leading-snug text-ink">
              <MathText text={item.entry.term} />
            </span>
            <Pill tone="neutral">{kindLabel}</Pill>
            {lectureShortLabel && (
              <span className="font-mono text-[11px] font-medium text-muted">{lectureShortLabel}</span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">{plainMath(item.entry.short)}</p>
        </div>
        <div className="mt-0.5 flex shrink-0 items-center gap-1">
          {bookmarked && <Icon name="bookmark" size={14} className="text-primary-text" fill="currentColor" />}
          {isKnown && <Icon name="check" size={15} weight={2.3} className="text-success-text" />}
          {!isKnown && isUncertain && <span className="h-2 w-2 rounded-full bg-warning" aria-hidden />}
          <Icon name="chevronRight" size={16} className="text-muted lg:hidden" />
        </div>
      </div>
    </button>
  );
});

type ListScope = 'all' | 'bookmarks' | 'recent';

export function LibraryView({
  module,
  index,
  accentColor,
  q,
  sort,
  lecture,
  selectedId,
  bookmarks,
  recent,
  localKnownIds,
  onChangeQ,
  onChangeSort,
  onChangeLecture,
  onSelectEntry,
  onClearSelected,
  onExplain,
  onToggleBookmark,
  onToggleSelfKnown,
}: {
  module: ModuleId;
  index: ModuleKnowledgeIndex;
  accentColor: string;
  q: string;
  sort: KnowledgeSort;
  lecture: string | null;
  selectedId: string | null;
  bookmarks: string[];
  recent: RecentKnowledgeItem[];
  localKnownIds: Set<string>;
  onChangeQ: (next: string) => void;
  onChangeSort: (next: KnowledgeSort) => void;
  onChangeLecture: (next: string | null) => void;
  onSelectEntry: (id: string) => void;
  onClearSelected: () => void;
  onExplain: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onToggleSelfKnown: (canonicalId: string) => void;
}) {
  const { locale } = useLocale();
  const t = useKnowledgeT();
  const [lectureQuery, setLectureQuery] = useState('');
  const [newestFirst, setNewestFirst] = useState(false);
  const [scope, setScope] = useState<ListScope>('all');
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

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);
  const units = index.units;
  const lectures = useMemo(() => units.filter((u) => u.entries.length > 0), [units]);
  const total = useMemo(() => units.reduce((sum, u) => sum + u.entries.length, 0), [units]);

  const filteredLectures = useMemo(() => {
    const nq = normKnowledgeText(lectureQuery).trim();
    if (!nq) return lectures;
    return lectures.filter(
      (u) =>
        normKnowledgeText(u.unitTitle).includes(nq) ||
        `vo ${u.unitNumber}`.includes(nq) ||
        String(u.unitNumber) === nq,
    );
  }, [lectures, lectureQuery]);

  const shownUnits = useMemo(() => {
    const list = lecture ? units.filter((u) => u.unitId === lecture) : units;
    return newestFirst ? [...list].reverse() : list;
  }, [units, lecture, newestFirst]);

  const moduleBookmarks = useMemo(
    () => bookmarks.map((id) => index.byId.get(id)).filter((x): x is IndexedKnowledgeEntry => Boolean(x)),
    [bookmarks, index.byId],
  );
  const moduleRecent = useMemo(
    () => recent.map((r) => index.byId.get(r.id)).filter((x): x is IndexedKnowledgeEntry => Boolean(x)),
    [recent, index.byId],
  );

  const scopedItems = useMemo(() => {
    if (scope === 'bookmarks') return moduleBookmarks;
    if (scope === 'recent') return moduleRecent;
    return shownUnits.flatMap((u) =>
      u.entries.map((e) => index.byId.get(e.id)!).filter(Boolean),
    );
  }, [scope, moduleBookmarks, moduleRecent, shownUnits, index.byId]);

  const hits = useMemo(() => {
    if (!q.trim()) return [];
    const targetUnits = lecture ? units.filter((u) => u.unitId === lecture) : units;
    return searchKnowledgeList(targetUnits, q).map((h) => index.byId.get(h.e.id)!).filter(Boolean);
  }, [q, lecture, units, index.byId]);

  const groups = useMemo(() => {
    if (q.trim() || scope !== 'all') return [];
    if (sort === 'az') {
      const grouped = new Map<string, IndexedKnowledgeEntry[]>();
      for (const it of [...scopedItems].sort(byTerm)) {
        const l = letterOf(it.entry.term);
        const bucket = grouped.get(l);
        if (bucket) bucket.push(it);
        else grouped.set(l, [it]);
      }
      return [...grouped.entries()].map(([key, items]) => ({ key, title: key, items }));
    }
    if (sort === 'kind') {
      return KIND_ORDER.map((k) => ({
        key: k,
        title: knowledgeKindLabel(k, locale),
        items: scopedItems.filter((it) => it.entry.kind === k),
      })).filter((g) => g.items.length > 0);
    }
    return [];
  }, [q, scope, sort, scopedItems, locale]);

  const selectedItem = selectedId ? index.byId.get(selectedId) ?? null : null;

  const renderRow = (item: IndexedKnowledgeEntry, showLecture = true) => {
    const status = resolveEntryKnowledgeStatus(item.id, index, localKnownIds);
    return (
      <EntryRow
        key={item.id}
        item={item}
        selected={selectedId === item.id}
        bookmarked={bookmarkSet.has(item.id)}
        isKnown={status.isKnown}
        isUncertain={!status.isKnown && status.serverState === 'uncertain'}
        kindLabel={knowledgeKindLabel(item.entry.kind, locale)}
        lectureShortLabel={showLecture ? t('VO {num}', { num: item.unitNumber }) : undefined}
        onSelect={onSelectEntry}
      />
    );
  };

  if (total === 0) {
    return (
      <div className="flex flex-col items-center py-12 text-center">
        <Mascot pose="book" size={136} />
        <p className="mt-2 font-display text-lg font-bold text-ink">{t('Noch keine Einträge')}</p>
        <p className="mt-1 max-w-md text-sm text-muted">
          {t(
            'Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade für {module} zusammengestellt.',
            { module: MODULE_INFO[module].short },
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:grid-cols-[250px_minmax(0,1fr)_minmax(360px,430px)] lg:items-start">
      {/* Spalte 1 (Desktop lg+): Suchbare Vorlesungsliste */}
      <aside className="hidden lg:flex lg:max-h-[calc(100dvh-13.2rem)] lg:flex-col lg:rounded-[16px] lg:border lg:border-line lg:bg-surface lg:p-3">
        <div className="flex items-center justify-between gap-2 pb-2">
          <h2 className="font-display text-sm font-semibold text-ink">{t('Vorlesungen')}</h2>
          <span className="font-mono text-xs text-muted">{lectures.length}</span>
        </div>

        <div className="relative mb-2">
          <Icon name="search" size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={lectureQuery}
            onChange={(ev) => setLectureQuery(ev.target.value)}
            placeholder={t('Vorlesungen filtern …')}
            aria-label={t('Vorlesungen filtern …')}
            className="w-full rounded-[10px] border border-line bg-surface-2 py-1.5 pl-8 pr-2.5 text-[13px] text-ink outline-none focus:border-primary"
          />
        </div>

        <div className="no-scrollbar flex-1 space-y-1 overflow-y-auto pr-0.5">
          <button
            type="button"
            onClick={() => {
              onChangeLecture(null);
              setScope('all');
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-[10px] border px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
              !lecture && scope === 'all'
                ? 'border-primary bg-primary-soft text-primary-text'
                : 'border-transparent text-ink hover:bg-surface-2'
            }`}
          >
            <span className="truncate">{t('Alle Vorlesungen')}</span>
            <span className="font-mono text-xs text-muted">{total}</span>
          </button>

          {filteredLectures.length === 0 && (
            <p className="px-2 py-3 text-xs text-muted">{t('Keine passende Vorlesung.')}</p>
          )}

          {filteredLectures.map((u) => {
            const active = lecture === u.unitId && scope === 'all';
            return (
              <button
                key={u.unitId}
                type="button"
                onClick={() => {
                  onChangeLecture(u.unitId);
                  setScope('all');
                }}
                className={`flex w-full items-start gap-2 rounded-[10px] border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-primary bg-primary-soft'
                    : 'border-transparent hover:bg-surface-2'
                }`}
              >
                <span
                  className="mt-0.5 flex h-5 w-7 shrink-0 items-center justify-center rounded-[6px] font-mono text-[11px] font-semibold text-white"
                  style={{ backgroundColor: accentColor }}
                >
                  {u.unitNumber}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[13px] font-medium leading-snug text-ink">
                    <MathText text={u.unitTitle} />
                  </span>
                  <span className="font-mono text-[11px] text-muted">{u.entries.length}</span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Spalte 2: Suche, Sortierung, Filter & Begriffsliste */}
      <section className="flex min-w-0 flex-col md:max-h-[calc(100dvh-13.2rem)]">
        <div className="space-y-2.5 pb-3">
          {/* Suchfeld */}
          <div className="relative">
            <Icon name="search" size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={q}
              onChange={(ev) => onChangeQ(ev.target.value)}
              placeholder={t('{count} Begriffe in {module} durchsuchen …', {
                count: total,
                module: MODULE_INFO[module].short,
              })}
              aria-label={t('Begriff suchen …')}
              className="w-full rounded-[12px] border border-line bg-surface py-2.5 pl-10 pr-9 text-[15px] font-medium text-ink outline-none transition-colors focus:border-primary"
            />
            {q && (
              <button
                type="button"
                onClick={() => onChangeQ('')}
                aria-label={t('Suche leeren')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-[8px] p-1 text-muted hover:text-ink"
              >
                <Icon name="x" size={16} />
              </button>
            )}
          </div>

          {/* Sortierung + Vorlesungsfilter (mobil/tablet) + Lesezeichen/Zuletzt */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-[10px] border border-line bg-surface p-0.5"
              role="radiogroup"
              aria-label={t('Sortieren nach')}
            >
              {SORTS.map((s) => {
                const active = sort === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      onChangeSort(s.value);
                      setScope('all');
                    }}
                    className={`rounded-[8px] px-2.5 py-1 text-[13px] font-medium transition-colors ${
                      active ? 'text-white' : 'text-muted hover:text-ink'
                    }`}
                    style={active ? { backgroundColor: accentColor } : undefined}
                  >
                    {commonText(s.label, locale)}
                  </button>
                );
              })}
            </div>

            {sort === 'lecture' && !lecture && !q.trim() && scope === 'all' && (
              <button
                type="button"
                onClick={() => setNewestFirst((v) => !v)}
                aria-label={newestFirst ? t('Älteste Vorlesung zuerst') : t('Neueste Vorlesung zuerst')}
                className="rounded-[10px] border border-line bg-surface px-2.5 py-1.5 text-[13px] font-medium text-muted hover:border-line-strong hover:text-ink"
              >
                {newestFirst ? t('Neueste ↓') : t('Älteste ↓')}
              </button>
            )}

            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setScope(scope === 'bookmarks' ? 'all' : 'bookmarks')}
                aria-pressed={scope === 'bookmarks'}
                className={`inline-flex items-center gap-1 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  scope === 'bookmarks'
                    ? 'border-primary bg-primary-soft text-primary-text'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <Icon name="bookmark" size={13} fill={scope === 'bookmarks' ? 'currentColor' : undefined} />
                <span>{t('Lesezeichen')}</span>
                <span className="font-mono">{moduleBookmarks.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setScope(scope === 'recent' ? 'all' : 'recent')}
                aria-pressed={scope === 'recent'}
                className={`inline-flex items-center gap-1 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  scope === 'recent'
                    ? 'border-primary bg-primary-soft text-primary-text'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <Icon name="clock" size={13} />
                <span className="hidden sm:inline">{t('Zuletzt angesehen')}</span>
                <span className="font-mono">{moduleRecent.length}</span>
              </button>
            </div>
          </div>

          {/* Kompakter Vorlesungs-Wähler unterhalb von lg */}
          <div className="lg:hidden">
            <select
              value={lecture ?? ''}
              onChange={(ev) => {
                onChangeLecture(ev.target.value || null);
                setScope('all');
              }}
              aria-label={t('Vorlesung auswählen')}
              className="w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-sm font-medium text-ink outline-none focus:border-primary"
            >
              <option value="">
                {t('Alle Vorlesungen')} ({lectures.length})
              </option>
              {lectures.map((u) => (
                <option key={u.unitId} value={u.unitId}>
                  {t('Vorlesung {num} · {title}', { num: u.unitNumber, title: plainMath(u.unitTitle) })} ({u.entries.length})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollbare Liste */}
        <div className="no-scrollbar flex-1 space-y-2 md:overflow-y-auto md:pr-1">
          {q.trim() ? (
            <>
              <p className="px-0.5 text-xs font-medium text-muted">
                {hits.length
                  ? t('{count} Treffer', { count: hits.length })
                  : t('Nichts gefunden für „{q}“.', { q })}
              </p>
              <div className="space-y-1.5">{hits.map((item) => renderRow(item, true))}</div>
            </>
          ) : scope === 'bookmarks' ? (
            moduleBookmarks.length > 0 ? (
              <div className="space-y-1.5">{moduleBookmarks.map((item) => renderRow(item, true))}</div>
            ) : (
              <EmptyState icon={<Icon name="bookmark" size={20} />} title={t('Keine Lesezeichen gespeichert.')} />
            )
          ) : scope === 'recent' ? (
            moduleRecent.length > 0 ? (
              <div className="space-y-1.5">{moduleRecent.map((item) => renderRow(item, true))}</div>
            ) : (
              <EmptyState icon={<Icon name="clock" size={20} />} title={t('Noch keine Einträge angesehen.')} />
            )
          ) : sort !== 'lecture' ? (
            <div className="space-y-4">
              {groups.map((g) => (
                <section
                  key={g.key}
                  aria-label={g.title}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 320px' }}
                >
                  <div className="mb-1.5 flex items-baseline justify-between border-b border-line px-0.5 pb-1">
                    <h3 className="font-display text-sm font-bold" style={{ color: accentColor }}>
                      {g.title}
                    </h3>
                    <span className="font-mono text-xs text-muted">{g.items.length}</span>
                  </div>
                  <div className="space-y-1.5">{g.items.map((item) => renderRow(item, !lecture))}</div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {shownUnits.map((u) => (
                <section
                  key={u.unitId}
                  aria-label={t('Vorlesung {num} · {title}', { num: u.unitNumber, title: plainMath(u.unitTitle) })}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 380px' }}
                >
                  <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-line px-0.5 pb-1.5">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-semibold" style={{ color: accentColor }}>
                        {t('VO {num}', { num: u.unitNumber })}
                      </span>
                      <h3 className="truncate font-display text-base font-semibold text-ink">
                        <MathText text={u.unitTitle} />
                      </h3>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-muted">{u.entries.length}</span>
                  </div>
                  {u.overview && lecture === u.unitId && (
                    <div className="mb-2 rounded-[12px] border border-line bg-surface-2 p-3 text-sm text-ink">
                      <Markdown text={u.overview} />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {u.entries.map((e) => {
                      const item = index.byId.get(e.id);
                      return item ? renderRow(item, false) : null;
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Spalte 3 (Desktop & Tablet): Detailansicht */}
      {isDesktop && (
      <aside className="md:max-h-[calc(100dvh-13.2rem)] md:overflow-y-auto md:rounded-[16px] md:border md:border-line md:bg-surface md:p-5">
        {selectedItem ? (
          <EntryDetail
            item={selectedItem}
            module={module}
            index={index}
            accentColor={accentColor}
            bookmarked={bookmarkSet.has(selectedItem.id)}
            localKnownIds={localKnownIds}
            onToggleBookmark={onToggleBookmark}
            onToggleSelfKnown={onToggleSelfKnown}
            onSelectEntry={onSelectEntry}
            onExplain={onExplain}
            onSearchRelated={onChangeQ}
          />
        ) : (
          <div className="space-y-5 py-2">
            <EmptyState
              icon={<Icon name="book" size={22} />}
              title={t('Wähle einen Begriff aus der Liste')}
              description={t(
                'Klicke links auf eine Vorlesung oder suche einen Begriff, um Erklärung, Beispiele, Voraussetzungen und Übungsfragen zu sehen.',
              )}
            />

            {moduleRecent.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  {t('Zuletzt angesehen')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {moduleRecent.slice(0, 6).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onSelectEntry(r.id)}
                      className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-ink hover:border-primary hover:text-primary-text"
                    >
                      <MathText text={r.entry.term} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {moduleBookmarks.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  {t('Lesezeichen')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {moduleBookmarks.slice(0, 8).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectEntry(b.id)}
                      className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-ink hover:border-primary hover:text-primary-text"
                    >
                      <MathText text={b.entry.term} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
      )}

      {/* Handy: Detail als Bottom Sheet / Modal */}
      {!isDesktop && (
        <Modal
          open={Boolean(selectedItem)}
          onClose={onClearSelected}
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
              bookmarked={bookmarkSet.has(selectedItem.id)}
              localKnownIds={localKnownIds}
              onToggleBookmark={onToggleBookmark}
              onToggleSelfKnown={onToggleSelfKnown}
              onSelectEntry={onSelectEntry}
              onExplain={onExplain}
              onSearchRelated={(term) => {
                onClearSelected();
                onChangeQ(term);
              }}
            />
          )}
        </Modal>
      )}
    </div>
  );
}
