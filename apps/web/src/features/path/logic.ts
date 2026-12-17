import { MODULE_ID_RE, registeredModuleIds, type DiscoverItem, type LevelKind, type LevelNode, type ModuleId, type UnitNode } from '@lernquest/shared';
import { plainMath } from '../../components/MathText.tsx';

export type PathViewMode = 'list' | 'path';
export type PathPlayMode = 'guided' | 'free';

export type MotifId =
  | 'graph'
  | 'set'
  | 'logic'
  | 'tree'
  | 'code'
  | 'stream'
  | 'loop'
  | 'gate'
  | 'datapath'
  | 'automaton'
  | 'memory'
  | 'standard';

export const MOTIF_IDS: readonly MotifId[] = [
  'graph',
  'set',
  'logic',
  'tree',
  'code',
  'stream',
  'loop',
  'gate',
  'datapath',
  'automaton',
  'memory',
  'standard',
];

const COLLAPSED_KEY = 'lq.path.collapsed';
const VIEW_KEY = 'lq.path.view';
const MODULE_KEY = 'lq.module';

/** Normalisiert Such- und Stichworttexte (klein, ohne Diakritika und LaTeX-Marker). */
export function normPathText(raw: string): string {
  return plainMath(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');
}

/** Ermittelt ein Modul-Präfix aus einer Unit-ID wie "era-13" → "ERA". */
export function moduleFromUnitId(unitId: string | null | undefined): ModuleId | null {
  if (!unitId) return null;
  const prefix = unitId.split('-')[0]?.toUpperCase();
  return prefix && MODULE_ID_RE.test(prefix) ? prefix : null;
}

/** Parst ?m= und ?u= deterministisch (inkl. Modul-Ableitung aus ?u=era-13). */
export function parsePathSearch(
  search: string,
  fallbackMod: ModuleId | null,
  allowedModules?: readonly ModuleId[],
): { mod: ModuleId | null; unitId: string | null } {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawUnit = params.get('u')?.trim() || null;
  const rawMod = params.get('m')?.toUpperCase();
  const validList = allowedModules ?? (registeredModuleIds().length > 0 ? registeredModuleIds() : null);
  const isValid = (m: string | null | undefined): m is ModuleId =>
    Boolean(m && MODULE_ID_RE.test(m) && (!validList || validList.includes(m)));
  const fromUnit = moduleFromUnitId(rawUnit);
  const mod = isValid(rawMod)
    ? rawMod
    : (isValid(fromUnit) ? fromUnit : fallbackMod);
  return { mod, unitId: rawUnit };
}

/** Serialisiert ?m= und optional ?u= für /lernpfad. */
export function buildPathSearch(mod: ModuleId, unitId?: string | null): string {
  const params = new URLSearchParams();
  params.set('m', mod);
  if (unitId) params.set('u', unitId);
  return `?${params.toString()}`;
}

const MOTIF_RULES: { id: MotifId; keywords: string[] }[] = [
  {
    id: 'automaton',
    keywords: ['automat', 'fsm', 'zustandsuebergang', 'zustandsübergang', 'moore', 'mealy', 'finite state'],
  },
  {
    id: 'datapath',
    keywords: [
      'datenpfad',
      'datapath',
      'single-cycle',
      'multicycle',
      'steuerwerk',
      'alu',
      'mux',
      'prozessor',
      'processor',
      'calling convention',
      'unterprogramm',
      'aufrufkonvention',
      'risc-v',
      'zahlendarstellung',
      'arithmetik',
      'b-adisch',
      'stellenwert',
    ],
  },
  {
    id: 'memory',
    keywords: [
      'speicher',
      'cache',
      'tlb',
      'seitentabelle',
      'page fault',
      'heap',
      'stackframe',
      'register',
      'endian',
      'hash',
      'virtual memory',
      'virtuell',
    ],
  },
  {
    id: 'gate',
    keywords: [
      'gatter',
      'gate',
      'schaltkreis',
      'circuit',
      'addierer',
      'adder',
      'subtrahierer',
      'multiplizierer',
      'latch',
      'flip-flop',
      'flipflop',
      'dnf',
      'kv-diagramm',
    ],
  },
  {
    id: 'graph',
    keywords: [
      'graph',
      'digraph',
      'control-flow',
      'cfg',
      'relation',
      'erreichbarkeit',
      'kante',
      'knoten',
      'wege',
      'pfad',
    ],
  },
  {
    id: 'tree',
    keywords: [
      'baum',
      'syntaxbaum',
      'syntax tree',
      'expression tree',
      'vererbung',
      'polymorphie',
      'interface',
      'abstrakt',
      'verband',
      'verbaende',
      'supremum',
    ],
  },
  {
    id: 'stream',
    keywords: ['stream', 'pipeline', 'pull-modell', 'collection', 'queue', 'stack', 'lifo', 'optional', 'map'],
  },
  {
    id: 'loop',
    keywords: ['schleife', 'loop', 'rekursion', 'recursion', 'induktion', 'fibonacci', 'befehlszyklus', 'iteration'],
  },
  {
    id: 'logic',
    keywords: ['logik', 'logic', 'aussage', 'praedikat', 'prädikat', 'wahrheit', 'beweis', 'boolesch', 'peano', 'junktor'],
  },
  {
    id: 'set',
    keywords: [
      'menge',
      'set',
      'teilmenge',
      'potenzmenge',
      'partition',
      'kardinalitaet',
      'kardinalität',
      'cantor',
      'aequivalenz',
      'äquivalenz',
      'injektiv',
      'surjektiv',
      'urbild',
      'funktion',
    ],
  },
  {
    id: 'code',
    keywords: [
      'code',
      'quelltext',
      'compiler',
      'assembler',
      'maschinenbefehl',
      'isa',
      'syntax',
      'grammatik',
      'klasse',
      'objekt',
      'lambda',
      'enum',
      'generic',
      'string',
      'array',
      'datentyp',
      'methode',
      'sortier',
      'programm',
      'algorithmus',
      'anforderung',
    ],
  },
];

/** Ordnet jeder Vorlesung per Themen-Stichwort (Titel zuerst, dann Konzepte/Kurzfassung) ein klares Motiv zu. */
export function matchUnitMotif(unit: Pick<UnitNode, 'title' | 'summary' | 'concepts'>): MotifId {
  const titleText = normPathText(unit.title);
  const fullText = normPathText(`${unit.title} ${unit.concepts.join(' ')} ${unit.summary}`);

  for (const rule of MOTIF_RULES) {
    if (rule.keywords.some((kw) => titleText.includes(normPathText(kw)))) return rule.id;
  }
  for (const rule of MOTIF_RULES) {
    if (rule.keywords.some((kw) => fullText.includes(normPathText(kw)))) return rule.id;
  }
  return 'standard';
}

/** Kombiniert die 4 Lernlevel einer Unit mit dem passenden Praxislevel aus /api/discover. */
export function mergeUnitLevels(unit: UnitNode, discoverItems: DiscoverItem[]): LevelNode[] {
  const base = unit.levels.filter((l) => l.kind !== 'bonus');
  const praxis = discoverItems.find((item) => item.unitId === unit.id);
  if (!praxis) return [...unit.levels];
  if (unit.levels.some((l) => l.id === praxis.id)) return [...unit.levels];
  return [
    ...base,
    {
      id: praxis.id,
      index: praxis.index,
      kind: 'bonus',
      title: praxis.title,
      questionCount: praxis.questionCount,
      status: praxis.status,
      stars: praxis.stars,
      bestAccuracy: praxis.bestAccuracy,
    },
  ];
}

export function isLevelDone(level: Pick<LevelNode, 'status'>): boolean {
  return level.status === 'done' || level.status === 'gold';
}

/** Eine Vorlesung gilt als abgeschlossen, wenn alle regulären Lernlevel abgeschlossen sind. */
export function isUnitCompleted(unit: Pick<UnitNode, 'levels'>): boolean {
  const core = unit.levels.filter((l) => l.kind !== 'bonus');
  const list = core.length > 0 ? core : unit.levels;
  return list.length > 0 && list.every(isLevelDone);
}

/** Liefert die ID des aktuellen Levels (erstes offenes reguläres Level, sonst erstes offenes Praxislevel). */
export function findCurrentLevelId(units: UnitNode[], discoverItems: DiscoverItem[]): string | null {
  for (const unit of units) {
    const openCore = unit.levels.find((l) => l.status === 'open');
    if (openCore) return openCore.id;
  }
  for (const unit of units) {
    const praxis = discoverItems.find((item) => item.unitId === unit.id);
    if (praxis?.status === 'open') return praxis.id;
  }
  return null;
}

/** Liefert die ID der aktuell aktiven Vorlesung (Unit mit erstem offenem Level, sonst erste unfertige, sonst letzte). */
export function findCurrentUnitId(units: UnitNode[]): string | null {
  if (!units.length) return null;
  const withOpen = units.find((u) => u.levels.some((l) => l.status === 'open'));
  if (withOpen) return withOpen.id;
  const incomplete = units.find((u) => !isUnitCompleted(u));
  return incomplete?.id ?? units[units.length - 1]!.id;
}

/** Bestimmt, ob eine Vorlesungskarte aufgeklappt ist (gemerkter Zustand > Fokus/Aktuell > abgeschlossen). */
export function resolveUnitExpanded(
  unit: Pick<UnitNode, 'id' | 'levels'>,
  currentUnitId: string | null,
  focusedUnitId: string | null,
  overrides: Readonly<Record<string, boolean>>,
): boolean {
  if (Object.prototype.hasOwnProperty.call(overrides, unit.id)) {
    return Boolean(overrides[unit.id]);
  }
  if (focusedUnitId === unit.id || currentUnitId === unit.id) {
    return true;
  }
  return !isUnitCompleted(unit);
}

/** Filtert Vorlesungen nach Nummer, Titel, Kurzfassung oder Konzepten. */
export function filterUnitsByQuery(units: UnitNode[], query: string): UnitNode[] {
  const words = normPathText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return units;
  return units.filter((unit) => {
    const numStr = String(unit.number).padStart(2, '0');
    const haystack = normPathText(`${unit.number} ${numStr} unit ${unit.number} ${unit.title} ${unit.summary} ${unit.concepts.join(' ')}`);
    return words.every((w) => haystack.includes(w));
  });
}

/** Ziel-URL eines Levels je nach Modus („Geführt“ vs. „Frei“). */
export function levelTargetHref(level: Pick<LevelNode, 'id' | 'status'>, playMode: PathPlayMode): string | null {
  if (playMode === 'free') return `/free/${level.id}`;
  if (level.status === 'locked') return null;
  return `/level/${level.id}`;
}

export function levelCountSummary(levels: LevelNode[]): { learning: number; praxis: number; done: number; total: number } {
  const learning = levels.filter((l) => l.kind !== 'bonus').length;
  const praxis = levels.filter((l) => l.kind === 'bonus').length;
  const done = levels.filter(isLevelDone).length;
  return { learning, praxis, done, total: levels.length };
}

/** Trennt bei Praxis-Titeln wie „Praxis: Logik im Alltag“ den Untertitel ab. */
export function splitPraxisSubtitle(kind: LevelKind, title: string): string | null {
  if (kind !== 'bonus') return null;
  const colonIdx = title.indexOf(':');
  if (colonIdx > 0 && colonIdx < 20) {
    const sub = title.slice(colonIdx + 1).trim();
    return sub || null;
  }
  const normalized = normPathText(title);
  if (normalized === 'praxis' || normalized === 'real-world' || normalized === 'practice') return null;
  return title.trim() || null;
}

export function loadCollapsedOverrides(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'boolean') result[k] = v;
    }
    return result;
  } catch {
    return {};
  }
}

export function saveCollapsedOverrides(next: Record<string, boolean>) {
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
  } catch {
    /* privater Modus */
  }
}

export function loadPathViewMode(): PathViewMode {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    return raw === 'path' ? 'path' : 'list';
  } catch {
    return 'list';
  }
}

export function savePathViewMode(mode: PathViewMode) {
  try {
    localStorage.setItem(VIEW_KEY, mode);
  } catch {
    /* privater Modus */
  }
}

export function saveModuleChoice(mod: ModuleId) {
  try {
    localStorage.setItem(MODULE_KEY, mod);
  } catch {
    /* privater Modus */
  }
}
