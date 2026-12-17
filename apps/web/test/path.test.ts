import type { DiscoverItem, LevelNode, UnitNode } from '@lernquest/shared';
import { describe, expect, it } from 'vitest';
import {
  buildPathSearch,
  filterUnitsByQuery,
  findCurrentLevelId,
  findCurrentUnitId,
  isUnitCompleted,
  levelCountSummary,
  levelTargetHref,
  matchUnitMotif,
  mergeUnitLevels,
  MOTIF_IDS,
  parsePathSearch,
  resolveUnitExpanded,
  splitPraxisSubtitle,
} from '../src/features/path/logic.ts';
import { pathText } from '../src/i18n/features/path.ts';

function makeLevel(overrides: Partial<LevelNode> = {}): LevelNode {
  return {
    id: 'ds-01-l1',
    index: 1,
    kind: 'basics',
    title: 'Grundlagen',
    questionCount: 8,
    status: 'open',
    stars: 0,
    bestAccuracy: null,
    ...overrides,
  };
}

function makeUnit(overrides: Partial<UnitNode> = {}): UnitNode {
  const id = overrides.id ?? 'ds-01';
  return {
    id,
    module: 'DS',
    number: 1,
    title: 'Aussagen und logische Ausdrücke',
    summary: 'Grundlagen der Aussagenlogik',
    concepts: ['Aussagen', 'Wahrheitstabellen'],
    isNew: false,
    levels: [
      makeLevel({ id: `${id}-l1`, index: 1, kind: 'basics', title: 'Grundlagen', status: 'open' }),
      makeLevel({ id: `${id}-l2`, index: 2, kind: 'apply', title: 'Anwenden', status: 'locked' }),
      makeLevel({ id: `${id}-l3`, index: 3, kind: 'deepen', title: 'Vertiefen', status: 'locked' }),
      makeLevel({ id: `${id}-l4`, index: 4, kind: 'boss', title: 'Boss', status: 'locked' }),
    ],
    ...overrides,
  };
}

describe('path URL parsing & serialization', () => {
  it('parses module and unit from query string and infers module from unitId', () => {
    expect(parsePathSearch('?m=era&u=era-13', 'DS')).toEqual({ mod: 'ERA', unitId: 'era-13' });
    expect(parsePathSearch('?u=eip-07', 'DS')).toEqual({ mod: 'EIP', unitId: 'eip-07' });
    expect(parsePathSearch('?m=invalid', 'EIP', ['DS', 'EIP', 'ERA'])).toEqual({ mod: 'EIP', unitId: null });
    expect(buildPathSearch('ERA', 'era-24')).toBe('?m=ERA&u=era-24');
    expect(buildPathSearch('DS')).toBe('?m=DS');
  });
});

describe('discover merge, completion & expansion rules', () => {
  it('merges praxis level from /api/discover without duplicating existing levels', () => {
    const unit = makeUnit();
    const discover: DiscoverItem[] = [
      {
        id: 'ds-01-l5',
        index: 5,
        kind: 'bonus',
        title: 'Praxis: Logik im Alltag',
        questionCount: 4,
        status: 'locked',
        stars: 0,
        bestAccuracy: null,
        unitId: 'ds-01',
        unitNumber: 1,
        unitTitle: unit.title,
        isNew: false,
      },
    ];

    const merged = mergeUnitLevels(unit, discover);
    expect(merged).toHaveLength(5);
    expect(merged[4]?.kind).toBe('bonus');
    expect(levelCountSummary(merged)).toEqual({ learning: 4, praxis: 1, done: 0, total: 5 });
    expect(splitPraxisSubtitle('bonus', 'Praxis: Logik im Alltag')).toBe('Logik im Alltag');
    expect(splitPraxisSubtitle('basics', 'Grundlagen')).toBeNull();
  });

  it('collapses completed units by default while keeping current, focused and overridden units expanded', () => {
    const completedUnit = makeUnit({
      id: 'ds-01',
      levels: [
        makeLevel({ id: 'ds-01-l1', status: 'gold', stars: 3 }),
        makeLevel({ id: 'ds-01-l2', kind: 'apply', status: 'done', stars: 2 }),
      ],
    });
    const currentUnit = makeUnit({ id: 'ds-02', number: 2 });

    expect(isUnitCompleted(completedUnit)).toBe(true);
    expect(isUnitCompleted(currentUnit)).toBe(false);
    expect(findCurrentUnitId([completedUnit, currentUnit])).toBe('ds-02');
    expect(findCurrentLevelId([completedUnit, currentUnit], [])).toBe('ds-02-l1');

    expect(resolveUnitExpanded(completedUnit, 'ds-02', null, {})).toBe(false);
    expect(resolveUnitExpanded(currentUnit, 'ds-02', null, {})).toBe(true);
    expect(resolveUnitExpanded(completedUnit, 'ds-02', 'ds-01', {})).toBe(true);
    expect(resolveUnitExpanded(completedUnit, 'ds-02', null, { 'ds-01': true })).toBe(true);
    expect(resolveUnitExpanded(currentUnit, 'ds-02', null, { 'ds-02': false })).toBe(false);
  });
});

