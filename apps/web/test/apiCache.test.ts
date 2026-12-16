import { describe, expect, it } from 'vitest';
import { isCacheableApiPath } from '../src/lib/apiCache.ts';

describe('offline API path matching', () => {
  it('caches the existing quiz payload routes for offline use', () => {
    expect(isCacheableApiPath('/api/levels/ds-01-l1', '/')).toBe(true);
    expect(isCacheableApiPath('/api/free/levels/ds-15-l3', '/')).toBe(true);
    expect(isCacheableApiPath('/api/practice', '/')).toBe(true);
    expect(isCacheableApiPath('/lernen/api/levels/ds-01-l1', '/lernen/')).toBe(true);
  });

  it('keeps other safe API routes and excludes writes, versioned routes, or unrelated paths', () => {
    expect(isCacheableApiPath('/api/knowledge/ds/entry/ds-15-k19/questions', '/')).toBe(true);
    expect(isCacheableApiPath('/api/v2/levels/ds-01-l1', '/')).toBe(false);
    expect(isCacheableApiPath('/api/v2/questions/ds-01-l1-q01/check', '/')).toBe(false);
    expect(isCacheableApiPath('/api/v2/runs/exam', '/')).toBe(false);
    expect(isCacheableApiPath('/outside/api/v2/practice', '/lernen/')).toBe(false);
  });
});
