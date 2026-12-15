import { describe, expect, it } from 'vitest';
import {
  cacheGeometry,
  decomposeAddress,
  parseAddress,
  patternAddresses,
  patternNames,
  simulateTrace,
  type CacheConfig,
} from '../src/features/cachelab/cache.ts';

const config = (overrides: Partial<CacheConfig> = {}): CacheConfig => ({
  addressBits: 8,
  sizeBytes: 32,
  blockSize: 4,
  ways: 2,
  replacement: 'LRU',
  ...overrides,
});

describe('Cache-Adresszerlegung', () => {
  it('teilt 0xD6 bei 8 Bit, 4 Byte pro Block und zwei Sets in Tag, Index und Offset', () => {
    const parts = decomposeAddress(0xd6, config({ sizeBytes: 16 }));

    // 0b11010110: Tag 11010, Index 1, Offset 10.
    expect(parts.bits).toBe('11010110');
    expect([parts.tagBits, parts.indexBits, parts.offsetBits]).toEqual([5, 1, 2]);
    expect([parts.tag, parts.set, parts.offset]).toEqual([0b11010, 1, 2]);
    expect([parts.tagString, parts.indexString, parts.offsetString]).toEqual(['11010', '1', '10']);
  });

  it('behandelt einen vollassoziativen Cache mit null Index-Bits', () => {
    const full = config({ sizeBytes: 16, ways: 4 });
    expect(cacheGeometry(full)).toMatchObject({ lineCount: 4, setCount: 1, indexBits: 0 });
    expect(decomposeAddress(0xab, full).indexString).toBe('');
  });

  it('zerlegt die 16-Bit-Adresse 0x1234 bei 8 Sets und 32-Byte-Blöcken nach Vorlesungsformel', () => {
    // 1024 Byte Cache, 4-way, 32 Byte Blockgröße -> 32 Zeilen -> 8 Sets (3 Index-Bits, 5 Offset-Bits, 8 Tag-Bits)
    // 0x1234 = 4660: Block = floor(4660 / 32) = 145, Set = 145 mod 8 = 1, Tag = floor(145 / 8) = 18 (0x12), Offset = 20
    const parts = decomposeAddress(0x1234, {
      addressBits: 16,
      sizeBytes: 1024,
      blockSize: 32,
      ways: 4,
      replacement: 'LRU',
    });
    expect([parts.tagBits, parts.indexBits, parts.offsetBits]).toEqual([8, 3, 5]);
    expect([parts.blockNumber, parts.set, parts.tag, parts.offset]).toEqual([145, 1, 18, 20]);
    expect([parts.tagString, parts.indexString, parts.offsetString]).toEqual(['00010010', '001', '10100']);
  });
});

