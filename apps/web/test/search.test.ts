import type { KnowledgeModuleResponse } from '@lernquest/shared';
import { describe, expect, it } from 'vitest';
import { buildSearchCatalog } from '../src/features/search/catalog.ts';
import { createSearchIndex, searchIndex, type SearchDocInput } from '../src/features/search/engine.ts';
import { normalizeSearchText } from '../src/features/search/normalize.ts';

const doc = (id: string, title: string, extra: Partial<SearchDocInput> = {}): SearchDocInput => ({
  id,
  itemId: id,
  kind: 'entry',
  module: 'DS',
  title,
  href: `/wissen?e=${id}`,
  ...extra,
});

describe('globale Suche', () => {
  it('sucht über alle drei Module und setzt DS Distanz an die erste Stelle', () => {
    const makeModule = (module: 'DS' | 'EIP' | 'ERA', id: string): KnowledgeModuleResponse => ({
      module,
      units: [
        {
          unitId: `${module.toLowerCase()}-15`,
          unitNumber: 15,
          unitTitle: 'Graphen und Wege',
          overview: null,
          entries: [
            {
              id,
              term: 'Distanz',
              kind: 'definition',
              short: 'Abstand zwischen Punkten.',
              explanation: 'Eine Distanz ordnet zwei Objekten einen Abstand zu.',
              example: null,
              pitfalls: [],
              related: [],
              heading: null,
              requires: [],
            },
          ],
        },
      ],
    });
    const index = buildSearchCatalog({
      knowledge: {
        DS: makeModule('DS', 'ds-15-k19'),
        EIP: makeModule('EIP', 'eip-15-k02'),
        ERA: makeModule('ERA', 'era-15-k11'),
      },
      locale: 'de',
    });

    const entries = searchIndex(index, 'Distanz').filter((hit) => hit.doc.kind === 'entry');
    expect(entries.map((hit) => hit.doc.module)).toEqual(['DS', 'EIP', 'ERA']);
    expect(entries[0]?.doc.href).toBe('/wissen?m=DS&e=ds-15-k19');
    expect(new URL(entries[0]!.doc.graphHref!, 'https://lernquest.test').searchParams.get('view')).toBe('graph');
  });

  it('ordnet exakte Titel vor Anfang, Wortanfang, enthaltenem Text und Beschreibung', () => {
    const index = createSearchIndex([
      doc('body', 'Geometrie', { body: 'Distanz zweier Punkte' }),
      doc('contains', 'Punktdistanz'),
      doc('word-start', 'Euklidische Distanz'),
      doc('starts-with', 'Distanzfunktion'),
      doc('exact', 'Distanz'),
    ]);

    expect(searchIndex(index, 'Distanz').map(({ doc: hit }) => hit.id)).toEqual([
      'exact',
      'starts-with',
      'word-start',
      'contains',
      'body',
    ]);
  });

  it('normalisiert Akzente und LaTeX und toleriert einzelne Tippfehler', () => {
    expect(normalizeSearchText('$\\mathrm{München}$')).toBe('munchen');

    const index = createSearchIndex([doc('ds-distance', 'Distanz')]);
    expect(searchIndex(index, 'Disztanz')[0]?.doc.id).toBe('ds-distance');
  });

  it('bleibt bei 1.533 Einträgen im Median unter 16 ms pro Tastendruck', () => {
    const inputs = Array.from({ length: 1_533 }, (_, i) =>
      doc(`entry-${i}`, `Begriff ${i} zu Graphen und Algorithmen`, {
        body: `Einordnung des Konzepts ${i} mit Beispielen, Eigenschaften und Anwendungen.`,
        unitNumber: (i % 30) + 1,
      }),
    );
    const index = createSearchIndex(inputs);

    // Warm up JIT, then use the median of multiple batches to reduce scheduler noise.
    for (let i = 0; i < 10; i++) searchIndex(index, 'distanx');
    const samples = Array.from({ length: 9 }, () => {
      const start = performance.now();
      for (let i = 0; i < 10; i++) searchIndex(index, 'distanx');
      return (performance.now() - start) / 10;
    }).sort((a, b) => a - b);
    const medianMs = samples[Math.floor(samples.length / 2)]!;

    console.info(`Search latency, 1,533 docs: median ${medianMs.toFixed(3)} ms/query (9 batches × 10)`);
    expect(medianMs).toBeLessThan(16);
  });
});
