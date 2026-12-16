import { useLabCacheT } from '../../i18n/features/labCache.ts';
import { decomposeAddress, type CacheConfig } from './cache.ts';
import { addressHex, tagHex } from './format.ts';

export function BitBreakdown({
  address,
  config,
  activePhase,
  t,
}: {
  address: number;
  config: CacheConfig;
  activePhase: number | null;
  t: ReturnType<typeof useLabCacheT>;
}) {
  const parts = decomposeAddress(address, config);
  const tagHighlighted = activePhase === 1;
  const indexHighlighted = activePhase === 0;

  return (
    <section aria-label={t('Cache-Adresszerlegung')}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px] text-muted">
        <span className="font-semibold">{t('Cache-Adresszerlegung')}</span>
        <span className="font-mono text-sm font-bold text-ink">{addressHex(address, config.addressBits)}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <div
          className={`min-w-[7.25rem] flex-[1.5_1_7.25rem] rounded-lg border px-2.5 py-1.5 transition-colors duration-200 motion-reduce:transition-none ${
            tagHighlighted ? 'border-primary/60 bg-primary-soft/50 text-ink' : 'border-line bg-surface-2/60 text-ink'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[13px] font-semibold text-muted">
            <span className="whitespace-nowrap">{t('Tag')} · {parts.tagBits ? t('{count} Bit', { count: parts.tagBits }) : t('0 Bit')}</span>
            <span className="shrink-0 font-mono font-bold text-primary-text">{tagHex(parts.tag, parts.tagBits)}</span>
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tracking-wider break-all">{parts.tagString || '—'}</div>
        </div>

        <div
          className={`min-w-[6.4rem] flex-[1_1_6.4rem] rounded-lg border px-2.5 py-1.5 transition-colors duration-200 motion-reduce:transition-none ${
            indexHighlighted ? 'border-success/60 bg-success-soft/50 text-ink' : 'border-line bg-surface-2/60 text-ink'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[13px] font-semibold text-muted">
            <span className="whitespace-nowrap">{t('Index')} · {parts.indexBits ? t('{count} Bit', { count: parts.indexBits }) : t('0 Bit')}</span>
            <span className="shrink-0 font-mono font-bold text-success-text">S{parts.set}</span>
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tracking-wider break-all">{parts.indexString || '—'}</div>
        </div>

        <div className="min-w-[6.4rem] flex-[1_1_6.4rem] rounded-lg border border-line bg-surface-2/60 px-2.5 py-1.5 text-ink">
          <div className="flex items-center justify-between gap-1 text-[13px] font-semibold text-muted">
            <span className="whitespace-nowrap">{t('Offset')} · {parts.offsetBits ? t('{count} Bit', { count: parts.offsetBits }) : t('0 Bit')}</span>
            <span className="shrink-0 font-mono font-bold text-ink">+{parts.offset}</span>
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tracking-wider break-all">{parts.offsetString || '—'}</div>
        </div>
      </div>
    </section>
  );
}
