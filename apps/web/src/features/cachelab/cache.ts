export type ReplacementPolicy = 'LRU' | 'FIFO';

export type CacheConfig = {
  addressBits: number;
  sizeBytes: number;
  blockSize: number;
  ways: number;
  replacement: ReplacementPolicy;
};

export type CacheGeometry = {
  lineCount: number;
  setCount: number;
  offsetBits: number;
  indexBits: number;
  tagBits: number;
};

export type AddressParts = CacheGeometry & {
  address: number;
  blockNumber: number;
  set: number;
  tag: number;
  offset: number;
  bits: string;
  tagString: string;
  indexString: string;
  offsetString: string;
};

export type CacheLine = {
  valid: boolean;
  tag: number;
  blockNumber: number;
  insertedAt: number;
  lastUsedAt: number;
};

export type CacheState = {
  sets: CacheLine[][];
  clock: number;
  seenBlocks: Set<number>;
  fullyAssociative: CacheLine[];
};

export type MissType = 'compulsory' | 'conflict' | 'capacity';

export type AccessResult = {
  address: number;
  parts: AddressParts;
  hit: boolean;
  way: number;
  missType: MissType | null;
  evictedBlock: number | null;
};

export type TraceResult = {
  state: CacheState;
  accesses: AccessResult[];
  hits: number;
  misses: number;
  hitRate: number;
};

const isPowerOfTwo = (n: number) => Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;

export function cacheGeometry(config: CacheConfig): CacheGeometry {
  if (!Number.isInteger(config.addressBits) || config.addressBits < 8 || config.addressBits > 16) {
    throw new RangeError('addressBits must be an integer from 8 to 16');
  }
  if (!isPowerOfTwo(config.sizeBytes) || !isPowerOfTwo(config.blockSize) || config.blockSize > config.sizeBytes) {
    throw new RangeError('Cache size and block size must be compatible powers of two');
  }
  const lineCount = config.sizeBytes / config.blockSize;
  if (!Number.isInteger(config.ways) || config.ways < 1 || config.ways > lineCount || lineCount % config.ways !== 0) {
    throw new RangeError('Associativity must divide the number of cache lines');
  }
  if (config.replacement !== 'LRU' && config.replacement !== 'FIFO') {
    throw new RangeError('Unknown replacement policy');
  }
  const setCount = lineCount / config.ways;
  const offsetBits = Math.log2(config.blockSize);
  const indexBits = Math.log2(setCount);
  const tagBits = config.addressBits - indexBits - offsetBits;
  if (tagBits < 0) throw new RangeError('Cache geometry does not fit the address width');
  return { lineCount, setCount, offsetBits, indexBits, tagBits };
}

export function parseAddress(input: string, addressBits: number): number {
  const value = input.trim();
  const isHex = /^0x[\da-f]+$/i.test(value);
  const isDecimal = /^\d+$/.test(value);
  if (!isHex && !isDecimal) throw new TypeError('Enter a decimal address or a hexadecimal address starting with 0x');
  const address = Number(isHex ? Number.parseInt(value.slice(2), 16) : value);
  if (!Number.isSafeInteger(address) || address < 0 || !Number.isInteger(addressBits) || addressBits < 8 || addressBits > 16) {
    throw new RangeError('Address is outside the supported range');
  }
  if (address >= 2 ** addressBits) throw new RangeError(`Address must fit in ${addressBits} bits`);
  return address;
}

export function decomposeAddress(address: number, config: CacheConfig): AddressParts {
  const geometry = cacheGeometry(config);
  if (!Number.isInteger(address) || address < 0 || address >= 2 ** config.addressBits) {
    throw new RangeError(`Address must fit in ${config.addressBits} bits`);
  }
  const blockNumber = Math.floor(address / config.blockSize);
  const set = blockNumber % geometry.setCount;
  const tag = Math.floor(blockNumber / geometry.setCount);
  const offset = address % config.blockSize;
  const bits = address.toString(2).padStart(config.addressBits, '0');
  return {
    ...geometry,
    address,
    blockNumber,
    set,
    tag,
    offset,
    bits,
    tagString: geometry.tagBits ? bits.slice(0, geometry.tagBits) : '',
    indexString: geometry.indexBits ? bits.slice(geometry.tagBits, geometry.tagBits + geometry.indexBits) : '',
    offsetString: geometry.offsetBits ? bits.slice(-geometry.offsetBits) : '',
  };
}

const emptyLine = (): CacheLine => ({ valid: false, tag: 0, blockNumber: 0, insertedAt: 0, lastUsedAt: 0 });

export function createCache(config: CacheConfig): CacheState {
  const geometry = cacheGeometry(config);
  return {
    sets: Array.from({ length: geometry.setCount }, () => Array.from({ length: config.ways }, emptyLine)),
    clock: 0,
    seenBlocks: new Set(),
    fullyAssociative: Array.from({ length: geometry.lineCount }, emptyLine),
  };
}

