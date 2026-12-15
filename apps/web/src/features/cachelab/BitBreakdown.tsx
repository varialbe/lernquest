import { moduleTextColor } from '../../lib/theme.ts';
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
          className={`min-w-[7rem] flex-[1.6_1_7rem] rounded-lg border px-2 py-1.5 transition-colors duration-200 motion-reduce:transition-none ${
            tagHighlighted ? 'border-primary bg-primary-soft' : 'border-transparent bg-primary-soft/75'
          }`}
          style={{ color: moduleTextColor('ERA') }}
        >
          <div className="flex items-center justify-between gap-1 text-[13px] font-semibold opacity-90">
            <span className="whitespace-nowrap">{t('Tag')} · {parts.tagBits ? t('{count} Bit', { count: parts.tagBits }) : t('0 Bit')}</span>
            <span className="font-mono font-bold">{tagHex(parts.tag, parts.tagBits)}</span>
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tracking-wider break-all">{parts.tagString || '—'}</div>
        </div>

        <div
          className={`min-w-[6rem] flex-[1_1_6rem] rounded-lg border px-2 py-1.5 text-success transition-colors duration-200 motion-reduce:transition-none ${
            indexHighlighted ? 'border-success bg-success-soft' : 'border-transparent bg-success-soft/80'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[13px] font-semibold opacity-90">
            <span className="whitespace-nowrap">{t('Index')} · {parts.indexBits ? t('{count} Bit', { count: parts.indexBits }) : t('0 Bit')}</span>
            <span className="font-mono font-bold">S{parts.set}</span>
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tracking-wider break-all">{parts.indexString || '—'}</div>
        </div>

        <div className="min-w-[6rem] flex-[1_1_6rem] rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-ink">
          <div className="flex items-center justify-between gap-1 text-[13px] font-semibold text-muted">
            <span className="whitespace-nowrap">{t('Offset')} · {parts.offsetBits ? t('{count} Bit', { count: parts.offsetBits }) : t('0 Bit')}</span>
            <span className="font-mono font-bold">+{parts.offset}</span>
          </div>
          <div className="mt-0.5 font-mono text-base font-bold tracking-wider break-all">{parts.offsetString || '—'}</div>
        </div>
      </div>
    </section>
  );
}
