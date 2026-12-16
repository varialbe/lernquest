import {
  MODULES,
  QUESTION_TYPES,
  type KnowledgeModuleResponse,
  type ModuleId,
  type Question,
  type QuestionContext,
  type QuestionFoundationsResponse,
  type QuestionType,
} from '@lernquest/shared';

export type ResolvedQuestionView = {
  context: QuestionContext | null;
  prompt: string;
  isRichContext: boolean;
};

const FENCE_RE = /```([a-zA-Z0-9_-]*)[ \t]*\n([\s\S]+?)\n?```/;
const TABLE_RE = /(?:^|\n)((?:\|[^\n]+\|\s*\n\|[\s:|-]+\|(?:\s*\n\|[^\n]+\|)*))/;

/**
 * Trennt Diagramm-, Code- oder Tabellenkontext aus `q.context` oder eingebetteten Blöcken in `q.prompt`,
 * damit Desktop/Beamer den Kontext links groß darstellen kann.
 */
export function splitQuestionContext(q: Pick<Question, 'type' | 'prompt' | 'context'>): ResolvedQuestionView {
  if (q.context) {
    return { context: q.context, prompt: q.prompt, isRichContext: true };
  }

  const fence = FENCE_RE.exec(q.prompt);
  if (fence) {
    const lang = fence[1]?.trim().toLowerCase() || '';
    const rawContent = fence[2]!.replace(/\n$/, '');
    const hasGapInside = q.type === 'cloze' && /_{3,}/.test(rawContent);
    if (!hasGapInside && rawContent.trim().length > 0) {
      const cleanedPrompt = q.prompt.replace(fence[0], '').replace(/\n{3,}/g, '\n\n').trim();
      if (cleanedPrompt.length >= 5) {
        return {
          context: {
            type: lang === 'mermaid' ? 'mermaid' : 'code',
            content: rawContent,
            language: lang && lang !== 'mermaid' ? lang : null,
            caption: null,
          },
          prompt: cleanedPrompt,
          isRichContext: true,
        };
      }
    }
  }

  const table = TABLE_RE.exec(q.prompt);
  if (table && table[1]) {
    const block = table[1].trim();
    const cleanedPrompt = q.prompt.replace(table[1], '').replace(/\n{3,}/g, '\n\n').trim();
    if (cleanedPrompt.length >= 5) {
      return {
        context: {
          type: 'table',
          content: block,
          caption: null,
        },
        prompt: cleanedPrompt,
        isRichContext: true,
      };
    }
  }

  return { context: null, prompt: q.prompt, isRichContext: false };
}

export type SegmentState = 'correct' | 'wrong' | 'retried' | 'answered' | 'open';

export type ProgressSegment = {
  index: number;
  questionId: string;
  state: SegmentState;
  current: boolean;
};

/** Berechnet den Status jedes Segments in der Fortschrittsleiste (richtig/falsch/offen). */
export function computeSegmentedProgress(
  questions: readonly Pick<Question, 'id'>[],
  queue: readonly number[],
  firstTry: Readonly<Record<string, string[]>>,
  firstTryCorrect: Readonly<Record<string, boolean>>,
  solved: ReadonlySet<string>,
  exam: boolean,
): ProgressSegment[] {
  const currentIdx = queue.length > 0 ? queue[0]! : -1;
  return questions.map((q, index) => {
    const current = index === currentIdx;
    if (exam) {
      return {
        index,
        questionId: q.id,
        state: q.id in firstTry ? 'answered' : 'open',
        current,
      };
    }
    const tried = q.id in firstTry;
    const firstOk = tried && firstTryCorrect[q.id] === true;
    const isSolved = solved.has(q.id);
    let state: SegmentState = 'open';
    if (isSolved && firstOk) state = 'correct';
    else if (isSolved && tried && !firstOk) state = 'retried';
    else if (tried && !firstOk) state = 'wrong';
    return { index, questionId: q.id, state, current };
  });
}

export type ParsedSource = {
  module: ModuleId | null;
  lectureNumber: number | null;
  unitId: string | null;
  heading: string | null;
  fallbackLabel: string;
};

export function moduleFromQuestionId(questionId: string): ModuleId | null {
  const prefix = questionId.split('-')[0]?.toUpperCase();
  return MODULES.includes(prefix as ModuleId) ? (prefix as ModuleId) : null;
}

/** Extrahiert Modul, Vorlesungsnummer und Abschnitt aus `q.source` ohne externe URLs. */
export function parseQuestionSource(q: Pick<Question, 'id' | 'source'>): ParsedSource {
  const file = q.source.file;
  const fromId = moduleFromQuestionId(q.id);
  const filePrefix = file.split('/')[0]?.toUpperCase();
  const module = fromId ?? (MODULES.includes(filePrefix as ModuleId) ? (filePrefix as ModuleId) : null);

  const voMatch = /\bVO\s*(\d+)\b/i.exec(file);
  const lectureNumber = voMatch ? Number(voMatch[1]) : null;
  const unitId = module && lectureNumber ? `${module.toLowerCase()}-${String(lectureNumber).padStart(2, '0')}` : null;

  const baseName = file.split('/').pop()?.replace(/\.md$/i, '') ?? file;
  const fallbackLabel = baseName.replace(/^(Diskrete Strukturen|Einführung in die Rechnerarchitektur|EIP)\s*/i, '').trim() || baseName;

  return {
    module,
    lectureNumber,
    unitId,
    heading: q.source.heading?.trim() || null,
    fallbackLabel,
  };
}

function normMatchText(s: string): string {
  return s
    .toLowerCase()
    .replace(/\$/g, '')
    .replace(/\\[a-z]+/g, ' ')
    .replace(/[^a-z0-9äöüß]+/gi, ' ')
    .trim();
}

