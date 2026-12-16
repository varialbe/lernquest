import { useLabCacheT } from '../../i18n/features/labCache.ts';
import { cacheGeometry, type AccessResult, type CacheConfig, type CacheLine, type CacheState } from './cache.ts';
import { addressHex, tagHex } from './format.ts';

type HighlightProps = {
  phase: number;
  result: AccessResult;
} | null;

function cellClass(
  line: CacheLine,
  setIndex: number,
  wayIndex: number,
  highlight: HighlightProps,
): string {
  const base = line.valid ? 'bg-surface' : 'bg-surface-2/40';
  if (!highlight) return base;
  const { phase, result } = highlight;
  if (result.parts.set !== setIndex) return `${base} opacity-70`;
  const isTargetWay = result.way === wayIndex;
  if (phase === 0) return 'bg-primary-soft/35';
  if (phase === 1) {
    return line.valid ? 'bg-primary-soft/50' : 'bg-surface-2/60';
  }
  if (phase === 2) {
    if (!isTargetWay) return 'bg-surface/60 opacity-75';
    return result.hit ? 'bg-success-soft/80' : 'bg-error-soft/80';
  }
  if (isTargetWay) {
    return result.hit ? 'bg-success-soft/70' : 'bg-primary-soft/65';
  }
  return base;
}

export function CacheTable({
  state,
  config,
  t,
  highlight = null,
  compact = false,
}: {
  state: CacheState;
  config: CacheConfig;
  t: ReturnType<typeof useLabCacheT>;
  highlight?: HighlightProps;
  compact?: boolean;
}) {
  const geometry = cacheGeometry(config);
  const useGridWays = config.ways > 4;

  const renderLine = (line: CacheLine, setIndex: number, wayIndex: number) => {
    const isComparing = highlight !== null && highlight.phase === 1 && highlight.result.parts.set === setIndex && line.valid;
    const tagMatch = isComparing && line.tag === highlight.result.parts.tag;
    return (
      <div
        key={wayIndex}
        className={`rounded-md px-2 py-1 lg:py-0.5 transition-colors duration-200 motion-reduce:transition-none ${useGridWays ? 'border border-line ' : ''}${cellClass(line, setIndex, wayIndex, highlight)}`}
      >
        <div className="flex items-center justify-between gap-2 text-[13px] leading-tight">
          <span className="shrink-0 whitespace-nowrap font-mono font-bold text-muted">
            {useGridWays ? `W${wayIndex} · ` : ''}
            <span title={t('Gültig')}>V</span>
            {' '}
            <span className={line.valid ? 'text-success' : 'text-muted'}>{line.valid ? '1' : '0'}</span>
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono font-bold text-ink" title={line.valid ? `${t('Tag')} ${line.tag}` : t('Leer')}>
            {line.valid ? (
              <>
                {tagHex(line.tag, geometry.tagBits)}
                {isComparing && (
                  <span className={`ml-1 ${tagMatch ? 'text-success' : 'text-error'}`}>
                    {tagMatch ? '=' : '≠'}
                  </span>
                )}
              </>
            ) : '—'}
          </span>
          <span
            className={`truncate font-mono text-[13px] ${line.valid ? 'text-muted' : 'text-muted/80'}`}
            title={line.valid ? `B${line.blockNumber} (${addressHex(line.blockNumber * config.blockSize, config.addressBits)})` : t('Leer')}
          >
            {line.valid
              ? compact
                ? `B${line.blockNumber}`
                : `B${line.blockNumber} (${addressHex(line.blockNumber * config.blockSize, config.addressBits)})`
              : t('Leer')}
          </span>
        </div>
      </div>
    );
  };

  if (useGridWays) {
    return (
      <div className={compact ? '' : 'lg:max-h-[210px] lg:overflow-y-auto'} aria-label={t('Cache-Zeilen')}>
        <div className="space-y-1.5">
          {state.sets.map((set, setIndex) => (
            <div key={setIndex} className="space-y-1">
              <div className="text-[13px] font-bold text-muted">{t('Set {set}', { set: setIndex })}</div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {set.map((line, wayIndex) => renderLine(line, setIndex, wayIndex))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`overflow-x-auto rounded-xl border border-line ${!compact && state.sets.length > 4 ? 'lg:max-h-[215px] lg:overflow-y-auto' : ''}`}
      aria-label={t('Cache-Zeilen')}
    >
      <table className={`w-full border-collapse text-left ${config.ways >= 4 ? 'min-w-[30rem]' : ''}`}>
        <thead>
          <tr className="border-b border-line bg-surface-2/50 text-[13px] font-semibold text-muted">
            <th className="w-11 px-2.5 py-1.5">{t('Set')}</th>
            {Array.from({ length: config.ways }, (_, way) => (
              <th key={way} className="border-l border-line px-2.5 py-1.5">{t('Weg {way}', { way })}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {state.sets.map((set, setIndex) => {
            const setActive = highlight !== null && highlight.result.parts.set === setIndex;
            return (
              <tr key={setIndex}>
                <th
                  scope="row"
                  className={`whitespace-nowrap px-2.5 py-1 font-mono text-sm font-bold ${setActive ? 'text-primary-text' : 'text-muted'}`}
                >
                  {setIndex}
                </th>
                {set.map((line, wayIndex) => (
                  <td key={wayIndex} className="border-l border-line p-1 align-top">
                    {renderLine(line, setIndex, wayIndex)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
