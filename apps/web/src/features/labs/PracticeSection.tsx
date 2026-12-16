import type { DiscoverItem, ModuleId } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Segmented } from '../../components/ui.tsx';
import { moduleColor, moduleTextColor } from '../../lib/theme.ts';
import { useLabsHubT } from '../../i18n/features/labsHub.ts';
import { shortPracticeTitle } from './practiceTitle.ts';

const modules: ModuleId[] = ['DS', 'EIP', 'ERA'];

export function PracticeSection({
  selectedModule,
  onSelectModule,
  items,
  isLoading,
  isError,
  onRetry,
}: {
  selectedModule: ModuleId;
  onSelectModule: (module: ModuleId) => void;
  items: DiscoverItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const t = useLabsHubT();

  return (
    <section id="praxis" className="scroll-mt-24 pt-4 sm:pt-7" aria-labelledby="practice-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 hidden font-mono text-xs font-semibold tracking-wide text-muted sm:block">{t('ANWENDEN')}</p>
          <h2 id="practice-heading" className="font-display text-2xl font-bold tracking-tight text-ink">{t('Praxislevel')}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-5 text-muted">{t('Wende Ideen aus den Vorlesungen in Alltagsszenarien an.')}</p>
        </div>
        <Segmented
          value={selectedModule}
          onChange={onSelectModule}
          className="max-w-full"
          options={modules.map((module) => ({
            value: module,
            label: module,
            color: moduleColor(module),
          }))}
        />
      </div>

      {isLoading && (
        <div className="mt-4 space-y-2" role="status" aria-label={t('Praxislevel werden geladen.')}>
          {[0, 1, 2].map((key) => <div key={key} className="h-[88px] animate-pulse rounded-[14px] border border-line bg-surface" />)}
        </div>
      )}

      {isError && !isLoading && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-surface p-4" role="alert">
          <p className="text-sm text-muted">{t('Die Praxislevel konnten nicht geladen werden.')}</p>
          <button type="button" onClick={onRetry} className="min-h-10 rounded-[10px] border border-line bg-surface-2 px-3 text-sm font-semibold text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            {t('Erneut versuchen')}
          </button>
        </div>
      )}

      {!isLoading && !isError && items.length === 0 && (
        <div className="mt-4 rounded-[14px] border border-dashed border-line-strong bg-surface px-5 py-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 text-muted">
            <Icon name="flask" size={21} />
          </div>
          <h3 className="mt-3 font-display text-lg font-semibold text-ink">{t('Hier gibt es noch keine Praxislevel.')}</h3>
          <p className="mx-auto mt-1 max-w-lg text-sm leading-5 text-muted">{t('Wähle ein anderes Modul oder erkunde eines der Experimente oben.')}</p>
        </div>
      )}

      {!isLoading && !isError && items.length > 0 && (
        <div className="mt-4 grid gap-2">
          {items.map((item) => <PracticeLevel key={item.id} item={item} />)}
        </div>
      )}
    </section>
  );

  function PracticeLevel({ item }: { item: DiscoverItem }) {
    const locked = item.status === 'locked';
    const completed = item.status === 'done' || item.status === 'gold';
    const color = moduleColor(selectedModule);
    const title = shortPracticeTitle(item.title, item.unitTitle) || t('Praxislevel');

    return (
      <Link
        href={`/free/${item.id}`}
        className="group flex min-w-0 items-center gap-3 rounded-[14px] border border-line bg-surface px-3 py-3 transition-[border-color,background-color] duration-150 hover:border-line-strong hover:bg-surface-2/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:gap-4 sm:px-4"
        aria-label={`${locked ? t('Frei üben') : completed ? t('Wiederholen') : t('Level starten')}: ${title}`}
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 sm:h-14 sm:w-14" style={{ color: moduleTextColor(selectedModule) }}>
          <PracticeMotif module={selectedModule} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="min-w-0 truncate font-display text-base font-semibold leading-5 text-ink sm:text-lg">
              <MathText text={title} />
            </p>
            {item.isNew && <span className="rounded-full border border-primary/20 bg-primary-soft px-2 py-0.5 text-[13px] font-semibold text-primary-text">{t('Neu')}</span>}
          </div>
          <p className="mt-1 truncate text-[13px] leading-5 text-muted">
            {t('Vorlesung {number}', { number: item.unitNumber })} · <MathText text={item.unitTitle} />
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5">
            {locked ? (
              <span className="inline-flex items-center gap-1 text-muted"><Icon name="lock" size={14} />{t('Im Lernpfad gesperrt')}</span>
            ) : completed ? (
              <span className="inline-flex items-center gap-1 font-medium" style={{ color }}>{item.status === 'gold' ? t('Abgeschlossen · 3 Sterne') : t('Abgeschlossen')}</span>
            ) : (
              <span className="font-medium text-muted">{t('Offen')}</span>
            )}
            <span className="text-muted">{t('{count} Fragen', { count: item.questionCount })}</span>
            {(item.estimateQuestionCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 font-semibold text-primary-text">
                <Icon name="target" size={14} />
                {t('{count} Schätzfragen', { count: item.estimateQuestionCount! })}
              </span>
            )}
          </div>
        </div>

        <span className="hidden shrink-0 items-center gap-1.5 rounded-[9px] border border-line px-3 py-2 text-sm font-semibold text-ink group-hover:border-line-strong sm:inline-flex">
          {locked ? t('Frei üben') : completed ? t('Wiederholen') : t('Level starten')}
          <Icon name="arrowRight" size={16} />
        </span>
        <Icon name="chevronRight" size={19} className="shrink-0 text-muted sm:hidden" />
      </Link>
    );
  }
}

function PracticeMotif({ module }: { module: ModuleId }) {
  if (module === 'DS') {
    return (
      <svg viewBox="0 0 42 42" width="34" height="34" fill="none" aria-hidden="true">
        <path d="M10 12 21 21 32 10M10 12l5 19 6-10 11 9" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="10" cy="12" r="3" fill="var(--c-surface)" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="21" cy="21" r="3" fill="var(--c-surface)" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="32" cy="10" r="3" fill="var(--c-surface)" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="15" cy="31" r="3" fill="var(--c-surface)" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="32" cy="31" r="3" fill="var(--c-surface)" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    );
  }
  if (module === 'EIP') {
    return (
      <svg viewBox="0 0 42 42" width="34" height="34" fill="none" aria-hidden="true">
        <path d="m15 12-8 9 8 9m12-18 8 9-8 9m-4-23-4 28" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 42 42" width="34" height="34" fill="none" aria-hidden="true">
      <rect x="6" y="9" width="30" height="24" rx="4" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 15h18M12 21h18M12 27h18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M10 36v-3m8 3v-3m8 3v-3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
