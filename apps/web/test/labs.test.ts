import { describe, expect, it } from 'vitest';
import { shortPracticeTitle } from '../src/features/labs/practiceTitle.ts';

describe('practice level titles', () => {
  it('removes the practice prefix and repeated lecture title', () => {
    expect(shortPracticeTitle('Praxis: Logik im Alltag · Aussagen und logische Ausdrücke', 'Aussagen und logische Ausdrücke'))
      .toBe('Logik im Alltag');
  });

  it('returns an empty title when only the lecture title remains', () => {
    expect(shortPracticeTitle('Praxis: Aussagen und logische Ausdrücke', 'Aussagen und logische Ausdrücke'))
      .toBe('');
  });

  it('handles English practice labels and punctuation', () => {
    expect(shortPracticeTitle('Real-world practice: Unit 1 — memory in action', 'Unit 1'))
      .toBe('memory in action');
  });
});
