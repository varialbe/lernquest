import { describe, expect, it } from 'vitest';
import {
  buildJoinUrl,
  clearGuestSession,
  clearHostSession,
  computeClockOffset,
  computeRemainingMs,
  distributionStats,
  evaluateGuestRound,
  formatCodeSpaced,
  formatJoinDisplay,
  isSimpleGraphMermaid,
  isValidRoomCode,
  loadGuestSession,
  loadHostSession,
  normalizeRoomCode,
  parseLiveGraphContext,
  remainingSeconds,
  resolveLiveJoinCode,
  saveGuestSession,
  saveHostSession,
} from '../src/features/live/live.ts';
import { liveText } from '../src/i18n/features/live.ts';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('live URL and code helpers', () => {
  it('builds join URLs and strips protocol for projector display', () => {
    expect(buildJoinUrl('https://root.example', '/', '482910')).toBe('https://root.example/live/482910');
    expect(buildJoinUrl('https://school.example/', '/lernen/', '004219')).toBe('https://school.example/lernen/live/004219');
    expect(formatJoinDisplay('https://root.example', '/', '482910')).toBe('root.example/live/482910');
    expect(formatJoinDisplay('http://127.0.0.1:5173', '/', '123456')).toBe('127.0.0.1:5173/live/123456');
  });

  it('normalizes and formats 6-digit room codes', () => {
    expect(normalizeRoomCode('48a2-91099')).toBe('482910');
    expect(isValidRoomCode('004219')).toBe(true);
    expect(isValidRoomCode('48291')).toBe(false);
    expect(formatCodeSpaced('482910')).toBe('482 910');
  });

  it('resolves room codes from /live/:code, /live/join?code=…, and /live?code=…', () => {
    expect(resolveLiveJoinCode('482910', '')).toBe('482910');
    expect(resolveLiveJoinCode('join', 'code=482910')).toBe('482910');
    expect(resolveLiveJoinCode('join', '?code=004219')).toBe('004219');
    expect(resolveLiveJoinCode('join', '')).toBe('');
    expect(resolveLiveJoinCode(undefined, 'code=123456')).toBe('123456');
    expect(resolveLiveJoinCode(undefined, '')).toBe('');
  });
});

describe('live clock synchronization', () => {
  it('compensates skewed client clocks using serverTime', () => {
    // Client clock is 5 seconds ahead of server clock
    const serverNow = 1_000_000;
    const clientNow = 1_005_000;
    const offset = computeClockOffset(serverNow, clientNow);
    expect(offset).toBe(-5_000);

    const deadline = serverNow + 20_000;
    expect(computeRemainingMs(deadline, offset, clientNow + 3_500)).toBe(16_500);
    expect(remainingSeconds(deadline, offset, clientNow + 3_500)).toBe(17);
    expect(remainingSeconds(deadline, offset, clientNow + 21_000)).toBe(0);
    expect(remainingSeconds(null, offset, clientNow)).toBe(0);
  });
});

