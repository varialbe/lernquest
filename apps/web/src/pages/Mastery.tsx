import { useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { moduleInfo, type ModuleId } from '@lernquest/shared';
import { useTrainT } from '../i18n/features/train.ts';
import { useLocale } from '../i18n/index.tsx';
import { Icon } from '../components/icons.tsx';
import { MathText } from '../components/MathText.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, EmptyState, Pill, ProgressBar, Segmented, Spinner, Stat } from '../components/ui.tsx';
import { groupMasteryByLecture, type MasteryFilter, type MasteryStatus } from '../features/train/logic.ts';
import { knowledgeHref } from '../lib/knowledge.ts';
import { savedModule, useMastery, useMe, usePath } from '../lib/queries.ts';
import { moduleColor } from '../lib/theme.ts';
import { ContentEmptyState } from '../features/content/ContentEmptyState.tsx';
import { useContentT } from '../i18n/features/content.ts';

const STATUS_STYLE: Record<MasteryStatus, { bar: string; tone: 'error' | 'success' | 'neutral' }> = {
  uncertain: { bar: 'var(--c-error)', tone: 'error' },
  strong: { bar: 'var(--c-success)', tone: 'success' },
  untested: { bar: 'var(--c-muted)', tone: 'neutral' },
};

/** Kompetenzübersicht: nach Kapitel gruppiert, Filter unsicher/sicher/ungetestet, direkt üben + Wissen-Link. */
export default function Mastery() {
  const t = useTrainT();
  const contentT = useContentT();
  const { locale } = useLocale();
  const [, navigate] = useLocation();
  const search = useSearch();
  const { data: me } = useMe();
  const modules = me?.modules ?? [];
  const moduleIds = useMemo(() => modules.map((m) => m.id), [modules]);

  const initialMod = useMemo(() => {
    const m = new URLSearchParams(search).get('m')?.toUpperCase();
    return m && moduleIds.includes(m) ? m : savedModule(modules);
  }, [search, moduleIds, modules]);

  const [selectedMod, setMod] = useState<ModuleId | null>(initialMod);
  const mod = selectedMod && moduleIds.includes(selectedMod) ? selectedMod : initialMod;
  const [filter, setFilter] = useState<MasteryFilter>('all');

  const { data: mastery, isLoading: masteryLoading } = useMastery();
  const { data: path, isLoading: pathLoading } = usePath();

  const modMastery = mod ? mastery?.modules.find((x) => x.id === mod) : undefined;
  const modUnits = mod ? (path?.modules.find((x) => x.id === mod)?.units ?? []) : [];

  const { groups, totals } = useMemo(
    () => groupMasteryByLecture(modUnits, modMastery?.concepts ?? []),
    [modUnits, modMastery?.concepts],
  );

  const visibleGroups = useMemo(() => {
    if (filter === 'all') return groups;
    return groups
      .map((g) => ({ ...g, items: g.items.filter((it) => it.status === filter) }))
      .filter((g) => g.items.length > 0);
  }, [groups, filter]);

  const changeModule = (next: ModuleId) => {
    setMod(next);
    try {
      localStorage.setItem('lq.module', next);
    } catch {
      /* ignorieren */
    }
  };

  const isLoading = masteryLoading || pathLoading;

  if (me && modules.length === 0) {
    return (
      <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Kompetenzübersicht')}</h1>}>
        <ContentEmptyState
          icon={<Icon name="book" size={22} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  return (
    <Page
      width="wide"
      title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Kompetenzübersicht')}</h1>}
    >
      <div className="w-full space-y-4 [[class~=max-w-xl]>&]:relative [[class~=max-w-xl]>&]:left-1/2 [[class~=max-w-xl]>&]:w-[min(calc(100vw-2.5rem),1120px)] [[class~=max-w-xl]>&]:-translate-x-1/2">
        {/* Kopfzeile */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/train"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted transition-colors hover:text-ink"
            >
              <Icon name="chevronLeft" size={16} />
              {t('Zurück zum Training')}
            </Link>
            <p className="mt-0.5 text-[14px] text-muted">
              {t('Nach Kapiteln gruppiert — direkt üben oder im Wissen nachschlagen')}
            </p>
          </div>
          {mod && modules.length > 0 && (
            <Segmented
              value={mod}
              onChange={changeModule}
              ariaLabel={t('Fach auswählen')}
              options={modules.map((m) => ({
                value: m.id,
                label: moduleInfo(m.id).short,
                ariaLabel: moduleInfo(m.id).name,
                color: moduleColor(m.id),
              }))}
            />
          )}
        </div>

        {/* Zusammenfassung */}
        <div className="grid grid-cols-3 gap-3">
          <Stat label={t('Unsicher')} value={totals.uncertain} accent="var(--c-error)" />
          <Stat label={t('Sicher')} value={totals.strong} accent="var(--c-success)" />
          <Stat label={t('Ungetestet')} value={totals.untested} accent="var(--c-muted)" />
        </div>

        {/* Filter + globale Aktion */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('Alle ({count})', { count: totals.all }) },
              { value: 'uncertain', label: t('Unsicher ({count})', { count: totals.uncertain }), color: 'var(--c-error)' },
              { value: 'strong', label: t('Sicher ({count})', { count: totals.strong }), color: 'var(--c-success)' },
              { value: 'untested', label: t('Ungetestet ({count})', { count: totals.untested }), color: 'var(--c-muted)' },
            ]}
          />
          {totals.uncertain > 0 && (
            <Button variant="primary" size="md" onClick={() => navigate(`/weak/${mod}`)}>
              <Icon name="target" size={17} />
              <span>{t('Schwächen üben')}</span>
            </Button>
          )}
        </div>

        {isLoading && <Spinner />}

        {!isLoading && totals.all === 0 && (
          modUnits.length === 0 ? (
            <ContentEmptyState
              icon={<Icon name="book" size={22} />}
              title={contentT('Noch keine Units in diesem Fach')}
              description={contentT('Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.')}
              engine={me?.engine}
            />
          ) : (
            <EmptyState
              icon={<Icon name="book" size={22} />}
              title={t('Noch keine Konzepte für {module} vorhanden.', { module: mod ? moduleInfo(mod).name : '' })}
              description={t('Deine ersten Antworten zeigen hier sichere, unsichere und noch ungeprüfte Konzepte.')}
            />
          )
        )}

        {!isLoading && totals.all > 0 && visibleGroups.length === 0 && (
          <EmptyState
            icon={<Icon name="filter" size={22} />}
            title={t('Keine Konzepte in diesem Filter')}
            description={t('Wähle einen anderen Filter oder probiere weitere Aufgaben im Lernpfad.')}
            action={
              <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
                {t('Filter zurücksetzen')}
              </Button>
            }
          />
        )}

        {/* Kapitelgruppen */}
        {!isLoading && visibleGroups.length > 0 && (
          <div className="space-y-4">
            {visibleGroups.map((group) => (
              <section
                key={group.unitId}
                aria-labelledby={`unit-heading-${group.unitId}`}
                className="rounded-[16px] border border-line bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-muted">
                        {t('Kapitel {n}', { n: group.unitNumber })}
                      </span>
                      {group.counts.uncertain > 0 && (
                        <Pill tone="error" className="font-mono">
                          {group.counts.uncertain} {t('Unsicher').toLowerCase()}
                        </Pill>
                      )}
                      {group.counts.strong > 0 && (
                        <Pill tone="success" className="font-mono">
                          {group.counts.strong} {t('Sicher').toLowerCase()}
                        </Pill>
                      )}
                    </div>
                    <h2 id={`unit-heading-${group.unitId}`} className="mt-0.5 font-display text-lg font-bold text-ink">
                      <MathText text={group.unitTitle} />
                    </h2>
                  </div>

                  <Link
                    href={`/custom?module=${mod}&units=${encodeURIComponent(group.unitId)}&count=10`}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface-2 px-3 text-sm font-semibold text-ink transition-colors hover:border-primary/40 hover:text-primary-text"
                  >
                    <Icon name="play" size={14} />
                    <span>{t('Kapitel üben')}</span>
                  </Link>
                </div>

                <ul className="divide-y divide-line">
                  {group.items.map((item) => {
                    const style = STATUS_STYLE[item.status];
                    const pct = Math.round(item.score * 100);
                    // Bei getaggten Konzepten in Deutsch gezielt nach Konzept filtern; sonst sicher nach Kapitel
                      const practiceHref =
                        item.answered > 0 && locale === 'de'
                          ? `/custom?module=${mod ?? ''}&units=${encodeURIComponent(item.unitId)}&concepts=${encodeURIComponent(item.concept)}&count=10`
                          : `/custom?module=${mod ?? ''}&units=${encodeURIComponent(item.unitId)}&count=10`;

                    return (
                      <li
                        key={`${item.unitId}:${item.concept}`}
                        className="flex flex-col gap-2.5 py-3 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold text-ink">
                              <MathText text={item.concept} />
                            </span>
                            {item.status === 'uncertain' && (
                              <Pill tone="error">
                                {item.lastWrong ? t('Zuletzt falsch') : t('Unsicher')}
                              </Pill>
                            )}
                            {item.status === 'strong' && <Pill tone="success">{t('Sicher')}</Pill>}
                            {item.status === 'untested' && <Pill tone="neutral">{t('Ungetestet')}</Pill>}
                          </div>

                          <div className="mt-1.5 flex items-center gap-3">
                            <div className="w-36 max-w-full shrink-0">
                              <ProgressBar
                                value={item.answered === 0 ? 0 : Math.max(0.05, item.score)}
                                height={6}
                                color={style.bar}
                              />
                            </div>
                            <span className="text-[13px] text-muted">
                              {item.answered === 0
                                ? t('Noch nicht getestet')
                                : item.status === 'untested'
                                  ? t('{answered} Antwort — noch zu wenig Daten', { answered: item.answered })
                                  : (
                                    <span className="font-mono tabular-nums">
                                      {t('{correct}/{answered} richtig', { correct: item.correct, answered: item.answered })} ({pct} %)
                                    </span>
                                  )}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Link
                            href={knowledgeHref(item.concept, mod ?? '')}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 text-[13px] font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface"
                          >
                            <Icon name="book" size={14} />
                            <span>{t('Wissen')}</span>
                          </Link>
                          <Link
                            href={item.status === 'uncertain' && mod ? `/weak/${mod}` : practiceHref}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-primary/30 bg-primary-soft px-3 text-[13px] font-semibold text-primary-text transition-colors hover:brightness-105"
                          >
                            <Icon name="play" size={14} />
                            <span>{t('Direkt üben')}</span>
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}
