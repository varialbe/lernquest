import { describe, expect, it } from 'vitest';
import { isCacheableApiPath } from '../src/lib/apiCache.ts';

describe('offline API path matching', () => {
  it('caches the versioned localized quiz payload routes', () => {
    expect(isCacheableApiPath('/api/v2/levels/ds-01-l1', '/')).toBe(true);
    expect(isCacheableApiPath('/api/v2/free/levels/ds-15-l3', '/')).toBe(true);
    expect(isCacheableApiPath('/api/v2/practice', '/')).toBe(true);
    expect(isCacheableApiPath('/lernen/api/v2/levels/ds-01-l1', '/lernen/')).toBe(true);
  });

  it('keeps existing safe API routes and excludes writes or unrelated paths', () => {
    expect(isCacheableApiPath('/api/levels/ds-01-l1', '/')).toBe(true);
    expect(isCacheableApiPath('/api/knowledge/ds/entry/ds-15-k19/questions', '/')).toBe(true);
    expect(isCacheableApiPath('/api/v2/questions/ds-01-l1-q01/check', '/')).toBe(false);
    expect(isCacheableApiPath('/api/v2/runs/exam', '/')).toBe(false);
    expect(isCacheableApiPath('/outside/api/v2/practice', '/lernen/')).toBe(false);
  });
});
