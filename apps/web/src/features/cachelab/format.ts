import { cacheGeometry, type CacheConfig } from './cache.ts';
import type { useLabCacheT } from '../../i18n/features/labCache.ts';

export function addressHex(address: number, bits: number): string {
  return `0x${address.toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0')}`;
}

export function tagHex(tag: number, tagBits: number): string {
  if (tagBits <= 0) return '—';
  return `0x${tag.toString(16).toUpperCase().padStart(Math.ceil(tagBits / 4), '0')}`;
}

export function associativityLabel(ways: number, lineCount: number, t: ReturnType<typeof useLabCacheT>): string {
  if (ways === 1) return t('Direct-Mapped');
  if (ways === lineCount) return t('voll-assoziativ');
  return t('{ways}-fach', { ways });
}

export function configSummary(config: CacheConfig, t: ReturnType<typeof useLabCacheT>): string {
  const { lineCount } = cacheGeometry(config);
  return `${config.sizeBytes} ${t('Bytes')} · ${associativityLabel(config.ways, lineCount, t)} · ${t(config.replacement)}`;
}

export function sizeOptions(t: ReturnType<typeof useLabCacheT>) {
  return [16, 32, 64, 128].map((size) => ({ value: size, label: `${size} ${t('Bytes')}` }));
}

export function blockOptions(target: CacheConfig, t: ReturnType<typeof useLabCacheT>) {
  return [1, 2, 4, 8, 16, 32, 64]
    .filter((size) => size <= target.sizeBytes && target.sizeBytes / size <= 32)
    .map((size) => ({ value: size, label: `${size} ${t('Bytes')}` }));
}

export function waysOptions(target: CacheConfig, t: ReturnType<typeof useLabCacheT>) {
  const count = target.sizeBytes / target.blockSize;
  const standard = [1, 2, 4, count].filter((ways) => ways <= count && count % ways === 0);
  return [...new Set(standard)].map((ways) => ({
    value: ways,
    label: associativityLabel(ways, count, t),
  }));
}
