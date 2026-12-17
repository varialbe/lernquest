import { canonicalEntryId, type ModuleId } from '@lernquest/shared';
import { useEffect, useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { Markdown } from '../../components/Markdown.tsx';
import { MathText, plainMath } from '../../components/MathText.tsx';
import { Button, Pill } from '../../components/ui.tsx';
import { knowledgeKindLabel } from '../../i18n/catalog.ts';
import { useKnowledgeT } from '../../i18n/features/knowledge.ts';
import { useLocale } from '../../i18n/index.tsx';
import { EntryPracticePanel } from './EntryPracticePanel.tsx';
import {
  resolveEntryKnowledgeStatus,
  type IndexedKnowledgeEntry,
  type ModuleKnowledgeIndex,
  type NodeReasonItem,
} from './graphModel.ts';

export function EntryDetail({
  item,
  module,
  index,
  accentColor,
  bookmarked,
  localKnownIds,
  onToggleBookmark,
  onToggleSelfKnown,
  onSelectEntry,
  onExplain,
  onSearchRelated,
  onSetGraphTarget,
  onOpenInLibrary,
  graphReasons,
  isTargetInGraph,
  onStartUnfold,
  defaultPracticeOpen = false,
}: {
  item: IndexedKnowledgeEntry;
  module: ModuleId;
  index: ModuleKnowledgeIndex;
  accentColor: string;
  bookmarked: boolean;
  localKnownIds: Set<string>;
  onToggleBookmark: (id: string) => void;
  onToggleSelfKnown: (canonicalId: string) => void;
  onSelectEntry: (id: string) => void;
  onExplain?: (id: string) => void;
  onSearchRelated?: (term: string) => void;
  onSetGraphTarget?: (id: string) => void;
  onOpenInLibrary?: (id: string) => void;
  graphReasons?: { usedFor: NodeReasonItem[]; requires: NodeReasonItem[] } | null;
  isTargetInGraph?: boolean;
  onStartUnfold?: () => void;
  defaultPracticeOpen?: boolean;
}) {
  const { locale } = useLocale();
  const t = useKnowledgeT();
  const [practiceOpen, setPracticeOpen] = useState(defaultPracticeOpen);
  const [showAllDependents, setShowAllDependents] = useState(false);

  useEffect(() => {
    setPracticeOpen(defaultPracticeOpen);
    setShowAllDependents(false);
  }, [item.id, defaultPracticeOpen]);

  const e = item.entry;
  const canonicalId = canonicalEntryId(e.id, index.aliases);
  const { serverState, isKnown, isSelfMarked } = resolveEntryKnowledgeStatus(e.id, index, localKnownIds);

  const essentialReqs = e.requires.filter((r) => r.type === 'essential' && index.byId.has(r.id));
  const backgroundReqs = e.requires.filter((r) => r.type === 'background' && index.byId.has(r.id));
  const relatedReqs = e.requires.filter((r) => r.type === 'related' && index.byId.has(r.id));
  const dependents = (index.usedBy.get(canonicalId) ?? []).filter((d) => index.byId.has(d.id));
  const visibleDependents = showAllDependents ? dependents : dependents.slice(0, 8);
  const hasPrereqs = essentialReqs.length > 0 || backgroundReqs.length > 0;

  return (
    <div className="space-y-4">
      {/* Kopfzeile mit Begriff, Kapitel & Wissensstand */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="rounded-[7px] px-2 py-0.5 font-mono text-xs font-semibold text-white"
            style={{ backgroundColor: accentColor }}
          >
            {t('Kapitel {num}', { num: item.unitNumber })}
          </span>
          <Pill tone="neutral">{knowledgeKindLabel(e.kind, locale)}</Pill>
          {isTargetInGraph && <Pill tone="primary">{t('Zielbegriff')}</Pill>}
          {isKnown ? (
            <Pill tone="success">
              <Icon name="check" size={12} weight={2.4} />
              {isSelfMarked && serverState !== 'known' ? t('Als eigene Angabe markiert') : t('Beherrscht')}
            </Pill>
          ) : serverState === 'uncertain' ? (
            <Pill tone="warning">{t('Unsicher')}</Pill>
          ) : (
            <Pill tone="neutral">{t('Noch nicht getestet')}</Pill>
          )}
        </div>

        <h2 className="font-display text-xl font-bold leading-snug text-ink sm:text-2xl">
          <MathText text={e.term} />
        </h2>
        <p className="text-xs font-medium text-muted">
          {t('Kapitel {num} · {title}', { num: item.unitNumber, title: item.unitTitle })}
        </p>
      </div>

      {/* Aktionsleiste */}
      <div className="flex flex-wrap items-center gap-2">
        {onExplain && (
          <Button size="sm" variant="primary" onClick={() => onExplain(e.id)}>
            <Icon name="graph" size={16} />
            {t('Von Grund auf erklären')}
          </Button>
        )}
        <Button
          size="sm"
          variant={practiceOpen ? 'primary' : 'secondary'}
          onClick={() => setPracticeOpen((prev) => !prev)}
        >
          <Icon name="bolt" size={16} />
          {onExplain ? t('Üben') : t('Grundlagen üben')}
        </Button>
        <button
          type="button"
          onClick={() => onToggleSelfKnown(canonicalId)}
          aria-pressed={isSelfMarked}
          className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-medium transition-colors ${
            isSelfMarked
              ? 'border-success/40 bg-success-soft text-success-text'
              : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2'
          }`}
        >
          <Icon name="check" size={15} weight={2.2} />
          <span>{isSelfMarked ? t('Als bekannt markiert') : t('Kenne ich')}</span>
        </button>
        <button
          type="button"
          onClick={() => onToggleBookmark(e.id)}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? t('Lesezeichen entfernen') : t('Lesezeichen setzen')}
          title={bookmarked ? t('Lesezeichen entfernen') : t('Lesezeichen setzen')}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] border transition-colors ${
            bookmarked
              ? 'border-primary/40 bg-primary-soft text-primary-text'
              : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
          }`}
        >
          <Icon name="bookmark" size={16} fill={bookmarked ? 'currentColor' : undefined} />
        </button>
      </div>

      {/* Graph-spezifische Begründung ("Warum brauche ich das?") */}
      {graphReasons && (graphReasons.usedFor.length > 0 || graphReasons.requires.length > 0 || isTargetInGraph) && (
        <section className="rounded-[14px] border border-primary/25 bg-primary-soft p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
            {t('Warum brauche ich das?')}
          </p>
          {graphReasons.usedFor.length > 0 ? (
            <ul className="mt-2 space-y-2 text-sm">
              {graphReasons.usedFor.map((r) => (
                <li key={r.otherId} className="leading-snug">
                  <button
                    type="button"
                    onClick={() => onSelectEntry(r.otherId)}
                    className="font-semibold text-primary-text underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                  >
                    {t('Wird gebraucht für {term}', { term: r.otherTerm })}
                  </button>
                  <span className="ml-1.5 font-mono text-[11px] text-muted">
                    {t('Kapitel {num}', { num: r.otherUnitNumber })}
                  </span>
                  <p className="mt-0.5 text-ink">
                    {r.why ? <Markdown inline text={r.why} /> : t('Keine eigene Begründung hinterlegt.')}
                  </p>
                </li>
              ))}
            </ul>
          ) : isTargetInGraph ? (
            <div className="mt-1.5 space-y-2.5">
              <p className="text-sm text-ink">
                {t('Schau dir an, worauf „{term}“ aufbaut.', { term: plainMath(e.term) })}
              </p>
              {onStartUnfold && (
                <Button size="sm" variant="primary" onClick={onStartUnfold}>
                  <Icon name="sparkle" size={15} />
                  {t('Von Grund auf erklären')}
                </Button>
              )}
            </div>
          ) : null}

          {graphReasons.requires.length > 0 && (
            <div className="mt-3 border-t border-primary/15 pt-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t('Dafür brauchst du')}
              </p>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {graphReasons.requires.map((r) => (
                  <li key={r.otherId} className="leading-snug">
                    <button
                      type="button"
                      onClick={() => onSelectEntry(r.otherId)}
                      className="font-semibold text-primary-text underline decoration-primary/40 underline-offset-2"
                    >
                      <MathText text={r.otherTerm} />
                    </button>
                    {r.why && (
                      <span className="text-muted">
                        {' – '}
                        <Markdown inline text={r.why} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Eingebettete Übungsfrage */}
      {practiceOpen && (
        <EntryPracticePanel
          module={module}
          entryId={e.id}
          onClose={() => setPracticeOpen(false)}
        />
      )}

      {/* Erklärung / Definition */}
      <section className="space-y-2 text-[15px] leading-relaxed text-ink">
        <Markdown text={e.explanation} />
      </section>

      {/* Beispiel */}
      {e.example && (
        <section className="rounded-[14px] border border-line bg-surface-2 p-3.5 text-sm">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">
            {t('Beispiel')}
          </p>
          <Markdown text={e.example} />
        </section>
      )}

      {/* Achtung / typische Fehler */}
      {e.pitfalls.length > 0 && (
        <section className="rounded-[14px] border border-dashed border-error/40 bg-error-soft/50 p-3.5">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-error-text">
            {t('Achtung')}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
            {e.pitfalls.map((p) => (
              <li key={p}>
                <Markdown inline text={p} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Voraussetzungen & Baut darauf auf */}
      {(hasPrereqs || relatedReqs.length > 0 || dependents.length > 0) && (
        <section className="space-y-3 rounded-[14px] border border-line bg-surface-2 p-3.5">
          {essentialReqs.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Dafür brauchst du')}
              </p>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {essentialReqs.map((r) => {
                  const target = index.byId.get(r.id)!;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onSelectEntry(r.id)}
                        className="font-semibold text-primary-text underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
                      >
                        <MathText text={target.entry.term} />
                      </button>
                      <span className="ml-1.5 font-mono text-[11px] text-muted">
                        {t('Kapitel {num}', { num: target.unitNumber })}
                      </span>
                      {r.why && (
                        <span className="text-muted">
                          {' – '}
                          <Markdown inline text={r.why} />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {backgroundReqs.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Hilfreicher Hintergrund')}
              </p>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {backgroundReqs.map((r) => {
                  const target = index.byId.get(r.id)!;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onSelectEntry(r.id)}
                        className="font-semibold text-primary-text underline decoration-primary/40 underline-offset-2"
                      >
                        <MathText text={target.entry.term} />
                      </button>
                      <span className="ml-1.5 font-mono text-[11px] text-muted">
                        {t('Kapitel {num}', { num: target.unitNumber })}
                      </span>
                      {r.why && (
                        <span className="text-muted">
                          {' – '}
                          <Markdown inline text={r.why} />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {relatedReqs.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Verwandt')}
              </p>
              <ul className="mt-1.5 space-y-1 text-sm">
                {relatedReqs.map((r) => {
                  const target = index.byId.get(r.id)!;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onSelectEntry(r.id)}
                        className="font-semibold text-primary-text underline decoration-primary/40 underline-offset-2"
                      >
                        <MathText text={target.entry.term} />
                      </button>
                      {r.why && (
                        <span className="text-muted">
                          {' – '}
                          <Markdown inline text={r.why} />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {dependents.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('Baut darauf auf')}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {visibleDependents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectEntry(d.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:border-primary hover:text-primary-text"
                  >
                    <MathText text={d.term} />
                    <span className="font-mono text-[10.5px] text-muted">
                      {t('Kapitel {num}', { num: d.unitNumber })}
                    </span>
                  </button>
                ))}
              </div>
              {dependents.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllDependents((v) => !v)}
                  className="mt-2 text-xs font-semibold text-primary-text hover:underline"
                >
                  {showAllDependents
                    ? t('Weniger anzeigen')
                    : t('Alle {count} anzeigen', { count: dependents.length })}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Siehe auch (freie Begriffe) */}
      {e.related.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            {t('Siehe auch')}
          </span>
          {e.related.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onSearchRelated?.(term)}
              className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-primary-text transition-colors hover:border-primary"
            >
              {term}
            </button>
          ))}
        </div>
      )}

      {/* Zusatzaktionen im Graph-Kontext */}
      {(onSetGraphTarget || onOpenInLibrary) && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          {onSetGraphTarget && !isTargetInGraph && (
            <Button size="sm" variant="secondary" onClick={() => onSetGraphTarget(e.id)}>
              <Icon name="target" size={15} />
              {t('Als Ziel im Graph setzen')}
            </Button>
          )}
          {onOpenInLibrary && (
            <Button size="sm" variant="ghost" onClick={() => onOpenInLibrary(e.id)}>
              <Icon name="book" size={15} />
              {t('In Bibliothek öffnen')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
