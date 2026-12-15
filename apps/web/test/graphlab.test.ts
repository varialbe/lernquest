import { describe, expect, it } from 'vitest';
import {
  addEdge,
  addNode,
  analyzeGraph,
  buildAdjacencyMatrix,
  cloneGraph,
  edgesAlongPath,
  evaluateUserPath,
  parseMermaidGraph,
  removeEdge,
  removeNode,
  setDirected,
  setStartNode,
  setTargetNode,
  stepUserPath,
  type GraphData,
} from '../src/features/graphlab/graph.ts';
import { GRAPH_PRESETS, LECTURE_GRAPH } from '../src/features/graphlab/presets.ts';
import { labGraphText } from '../src/i18n/features/labGraph.ts';

describe('graphlab pure logic', () => {
  it('computes distance, reachability, BFS levels, and all shortest paths on the lecture graph', () => {
    const analysis = analyzeGraph(LECTURE_GRAPH);
    expect(analysis.distance).toBe(2);
    expect(analysis.isReachable).toBe(true);
    expect(analysis.shortestPaths).toEqual([
      ['s', 'a', 't'],
      ['s', 'b', 't'],
    ]);
    expect(analysis.levels).toEqual([
      { level: 0, nodes: ['s'] },
      { level: 1, nodes: ['a', 'b'] },
      { level: 2, nodes: ['t'] },
    ]);
    expect([...analysis.reachable]).toEqual(['s', 'a', 'b', 't']);
  });

  it('supports the live demo sequence: delete a->t (stays 2 via b), then delete b->t (becomes Infinity)', () => {
    const step1 = removeEdge(LECTURE_GRAPH, 'e_a_t');
    const a1 = analyzeGraph(step1);
    expect(a1.distance).toBe(2);
    expect(a1.shortestPaths).toEqual([['s', 'b', 't']]);

    const step2 = removeEdge(step1, 'e_b_t');
    const a2 = analyzeGraph(step2);
    expect(a2.distance).toBe(Infinity);
    expect(a2.isReachable).toBe(false);
    expect(a2.shortestPaths).toEqual([]);
    expect(a2.reachable.has('t')).toBe(false);
  });

  it('returns distance 0 and trivial path when start === target', () => {
    const g = setTargetNode(LECTURE_GRAPH, 's');
    const analysis = analyzeGraph(g);
    expect(analysis.distance).toBe(0);
    expect(analysis.isReachable).toBe(true);
    expect(analysis.shortestPaths).toEqual([['s']]);
  });

  it('handles self-loops without distorting distances or causing infinite loops', () => {
    const g: GraphData = {
      directed: true,
      startId: 's',
      targetId: 't',
      nodes: [
        { id: 's', label: 's', x: 0, y: 0 },
        { id: 'a', label: 'a', x: 100, y: 0 },
        { id: 't', label: 't', x: 200, y: 0 },
      ],
      edges: [
        { id: 'e_ss', from: 's', to: 's' },
        { id: 'e_sa', from: 's', to: 'a' },
        { id: 'e_aa', from: 'a', to: 'a' },
        { id: 'e_at', from: 'a', to: 't' },
      ],
    };
    const analysis = analyzeGraph(g);
    expect(analysis.distance).toBe(2);
    expect(analysis.shortestPaths).toEqual([['s', 'a', 't']]);

    const mat = buildAdjacencyMatrix(g);
    expect(mat.matrix).toEqual([
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ]);
  });

  it('handles duplicate edges cleanly in addEdge, BFS, shortest paths, and adjacency matrix', () => {
    const withDupAttempt = addEdge(LECTURE_GRAPH, 's', 'a');
    expect(withDupAttempt.edges.length).toBe(LECTURE_GRAPH.edges.length);

    // Even if raw GraphData contains duplicate edges, analysis and matrix stay deduplicated
    const rawDup: GraphData = {
      ...cloneGraph(LECTURE_GRAPH),
      edges: [
        ...LECTURE_GRAPH.edges,
        { id: 'dup1', from: 's', to: 'a' },
        { id: 'dup2', from: 'a', to: 't' },
      ],
    };
    const analysis = analyzeGraph(rawDup);
    expect(analysis.distance).toBe(2);
    expect(analysis.shortestPaths).toEqual([
      ['s', 'a', 't'],
      ['s', 'b', 't'],
    ]);
    const mat = buildAdjacencyMatrix(rawDup);
    expect(mat.matrix[0]).toEqual([0, 1, 1, 0]); // s -> a, b
  });

  it('handles directed vs undirected traversal and symmetric adjacency matrices', () => {
    const unreachablePreset = GRAPH_PRESETS.find((p) => p.id === 'unreachable')!.graph;
    const directedAnalysis = analyzeGraph(unreachablePreset);
    expect(directedAnalysis.distance).toBe(Infinity);
    expect(directedAnalysis.isReachable).toBe(false);

    const undirectedGraph = setDirected(unreachablePreset, false);
    const undirectedAnalysis = analyzeGraph(undirectedGraph);
    expect(undirectedAnalysis.distance).toBe(2);
    expect(undirectedAnalysis.isReachable).toBe(true);
    expect(undirectedAnalysis.shortestPaths).toEqual([['s', 'b', 't']]);

    const mat = buildAdjacencyMatrix(undirectedGraph);
    for (let r = 0; r < mat.matrix.length; r++) {
      for (let c = 0; c < mat.matrix.length; c++) {
        expect(mat.matrix[r]![c]).toBe(mat.matrix[c]![r]);
      }
    }
  });

  it('handles cycles and disconnected graphs cleanly', () => {
    const cyclic: GraphData = {
      directed: true,
      startId: 'a',
      targetId: 'z',
      nodes: [
        { id: 'a', label: 'a', x: 0, y: 0 },
        { id: 'b', label: 'b', x: 100, y: 0 },
        { id: 'c', label: 'c', x: 200, y: 0 },
        { id: 'z', label: 'z', x: 300, y: 0 },
      ],
      edges: [
        { id: 'e1', from: 'a', to: 'b' },
        { id: 'e2', from: 'b', to: 'c' },
        { id: 'e3', from: 'c', to: 'a' },
      ],
    };
    const res = analyzeGraph(cyclic);
    expect(res.distance).toBe(Infinity);
    expect(res.distances).toEqual({ a: 0, b: 1, c: 2 });
    expect(res.shortestPaths).toEqual([]);
  });

  it('validates task mode stepping (suboptimal path, reverse-edge explanation, missing-edge explanation)', () => {
    // Suboptimal path: s -> a -> b -> t (3 edges, valid, but shortest is 2)
    let path: string[] = ['s'];
    const s1 = stepUserPath(LECTURE_GRAPH, path, 'a');
    expect(s1.ok).toBe(true);
    if (s1.ok) path = s1.path;

    const s2 = stepUserPath(LECTURE_GRAPH, path, 'b');
    expect(s2.ok).toBe(true);
    if (s2.ok) path = s2.path;

    // Try clicking 'a' while at 'b': in directed mode a->b exists, b->a does not
    // Wait: clicking an earlier node in path steps back to 'a', so test reverse-edge from 'b' when starting s->b:
    const reverseCheck = stepUserPath(LECTURE_GRAPH, ['s', 'b'], 'a');
    expect(reverseCheck).toEqual({
      ok: false,
      reason: 'reverse-edge-only',
      fromId: 'b',
      toId: 'a',
    });

    // Try clicking 't' directly from 's' (no edge at all)
    const missingCheck = stepUserPath(LECTURE_GRAPH, ['s'], 't');
    expect(missingCheck).toEqual({
      ok: false,
      reason: 'no-edge',
      fromId: 's',
      toId: 't',
    });

    const s3 = stepUserPath(LECTURE_GRAPH, path, 't');
    expect(s3.ok).toBe(true);
    if (s3.ok) {
      path = s3.path;
      expect(s3.completed).toBe(true);
    }

    expect(path).toEqual(['s', 'a', 'b', 't']);
    expect(edgesAlongPath(LECTURE_GRAPH, path).map((e) => e.edgeId)).toEqual(['e_s_a', 'e_a_b', 'e_b_t']);

    const evalSub = evaluateUserPath(LECTURE_GRAPH, path);
    expect(evalSub.status).toBe('valid-suboptimal');
    expect(evalSub.edgeCount).toBe(3);
    expect(evalSub.shortestDistance).toBe(2);
    expect(evalSub.shortestPaths).toEqual([
      ['s', 'a', 't'],
      ['s', 'b', 't'],
    ]);

    const evalOpt = evaluateUserPath(LECTURE_GRAPH, ['s', 'a', 't']);
    expect(evalOpt.status).toBe('optimal');
    expect(evalOpt.edgeCount).toBe(2);
  });

  it('mutates nodes and edges safely (addNode, removeNode, setStartNode)', () => {
    const withC = addNode(LECTURE_GRAPH);
    expect(withC.nodes.some((n) => n.id === 'c')).toBe(true);
    const withEdge = addEdge(withC, 't', 'c');
    expect(withEdge.edges.some((e) => e.from === 't' && e.to === 'c')).toBe(true);

    const movedStart = setStartNode(withEdge, 'a');
    expect(analyzeGraph(movedStart).distance).toBe(1);

    const removedA = removeNode(movedStart, 'a');
    expect(removedA.nodes.some((n) => n.id === 'a')).toBe(false);
    expect(removedA.edges.some((e) => e.from === 'a' || e.to === 'a')).toBe(false);
    expect(removedA.startId).not.toBe('a');
  });

  it('parses Mermaid flowcharts with directed, undirected, labeled nodes, and chained edges', () => {
    const m1 = parseMermaidGraph(`flowchart LR
      s --> a
      a --> b
      b --> t
      s --> b
      a --> t`);
    expect(m1.directed).toBe(true);
    expect(m1.nodes.map((n) => n.id)).toEqual(['s', 'a', 'b', 't']);
    expect(m1.edges.length).toBe(5);
    expect(m1.startId).toBe('s');
    expect(m1.targetId).toBe('t');
    expect(analyzeGraph(m1).distance).toBe(2);

    const m2 = parseMermaidGraph(`flowchart LR
      a((Start A)) --- b((Mitte B))
      b --- c((Ziel C))
      a --- a`);
    expect(m2.directed).toBe(false);
    expect(m2.nodes.map((n) => n.label)).toEqual(['Start A', 'Mitte B', 'Ziel C']);
    expect(m2.edges.length).toBe(3);
    expect(analyzeGraph(m2, 'a', 'c').distance).toBe(2);

    const m3 = parseMermaidGraph(`flowchart LR
      p((p)) -->|R| q((q)) --> s((s))`);
    expect(m3.directed).toBe(true);
    expect(m3.nodes.map((n) => n.id)).toEqual(['p', 'q', 's']);
    expect(m3.edges[0]?.label).toBe('R');
  });

  it('verifies all presets have consistent distances and valid nodes/edges', () => {
    const lecture = GRAPH_PRESETS.find((p) => p.id === 'lecture')!.graph;
    expect(analyzeGraph(lecture).distance).toBe(2);

    const detour = GRAPH_PRESETS.find((p) => p.id === 'detour')!.graph;
    expect(analyzeGraph(detour).distance).toBe(4);
    expect(analyzeGraph(detour).shortestPaths).toEqual([['s', 'c', 'd', 'b', 't']]);

    const unreachable = GRAPH_PRESETS.find((p) => p.id === 'unreachable')!.graph;
    expect(analyzeGraph(unreachable).distance).toBe(Infinity);

    const social = GRAPH_PRESETS.find((p) => p.id === 'social')!.graph;
    expect(social.directed).toBe(false);
    expect(analyzeGraph(social).distance).toBe(3);
    expect(analyzeGraph(social).shortestPaths).toEqual([
      ['Ada', 'Ben', 'Dino', 'Finn'],
      ['Ada', 'Clara', 'Eva', 'Finn'],
    ]);
  });

  it('handles incomplete, unreachable, and trivial path evaluations plus i18n keys', () => {
    expect(evaluateUserPath(LECTURE_GRAPH, []).status).toBe('incomplete');
    expect(evaluateUserPath(LECTURE_GRAPH, ['a']).reason).toBe('wrong-start');
    expect(evaluateUserPath(LECTURE_GRAPH, ['s', 'a']).reason).toBe('not-at-target');

    const same = setTargetNode(LECTURE_GRAPH, 's');
    expect(evaluateUserPath(same, ['s'])).toMatchObject({ status: 'optimal', edgeCount: 0 });

    const unreachable = GRAPH_PRESETS.find((p) => p.id === 'unreachable')!.graph;
    expect(evaluateUserPath(unreachable, ['s', 'a']).status).toBe('unreachable');

    // Undirected edge removal clears symmetric connection
    const undirected = setDirected(LECTURE_GRAPH, false);
    const removed = removeEdge(undirected, 'e_a_t');
    expect(removed.edges.some((e) => (e.from === 'a' && e.to === 't') || (e.from === 't' && e.to === 'a'))).toBe(false);

    // Mermaid isolated node & TD layout
    const isolated = parseMermaidGraph(`flowchart TD
      Home --> Search
      Settings[Settings]`);
    expect(isolated.nodes.map((n) => n.id)).toEqual(['Home', 'Search', 'Settings']);
    expect(analyzeGraph(isolated, 'Home', 'Settings').distance).toBe(Infinity);

    // Feature i18n DE/EN
    expect(labGraphText('Weg {index} von {total}', { index: 1, total: 2 }, 'de')).toBe('Weg 1 von 2');
    expect(labGraphText('Weg {index} von {total}', { index: 1, total: 2 }, 'en')).toBe('Path 1 of 2');
  });
});