describe('live graph detection and shortest-path extraction', () => {
  it('parses ds-15-l3-q07 and finds both shortest paths from s to t', () => {
    const parsed = parseLiveGraphContext(
      {
        type: 'mermaid',
        content: 'flowchart LR\n  s --> a\n  a --> b\n  b --> t\n  s --> b\n  a --> t',
        caption: 'Gerichteter Graph',
      },
      'Wie groß ist die Distanz von $s$ nach $t$ in diesem Digraphen?',
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.hasShortestPath).toBe(true);
    expect(parsed!.graph.startId).toBe('s');
    expect(parsed!.graph.targetId).toBe('t');
    expect(parsed!.analysis.distance).toBe(2);
    expect(parsed!.analysis.shortestPaths).toEqual([
      ['s', 'a', 't'],
      ['s', 'b', 't'],
    ]);
  });

  it('parses named-node shortest path questions like Spawn -> Exit', () => {
    const parsed = parseLiveGraphContext(
      {
        type: 'mermaid',
        content: 'flowchart LR\n  Spawn --> Bridge\n  Spawn --> Tunnel\n  Bridge --> Exit\n  Tunnel --> Shop\n  Shop --> Exit',
      },
      'Du stehst bei `Spawn` und willst zu `Exit`. Wie viele Teleporter hat ein kürzester Weg?',
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.hasShortestPath).toBe(true);
    expect(parsed!.analysis.shortestPaths).toEqual([['Spawn', 'Bridge', 'Exit']]);
  });

  it('keeps non-shortest-path graphs neutral without start/target badges', () => {
    const parsed = parseLiveGraphContext(
      {
        type: 'mermaid',
        content: 'flowchart LR\n  Home --> Search\n  Search --> Article\n  Home --> Login',
      },
      'Ein Web-Crawler startet bei `Home` und folgt den Links in Pfeilrichtung. Welche Seiten kann er erreichen?',
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.hasShortestPath).toBe(false);
    expect(parsed!.graph.startId).toBeNull();
    expect(parsed!.graph.targetId).toBeNull();
  });

  it('routes control-flow diamonds and sequence diagrams to Mermaid fallback', () => {
    expect(isSimpleGraphMermaid('flowchart TD\n  Start([gcd]) --> Loop{"b ≠ 0?"}')).toBe(false);
    expect(isSimpleGraphMermaid('sequenceDiagram\n  Alice->>Bob: Hi')).toBe(false);
    expect(isSimpleGraphMermaid('flowchart LR\n  s --> a\n  a --> t')).toBe(true);
  });
});

describe('live scoring and distribution stats', () => {
  it('evaluates single and multi answers and computes percentages', () => {
    const result = {
      distribution: [
        { optionId: 'a', count: 1 },
        { optionId: 'b', count: 3 },
        { optionId: 'c', count: 6 },
      ],
      correctOptionIds: ['c'],
      explanation: 'Begründung',
    };
    expect(evaluateGuestRound(result, ['c']).isCorrect).toBe(true);
    expect(evaluateGuestRound(result, ['b']).isCorrect).toBe(false);
    expect(evaluateGuestRound(result, []).answered).toBe(false);

    const bars = distributionStats(
      [
        { id: 'a', text: '1' },
        { id: 'b', text: '2' },
        { id: 'c', text: '3' },
      ],
      result,
    );
    expect(bars).toEqual([
      { optionId: 'a', count: 1, pct: 10, isCorrect: false },
      { optionId: 'b', count: 3, pct: 30, isCorrect: false },
      { optionId: 'c', count: 6, pct: 60, isCorrect: true },
    ]);
  });
});

describe('live sessionStorage persistence and i18n', () => {
  it('persists and clears host and guest sessions safely', () => {
    const storage = memoryStorage();
    const key = 'x'.repeat(40);

    saveHostSession({ code: '482910', hostKey: key }, storage);
    expect(loadHostSession(storage)).toEqual({ code: '482910', hostKey: key });
    clearHostSession(storage);
    expect(loadHostSession(storage)).toBeNull();

    saveGuestSession(
      {
        code: '482910',
        playerId: 'p1',
        playerKey: key,
        alias: 'Flinker Vektor',
        answers: { 1: { selected: ['c'], submitted: true } },
      },
      storage,
    );
    expect(loadGuestSession('482910', storage)?.answers[1]).toEqual({ selected: ['c'], submitted: true });
    clearGuestSession('482910', storage);
    expect(loadGuestSession('482910', storage)).toBeNull();
  });

  it('translates live UI strings into German and English', () => {
    expect(liveText('{answered} / {total} Antworten', { answered: 38, total: 47 }, 'de')).toBe('38 / 47 Antworten');
    expect(liveText('{answered} / {total} Antworten', { answered: 38, total: 47 }, 'en')).toBe('38 / 47 answers');
    expect(liveText('LernQuest ausprobieren', {}, 'en')).toBe('Try LernQuest');
  });
});
