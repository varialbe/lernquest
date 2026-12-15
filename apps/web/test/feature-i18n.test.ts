import { describe, expect, it } from 'vitest';
import { createFeatureT } from '../src/i18n/feature.ts';

const { text } = createFeatureT({ 'Hallo {name}': 'Hello {name}' } as const);

describe('createFeatureT', () => {
  it('uses the German key and replaces placeholders', () => {
    expect(text('Hallo {name}', { name: 'Ada' }, 'de')).toBe('Hallo Ada');
  });

  it('uses the English translation and replaces placeholders', () => {
    expect(text('Hallo {name}', { name: 'Ada' }, 'en')).toBe('Hello Ada');
  });
});
