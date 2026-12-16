import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  KnowledgeGraph,
  WEAK,
  normalizeEntryMath,
  normalizeMathDelimiters,
  protectedTokens,
  UnitKnowledge,
  validateKnowledgeTranslation,
  type KnowledgeEntry,
  type KnowledgeEntryState,
  type KnowledgeEntryQuestionsResponse,
  type KnowledgeModuleResponse,
  type ModuleId,
  type PrereqLink,
  type Question,
  type QuestionFoundationEntry,
  type QuestionFoundationsResponse,
} from '@lernquest/shared';
import { ROOT } from '../env.ts';
import type { DB } from '../db/index.ts';
import { answers, cardItems, levels, questions, units } from '../db/schema.ts';
import { clientQuestion, localizedQuestion, sourceUnitFile } from './content-locale.ts';
import { notFound } from './http.ts';
import type { Locale } from './locale.ts';

/** Wissenssammlung: wissen/<modul>/<unit-id>.json (schreibt die Pipeline), hier nur gelesen + nach mtime gecacht. */
const dir = () => process.env.KNOWLEDGE_DIR || resolve(ROOT, 'wissen');
const cache = new Map<string, { mtime: number; sourceMtime: number; metaMtime: number; data: UnitKnowledge | null }>();

export function unitKnowledge(unitId: string, locale: Locale = 'de'): UnitKnowledge | null {
  const germanFile = join(dir(), unitId.split('-')[0]!, `${unitId}.json`);
  const file = locale === 'en' ? join(dir(), unitId.split('-')[0]!, 'en', `${unitId}.json`) : germanFile;
  if (locale === 'en' && !existsSync(file)) return unitKnowledge(unitId);
  const sourceFile = locale === 'en' ? sourceUnitFile(unitId.split('-')[0]!.toUpperCase() as ModuleId, Number(unitId.split('-')[1])) : null;
  const metaFile = sourceFile ? join(dirname(sourceFile), 'en', `${sourceFile.split('/').at(-1)!}.meta.json`) : null;
  const sourceMtime = existsSync(germanFile) ? statSync(germanFile).mtimeMs : -1;
  const metaMtime = metaFile && existsSync(metaFile) ? statSync(metaFile).mtimeMs : -1;
  if (!existsSync(file)) return null;
  const mtime = statSync(file).mtimeMs;
  const hit = cache.get(file);
  if (hit && hit.mtime === mtime && hit.sourceMtime === sourceMtime && hit.metaMtime === metaMtime) return hit.data;
  let data: UnitKnowledge | null = null;
  try {
    const k = UnitKnowledge.parse(JSON.parse(readFileSync(file, 'utf8')));
    if (locale === 'en') {
      const original = UnitKnowledge.parse(JSON.parse(readFileSync(germanFile, 'utf8')));
      const meta = metaFile && existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : null;
      const sourceHash = createHash('sha256').update(JSON.stringify(original)).digest('hex');
      if (meta?.sourceKnowledgeHash !== sourceHash || validateKnowledgeTranslation(original, k).length) throw new Error('English knowledge translation is invalid or stale');
    }
    // ältere Dateien können Formeln als \( … \) enthalten → für KaTeX auf $ … $ umstellen
    data = { ...k, overview: normalizeMathDelimiters(k.overview), entries: k.entries.map(normalizeEntryMath) };
  } catch (e) {
    console.error(`wissen/${unitId}.json ungültig: ${(e as Error).message.slice(0, 300)}`);
  }
  if (!data && locale === 'en') data = unitKnowledge(unitId);
  cache.set(file, { mtime, sourceMtime, metaMtime, data });
  return data;
}

const graphCache = new Map<string, { mtime: number; data: KnowledgeGraph | null }>();
/** Voraussetzungs-Graph des Moduls (wissen/<modul>/_voraussetzungen.json), nach mtime gecacht */
export function moduleGraph(module: ModuleId): KnowledgeGraph | null {
  const file = join(dir(), module.toLowerCase(), '_voraussetzungen.json');
  if (!existsSync(file)) return null;
  const mtime = statSync(file).mtimeMs;
  const hit = graphCache.get(file);
  if (hit && hit.mtime === mtime) return hit.data;
  let data: KnowledgeGraph | null = null;
  try {
    data = KnowledgeGraph.parse(JSON.parse(readFileSync(file, 'utf8')));
  } catch (e) {
    console.error(`wissen/${module}/_voraussetzungen.json ungültig: ${(e as Error).message.slice(0, 300)}`);
  }
  graphCache.set(file, { mtime, data });
  return data;
}