describe('Cache-Zugriffe und 3C-Miss-Arten', () => {
  it('erzeugt Ping-Pong-Zugriffe auf Blöcke desselben Sets', () => {
    expect(patternAddresses('ping-pong', config())).toEqual([0, 16, 32, 0, 16, 32, 0]);
  });

  it('erkennt Set-Konflikte, die im gleich großen vollassoziativen LRU-Cache Hits wären', () => {
    // Bei 4 Sets landen Block 0, 4 und 8 im selben Set. Der Cache hat 8 Zeilen.
    const trace = simulateTrace([0, 16, 32, 0], config());

    expect(trace.accesses.map((access) => access.missType)).toEqual([
      'compulsory', 'compulsory', 'compulsory', 'conflict',
    ]);
    expect(trace.accesses[2]?.evictedBlock).toBe(0);
    expect(trace.accesses[3]?.hit).toBe(false);
  });

  it('klassifiziert einen erneuten Zugriff nach Überschreiten der Gesamtkapazität als Capacity Miss', () => {
    // Zwei Zeilen können von drei Blöcken nicht gemeinsam gehalten werden – auch vollassoziativ nicht.
    const trace = simulateTrace([0, 4, 8, 0], config({ sizeBytes: 8 }));
    expect(trace.accesses.map((access) => access.missType)).toEqual([
      'compulsory', 'compulsory', 'compulsory', 'capacity',
    ]);
  });

  it('verdrängt mit FIFO die zuerst geladene Zeile, auch wenn sie kürzlich benutzt wurde', () => {
    const fifo = simulateTrace([0, 4, 0, 8, 4], config({ sizeBytes: 8, replacement: 'FIFO' }));
    const lru = simulateTrace([0, 4, 0, 8, 4], config({ sizeBytes: 8, replacement: 'LRU' }));

    expect(fifo.accesses[3]?.evictedBlock).toBe(0);
    expect(fifo.accesses[4]?.hit).toBe(true);
    expect(lru.accesses[3]?.evictedBlock).toBe(1);
    expect(lru.accesses[4]?.missType).toBe('capacity');
  });

  it('zählt Wiederholungen innerhalb desselben Blocks als Hits und berechnet die Quote', () => {
    const trace = simulateTrace([0, 1, 3, 4], config());
    expect(trace.accesses.map((access) => access.hit)).toEqual([false, true, true, false]);
    expect(trace.hitRate).toBe(0.5);
  });

  it('meldet pro Zugriff den getroffenen oder neu belegten Weg im Set', () => {
    // Zwei Wege in Set 0 (Blöcke 0, 4, 8): erst Weg 0, dann Weg 1, Treffer in Weg 0, danach Verdrängung in Weg 1 (LRU).
    const trace = simulateTrace([0, 16, 0, 32], config());
    expect(trace.accesses.map((access) => access.way)).toEqual([0, 1, 0, 1]);
    expect(trace.accesses[3]?.evictedBlock).toBe(4);
  });

  it('zeigt im Vergleich auf derselben Folge weniger Conflict Misses bei höherer Assoziativität', () => {
    // Blöcke 0 (Adresse 0) und 8 (Adresse 64) fallen in beiden Konfigurationen auf Set 0.
    const sequence = [0, 64, 0, 64, 0, 64];
    const direct = simulateTrace(sequence, config({ sizeBytes: 64, blockSize: 8, ways: 1 }));
    const twoWay = simulateTrace(sequence, config({ sizeBytes: 64, blockSize: 8, ways: 2 }));
    expect(direct.hits).toBe(0);
    expect(twoWay.hits).toBe(4);
  });
});

describe('Cache-Konfiguration, Muster und Adressen', () => {
  it('hält alle Zugriffsmuster im gültigen Adressraum für 8-Bit- bis 16-Bit-Konfigurationen', () => {
    for (const cfg of [
      config({ addressBits: 8, sizeBytes: 16, blockSize: 4, ways: 1 }),
      config({ addressBits: 12, sizeBytes: 64, blockSize: 8, ways: 2 }),
      config({ addressBits: 16, sizeBytes: 128, blockSize: 16, ways: 8 }),
    ]) {
      for (const name of patternNames) {
        const trace = patternAddresses(name, cfg);
        expect(trace.length).toBeGreaterThan(0);
        for (const address of trace) {
          expect(address).toBeGreaterThanOrEqual(0);
          expect(address).toBeLessThan(2 ** cfg.addressBits);
        }
      }
    }
  });

  it('liest dezimale und mit 0x markierte hexadezimale Adressen', () => {
    expect(parseAddress('214', 8)).toBe(0xd6);
    expect(parseAddress('0xD6', 8)).toBe(0xd6);
  });

  it('weist nicht passende Assoziativität, ungültige Schreibweisen und zu große Adressen zurück', () => {
    expect(() => cacheGeometry(config({ sizeBytes: 16, ways: 3 }))).toThrow();
    expect(() => parseAddress('0x1G', 8)).toThrow();
    expect(() => parseAddress('256', 8)).toThrow(/8 bits/);
  });
});
