import type { KnowledgeKind, ModuleId } from '@lernquest/shared';
import { damerauDistanceBounded, normalizeSearchText, tokenizeNormalized } from './normalize.ts';

export type SearchDocKind = 'entry' | 'lecture' | 'level' | 'lab' | 'page';

export type SearchDocInput = {
  id: string;
  itemId: string;
  kind: SearchDocKind;
  entryKind?: KnowledgeKind;
  module: ModuleId | null;
  title: string;
  lecture?: string;
  unitId?: string;
  unitNumber?: number;
  href: string;
  graphHref?: string;
  locked?: boolean;
  keywords?: string[];
  body?: string;
  recordRecent?: boolean;
};

export type IndexedSearchDoc = SearchDocInput & {
  normTitle: string;
  titleWords: string[];
  normSubtitle: string;
  subtitleWords: string[];
  normBody: string;
};

export type SearchIndex = {
  docs: IndexedSearchDoc[];
  byId: Map<string, IndexedSearchDoc>;
  byItemId: Map<string, IndexedSearchDoc>;
  typoTitleWords: string[];
  typoSubtitleWords: string[];
};

export type SearchHit = {
  doc: IndexedSearchDoc;
  score: number;
};

const KIND_PRIORITY: Record<SearchDocKind, number> = {
  entry: 0,
  lab: 1,
  page: 2,
  lecture: 3,
  level: 4,
};

/** Erstellt den vorberechneten Suchindex für schnelle Tastendruck-Suche (< 16 ms). */
export function createSearchIndex(inputs: SearchDocInput[]): SearchIndex {
  const docs: IndexedSearchDoc[] = new Array(inputs.length);
  const byId = new Map<string, IndexedSearchDoc>();
  const byItemId = new Map<string, IndexedSearchDoc>();
  const typoTitleWords = new Set<string>();
  const typoSubtitleWords = new Set<string>();

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!;
    const normTitle = normalizeSearchText(input.title);
    const titleWords = tokenizeNormalized(normTitle);
    for (const word of titleWords) typoTitleWords.add(word);
    const subtitleRaw = [input.module ?? '', input.lecture ?? '', ...(input.keywords ?? [])].join(' ');
    const normSubtitle = normalizeSearchText(subtitleRaw);
    const subtitleWords = tokenizeNormalized(normSubtitle);
    for (const word of subtitleWords) typoSubtitleWords.add(word);
    const normBody = normalizeSearchText(input.body ?? '');

    const doc: IndexedSearchDoc = {
      ...input,
      normTitle,
      titleWords,
      normSubtitle,
      subtitleWords,
      normBody,
    };
    docs[i] = doc;
    byId.set(doc.id, doc);
    if (!byItemId.has(doc.itemId)) byItemId.set(doc.itemId, doc);
  }

  return {
    docs,
    byId,
    byItemId,
    typoTitleWords: [...typoTitleWords],
    typoSubtitleWords: [...typoSubtitleWords],
  };
}

function hasWordPrefix(words: string[], token: string): boolean {
  for (let i = 0; i < words.length; i++) {
    if (words[i]!.startsWith(token)) return true;
  }
  return false;
}

function hasExactWord(words: string[], token: string): boolean {
  for (let i = 0; i < words.length; i++) {
    if (words[i] === token) return true;
  }
  return false;
}

function buildTypoMatches(words: string[], token: string, maxDist: number): Map<string, number> {
  const matches = new Map<string, number>();
  const tLen = token.length;
  for (const w of words) {
    let best = maxDist + 1;
    if (Math.abs(w.length - tLen) <= maxDist) {
      const d = damerauDistanceBounded(token, w, maxDist);
      if (d < best) best = d;
    }
    if (tLen >= 6 && w.length > tLen + 1) {
      const prefix = w.slice(0, tLen);
      const d = damerauDistanceBounded(token, prefix, 1);
      if (d <= 1 && d < best) best = d;
    }
    if (best <= maxDist) matches.set(w, best);
  }
  return matches;
}

function bestTypoDistance(words: string[], matches: Map<string, number>, maxDist: number): number {
  let best = maxDist + 1;
  for (const word of words) {
    const distance = matches.get(word);
    if (distance !== undefined && distance < best) best = distance;
    if (best <= 1) return best;
  }
  return best;
}

/**
 * Bewertet ein Dokument gegen eine normalisierte Suchanfrage.
 * Rangfolge: Exakt > Anfang > Wortanfang > Enthalten (Titel) > Text/Metadaten > Tippfehler.
 */
