import { moduleInfo, type CardsOverview, type KnowledgeModuleResponse, type ModuleId, type UserModuleDto } from '@lernquest/shared';
import { useState } from 'react';
import { Icon } from '../../components/icons.tsx';
import { Button, Segmented } from '../../components/ui.tsx';
import { useCardsT } from '../../i18n/features/cards.ts';
import { filterCardUnits, type CardCounts } from './cardModel.ts';
import { useLocale } from '../../i18n/index.tsx';
import { moduleColor } from '../../lib/theme.ts';

type Props = {
  module: ModuleId;
  modules: UserModuleDto[];
  onModuleChange: (module: ModuleId) => void;
  selectedUnit: string | null;
  onSelectUnit: (unitId: string | null) => void;
  units: KnowledgeModuleResponse['units'];
  counts: CardCounts;
  overview?: CardsOverview;
  loadingKnowledge: boolean;
  loadingSession: boolean;
  sessionCount: number;
  error?: unknown;
  onStart: () => void;
};

function Count({ value, loading }: { value: number | null; loading?: boolean }) {
  if (loading) return <span aria-hidden className="font-mono text-lg text-muted">···</span>;
  return <span className="font-mono text-xl font-semibold tabular-nums text-ink">{value ?? '—'}</span>;
}

export function CardSetup({
  module,
  modules,
  onModuleChange,
  selectedUnit,
  onSelectUnit,
  units,
  counts,
  overview,
  loadingKnowledge,
  loadingSession,
  sessionCount,
  error,
  onStart,
}: Props) {
  const t = useCardsT();
  const { locale } = useLocale();
  const [search, setSearch] = useState('');
  const filteredUnits = filterCardUnits(units, search, locale === 'de' ? 'de-DE' : 'en-GB');
  const countLoading = loadingKnowledge || loadingSession;
  const activeColor = moduleColor(module);

  return (
    <div className="mx-auto max-w-[880px]">
      <header className="mb-5">
        <p className="font-mono text-xs font-medium tracking-wide text-muted">{t('Lernrunde')}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">{t('Dein Kartenstapel')}</h1>
        <p className="mt-1 text-[15px] text-muted">{t('Begriffe festigen, Zusammenhänge verstehen.')}</p>
      </header>

      <div role="group" aria-label={t('Fach auswählen')}>
        <Segmented
          value={module}
          onChange={onModuleChange}
          ariaLabel={t('Fach auswählen')}
          options={modules.map((item) => ({ value: item.id, label: moduleInfo(item.id).short, ariaLabel: moduleInfo(item.id).name, color: moduleColor(item.id) }))}
        />
      </div>

      <section aria-label={t('Lernstand')} className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        {([
          { key: 'due', label: t('Fällig'), tone: 'text-primary-text' },
          { key: 'fresh', label: t('Neu'), tone: 'text-ink' },
          { key: 'mastered', label: t('Gemeistert'), tone: 'text-success-text' },
        ] as const).map(({ key, label, tone }) => (
          <div key={key} className="min-w-0 rounded-[14px] border border-line bg-surface px-3 py-2.5 sm:px-4">
            <p className={`truncate text-[13px] font-medium ${tone}`}>{label}</p>
            <div className="mt-0.5 flex items-baseline">
              <Count value={counts[key]} loading={countLoading && counts[key] === null} />
            </div>
          </div>
        ))}
      </section>

      {Boolean(error) && <p role="alert" className="mt-3 text-sm text-error-text">{t('Kartenrunde konnte nicht geladen werden.')}</p>}

      <section className="mt-5" aria-labelledby="cards-lecture-title">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="cards-lecture-title" className="font-display text-lg font-semibold text-ink">{t('Kapitel auswählen')}</h2>
            {loadingKnowledge && <p className="mt-0.5 text-sm text-muted">{t('Begriffe werden geladen …')}</p>}
          </div>
          <label className="relative w-full sm:w-[min(100%,20rem)]">
            <span className="sr-only">{t('Kapitel suchen …')}</span>
            <Icon name="search" size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder={t('Kapitel suchen …')}
              className="min-h-10 w-full rounded-[10px] border border-line bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-primary"
            />
          </label>
        </div>

        <div role="group" aria-label={t('Kapitel auswählen')} className="mt-2 max-h-[14rem] overflow-y-auto rounded-[14px] border border-line bg-surface p-2">
          <button
            type="button"
            aria-pressed={selectedUnit === null}
            onClick={() => onSelectUnit(null)}
            className={`mb-2 flex min-h-10 w-full items-center gap-2 rounded-[10px] border px-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
              selectedUnit === null ? 'border-primary/40 bg-primary-soft text-primary-text' : 'border-transparent text-ink hover:bg-surface-2'
            }`}
          >
            <Icon name="cards" size={17} />
            <span className="flex-1 font-medium">{t('Alle Kapitel')}</span>
            <span className="font-mono text-xs tabular-nums text-muted">{overview?.modules.find((item) => item.id === module)?.total ?? units.reduce((sum, unit) => sum + unit.entries.length, 0)}</span>
          </button>

          {filteredUnits.length > 0 ? (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {filteredUnits.map((unit) => {
                const active = selectedUnit === unit.unitId;
                return (
                  <button
                    key={unit.unitId}
                    type="button"
                    aria-pressed={active}
                    aria-label={t('Kapitel {number}: {title}', { number: unit.unitNumber, title: unit.unitTitle })}
                    onClick={() => onSelectUnit(unit.unitId)}
                    className={`flex min-h-11 min-w-0 items-center gap-2 rounded-[10px] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                      active ? 'bg-primary-soft text-primary-text' : 'border-transparent text-ink hover:bg-surface-2'
                    }`}
                    style={active ? { borderColor: activeColor } : undefined}
                  >
                    <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-muted">{t('Kapitel {number}', { number: unit.unitNumber })}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{unit.unitTitle}</span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-muted">{unit.entries.length}</span>
                  </button>
                );
              })}
            </div>
          ) : !loadingKnowledge ? (
            <p className="px-3 py-5 text-center text-sm text-muted">{t('Kein Kapitel passt zu deiner Suche.')}</p>
          ) : null}
        </div>
      </section>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button
          full
          disabled={loadingSession || sessionCount === 0}
          onClick={onStart}
          className="min-h-12 sm:flex-1"
        >
          {loadingSession ? <><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> {t('Karten werden geladen …')}</> : t('Runde mit {count} Karten starten', { count: sessionCount })}
          {!loadingSession && <Icon name="arrowRight" size={18} />}
        </Button>
        {sessionCount === 0 && !loadingSession && !error && (
          <p className="text-center text-sm text-muted sm:flex-1">{t('Für diese Auswahl ist gerade nichts fällig und es gibt keine neuen Karten.')}</p>
        )}
      </div>
    </div>
  );
}
