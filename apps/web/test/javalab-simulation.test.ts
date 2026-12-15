import { describe, expect, it } from 'vitest';
import { labJavaText } from '../src/i18n/features/labJava.ts';
import {
  JAVA_LABS,
  buildRecursionLab,
  buildReferencesLab,
  buildSortLab,
  buildStreamLab,
} from '../src/features/javalab/simulation.ts';

describe('Java lab execution traces', () => {
  it('pulls stream elements through filter and map one at a time', () => {
    const lab = buildStreamLab();
    const trace = lab.steps.flatMap((step) => (step.flow ? [{ value: step.flow.value, stage: step.flow.stage }] : []));
    expect(trace).toEqual([
      { value: 1, stage: 'source' },
      { value: 1, stage: 'discarded' },
      { value: 2, stage: 'source' },
      { value: 2, stage: 'filter' },
      { value: 4, stage: 'map' },
      { value: 4, stage: 'output' },
      { value: 3, stage: 'source' },
      { value: 3, stage: 'discarded' },
      { value: 4, stage: 'source' },
      { value: 4, stage: 'filter' },
      { value: 16, stage: 'map' },
      { value: 16, stage: 'output' },
    ]);
    expect(lab.steps.at(-1)?.output).toEqual(['[4, 16]']);
    expect(lab.steps.at(-1)?.streamItems).toEqual(['discarded', 'collected', 'discarded', 'collected']);
    expect(Object.keys(lab.questions).length).toBeGreaterThanOrEqual(2);
    expect(lab.steps[lab.steps.findIndex((step) => step.flow?.stage === 'discarded')]?.variables.x).toBe('1');
  });

  it('pushes and pops factorial frames and returns 24', () => {
    const lab = buildRecursionLab();
    const stackSizes = lab.steps.map((step) => step.stack.length);
    expect(Math.max(...stackSizes)).toBe(4);
    expect(stackSizes).toContain(1);
    expect(stackSizes[0]).toBe(0);
    expect(stackSizes.at(-1)).toBe(0);
    expect(lab.steps.find((step) => step.variables.result === '24')?.variables.result).toBe('24');
    expect(lab.steps.some((step) => step.stack.some((frame) => frame.returnValue === 24))).toBe(true);
    expect(lab.steps.at(-1)?.output).toEqual(['24']);
    expect(
      lab.questions[lab.steps.findIndex((step) => step.explanation.de.includes('Basisfall n <= 1 ist wahr'))],
    ).toBeDefined();
  });

  it('generates insertion-sort shifts, keeps every value, and ends sorted', () => {
    const lab = buildSortLab();
    expect(lab.steps[0]?.variables).toEqual({});
    for (const step of lab.steps) {
      if (step.array) {
        expect(step.array.values).toHaveLength(4);
        expect(step.array.values.every((value) => [1, 2, 5, 7].includes(value))).toBe(true);
      }
    }
    expect(lab.steps.some((step) => step.array?.values.join(',') === '7,7,5,1')).toBe(true);
    expect(lab.steps.some((step) => step.array?.shiftedIndex !== undefined)).toBe(true);
    expect(lab.steps.some((step) => step.array?.insertedIndex !== undefined)).toBe(true);
    expect(lab.steps.at(-1)?.array?.values).toEqual([1, 2, 5, 7]);
    expect(lab.steps.at(-1)?.output).toEqual(['[1, 2, 5, 7]']);
    expect(Object.keys(lab.questions).length).toBeGreaterThanOrEqual(2);
  });

  it('keeps both references on one heap array after mutation', () => {
    const lab = buildReferencesLab();
    expect(lab.steps[0]?.variables.first).toBe('ref #1');
    expect(lab.steps[0]?.variables.second).toBeUndefined();
    const aliasStep = lab.steps.find((step) => step.variables.second === 'ref #1');
    expect(aliasStep?.variables.first).toBe('ref #1');
    const changed = lab.steps.find((step) => step.heap[0]?.changedIndex === 1);
    expect(changed?.heap[0]?.values).toEqual([2, 42, 8]);
    expect(changed?.variables.first).toBe('ref #1');
    expect(changed?.variables.second).toBe('ref #1');
    expect(lab.steps.at(-1)?.output).toEqual(['42']);
    expect(lab.steps[0]?.heap[0]?.values).toEqual([2, 5, 8]);
    expect(Object.keys(lab.questions).length).toBeGreaterThanOrEqual(2);
  });

  it('provides valid code line bounds, bilingual text, and one correct answer per prediction', () => {
    for (const lab of JAVA_LABS) {
      for (const step of lab.steps) {
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(lab.code.length);
        expect(step.explanation.de.length).toBeGreaterThan(0);
        expect(step.explanation.en.length).toBeGreaterThan(0);
      }
      for (const q of Object.values(lab.questions)) {
        expect(q.options.filter((option) => option.correct)).toHaveLength(1);
        expect(q.prompt.de.length).toBeGreaterThan(0);
        expect(q.prompt.en.length).toBeGreaterThan(0);
      }
    }
    expect(labJavaText('Java-Labor', {}, 'en')).toBe('Java lab');
  });
});