describe('free vs guided mode & lecture search', () => {
  it('routes locked levels to null in guided mode and to /free/:id in free mode', () => {
    const locked = makeLevel({ id: 'era-24-l3', status: 'locked' });
    const open = makeLevel({ id: 'era-01-l1', status: 'open' });

    expect(levelTargetHref(locked, 'guided')).toBeNull();
    expect(levelTargetHref(open, 'guided')).toBe('/level/era-01-l1');
    expect(levelTargetHref(locked, 'free')).toBe('/free/era-24-l3');
    expect(levelTargetHref(open, 'free')).toBe('/free/era-01-l1');
  });

  it('filters lectures by number, title, umlauts, math text and concepts', () => {
    const units = [
      makeUnit({ id: 'ds-06', number: 6, title: 'Natürliche Zahlen, Peano und Induktion', concepts: ['$\\mathbb{N}_0$'] }),
      makeUnit({ id: 'era-13', module: 'ERA', number: 13, title: 'Caches: Aufbau, Misses und Strategien', concepts: ['Direct-Mapped Cache'] }),
      makeUnit({ id: 'era-23', module: 'ERA', number: 23, title: 'Endliche Automaten und Steuerwerke', concepts: ['Moore-Automat'] }),
    ];

    expect(filterUnitsByQuery(units, '13').map((u) => u.id)).toEqual(['era-13']);
    expect(filterUnitsByQuery(units, 'naturlich').map((u) => u.id)).toEqual(['ds-06']);
    expect(filterUnitsByQuery(units, 'moore').map((u) => u.id)).toEqual(['era-23']);
  });
});

describe('technical lecture motifs & path i18n', () => {
  it('assigns all 12 domain motifs accurately by topic keywords', () => {
    const samples: [Pick<UnitNode, 'title' | 'summary' | 'concepts'>, string][] = [
      [{ title: 'Gerichtete Graphen und Wege', summary: '', concepts: ['Digraph'] }, 'graph'],
      [{ title: 'Mengenoperationen, Potenzmengen und Partitionen', summary: '', concepts: [] }, 'set'],
      [{ title: 'Aussagen und logische Ausdrücke', summary: '', concepts: [] }, 'logic'],
      [{ title: 'Syntax, Grammatik und Syntaxbäume', summary: '', concepts: [] }, 'tree'],
      [{ title: 'Vom Quelltext zum Maschinenbefehl', summary: '', concepts: ['Compiler'] }, 'code'],
      [{ title: 'Java-Streams und bedarfsgesteuerte Verarbeitung', summary: '', concepts: [] }, 'stream'],
      [{ title: 'Rekursion und Suchalgorithmen', summary: '', concepts: [] }, 'loop'],
      [{ title: 'Schaltkreise, Addierer und Subtrahierer', summary: '', concepts: ['DIN/IEC-Gattersymbole'] }, 'gate'],
      [{ title: 'Single-Cycle-Prozessor: Datenpfad und Steuerung', summary: '', concepts: [] }, 'datapath'],
      [{ title: 'Endliche Automaten und Steuerwerke', summary: '', concepts: ['Moore-Automat'] }, 'automaton'],
      [{ title: 'Caches: Aufbau, Misses und Strategien', summary: '', concepts: ['Cache-Zeile'] }, 'memory'],
      [{ title: 'Grundbegriffe der Vorlesung', summary: 'Einführung', concepts: ['Überblick'] }, 'standard'],
    ];

    const seen = new Set<string>();
    for (const [unit, expected] of samples) {
      const motif = matchUnitMotif(unit);
      expect(motif).toBe(expected);
      seen.add(motif);
    }
    expect(seen.size).toBe(MOTIF_IDS.length);
  });

  it('provides clean German and English path strings', () => {
    expect(pathText('Zählt für deine Wiederholungen, nicht für XP und Freischaltungen.', {}, 'en')).toBe(
      'Counts towards your reviews, not for XP or unlocks.',
    );
    expect(pathText('{learning} Lernlevel · {praxis} Praxislevel', { learning: 4, praxis: 1 }, 'en')).toBe(
      '4 learning levels · 1 real-world level',
    );
    expect(pathText('{learning} Lernlevel · {praxis} Praxislevel', { learning: 4, praxis: 1 }, 'de')).toBe(
      '4 Lernlevel · 1 Praxislevel',
    );
  });
});