/** Findet einen passenden Wissenseintrag der Quell-Unit (oder eines Konzepts der Frage). */
export function findMatchingKnowledgeEntry(
  q: Pick<Question, 'id' | 'concepts' | 'source'>,
  moduleData: KnowledgeModuleResponse | undefined,
  foundations: QuestionFoundationsResponse | undefined,
): { entryId: string; term: string } | null {
  const parsed = parseQuestionSource(q);

  if (moduleData && parsed.lectureNumber !== null) {
    const unit = moduleData.units.find(
      (u) => u.unitId === parsed.unitId || u.unitNumber === parsed.lectureNumber,
    );
    if (unit && unit.entries.length > 0) {
      const conceptKeys = q.concepts.map(normMatchText).filter(Boolean);
      const headingKey = parsed.heading ? normMatchText(parsed.heading) : '';

      // 1. Exakter oder enthaltender Konzepttreffer in dieser Vorlesung
      for (const ck of conceptKeys) {
        const hit = unit.entries.find((e) => {
          const term = normMatchText(e.term);
          return term === ck || term.includes(ck) || ck.includes(term);
        });
        if (hit) return { entryId: hit.id, term: hit.term };
      }

      // 2. Treffer über den Abschnitts-Titel
      if (headingKey) {
        const hit = unit.entries.find((e) => {
          const term = normMatchText(e.term);
          return term === headingKey || headingKey.includes(term) || term.includes(headingKey);
        });
        if (hit) return { entryId: hit.id, term: hit.term };
      }
    }
  }

  // 3. Fallback über Foundations-Konzepte aus derselben Vorlesung
  if (foundations && parsed.lectureNumber !== null) {
    const sameLecture = foundations.entries.find(
      (e) => e.relation === 'concept' && e.unitNumber === parsed.lectureNumber,
    );
    if (sameLecture) return { entryId: sameLecture.id, term: sameLecture.term };
  }

  return null;
}

/** Wählt den sinnvollsten Zielbegriff für das Wissensgraph-Overlay bei falscher Antwort. */
export function pickFoundationTargetId(foundations: QuestionFoundationsResponse | undefined): string | null {
  if (!foundations?.entries.length) return null;
  const preferred =
    foundations.entries.find((e) => e.relation === 'concept' && e.state !== 'known') ??
    foundations.entries.find((e) => e.state !== 'known') ??
    foundations.entries.find((e) => e.relation === 'concept') ??
    foundations.entries[0];
  return preferred?.id ?? null;
}

function splitCsv(params: URLSearchParams, ...names: string[]): string[] {
  const out: string[] = [];
  for (const name of names) {
    for (const raw of params.getAll(name)) {
      for (const part of raw.split(',')) {
        const trimmed = part.trim();
        if (trimmed) out.push(trimmed);
      }
    }
  }
  return [...new Set(out)];
}

export type CustomRunBody = {
  module: ModuleId;
  unitIds?: string[];
  concepts?: string[];
  types?: QuestionType[];
  difficulty?: number | number[] | { min?: number; max?: number };
  count: number;
};

export type ParsedCustomRun = {
  key: string;
  body: CustomRunBody;
  back: string;
};

/** Parst URL-Parameter für `/custom` in ein gültiges `POST /api/runs/custom`-Request-Objekt. */
export function parseCustomRunParams(search: string, fallbackModule: ModuleId = 'DS'): ParsedCustomRun {
  const qs = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(qs);

  const rawMod = (params.get('module') ?? params.get('m') ?? '').trim().toUpperCase();
  const module: ModuleId = MODULES.includes(rawMod as ModuleId) ? (rawMod as ModuleId) : fallbackModule;

  const unitIds = splitCsv(params, 'unitIds', 'units', 'unit', 'u').slice(0, 50);
  const concepts = splitCsv(params, 'concepts', 'concept', 'c').slice(0, 50);
  const validTypes = new Set<string>(QUESTION_TYPES);
  const types = splitCsv(params, 'types', 'type').filter((t): t is QuestionType => validTypes.has(t)).slice(0, 8);

  const rawCount = Number(params.get('count') ?? params.get('n'));
  const count = Number.isFinite(rawCount) && rawCount > 0 ? Math.min(30, Math.max(5, Math.round(rawCount))) : 10;

  let difficulty: CustomRunBody['difficulty'];
  const diffNums = splitCsv(params, 'difficulty', 'diff')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  const minDiff = Number(params.get('minDiff'));
  const maxDiff = Number(params.get('maxDiff'));
  if (diffNums.length === 1) {
    difficulty = diffNums[0];
  } else if (diffNums.length > 1) {
    difficulty = diffNums.slice(0, 5);
  } else if (
    (Number.isInteger(minDiff) && minDiff >= 1 && minDiff <= 5) ||
    (Number.isInteger(maxDiff) && maxDiff >= 1 && maxDiff <= 5)
  ) {
    difficulty = {
      ...(Number.isInteger(minDiff) && minDiff >= 1 && minDiff <= 5 ? { min: minDiff } : {}),
      ...(Number.isInteger(maxDiff) && maxDiff >= 1 && maxDiff <= 5 ? { max: maxDiff } : {}),
    };
  }

  const rawReturn = params.get('return')?.trim();
  const back = rawReturn && rawReturn.startsWith('/') && !rawReturn.startsWith('//') ? rawReturn : '/train';

  const body: CustomRunBody = {
    module,
    ...(unitIds.length ? { unitIds } : {}),
    ...(concepts.length ? { concepts } : {}),
    ...(types.length ? { types } : {}),
    ...(difficulty !== undefined ? { difficulty } : {}),
    count,
  };

  return {
    key: `custom:${JSON.stringify(body)}`,
    body,
    back,
  };
}
