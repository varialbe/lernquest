import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { KnowledgeModuleResponse, Question, QuestionFoundationsResponse } from '@lernquest/shared';
import {
  detectGraphPathQuestion,
  findOptionForDistance,
  graphPlaygroundHref,
  parseOptionDistance,
} from '../src/features/quiz/graphQuestion.ts';
import {
  computeSegmentedProgress,
  findMatchingKnowledgeEntry,
  parseCustomRunParams,
  parseQuestionSource,
  pickFoundationTargetId,
  splitQuestionContext,
} from '../src/features/quiz/questionLayout.ts';

function loadQuestion(relPath: string, id: string): Question {
  const unit = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../..', relPath), 'utf8')) as {
    levels: { questions: Question[] }[];
  };
  for (const l of unit.levels) {
    const q = l.questions.find((x) => x.id === id);
    if (q) return q;
  }
  throw new Error(`Question ${id} not found in ${relPath}`);
}

describe('graphQuestion detection and option mapping', () => {
  it('detects ds-15-l3-q07 in DE and EN and maps path distances to options', () => {
    const qDe = loadQuestion('content/ds/15-gerichtete-graphen-und-wege.json', 'ds-15-l3-q07');
    const qEn = loadQuestion('content/ds/en/15-gerichtete-graphen-und-wege.json', 'ds-15-l3-q07');

    const mDe = detectGraphPathQuestion(qDe);
    const mEn = detectGraphPathQuestion(qEn);
    expect(mDe).not.toBeNull();
    expect(mEn).not.toBeNull();
    expect(mDe!.startId).toBe('s');
    expect(mDe!.targetId).toBe('t');
    expect(mDe!.analysis.distance).toBe(2);
    expect(mDe!.analysis.shortestPaths).toEqual([
      ['s', 'a', 't'],
      ['s', 'b', 't'],
    ]);

    expect(findOptionForDistance(qDe.options, 2)?.id).toBe('c');
    expect(findOptionForDistance(qDe.options, 3)?.id).toBe('d');
    expect(findOptionForDistance(qDe.options, 4)).toBeNull();
    expect(graphPlaygroundHref(mDe!)).toContain('/labs/graph?');
    expect(graphPlaygroundHref(mDe!)).toContain('start=s');
    expect(graphPlaygroundHref(mDe!)).toContain('target=t');
  });

  it('detects ds-07-l3-q08-r1 in DE and EN', () => {
    const qDe = loadQuestion('content/ds/07-fibonacci-induktion-relationen.json', 'ds-07-l3-q08-r1');
    const qEn = loadQuestion('content/ds/en/07-fibonacci-induktion-relationen.json', 'ds-07-l3-q08-r1');

    const mDe = detectGraphPathQuestion(qDe);
    const mEn = detectGraphPathQuestion(qEn);
    expect(mDe?.startId).toBe('a');
    expect(mDe?.targetId).toBe('b');
    expect(mDe?.analysis.distance).toBe(2);
    expect(mEn?.analysis.distance).toBe(2);
    expect(findOptionForDistance(qDe.options, 2)?.id).toBe('b');
  });

  it('rejects labeled graphs, non-distance questions, state diagrams, and ambiguous options', () => {
    // Labeled edges (relational product)
    const relQ = loadQuestion('content/ds/08-relationen-komposition-erreichbarkeit.json', 'ds-08-l1-q11');
    expect(detectGraphPathQuestion(relQ)).toBeNull();

    // Flowchart with |ja| / |nein|
    const gcdQ = loadQuestion('content/ds/15-gerichtete-graphen-und-wege.json', 'ds-15-l2-q02');
    expect(detectGraphPathQuestion(gcdQ)).toBeNull();

    // Circuit longest path (explicitly rejected)
    const circuitQ = loadQuestion('content/era/17-multiplizierer-und-alu.json', 'era-17-l1-q10');
    expect(detectGraphPathQuestion(circuitQ)).toBeNull();

    // The graph-derived option remains authoritative for rendering; answer grading stays server-side.
    const qDe = loadQuestion('content/ds/15-gerichtete-graphen-und-wege.json', 'ds-15-l3-q07');
    expect(detectGraphPathQuestion(qDe)).not.toBeNull();
    expect(detectGraphPathQuestion({
      ...qDe,
      options: [...qDe.options, { id: 'duplicate', text: '2' }],
    })).toBeNull();
    expect(parseOptionDistance('$\\infty$')).toBeNull();
    expect(parseOptionDistance('$2$')).toBe(2);
    expect(parseOptionDistance('2 Kanten')).toBe(2);
  });
});

