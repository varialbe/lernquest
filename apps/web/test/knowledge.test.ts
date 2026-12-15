import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { KnowledgeModuleResponse } from '@lernquest/shared';
import { describe, expect, it } from 'vitest';
import {
  buildFoundationGraph,
  buildModuleIndex,
  computeDependencyHighlight,
  getNodeReasons,
  getPopularEntries,
} from '../src/features/knowledge/graphModel.ts';
import {
  buildRoundedOrthogonalPath,
  estimateNodeSize,
  fallbackLayeredLayout,
} from '../src/features/knowledge/elkLayout.ts';
import {
  buildKnowledgeSearch,
  entryHref,
  knowledgeHref,
  moduleFromEntryId,
  parseKnowledgeSearch,
} from '../src/lib/knowledge.ts';

function loadRealDsKnowledge(): KnowledgeModuleResponse {
  const dsDir = resolve(import.meta.dirname, '../../../wissen/ds');
  const graph = JSON.parse(readFileSync(resolve(dsDir, '_voraussetzungen.json'), 'utf8')) as {
    requires: Record<string, { id: string; type: 'essential' | 'background' | 'related'; why: string }[]>;
    aliases?: Record<string, string>;
  };
  const files = readdirSync(dsDir)
    .filter((f) => /^ds-\d+\.json$/.test(f))
    .sort();
  const units = files.map((file) => {
    const raw = JSON.parse(readFileSync(resolve(dsDir, file), 'utf8')) as {
      unitId: string;
      unitNumber: number;
      unitTitle: string;
      overview: string;
      entries: KnowledgeModuleResponse['units'][number]['entries'];
    };
    return {
      unitId: raw.unitId,
      unitNumber: raw.unitNumber,
      unitTitle: raw.unitTitle,
      overview: raw.overview,
      entries: raw.entries.map((e) => ({ ...e, requires: graph.requires[e.id] ?? [] })),
    };
  });
  return {
    module: 'DS',
    units,
    aliases: graph.aliases ?? {},
    masteredEntryIds: [],
    entryStates: {},
  };
}

describe('knowledge URL helpers', () => {
  it('preserves knowledgeHref and adds entryHref with inferred module', () => {
    expect(knowledgeHref('Distanz', 'ds')).toBe('/wissen?m=DS&q=Distanz');
    expect(entryHref('ds-15-k19', { view: 'graph' })).toBe('/wissen?m=DS&view=graph&e=ds-15-k19');
    expect(entryHref('eip-03-k02', { returnTo: '/level/eip-03-l1' })).toBe(
      '/wissen?m=EIP&e=eip-03-k02&return=%2Flevel%2Feip-03-l1',
    );
    expect(moduleFromEntryId('era-02-k05')).toBe('ERA');
    expect(moduleFromEntryId('unknown-01')).toBeNull();
  });

  it('parses old links, view params, and rejects unsafe return paths', () => {
    const legacy = parseKnowledgeSearch('?q=Konzept&m=ds', 'EIP');
    expect(legacy).toEqual({
      mod: 'DS',
      view: 'library',
      entryId: null,
      q: 'Konzept',
      sort: 'lecture',
      lecture: null,
      returnTo: null,
    });

    const graphState = parseKnowledgeSearch('?e=ds-15-k19&view=graph&sort=az&return=//evil.example', 'ERA');
    expect(graphState.mod).toBe('DS');
    expect(graphState.view).toBe('graph');
    expect(graphState.entryId).toBe('ds-15-k19');
    expect(graphState.sort).toBe('az');
    expect(graphState.returnTo).toBeNull();

    expect(buildKnowledgeSearch({ mod: 'DS', view: 'library', sort: 'lecture', entryId: 'ds-15-k19' })).toBe(
      '?m=DS&e=ds-15-k19',
    );
  });
});

