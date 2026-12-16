import { describe, expect, it } from 'vitest';
import { buildDemoSnapshot, DEMO_GRAPH_TARGET_ID, DEMO_QUIZ_QUESTION_ID } from '../src/features/demo/demoData.ts';
import { demoKnowledgeEntryId } from '../src/features/demo/demoApi.ts';
import {
  buildSceneUrl,
  DEMO_SCENE_COUNT,
  DEMO_SCENES,
  mapDemoRouteToScene,
  parseSceneParam,
  resolveDemoKeyAction,
} from '../src/features/demo/demoScenes.ts';
import { selectContinueTarget, selectModuleOverviews } from '../src/features/home/homeModel.ts';
import { buildFoundationGraph, buildModuleIndex } from '../src/features/knowledge/graphModel.ts';
import { detectGraphPathQuestion } from '../src/features/quiz/graphQuestion.ts';
import { demoText } from '../src/i18n/features/demo.ts';

describe('demoScenes', () => {
  it('defines 8 consecutive scenes', () => {
    expect(DEMO_SCENE_COUNT).toBe(8);
    expect(DEMO_SCENES.map((s) => s.step)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('parses and clamps ?s= query parameter', () => {
    expect(parseSceneParam('')).toBe(1);
    expect(parseSceneParam('?s=3')).toBe(3);
    expect(parseSceneParam('?foo=bar&s=8')).toBe(8);
    expect(parseSceneParam('?s=0')).toBe(1);
    expect(parseSceneParam('?s=99')).toBe(8);
    expect(parseSceneParam('?s=abc')).toBe(1);
  });

  it('builds updated scene URLs while preserving other params', () => {
    expect(buildSceneUrl('/demo', '', 4)).toBe('/demo?s=4');
    expect(buildSceneUrl('/demo', '?lang=de&s=2', 6)).toBe('/demo?lang=de&s=6');
    expect(buildSceneUrl('/demo', '?s=1', 20)).toBe('/demo?s=8');
  });

  it('handles keyboard and clicker shortcuts safely', () => {
    expect(resolveDemoKeyAction({ key: 'ArrowRight' })).toBe('next');
    expect(resolveDemoKeyAction({ key: 'PageDown' })).toBe('next');
    expect(resolveDemoKeyAction({ key: ' ', code: 'Space' })).toBe('next');
    expect(resolveDemoKeyAction({ key: 'ArrowLeft' })).toBe('prev');
    expect(resolveDemoKeyAction({ key: 'PageUp' })).toBe('prev');
    expect(resolveDemoKeyAction({ key: 'r' })).toBe('reset');
    expect(resolveDemoKeyAction({ key: 'R' })).toBe('reset');

    expect(resolveDemoKeyAction({ key: ' ', code: 'Space', isButtonTarget: true })).toBeNull();
    expect(resolveDemoKeyAction({ key: 'ArrowRight', isInteractiveTarget: true })).toBeNull();
    expect(resolveDemoKeyAction({ key: 'ArrowRight', defaultPrevented: true })).toBeNull();
    expect(resolveDemoKeyAction({ key: 'r', ctrlKey: true })).toBeNull();
    expect(resolveDemoKeyAction({ key: 'ArrowRight', repeat: true })).toBeNull();
  });

  it('maps internal app routes to demo scenes', () => {
    expect(mapDemoRouteToScene('/level/ds-15-l3')).toBe(3);
    expect(mapDemoRouteToScene('/weak/DS')).toBe(3);
    expect(mapDemoRouteToScene('/wissen?m=DS&view=graph')).toBe(4);
    expect(mapDemoRouteToScene('/labs/graph')).toBe(5);
    expect(mapDemoRouteToScene('/train')).toBe(6);
    expect(mapDemoRouteToScene('/lernpfad')).toBe(2);
    expect(mapDemoRouteToScene('/live/host')).toBeNull();
  });
});

describe('demo API interception', () => {
  it('recognizes the module-scoped knowledge practice route', () => {
    expect(demoKnowledgeEntryId('/api/knowledge/DS/entry/ds-15-k19/questions')).toBe('ds-15-k19');
    expect(demoKnowledgeEntryId('/api/knowledge/EIP/entry/eip-01-k02/questions')).toBe('eip-01-k02');
    expect(demoKnowledgeEntryId('/api/knowledge/DS')).toBeNull();
    expect(demoKnowledgeEntryId('/api/knowledge/DS/entry/ds-15-k19')).toBeNull();
  });
});

describe('demoData', () => {
  it('builds consistent German and English snapshots with all 3 modules', () => {
    const fixedNow = new Date('2026-12-16T10:00:00Z');
    const deSnap = buildDemoSnapshot('de', fixedNow);
    const enSnap = buildDemoSnapshot('en', fixedNow);

    expect(deSnap.path.modules.map((m) => m.id)).toEqual(['DS', 'EIP', 'ERA']);
    expect(enSnap.path.modules.map((m) => m.id)).toEqual(['DS', 'EIP', 'ERA']);

    const overviews = selectModuleOverviews(deSnap.path);
    expect(overviews.every((o) => o.totalLevels > 0 && o.doneLevels > 0)).toBe(true);

    const continueTarget = selectContinueTarget(deSnap.path, 'DS');
    expect(continueTarget?.level.id).toBe('ds-15-l3');
    expect(deSnap.quizQuestion.id).toBe(DEMO_QUIZ_QUESTION_ID);
    expect(enSnap.quizQuestion.id).toBe(DEMO_QUIZ_QUESTION_ID);
  });

  it('provides ds-15-l3-q07 compatible with GraphPathTask detection', () => {
    const snap = buildDemoSnapshot('de');
    const match = detectGraphPathQuestion(snap.quizQuestion);
    expect(match).not.toBeNull();
    expect(match?.startId).toBe('s');
    expect(match?.targetId).toBe('t');
    expect(match?.analysis.distance).toBe(2);
  });

  it('provides a multi-level FoundationGraph for Distanz (ds-15-k19)', () => {
    const snap = buildDemoSnapshot('de');
    const index = buildModuleIndex(snap.knowledgeDs);
    const graph = buildFoundationGraph(DEMO_GRAPH_TARGET_ID, index, {
      includeBackground: false,
      hideKnown: false,
      localKnownIds: new Set(),
    });

    expect(graph).not.toBeNull();
    expect(graph?.targetId).toBe('ds-15-k19');
    expect(graph?.nodes.length).toBeGreaterThanOrEqual(10);
    expect(graph?.coreDepth).toBeGreaterThanOrEqual(4);
    expect(snap.questionFoundations.entries.some((e) => e.id === 'ds-15-k19')).toBe(true);
  });

  it('translates demo feature strings cleanly in DE and EN', () => {
    expect(demoText('Aus Vorlesungen werden spielbare Lernwelten.', {}, 'de')).toBe(
      'Aus Vorlesungen werden spielbare Lernwelten.',
    );
    expect(demoText('Aus Vorlesungen werden spielbare Lernwelten.', {}, 'en')).toBe(
      'Lectures become playable worlds of learning.',
    );
    expect(demoText('Szene {current} von {total}', { current: 3, total: 8 }, 'en')).toBe(
      'Scene 3 of 8',
    );
  });
});
