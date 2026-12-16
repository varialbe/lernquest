import { useLabCacheT } from '../../i18n/features/labCache.ts';
import type { CacheConfig, TraceResult } from './cache.ts';
import { CacheTable } from './CacheTable.tsx';
import { blockOptions, configSummary, sizeOptions, waysOptions } from './format.ts';

function CompareSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: { value: string | number; label: string }[];
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[13px] font-semibold text-muted">
      <span>{label}</span>
      <select
        className="min-h-10 w-full min-w-0 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-sm font-bold text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft lg:min-h-9"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function ComparisonCard({
  name,
  config,
  result,
  t,
}: {
  name: string;
  config: CacheConfig;
  result: TraceResult;
  t: ReturnType<typeof useLabCacheT>;
}) {
  const rate = result.accesses.length ? Math.round(result.hitRate * 100) : 0;
  const compulsory = result.accesses.filter((a) => a.missType === 'compulsory').length;
  const conflict = result.accesses.filter((a) => a.missType === 'conflict').length;
  const capacity = result.accesses.filter((a) => a.missType === 'capacity').length;

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-3 lg:p-2.5" aria-label={name}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-bold text-primary-text">{name}</div>
          <div className="truncate text-[13px] text-muted">{configSummary(config, t)}</div>
        </div>
        <div className="shrink-0 text-right">
          <span className="font-mono text-2xl font-bold tabular-nums text-ink">{rate}%</span>
        </div>
      </div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
        <span>{t('{hits} Treffer von {count} Zugriffen', { hits: result.hits, count: result.accesses.length })}</span>
        <span className="font-mono">
          {t('Fehlzugriffe')}: {compulsory} / {conflict} / {capacity}
        </span>
      </div>
      <CacheTable state={result.state} config={config} t={t} compact />
    </section>
  );
}

export function CompareView({
  config,
  compareConfig,
  onUpdateCompare,
  primaryTrace,
  compareTrace,
  accessCount,
  t,
}: {
  config: CacheConfig;
  compareConfig: CacheConfig;
  onUpdateCompare: (patch: Partial<CacheConfig>) => void;
  primaryTrace: TraceResult;
  compareTrace: TraceResult;
  accessCount: number;
  t: ReturnType<typeof useLabCacheT>;
}) {
  return (
    <div className="space-y-2">
      <section className="rounded-2xl border border-line bg-surface p-3 lg:p-2.5">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-ink">{t('Zwei Konfigurationen · dieselbe Zugriffsfolge')}</h2>
            <p className="text-[13px] text-muted">{t('Verglichen über dieselben {count} Zugriffe.', { count: accessCount })}</p>
          </div>
          <span className="font-mono text-[13px] font-bold text-muted">{t('Zweite Konfiguration')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <CompareSelect
            label={t('Cachegröße')}
            value={compareConfig.sizeBytes}
            onChange={(value) => onUpdateCompare({ sizeBytes: Number(value) })}
            options={sizeOptions(t)}
          />
          <CompareSelect
            label={t('Blockgröße')}
            value={compareConfig.blockSize}
            onChange={(value) => onUpdateCompare({ blockSize: Number(value) })}
            options={blockOptions(compareConfig, t)}
          />
          <CompareSelect
            label={t('Assoziativität')}
            value={compareConfig.ways}
            onChange={(value) => onUpdateCompare({ ways: Number(value) })}
            options={waysOptions(compareConfig, t)}
          />
          <CompareSelect
            label={t('Ersetzung')}
            value={compareConfig.replacement}
            onChange={(value) => onUpdateCompare({ replacement: value as CacheConfig['replacement'] })}
            options={(['LRU', 'FIFO'] as const).map((value) => ({ value, label: t(value) }))}
          />
        </div>
      </section>

      <div className="grid gap-2 lg:grid-cols-2">
        <ComparisonCard name={t('Erste Konfiguration')} config={config} result={primaryTrace} t={t} />
        <ComparisonCard name={t('Zweite Konfiguration')} config={compareConfig} result={compareTrace} t={t} />
      </div>
    </div>
  );
}