type PrereqTranslation = { entryId: string; id: string; type: string; sourceWhy: string; why: string };
const reasonCache = new Map<string, { mtime: number; data: PrereqTranslation[] }>();
function translatedReasons(unitId: string): PrereqTranslation[] {
  const file = join(dir(), unitId.split('-')[0]!, 'en', `${unitId}.prereqs.json`);
  if (!existsSync(file)) return [];
  const mtime = statSync(file).mtimeMs;
  const hit = reasonCache.get(file);
  if (hit?.mtime === mtime) return hit.data;
  let data: PrereqTranslation[] = [];
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    if (raw.schemaVersion === 1 && raw.unitId === unitId && Array.isArray(raw.translations)) {
      data = raw.translations.filter((item: Partial<PrereqTranslation>) =>
        typeof item.entryId === 'string' && typeof item.id === 'string' && typeof item.type === 'string' &&
        typeof item.sourceWhy === 'string' && typeof item.why === 'string' && item.why.trim().length > 0 && item.why.length <= 240 &&
        JSON.stringify(protectedTokens(item.sourceWhy)) === JSON.stringify(protectedTokens(item.why)),
      );
    }
  } catch { /* Missing or invalid reasons fall back to the source wording. */ }
  reasonCache.set(file, { mtime, data });
  return data;
}

// ---------- Normalisierung & Konzept→Eintrag-Cache ----------