describe('knowledge graph model', () => {
  it('matches the DS Distanz (ds-15-k19) reference case: 13 foundations, 9 levels, 2 background concepts', () => {
    const ds = loadRealDsKnowledge();
    const index = buildModuleIndex(ds);

    const coreGraph = buildFoundationGraph('ds-15-k19', index, {
      includeBackground: false,
      hideKnown: false,
      localKnownIds: new Set(),
    });
    expect(coreGraph).not.toBeNull();
    expect(coreGraph!.coreCount).toBe(13);
    expect(coreGraph!.coreDepth).toBe(9);
    expect(coreGraph!.backgroundCount).toBe(2);
    expect(coreGraph!.nodes).toHaveLength(14);
    expect(coreGraph!.nodeById.get('ds-15-k19')?.revealStep).toBe(0);
    expect(coreGraph!.maxRevealStep).toBe(8);

    const extendedGraph = buildFoundationGraph('ds-15-k19', index, {
      includeBackground: true,
      hideKnown: false,
      localKnownIds: new Set(),
    });
    expect(extendedGraph!.nodes).toHaveLength(16);
    expect(extendedGraph!.nodes.filter((n) => n.isBackground)).toHaveLength(2);
  });

  it('tracks states, local self-marks, hideKnown, highlights, reasons, and popular entries', () => {
    const ds = loadRealDsKnowledge();
    ds.masteredEntryIds = ['ds-01-k05'];
    ds.entryStates = {
      'ds-03-k13': { state: 'uncertain', correct: 1, answered: 3, source: 'answers' },
    };
    const index = buildModuleIndex(ds);

    const localKnown = new Set(['ds-15-k16']);
    const full = buildFoundationGraph('ds-15-k19', index, {
      includeBackground: false,
      hideKnown: false,
      localKnownIds: localKnown,
    })!;

    expect(full.nodeById.get('ds-01-k05')?.visualState).toBe('known');
    expect(full.nodeById.get('ds-01-k05')?.isSelfMarked).toBe(false);
    expect(full.nodeById.get('ds-03-k13')?.visualState).toBe('uncertain');
    expect(full.nodeById.get('ds-15-k16')?.visualState).toBe('known');
    expect(full.nodeById.get('ds-15-k16')?.isSelfMarked).toBe(true);
    expect(full.nodeById.get('ds-15-k16')?.serverState).toBe('untested');

    const hidden = buildFoundationGraph('ds-15-k19', index, {
      includeBackground: false,
      hideKnown: true,
      localKnownIds: new Set(['ds-15-k19', 'ds-15-k16']),
    })!;
    // Ziel wird nie ausgeblendet, bekannte Grundlagen (ds-01-k05 + ds-15-k16) schon
    expect(hidden.nodeById.has('ds-15-k19')).toBe(true);
    expect(hidden.nodeById.has('ds-01-k05')).toBe(false);
    expect(hidden.nodeById.has('ds-15-k16')).toBe(false);
    expect(hidden.hiddenKnownCount).toBe(2);

    const reasons = getNodeReasons('ds-15-k16', full);
    expect(reasons.usedFor.some((r) => r.otherId === 'ds-15-k19' && r.why.length > 0)).toBe(true);

    const hl = computeDependencyHighlight('ds-15-k16', full.edges);
    expect(hl.activeNodeIds.has('ds-15-k16')).toBe(true);
    expect(hl.activeNodeIds.has('ds-15-k19')).toBe(true);

    const popular = getPopularEntries(index, 'ds-01', 5);
    expect(popular.length).toBeGreaterThan(0);
    expect(popular[0]!.dependentCount).toBeGreaterThanOrEqual(popular[popular.length - 1]!.dependentCount);

    const layout = fallbackLayeredLayout(full.nodes);
    expect(layout.size).toBe(full.nodes.length);
    const targetPos = layout.get('ds-15-k19')!;
    const basePos = layout.get('ds-01-k05')!;
    expect(targetPos.y).toBeLessThan(basePos.y);
    expect(estimateNodeSize('Distanz').height).toBeGreaterThanOrEqual(35);

    // Einzelne lange Wörter wie „Teilmengenbeziehungen“ dürfen nicht gestaucht oder abgeschnitten werden
    const singleLong = estimateNodeSize('Teilmengenbeziehungen');
    const shortWord = estimateNodeSize('Menge');
    expect(singleLong.width).toBeGreaterThan(shortWord.width + 80);
    expect(singleLong.height).toBe(35);

    // Mehrwortbegriffe dürfen kompakt auf zwei Zeilen umbrechen
    const multiWord = estimateNodeSize('Kartesisches Produkt mit mehreren Faktoren');
    expect(multiWord.height).toBeGreaterThan(35);

    const ortho = buildRoundedOrthogonalPath({
      startPoint: { x: 100, y: 200 },
      bendPoints: [
        { x: 100, y: 150 },
        { x: 220, y: 150 },
      ],
      endPoint: { x: 220, y: 100 },
    });
    expect(ortho).toContain('M 100.0 200.0');
    expect(ortho).toContain(' Q ');
    expect(ortho).toContain('L 220.0 101.5');
  });
});