describe('questionLayout helpers', () => {
  it('extracts embedded mermaid, code, and table blocks from prompt when context is absent', () => {
    const codeQ = loadQuestion('content/ds/02-logik-und-beweisstrategien.json', 'ds-02-l2-q03');
    const splitCode = splitQuestionContext(codeQ);
    expect(splitCode.isRichContext).toBe(true);
    expect(splitCode.context?.type).toBe('code');
    expect(splitCode.context?.language).toBe('python');
    expect(splitCode.prompt).not.toContain('```python');

    const tableQ = loadQuestion('content/eip/01-von-anforderungen-zum-algorithmus.json', 'eip-01-l2-q01');
    const splitTable = splitQuestionContext(tableQ);
    expect(splitTable.isRichContext).toBe(true);
    expect(splitTable.context?.type).toBe('table');
    expect(splitTable.prompt).toContain('schnellste Route');

    const simple = splitQuestionContext({
      type: 'single',
      prompt: 'Was ist eine Funktion?',
    });
    expect(simple.isRichContext).toBe(false);
    expect(simple.context).toBeNull();
  });

  it('does not extract code blocks containing ___ in cloze questions', () => {
    const cloze = splitQuestionContext({
      type: 'cloze',
      prompt: 'Ergänze:\n\n```java\nint x = ___;\n```',
    });
    expect(cloze.isRichContext).toBe(false);
    expect(cloze.context).toBeNull();
  });

  it('computes segmented progress for normal and exam modes', () => {
    const qs: Pick<Question, 'id'>[] = [
      { id: 'q1' },
      { id: 'q2' },
      { id: 'q3' },
    ];
    const normal = computeSegmentedProgress(
      qs,
      [2, 1],
      { q1: ['a'], q2: ['a'] },
      { q1: true, q2: false },
      new Set(['q1']),
      false,
    );
    expect(normal.map((s) => [s.state, s.current])).toEqual([
      ['correct', false],
      ['wrong', false],
      ['open', true],
    ]);

    const retried = computeSegmentedProgress(
      qs,
      [2],
      { q1: ['a'], q2: ['a'] },
      { q1: true, q2: false },
      new Set(['q1', 'q2']),
      false,
    );
    expect(retried[1]!.state).toBe('retried');

    const examSegs = computeSegmentedProgress(qs, [1, 2], { q1: ['x'] }, {}, new Set(), true);
    expect(examSegs.map((s) => [s.state, s.current])).toEqual([
      ['answered', false],
      ['open', true],
      ['open', false],
    ]);
  });

  it('parses internal source references and matches knowledge entries in unit', () => {
    const q = loadQuestion('content/ds/15-gerichtete-graphen-und-wege.json', 'ds-15-l3-q07');
    const parsed = parseQuestionSource(q);
    expect(parsed.module).toBe('DS');
    expect(parsed.lectureNumber).toBe(15);
    expect(parsed.unitId).toBe('ds-15');
    expect(parsed.heading).toBe('Gerichtete Pfade, Distanz und Zyklen');

    const moduleData = {
      module: 'DS',
      units: [
        {
          unitId: 'ds-15',
          unitNumber: 15,
          unitTitle: 'Gerichtete Graphen und Wege',
          entries: [
            {
              id: 'ds-15-k04',
              term: 'Distanz',
              short: 'Kürzeste Pfadlänge',
              kind: 'definition',
              detail: '',
              examples: [],
              requires: [],
              prereqs: [],
            },
          ],
        },
      ],
      aliases: {},
      states: {},
    } as unknown as KnowledgeModuleResponse;

    const match = findMatchingKnowledgeEntry(q, moduleData, undefined);
    expect(match?.entryId).toBe('ds-15-k04');

    const noMatch = findMatchingKnowledgeEntry(
      { ...q, concepts: ['Unbekanntes Konzept'], source: { file: q.source.file, heading: 'Andere Überschrift' } },
      moduleData,
      undefined,
    );
    expect(noMatch).toBeNull();
  });

  it('picks priority foundation target entry (untested/uncertain concept first)', () => {
    const f: QuestionFoundationsResponse = {
      module: 'DS',
      entries: [
        { id: 'ds-15-k01', term: 'Digraph', unitNumber: 15, relation: 'concept', state: 'known', correct: 3, answered: 3 },
        { id: 'ds-15-k04', term: 'Distanz', unitNumber: 15, relation: 'concept', state: 'uncertain', correct: 1, answered: 3 },
      ],
    };
    expect(pickFoundationTargetId(f)).toBe('ds-15-k04');
  });

  it('parses /custom URL parameters safely', () => {
    const parsed = parseCustomRunParams(
      '?m=ds&units=ds-15,ds-14&concepts=Distanz&types=diagram,single&difficulty=3&count=12&return=//evil.example',
      'EIP',
    );
    expect(parsed.body).toEqual({
      module: 'DS',
      unitIds: ['ds-15', 'ds-14'],
      concepts: ['Distanz'],
      types: ['diagram', 'single'],
      difficulty: 3,
      count: 12,
    });
    expect(parsed.back).toBe('/train');

    const clamped = parseCustomRunParams('?count=99&return=/wissen?m=DS', 'ERA');
    expect(clamped.body.module).toBe('ERA');
    expect(clamped.body.count).toBe(30);
    expect(clamped.back).toBe('/wissen?m=DS');
  });
});
