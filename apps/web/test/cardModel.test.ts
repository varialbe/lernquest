import { describe, expect, it } from 'vitest';
import type { CardsOverview, KnowledgeEntryState, KnowledgeModuleResponse } from '@lernquest/shared';
import { cardSessionHref, filterCardUnits, getCardCounts, parseCardRound, restoreCardQueue } from '../src/features/cards/cardModel.ts';

const units = [
  { unitId: 'ds-01', unitNumber: 1, unitTitle: 'Mengen', overview: null, entries: [{ id: 'ds-01-k01' }, { id: 'ds-01-k02' }, { id: 'ds-01-k03' }, { id: 'ds-01-k04' }] },
  { unitId: 'ds-02', unitNumber: 2, unitTitle: 'Graphen', overview: null, entries: [{ id: 'ds-02-k01' }] },
] as unknown as KnowledgeModuleResponse['units'];

const overview: CardsOverview = {
  modules: [
    { id: 'DS', total: 5, due: 2, fresh: 1, learning: 2, mastered: 2 },
    { id: 'EIP', total: 0, due: 0, fresh: 0, learning: 0, mastered: 0 },
    { id: 'ERA', total: 0, due: 0, fresh: 0, learning: 0, mastered: 0 },
  ],
};

describe('flashcard counts and lecture search', () => {
  it('keeps the active batch in the return URL when visiting the knowledge graph', () => {
    expect(cardSessionHref('DS', 'ds-03', true, 4)).toBe('/karten?m=DS&unit=ds-03&start=1&r=4');
    expect(parseCardRound('?m=DS&start=1&r=4')).toBe(4);
    expect(parseCardRound('?m=DS&r=-2')).toBe(0);
    expect(parseCardRound('?m=DS&r=not-a-number')).toBe(0);
  });

  it('restores the current queue order, including cards returned to the stack', () => {
    const cards = [{ entry: { id: 'ds-01-k01' } }, { entry: { id: 'ds-01-k02' } }, { entry: { id: 'ds-01-k03' } }];
    expect(restoreCardQueue(cards, ['ds-01-k03', 'ds-01-k01', 'ds-01-k03']).map((card) => card.entry.id)).toEqual([
      'ds-01-k03', 'ds-01-k01', 'ds-01-k03',
    ]);
    expect(restoreCardQueue(cards, undefined)).toEqual(cards);
  });

  it('uses the server overview for module totals', () => {
    expect(getCardCounts({ overview, module: 'DS', unitId: null, units, session: undefined })).toEqual({ due: 2, fresh: 1, mastered: 2 });
  });

  it('computes selected lecture counts from its entries and exact session due data', () => {
    const entryStates: Record<string, KnowledgeEntryState> = {
      'ds-01-k02': { state: 'known', correct: 3, answered: 3, source: 'answers' },
      'ds-01-k03': { state: 'uncertain', correct: 1, answered: 2, source: 'cards' },
    };
    const session = {
      module: 'DS',
      unitId: 'ds-01',
      cards: [
        { entry: { id: 'ds-01-k01' }, unitId: 'ds-01', unitNumber: 1, unitTitle: 'Mengen', box: 1 },
        { entry: { id: 'ds-01-k02' }, unitId: 'ds-01', unitNumber: 1, unitTitle: 'Mengen', box: null },
      ],
      dueLeft: 2,
    } as never;
    expect(getCardCounts({
      overview,
      module: 'DS',
      unitId: 'ds-01',
      units,
      session,
      entryStates,
      masteredEntryIds: ['ds-01-k04'],
    })).toEqual({ due: 3, fresh: 2, mastered: 1 });
  });

  it('matches lecture numbers and titles without depending on horizontal scrolling', () => {
    expect(filterCardUnits(units, '2', 'de-DE').map((unit) => unit.unitId)).toEqual(['ds-02']);
    expect(filterCardUnits(units, 'meng', 'de-DE').map((unit) => unit.unitId)).toEqual(['ds-01']);
    expect(filterCardUnits(units, 'missing', 'de-DE')).toEqual([]);
  });
});