/** Normalisiert Begriffe/Konzepte für ehrlichen Vergleich (LaTeX, Groß/Klein, Umlaute, Zeichen). */
export function normalizeTerm(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[$`]/g, '')
    .replace(/\\(?:mathbb|text|mathrm|mathbf|mathcal|mathit|mathsf|operatorname|left|right|bigl|bigr)\s*\{([^}]*)\}/g, '$1')
    .replace(/\\(?:mathbb|text|mathrm|mathbf|mathcal|mathit|mathsf|operatorname|left|right|bigl|bigr)\b/g, ' ')
    .replace(/\\([a-zA-Z]+)/g, ' $1 ')
    .replace(/[{}]/g, ' ')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Liefert exakte normalisierte Schlüssel für einen Begriff/ein Konzept:
 * [voller Begriff, ohne Klammerzusätze, einzelne Klammer-Synonyme].
 * Rät nicht per Substring/Stemming.
 */
export function termMatchKeys(raw: string): string[] {
  const out = new Set<string>();
  const full = normalizeTerm(raw);
  if (full) out.add(full);
  const withoutParens = normalizeTerm(raw.replace(/\s+\([^)]*\)/g, ' '));
  if (withoutParens) out.add(withoutParens);
  for (const m of raw.matchAll(/\s+\(([^)]+)\)/g)) {
    for (const part of m[1]!.split(/[,;/]/)) {
      const k = normalizeTerm(part);
      if (k && /\p{L}/u.test(k) && k.length >= 2) out.add(k);
    }
  }
  return [...out];
}

type IndexedEntry = {
  id: string;
  term: string;
  fullKey: string;
  keys: string[];
  unitId: string;
  unitNumber: number;
  order: number;
  entry: KnowledgeEntry;
};

type ModuleIndex = {
  signature: string;
  entries: IndexedEntry[];
  byId: Map<string, IndexedEntry>;
  byKey: Map<string, IndexedEntry[]>;
  unitNumberById: Map<string, number>;
  requires: Record<string, PrereqLink[]>;
  matchCache: Map<string, IndexedEntry | null>;
};

const indexCache = new Map<ModuleId, ModuleIndex>();

function unitMtime(unitId: string): number {
  const file = join(dir(), unitId.split('-')[0]!, `${unitId}.json`);
  return existsSync(file) ? statSync(file).mtimeMs : -1;
}

function graphMtime(module: ModuleId): number {
  const file = join(dir(), module.toLowerCase(), '_voraussetzungen.json');
  return existsSync(file) ? statSync(file).mtimeMs : -1;
}

/** Gecachter Modul-Index für Konzept→Eintrag-Matching und Voraussetzungen. */
export function moduleKnowledgeIndex(db: DB, module: ModuleId): ModuleIndex {
  const unitRows = db
    .select({ id: units.id, number: units.number })
    .from(units)
    .where(eq(units.module, module))
    .orderBy(asc(units.number))
    .all();
  const signature = `${dir()}|${graphMtime(module)}|${unitRows.map((u) => `${u.id}:${unitMtime(u.id)}`).join(',')}`;
  const cached = indexCache.get(module);
  if (cached && cached.signature === signature) return cached;

  const entries: IndexedEntry[] = [];
  const byId = new Map<string, IndexedEntry>();
  const byKey = new Map<string, IndexedEntry[]>();
  const unitNumberById = new Map<string, number>(unitRows.map((u) => [u.id, u.number]));

  for (const u of unitRows) {
    const k = unitKnowledge(u.id, 'de');
    if (!k) continue;
    k.entries.forEach((entry, order) => {
      const item: IndexedEntry = {
        id: entry.id,
        term: entry.term,
        fullKey: normalizeTerm(entry.term),
        keys: termMatchKeys(entry.term),
        unitId: u.id,
        unitNumber: u.number,
        order,
        entry,
      };
      entries.push(item);
      byId.set(item.id, item);
      for (const key of item.keys) {
        const list = byKey.get(key);
        if (list) list.push(item);
        else byKey.set(key, [item]);
      }
    });
  }

  const graph = moduleGraph(module);
  const index: ModuleIndex = {
    signature,
    entries,
    byId,
    byKey,
    unitNumberById,
    requires: graph?.requires ?? {},
    matchCache: new Map(),
  };
  indexCache.set(module, index);
  return index;
}

export function matchConceptEntry(index: ModuleIndex, concept: string, preferredUnitId?: string): IndexedEntry | null {
  const cacheKey = `${preferredUnitId ?? ''}|${concept}`;
  if (index.matchCache.has(cacheKey)) return index.matchCache.get(cacheKey)!;

  const keys = termMatchKeys(concept);
  const seen = new Set<string>();
  const candidates: IndexedEntry[] = [];
  for (const key of keys) {
    for (const entry of index.byKey.get(key) ?? []) {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        candidates.push(entry);
      }
    }
  }
  if (!candidates.length) {
    index.matchCache.set(cacheKey, null);
    return null;
  }

  const conceptFull = normalizeTerm(concept);
  const prefUnitNum = preferredUnitId ? index.unitNumberById.get(preferredUnitId) : undefined;
  const best = [...candidates].sort((a, b) => {
    // 1. Gleiche Unit bevorzugen
    if (preferredUnitId) {
      const aSame = a.unitId === preferredUnitId ? 0 : 1;
      const bSame = b.unitId === preferredUnitId ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;
    }
    // 2. Exakter voller Begriff vor Klammer-Variante
    const aFull = a.fullKey === conceptFull ? 0 : 1;
    const bFull = b.fullKey === conceptFull ? 0 : 1;
    if (aFull !== bFull) return aFull - bFull;
    // 3. Frühere oder nächste Unit, dann Eintragsreihenfolge
    if (prefUnitNum !== undefined) {
      const aPrior = a.unitNumber <= prefUnitNum ? 0 : 1;
      const bPrior = b.unitNumber <= prefUnitNum ? 0 : 1;
      if (aPrior !== bPrior) return aPrior - bPrior;
      const distDiff = Math.abs(prefUnitNum - a.unitNumber) - Math.abs(prefUnitNum - b.unitNumber);
      if (distDiff !== 0) return distDiff;
    }
    return a.unitNumber - b.unitNumber || a.order - b.order;
  })[0]!;

  index.matchCache.set(cacheKey, best);
  return best;
}

/**
 * Berechnet den Wissensstand aller Einträge eines Moduls für einen Nutzer
 * mit je einer Abfrage für Karten und Antworten (ohne N+1).
 */
export function computeEntryStates(db: DB, module: ModuleId, userId: number, index = moduleKnowledgeIndex(db, module)): Record<string, KnowledgeEntryState> {
  if (!index.entries.length) return {};

  const cardsByEntry = new Map<string, { box: number; reviews: number; lapses: number }>();
  for (const row of db.select().from(cardItems).where(and(eq(cardItems.userId, userId), eq(cardItems.module, module))).all()) {
    if (row.reviews > 0 && index.byId.has(row.entryId)) {
      cardsByEntry.set(row.entryId, { box: row.box, reviews: row.reviews, lapses: row.lapses });
    }
  }

  const answerRows = db
    .select({ unitId: questions.unitId, ok: answers.correct, data: questions.data })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .innerJoin(units, eq(units.id, questions.unitId))
    .where(and(eq(answers.userId, userId), eq(units.module, module)))
    .orderBy(desc(answers.id))
    .all();

  const ansHistory = new Map<string, boolean[]>();
  for (const row of answerRows) {
    const q = row.data as Question;
    const matchedIds = new Set<string>();
    for (const concept of q.concepts) {
      const entry = matchConceptEntry(index, concept, row.unitId);
      if (entry) matchedIds.add(entry.id);
    }
    for (const entryId of matchedIds) {
      const list = ansHistory.get(entryId);
      if (!list) ansHistory.set(entryId, [row.ok]);
      else if (list.length < 10) list.push(row.ok);
    }
  }

  const out: Record<string, KnowledgeEntryState> = {};
  const touched = new Set([...cardsByEntry.keys(), ...ansHistory.keys()]);
  for (const entryId of touched) {
    const card = cardsByEntry.get(entryId);
    const ans = ansHistory.get(entryId) ?? [];
    const hasCards = !!card && card.reviews > 0;
    const hasAnswers = ans.length > 0;
    const cardCorrect = hasCards ? Math.max(0, card.reviews - card.lapses) : 0;
    const ansCorrect = ans.filter(Boolean).length;
    const answered = (hasCards ? card.reviews : 0) + ans.length;
    const correct = cardCorrect + ansCorrect;

    const ansUncertain = hasAnswers && (ans[0] === false || (ans.length >= WEAK.minAnswers && ansCorrect / ans.length < 0.85));
    const cardUncertain = hasCards && card.box === 1 && card.lapses > 0;
    const state: KnowledgeEntryState['state'] = ansUncertain || cardUncertain ? 'uncertain' : 'known';
    const source: KnowledgeEntryState['source'] = hasCards && hasAnswers ? 'both' : hasCards ? 'cards' : 'answers';
    out[entryId] = { state, correct, answered, source };
  }
  return out;
}

export function knowledgeForModule(db: DB, module: ModuleId, userId?: number, locale: Locale = 'de'): KnowledgeModuleResponse {
  const list = db.select({ id: units.id, number: units.number, title: units.title }).from(units).where(eq(units.module, module)).orderBy(asc(units.number)).all();
  const loaded = list.map((u) => ({ u, k: unitKnowledge(u.id, locale) }));
  const ids = new Set(loaded.flatMap(({ k }) => k?.entries.map((e) => e.id) ?? []));
  const graph = moduleGraph(module);
  const reasons = locale === 'en' ? loaded.flatMap(({ u }) => translatedReasons(u.id)) : [];
  const masteredEntryIds = userId == null
    ? []
    : db.select({ entryId: cardItems.entryId, box: cardItems.box }).from(cardItems)
        .where(and(eq(cardItems.userId, userId), eq(cardItems.module, module))).all()
        .filter((row) => row.box >= 6)
        .map((row) => row.entryId);
  const entryStates = userId == null ? {} : computeEntryStates(db, module, userId);
  return {
    module,
    masteredEntryIds,
    aliases: graph?.aliases ?? {},
    entryStates,
    units: loaded.map(({ u, k }) => ({
      unitId: u.id,
      unitNumber: u.number,
      unitTitle: k?.unitTitle ?? u.title,
      overview: k?.overview ?? null,
      // nur Verweise auf Einträge, die es (noch) gibt
      entries: (k?.entries ?? []).map((e) => ({ ...e, requires: (graph?.requires[e.id] ?? []).filter((l) => ids.has(l.id)).map((l) => ({ ...l, why: normalizeMathDelimiters(reasons.find((r) => r.entryId === e.id && r.id === l.id && r.type === l.type && r.sourceWhy === l.why)?.why ?? l.why) })) })),
    })),
  };
}

/** Passende aktive Fragen zu einem Wissenseintrag (gleiche Unit bevorzugt, ohne Raten). */
export function entryQuestions(db: DB, module: ModuleId, entryId: string, limit = 3, locale: Locale = 'de'): KnowledgeEntryQuestionsResponse {
  const index = moduleKnowledgeIndex(db, module);
  const entry = index.byId.get(entryId);
  if (!entry) throw notFound('Wissenseintrag nicht gefunden');

  const entryKeySet = new Set(entry.keys);
  const rows = db
    .select({
      unitId: questions.unitId,
      unitNumber: units.number,
      levelIdx: levels.idx,
      levelKind: levels.kind,
      position: questions.position,
      data: questions.data,
    })
    .from(questions)
    .innerJoin(levels, eq(levels.id, questions.levelId))
    .innerJoin(units, eq(units.id, questions.unitId))
    .where(and(eq(units.module, module), eq(questions.active, true)))
    .all();

  const matches = rows
    .map((r) => {
      const q = r.data as Question;
      const conceptKeys = q.concepts.flatMap((c) => termMatchKeys(c));
      if (!conceptKeys.some((k) => entryKeySet.has(k))) return null;
      const exactFull = q.concepts.some((c) => normalizeTerm(c) === entry.fullKey);
      return { ...r, q, exactFull };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => {
      const aSame = a.unitId === entry.unitId ? 0 : 1;
      const bSame = b.unitId === entry.unitId ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;
      if (a.exactFull !== b.exactFull) return a.exactFull ? -1 : 1;
      const aBonus = a.levelKind === 'bonus' ? 1 : 0;
      const bBonus = b.levelKind === 'bonus' ? 1 : 0;
      if (aBonus !== bBonus) return aBonus - bBonus;
      const dist = Math.abs(a.unitNumber - entry.unitNumber) - Math.abs(b.unitNumber - entry.unitNumber);
      if (dist !== 0) return dist;
      return a.unitNumber - b.unitNumber || a.levelIdx - b.levelIdx || a.position - b.position;
    })
    .slice(0, limit);

  const localizedTerm = locale === 'en'
    ? (unitKnowledge(entry.unitId, 'en')?.entries.find((e) => e.id === entryId)?.term ?? entry.term)
    : entry.term;

  return {
    entryId: entry.id,
    term: localizedTerm,
    questions: matches.map((m) => clientQuestion(localizedQuestion(m.q, locale))),
  };
}

/** Konzepte einer Frage als Wissenseinträge + deren direkte essential-Voraussetzungen. */
export function questionFoundations(db: DB, userId: number, questionId: string, locale: Locale = 'de'): QuestionFoundationsResponse {
  const row = db
    .select({ unitId: questions.unitId, module: units.module, data: questions.data, active: questions.active })
    .from(questions)
    .innerJoin(units, eq(units.id, questions.unitId))
    .where(eq(questions.id, questionId))
    .get();
  if (!row || !row.active) throw notFound('Frage nicht gefunden');

  const module = row.module as ModuleId;
  const q = row.data as Question;
  const index = moduleKnowledgeIndex(db, module);
  const states = computeEntryStates(db, module, userId, index);

  const byId = new Map<string, { entry: IndexedEntry; relation: 'concept' | 'prerequisite' }>();
  const conceptEntries: IndexedEntry[] = [];
  for (const concept of q.concepts) {
    const match = matchConceptEntry(index, concept, row.unitId);
    if (match && !byId.has(match.id)) {
      byId.set(match.id, { entry: match, relation: 'concept' });
      conceptEntries.push(match);
    }
  }

  const prereqEntries: IndexedEntry[] = [];
  for (const ce of conceptEntries) {
    for (const link of index.requires[ce.id] ?? []) {
      if (link.type !== 'essential') continue;
      const prereq = index.byId.get(link.id);
      if (prereq && !byId.has(prereq.id)) {
        byId.set(prereq.id, { entry: prereq, relation: 'prerequisite' });
        prereqEntries.push(prereq);
      }
    }
  }
  prereqEntries.sort((a, b) => a.unitNumber - b.unitNumber || a.order - b.order);

  const localizedCache = new Map<string, Map<string, string>>();
  const localizedTerm = (entry: IndexedEntry) => {
    if (locale !== 'en') return entry.term;
    let unitTerms = localizedCache.get(entry.unitId);
    if (!unitTerms) {
      const k = unitKnowledge(entry.unitId, 'en');
      unitTerms = new Map(k?.entries.map((e) => [e.id, e.term]) ?? []);
      localizedCache.set(entry.unitId, unitTerms);
    }
    return unitTerms.get(entry.id) ?? entry.term;
  };

  const toOut = ({ entry, relation }: { entry: IndexedEntry; relation: 'concept' | 'prerequisite' }): QuestionFoundationEntry => {
    const st = states[entry.id];
    return {
      id: entry.id,
      term: localizedTerm(entry),
      unitNumber: entry.unitNumber,
      relation,
      state: st?.state ?? 'untested',
      correct: st?.correct ?? 0,
      answered: st?.answered ?? 0,
    };
  };

  return {
    module,
    entries: [
      ...conceptEntries.map((entry) => toOut({ entry, relation: 'concept' })),
      ...prereqEntries.map((entry) => toOut({ entry, relation: 'prerequisite' })),
    ],
  };
}