function scoreDoc(
  doc: IndexedSearchDoc,
  qNorm: string,
  qTokens: string[],
  typoTitleMatches: Map<string, number>[],
  typoSubtitleMatches: Map<string, number>[],
): number {
  const { normTitle, titleWords, normSubtitle, subtitleWords, normBody } = doc;

  // 1. Exakter Treffer auf Titel
  if (normTitle === qNorm) {
    return 100_000;
  }

  // 2. Titel beginnt mit gesamter Anfrage
  if (normTitle.startsWith(qNorm)) {
    const lenPenalty = Math.min(500, normTitle.length - qNorm.length);
    return 70_000 - lenPenalty;
  }

  // 3. Alle Tokens treffen Wortanfang im Titel
  let allTitleWordStart = true;
  let allTitleExactWord = true;
  let allTitleContains = true;

  for (let i = 0; i < qTokens.length; i++) {
    const t = qTokens[i]!;
    if (!hasExactWord(titleWords, t)) allTitleExactWord = false;
    if (!hasWordPrefix(titleWords, t)) {
      allTitleWordStart = false;
      if (!normTitle.includes(t)) {
        allTitleContains = false;
        break;
      }
    }
  }

  if (allTitleWordStart) {
    const exactBonus = allTitleExactWord ? 5_000 : 0;
    const lenPenalty = Math.min(500, normTitle.length);
    return 40_000 + exactBonus - lenPenalty;
  }

  // 4. Alle Tokens im Titel enthalten
  if (allTitleContains) {
    const contiguousBonus = normTitle.includes(qNorm) ? 2_000 : 0;
    const lenPenalty = Math.min(500, normTitle.length);
    return 20_000 + contiguousBonus - lenPenalty;
  }

  // 5. Treffer über Titel + Unterzeile (Vorlesung/Modul/Keywords) + Textkörper
  let directMatches = 0;
  let titleTokenScore = 0;
  let subtitleTokenScore = 0;
  let bodyTokenScore = 0;
  let typoPenalty = 0;
  let usedTypo = false;

  for (let i = 0; i < qTokens.length; i++) {
    const t = qTokens[i]!;
    const inTitleExact = hasExactWord(titleWords, t);
    const inTitlePrefix = inTitleExact || hasWordPrefix(titleWords, t);
    const inTitle = inTitlePrefix || normTitle.includes(t);

    if (inTitle) {
      directMatches++;
      titleTokenScore += inTitleExact ? 3_500 : inTitlePrefix ? 2_500 : 1_500;
      continue;
    }

    const inSubPrefix = hasWordPrefix(subtitleWords, t);
    const inSub = inSubPrefix || normSubtitle.includes(t);
    if (inSub) {
      directMatches++;
      subtitleTokenScore += inSubPrefix ? 2_000 : 1_200;
      continue;
    }

    if (normBody.includes(t)) {
      directMatches++;
      bodyTokenScore += 1_000;
      continue;
    }

    // Tippfehlertoleranz in Maßen: erst ab 4 Zeichen, nur Titel/Unterzeile
    if (t.length >= 4) {
      const maxDist = t.length >= 7 ? 2 : 1;
      const distTitle = bestTypoDistance(titleWords, typoTitleMatches[i]!, maxDist);
      const distSub = distTitle <= 1 ? maxDist + 1 : bestTypoDistance(subtitleWords, typoSubtitleMatches[i]!, maxDist);
      const bestDist = Math.min(distTitle, distSub);
      if (bestDist <= maxDist) {
        usedTypo = true;
        typoPenalty += bestDist === 1 ? (distTitle <= distSub ? 100 : 180) : 260;
        continue;
      }
    }

    return 0;
  }

  if (usedTypo) {
    // Tippfehler-Treffer sortieren strikt unter allen direkten Treffern
    return Math.max(100, 600 - typoPenalty + directMatches * 40);
  }

  const phraseInSub = normSubtitle.includes(qNorm) ? 1_500 : 0;
  const phraseInBody = normBody.includes(qNorm) ? 400 : 0;
  return titleTokenScore + subtitleTokenScore + bodyTokenScore + phraseInSub + phraseInBody;
}

/**
 * Durchsucht den vorberechneten Index nach `query` und liefert die besten `limit` Treffer.
 */
export function searchIndex(index: SearchIndex, query: string, limit = 40): SearchHit[] {
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return [];
  const qTokens = tokenizeNormalized(qNorm);
  if (qTokens.length === 0) return [];

  const typoTitleMatches = qTokens.map((token) =>
    token.length >= 4 ? buildTypoMatches(index.typoTitleWords, token, token.length >= 7 ? 2 : 1) : new Map(),
  );
  const typoSubtitleMatches = qTokens.map((token) =>
    token.length >= 4 ? buildTypoMatches(index.typoSubtitleWords, token, token.length >= 7 ? 2 : 1) : new Map(),
  );

  const hits: SearchHit[] = [];
  const docs = index.docs;

  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i]!;
    const score = scoreDoc(doc, qNorm, qTokens, typoTitleMatches, typoSubtitleMatches);
    if (score > 0) hits.push({ doc, score });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const kindDiff = KIND_PRIORITY[a.doc.kind] - KIND_PRIORITY[b.doc.kind];
    if (kindDiff !== 0) return kindDiff;
    const unitA = a.doc.unitNumber ?? 999;
    const unitB = b.doc.unitNumber ?? 999;
    if (unitA !== unitB) return unitA - unitB;
    return a.doc.normTitle.localeCompare(b.doc.normTitle);
  });

  return hits.length > limit ? hits.slice(0, limit) : hits;
}