function cloneState(state: CacheState): CacheState {
  return {
    sets: state.sets.map((set) => set.map((line) => ({ ...line }))),
    clock: state.clock,
    seenBlocks: new Set(state.seenBlocks),
    fullyAssociative: state.fullyAssociative.map((line) => ({ ...line })),
  };
}

function replacementIndex(lines: CacheLine[], policy: ReplacementPolicy): number {
  let oldest = Number.POSITIVE_INFINITY;
  let candidate = 0;
  for (let i = 0; i < lines.length; i++) {
    const age = policy === 'LRU' ? lines[i]!.lastUsedAt : lines[i]!.insertedAt;
    if (age < oldest) {
      oldest = age;
      candidate = i;
    }
  }
  return candidate;
}

function insertLine(lines: CacheLine[], line: CacheLine, policy: ReplacementPolicy): { way: number; evictedBlock: number | null } {
  const free = lines.findIndex((entry) => !entry.valid);
  const way = free === -1 ? replacementIndex(lines, policy) : free;
  const evictedBlock = lines[way]!.valid ? lines[way]!.blockNumber : null;
  lines[way] = line;
  return { way, evictedBlock };
}

/** Run one access and classify misses with an equal-capacity, fully associative LRU cache. */
export function accessCache(state: CacheState, address: number, config: CacheConfig): { state: CacheState; result: AccessResult } {
  const parts = decomposeAddress(address, config);
  const next = cloneState(state);
  const now = state.clock + 1;
  const set = next.sets[parts.set]!;
  const hitIndex = set.findIndex((line) => line.valid && line.tag === parts.tag);
  const fullyHitIndex = next.fullyAssociative.findIndex((line) => line.valid && line.blockNumber === parts.blockNumber);
  const hit = hitIndex !== -1;
  let way = hitIndex;
  let missType: MissType | null = null;
  let evictedBlock: number | null = null;

  if (hit) {
    set[hitIndex]!.lastUsedAt = now;
  } else {
    missType = !next.seenBlocks.has(parts.blockNumber) ? 'compulsory' : fullyHitIndex === -1 ? 'capacity' : 'conflict';
    const inserted = insertLine(set, {
      valid: true,
      tag: parts.tag,
      blockNumber: parts.blockNumber,
      insertedAt: now,
      lastUsedAt: now,
    }, config.replacement);
    way = inserted.way;
    evictedBlock = inserted.evictedBlock;
  }

  if (fullyHitIndex !== -1) {
    next.fullyAssociative[fullyHitIndex]!.lastUsedAt = now;
  } else {
    insertLine(next.fullyAssociative, {
      valid: true,
      tag: parts.blockNumber,
      blockNumber: parts.blockNumber,
      insertedAt: now,
      lastUsedAt: now,
    }, 'LRU');
  }
  next.seenBlocks.add(parts.blockNumber);
  next.clock = now;
  return { state: next, result: { address, parts, hit, way, missType, evictedBlock } };
}

export function simulateTrace(addresses: readonly number[], config: CacheConfig): TraceResult {
  let state = createCache(config);
  const accesses: AccessResult[] = [];
  for (const address of addresses) {
    const access = accessCache(state, address, config);
    state = access.state;
    accesses.push(access.result);
  }
  const hits = accesses.filter((access) => access.hit).length;
  const misses = accesses.length - hits;
  return { state, accesses, hits, misses, hitRate: accesses.length ? hits / accesses.length : 0 };
}

export type PatternName = 'array' | 'jumps' | 'loop' | 'ping-pong';

export const patternNames: readonly PatternName[] = ['array', 'jumps', 'loop', 'ping-pong'];

/** Preset traces use byte addresses and are kept inside the configured address space. */
export function patternAddresses(pattern: PatternName, config: CacheConfig): number[] {
  const { setCount, lineCount } = cacheGeometry(config);
  const blockCount = 2 ** config.addressBits / config.blockSize;
  if (pattern === 'array') {
    const stride = Math.max(1, Math.floor(config.blockSize / 2));
    return Array.from({ length: 12 }, (_, index) => (index * stride) % 2 ** config.addressBits);
  }
  if (pattern === 'jumps') {
    const stride = Math.max(config.blockSize, Math.floor(blockCount / 4) * config.blockSize);
    const blocks = [0, stride, stride * 2, stride * 3].map((address) => Math.floor(address / config.blockSize) % blockCount);
    return [...blocks, blocks[0]!, blocks[2]!, blocks[1]!, blocks[3]!].map((block) => block * config.blockSize);
  }
  if (pattern === 'loop') {
    const workingSet = Math.min(4, blockCount, Math.max(2, lineCount));
    const addresses = Array.from({ length: workingSet }, (_, block) => block * config.blockSize);
    return [...addresses, ...addresses, ...addresses];
  }
  const contenders = Math.min(config.ways + 1, Math.max(2, Math.floor(blockCount / Math.max(1, setCount))));
  const blocks = Array.from({ length: contenders }, (_, index) => (index * setCount) % blockCount);
  return [...blocks, ...blocks, blocks[0]!].map((block) => block * config.blockSize);
}
