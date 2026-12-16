import { describe, expect, it } from 'vitest';
import type { ConceptMastery, UnitNode } from '@lernquest/shared';
import {
  buildCustomHref,
  buildExamHref,
  classifyMasteryStatus,
  countAvailableExamQuestions,
  defaultExamMinutes,
  examRewardStatus,
  groupMasteryByLecture,
  inferExamModule,
  isWeakConcept,
  parseExamSearch,
  selectWeakConcepts,
  weakestExamTopic,
} from '../src/features/train/logic.ts';
import { examText } from '../src/i18n/features/exam.ts';
import { trainText } from '../src/i18n/features/train.ts';

const makeConcept = (overrides: Partial<ConceptMastery>): ConceptMastery => ({
  concept: 'Graphen',
  unitId: 'ds-01',
  unitNumber: 1,
  unitTitle: 'Grundlagen',
  answered: 4,
  correct: 4,
  score: 1,
  level: 'strong',
  lastWrong: false,
  wrongCount: 0,
  uncertain: false,
  lastAnsweredAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const makeUnit = (id: string, number: number, concepts: string[], qCount = 12): UnitNode => ({
  id,
  module: 'DS',
  number,
  title: `Vorlesung ${number}`,
  summary: '',
  concepts,
  isNew: false,
  levels: [
    { id: `${id}-l1`, index: 1, kind: 'basics', title: 'Grundlagen', questionCount: qCount - 2, status: 'open', stars: 0, bestAccuracy: null },
    { id: `${id}-l5`, index: 5, kind: 'bonus', title: 'Praxis', questionCount: 2, status: 'locked', stars: 0, bestAccuracy: null },
  ],
});

describe('weakness & mastery classification', () => {
  it('never treats a 100% concept without lastWrong as a weakness', () => {
    const perfect = makeConcept({ answered: 5, correct: 5, score: 1, uncertain: false, lastWrong: false });
    expect(isWeakConcept(perfect)).toBe(false);
    expect(classifyMasteryStatus(perfect)).toBe('strong');

    // Selbst bei inkonsistentem Flag darf 100% ohne letzten Fehler nicht als Schwäche gelten
    const bogus = makeConcept({ answered: 3, correct: 3, score: 1, uncertain: true, lastWrong: false });
    expect(isWeakConcept(bogus)).toBe(false);
  });

  it('includes uncertain and lastWrong concepts as weaknesses sorted by urgency', () => {
    const a = makeConcept({ concept: 'Relationen', score: 0.5, answered: 4, correct: 2, wrongCount: 2, uncertain: true, level: 'weak' });
    const b = makeConcept({ concept: 'Mengen', score: 0.9, answered: 10, correct: 9, wrongCount: 1, uncertain: true, lastWrong: true, level: 'strong' });
    const c = makeConcept({ concept: 'Aussagen', score: 1, answered: 6, correct: 6, uncertain: false, lastWrong: false, level: 'strong' });
    const list = selectWeakConcepts([c, b, a]);
    expect(list.map((x) => x.concept)).toEqual(['Relationen', 'Mengen']);
  });

  it('groups concepts by lecture and merges untested unit concepts', () => {
    const units = [
      makeUnit('ds-01', 1, ['Mengen', 'Relationen']),
      makeUnit('ds-02', 2, ['Induktion']),
    ];
    const concepts = [
      makeConcept({ concept: 'Mengen', unitId: 'ds-01', unitNumber: 1, answered: 4, correct: 4, score: 1, level: 'strong' }),
      makeConcept({ concept: 'Relationen', unitId: 'ds-01', unitNumber: 1, answered: 4, correct: 2, score: 0.5, level: 'weak', uncertain: true, lastWrong: true }),
    ];
    const { groups, totals } = groupMasteryByLecture(units, concepts);
    expect(groups).toHaveLength(2);
    expect(groups[0]!.counts).toEqual({ uncertain: 1, strong: 1, untested: 0 });
    expect(groups[1]!.counts).toEqual({ uncertain: 0, strong: 0, untested: 1 });
    expect(totals).toEqual({ all: 3, uncertain: 1, strong: 1, untested: 1 });
  });
});

describe('exam configuration & URL helpers', () => {
  it('computes rewardable default durations within 45s per question', () => {
    expect(defaultExamMinutes(10)).toBe(7);
    expect(defaultExamMinutes(20)).toBe(15);
    expect(defaultExamMinutes(30)).toBe(22);
    expect(defaultExamMinutes(40)).toBe(30);

    expect(examRewardStatus(10, 7)).toBe('too_short');
    expect(examRewardStatus(20, 15)).toBe('rewarded');
    expect(examRewardStatus(30, 22)).toBe('rewarded');
    expect(examRewardStatus(20, 20)).toBe('overtime');
  });

  it('counts only non-bonus core questions for selected units', () => {
    const units = [makeUnit('ds-01', 1, [], 10), makeUnit('ds-02', 2, [], 14)];
    expect(countAvailableExamQuestions(units, null)).toBe(20);
    expect(countAvailableExamQuestions(units, ['ds-01'])).toBe(8);
  });

  it('round-trips exam URL parameters cleanly', () => {
    const href = buildExamHref({ module: 'DS', unitIds: ['ds-01', 'ds-03'], allUnits: false, questions: 30, minutes: 22 });
    expect(href).toBe('/exam/DS?units=ds-01%2Cds-03&n=30&min=22');
    const parsed = parseExamSearch('ds', href.split('?')[1]!);
    expect(parsed).toEqual({ module: 'DS', unitIds: ['ds-01', 'ds-03'], questions: 30, minutes: 22 });

    const allHref = buildExamHref({ module: 'EIP', unitIds: ['eip-01'], allUnits: true, questions: 20, minutes: 15 });
    expect(allHref).toBe('/exam/EIP?n=20&min=15');
    expect(parseExamSearch('EIP', allHref.split('?')[1]!)).toEqual({ module: 'EIP', questions: 20, minutes: 15 });
  });

  it('builds custom training URLs with omitted defaults when all selected', () => {
    const allHref = buildCustomHref({
      module: 'ERA',
      unitIds: ['era-01'],
      allUnits: true,
      types: ['single'],
      allTypes: true,
      bands: ['easy', 'medium', 'hard'],
      count: 15,
    });
    expect(allHref).toBe('/custom?module=ERA&count=15');

    const filteredHref = buildCustomHref({
      module: 'DS',
      unitIds: ['ds-01', 'ds-02'],
      allUnits: false,
      types: ['single', 'calc'],
      allTypes: false,
      bands: ['easy', 'hard'],
      count: 10,
    });
    expect(filteredHref).toBe('/custom?module=DS&units=ds-01%2Cds-02&types=single%2Ccalc&difficulty=1%2C2%2C4%2C5&count=10');
  });
});

describe('exam result helpers & i18n', () => {
  it('infers module and weakest topic accurately', () => {
    expect(inferExamModule({ topics: [{ unitId: 'eip-04', unitNumber: 4, unitTitle: 'OOP', correct: 3, total: 5 }] }, [])).toBe('EIP');
    expect(inferExamModule({ topics: [] }, [{ id: 'era-02-l1-q01' }])).toBe('ERA');

    const weakest = weakestExamTopic([
      { unitId: 'ds-01', unitNumber: 1, unitTitle: 'Mengen', correct: 5, total: 5 },
      { unitId: 'ds-02', unitNumber: 2, unitTitle: 'Graphen', correct: 1, total: 4 },
      { unitId: 'ds-03', unitNumber: 3, unitTitle: 'Logik', correct: 2, total: 4 },
    ]);
    expect(weakest?.unitId).toBe('ds-02');
    expect(weakest?.wrong).toBe(3);
  });

  it('translates train and exam feature copy into English cleanly', () => {
    expect(trainText('{correct} von {answered} richtig — gezielt nachschärfen', { correct: 3, answered: 4 }, 'de')).toBe(
      '3 von 4 richtig — gezielt nachschärfen',
    );
    expect(trainText('{correct} von {answered} richtig — gezielt nachschärfen', { correct: 3, answered: 4 }, 'en')).toBe(
      '3 of 4 right — sharpen this concept',
    );
    expect(examText('Schwerpunkt: Vorlesung {n} ({title}) — {wrong} von {total} falsch.', { n: 2, title: 'Graphen', wrong: 3, total: 5 }, 'en')).toBe(
      'Focus area: Lecture 2 (Graphen) — 3 of 5 missed.',
    );
  });
});
