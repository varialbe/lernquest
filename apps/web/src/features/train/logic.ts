import {
  EXAM,
  MODULES,
  WEAK,
  type ConceptMastery,
  type ExamTopicSummary,
  type ModuleId,
  type Question,
  type QuestionType,
  type RunResult,
  type UnitNode,
} from '@lernquest/shared';

export const EXAM_QUESTION_COUNTS = [10, 20, 30, 40] as const;
export type ExamQuestionCount = (typeof EXAM_QUESTION_COUNTS)[number];

export const CUSTOM_QUESTION_COUNTS = [5, 10, 15, 20, 30] as const;

export type MasteryStatus = 'uncertain' | 'strong' | 'untested';
export type MasteryFilter = 'all' | MasteryStatus;

export type LectureConceptItem = {
  concept: string;
  unitId: string;
  unitNumber: number;
  unitTitle: string;
  status: MasteryStatus;
  answered: number;
  correct: number;
  score: number;
  lastWrong: boolean;
  wrongCount: number;
  uncertain: boolean;
  lastAnsweredAt: string | null;
};

export type LectureMasteryGroup = {
  unitId: string;
  unitNumber: number;
  unitTitle: string;
  items: LectureConceptItem[];
  counts: Record<MasteryStatus, number>;
};

export type DifficultyBand = 'easy' | 'medium' | 'hard';
export const DIFFICULTY_BAND_VALUES: Record<DifficultyBand, readonly number[]> = {
  easy: [1, 2],
  medium: [3],
  hard: [4, 5],
};

/** Prüft, ob ein Konzept eine echte Wissenslücke ist (nie 100-%-Konzepte ohne letzten Fehler). */
export function isWeakConcept(c: Pick<ConceptMastery, 'uncertain' | 'lastWrong' | 'score' | 'answered' | 'correct'>): boolean {
  if (c.answered > 0 && c.correct >= c.answered && !c.lastWrong) return false;
  return c.uncertain || c.lastWrong;
}

/** Wählt nur echte Schwächen aus und sortiert sie nach Dringlichkeit. */
export function selectWeakConcepts(concepts: ConceptMastery[]): ConceptMastery[] {
  return concepts
    .filter(isWeakConcept)
    .sort(
      (a, b) =>
        a.score - b.score ||
        Number(b.lastWrong) - Number(a.lastWrong) ||
        b.wrongCount - a.wrongCount ||
        a.unitNumber - b.unitNumber ||
        a.concept.localeCompare(b.concept),
    );
}

/** Ordnet ein Konzept (oder ein ungetestetes Konzept) in unsicher / sicher / ungetestet ein. */
export function classifyMasteryStatus(c?: ConceptMastery): MasteryStatus {
  if (!c || c.answered === 0) return 'untested';
  if (isWeakConcept(c)) return 'uncertain';
  if (c.answered >= WEAK.minAnswers && !c.uncertain && !c.lastWrong) return 'strong';
  return 'untested';
}

/** Gruppiert alle bekannten und noch ungetesteten Konzepte eines Moduls nach Vorlesungen. */
export function groupMasteryByLecture(
  units: UnitNode[],
  concepts: ConceptMastery[],
): { groups: LectureMasteryGroup[]; totals: Record<MasteryStatus, number> & { all: number } } {
  const byUnitAndKey = new Map<string, ConceptMastery>();
  const byKey = new Map<string, ConceptMastery>();
  for (const c of concepts) {
    const k = c.concept.trim().toLowerCase();
    byUnitAndKey.set(`${c.unitId}|${k}`, c);
    if (!byKey.has(k)) byKey.set(k, c);
  }

  const consumed = new Set<ConceptMastery>();
  const groups: LectureMasteryGroup[] = [];
  const totals: Record<MasteryStatus, number> & { all: number } = {
    all: 0,
    uncertain: 0,
    strong: 0,
    untested: 0,
  };

  const sortedUnits = [...units].sort((a, b) => a.number - b.number);
  for (const unit of sortedUnits) {
    const seenKeys = new Set<string>();
    const items: LectureConceptItem[] = [];

    const addItem = (conceptName: string, mastery?: ConceptMastery) => {
      const key = conceptName.trim().toLowerCase();
      if (!key || seenKeys.has(key)) return;
      seenKeys.add(key);
      if (mastery) consumed.add(mastery);
      const status = classifyMasteryStatus(mastery);
      items.push({
        concept: mastery?.concept ?? conceptName,
        unitId: unit.id,
        unitNumber: unit.number,
        unitTitle: unit.title,
        status,
        answered: mastery?.answered ?? 0,
        correct: mastery?.correct ?? 0,
        score: mastery?.score ?? 0,
        lastWrong: mastery?.lastWrong ?? false,
        wrongCount: mastery?.wrongCount ?? 0,
        uncertain: mastery?.uncertain ?? false,
        lastAnsweredAt: mastery?.lastAnsweredAt ?? null,
      });
    };

    for (const raw of unit.concepts) {
      const k = raw.trim().toLowerCase();
      const match = byUnitAndKey.get(`${unit.id}|${k}`) ?? byKey.get(k);
      addItem(raw, match);
    }
    for (const c of concepts) {
      if (c.unitId === unit.id && !consumed.has(c)) addItem(c.concept, c);
    }

    if (!items.length) continue;
    const rank: Record<MasteryStatus, number> = { uncertain: 0, untested: 1, strong: 2 };
    items.sort((a, b) => rank[a.status] - rank[b.status] || a.score - b.score || a.concept.localeCompare(b.concept));
    const counts: Record<MasteryStatus, number> = { uncertain: 0, strong: 0, untested: 0 };
    for (const it of items) {
      counts[it.status]++;
      totals[it.status]++;
      totals.all++;
    }
    groups.push({
      unitId: unit.id,
      unitNumber: unit.number,
      unitTitle: unit.title,
      items,
      counts,
    });
  }

  // Fallback für evtl. Konzepte aus nicht mehr im Pfad gelisteten Units
  const leftoverByUnit = new Map<string, ConceptMastery[]>();
  for (const c of concepts) {
    if (!consumed.has(c)) leftoverByUnit.set(c.unitId, [...(leftoverByUnit.get(c.unitId) ?? []), c]);
  }
  for (const [unitId, list] of [...leftoverByUnit.entries()].sort((a, b) => (a[1][0]?.unitNumber ?? 0) - (b[1][0]?.unitNumber ?? 0))) {
    const items: LectureConceptItem[] = list.map((c) => ({
      concept: c.concept,
      unitId: c.unitId,
      unitNumber: c.unitNumber,
      unitTitle: c.unitTitle,
      status: classifyMasteryStatus(c),
      answered: c.answered,
      correct: c.correct,
      score: c.score,
      lastWrong: c.lastWrong,
      wrongCount: c.wrongCount,
      uncertain: c.uncertain,
      lastAnsweredAt: c.lastAnsweredAt,
    }));
    const counts: Record<MasteryStatus, number> = { uncertain: 0, strong: 0, untested: 0 };
    for (const it of items) {
      counts[it.status]++;
      totals[it.status]++;
      totals.all++;
    }
    groups.push({
      unitId,
      unitNumber: list[0]?.unitNumber ?? 0,
      unitTitle: list[0]?.unitTitle ?? unitId,
      items,
      counts,
    });
  }

  return { groups, totals };
}

/** Standardzeit in Minuten für n Fragen (abgerundet, damit sie innerhalb von n * 45 s belohnt bleibt). */
export function defaultExamMinutes(questions: ExamQuestionCount): number {
  return Math.max(5, Math.floor((questions * EXAM.secondsPerQuestion) / 60));
}

/** Prüft die Server-Bedingungen für XP/Coins in einer Klausur. */
export function examRewardStatus(questions: number, minutes: number): 'rewarded' | 'too_short' | 'overtime' {
  if (questions < EXAM.questions) return 'too_short';
  if (minutes * 60 > questions * EXAM.secondsPerQuestion) return 'overtime';
  return 'rewarded';
}

/** Zählt verfügbare Kernfragen (ohne Praxis-Bonuslevel) in gewählten Vorlesungen. */
export function countAvailableExamQuestions(units: UnitNode[], selectedUnitIds: string[] | null): number {
  const allowed = selectedUnitIds ? new Set(selectedUnitIds) : null;
  let total = 0;
  for (const u of units) {
    if (allowed && !allowed.has(u.id)) continue;
    for (const l of u.levels) {
      if (l.kind !== 'bonus') total += l.questionCount;
    }
  }
  return total;
}

/** Baut die URL für den Start einer konfigurierten Klausur. */
export function buildExamHref(opts: {
  module: ModuleId;
  unitIds: string[];
  allUnits: boolean;
  questions: ExamQuestionCount;
  minutes: number;
}): string {
  const sp = new URLSearchParams();
  if (!opts.allUnits && opts.unitIds.length > 0) sp.set('units', opts.unitIds.join(','));
  sp.set('n', String(opts.questions));
  sp.set('min', String(Math.max(5, Math.min(90, Math.round(opts.minutes)))));
  return `/exam/${opts.module}?${sp.toString()}`;
}

/** Liest Modul + Query-Parameter einer Klausur-Route aus. */
export function parseExamSearch(moduleParam: string, search: string): {
  module: ModuleId;
  unitIds?: string[];
  questions?: ExamQuestionCount;
  minutes?: number;
} {
  const upper = moduleParam.toUpperCase();
  const module: ModuleId = (MODULES as readonly string[]).includes(upper) ? (upper as ModuleId) : 'DS';
  const sp = new URLSearchParams(search);
  const units = sp.get('units')?.split(',').map((s) => s.trim()).filter(Boolean);
  const n = Number(sp.get('n'));
  const min = Number(sp.get('min'));
  return {
    module,
    ...(units && units.length > 0 ? { unitIds: units } : {}),
    ...((EXAM_QUESTION_COUNTS as readonly number[]).includes(n) ? { questions: n as ExamQuestionCount } : {}),
    ...(Number.isFinite(min) && min >= 5 && min <= 90 ? { minutes: Math.round(min) } : {}),
  };
}

/** Baut die URL für das freie Training (/custom?...). */
export function buildCustomHref(opts: {
  module: ModuleId;
  unitIds: string[];
  allUnits: boolean;
  types: QuestionType[];
  allTypes: boolean;
  bands: DifficultyBand[];
  count: number;
}): string {
  const sp = new URLSearchParams();
  sp.set('module', opts.module);
  if (!opts.allUnits && opts.unitIds.length > 0) sp.set('units', opts.unitIds.join(','));
  if (!opts.allTypes && opts.types.length > 0) sp.set('types', opts.types.join(','));
  if (opts.bands.length > 0 && opts.bands.length < 3) {
    const nums = opts.bands.flatMap((b) => DIFFICULTY_BAND_VALUES[b]);
    sp.set('difficulty', nums.join(','));
  }
  sp.set('count', String(Math.max(5, Math.min(30, Math.round(opts.count)))));
  return `/custom?${sp.toString()}`;
}

/** Ermittelt das Modul aus einem Klausurergebnis (Topics oder Fragen-IDs). */
export function inferExamModule(result: Pick<RunResult, 'topics'>, questions: Pick<Question, 'id'>[]): ModuleId | null {
  const raw = result.topics[0]?.unitId.split('-')[0] ?? questions[0]?.id.split('-')[0] ?? '';
  const upper = raw.toUpperCase();
  return (MODULES as readonly string[]).includes(upper) ? (upper as ModuleId) : null;
}

/** Findet das schwächste Thema einer Klausur (mit mindestens einem Fehler). */
export function weakestExamTopic(topics: ExamTopicSummary[]): (ExamTopicSummary & { wrong: number; accuracy: number }) | null {
  const withErrors = topics
    .filter((t) => t.total > 0 && t.correct < t.total)
    .map((t) => ({ ...t, wrong: t.total - t.correct, accuracy: t.correct / t.total }))
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong || a.unitNumber - b.unitNumber);
  return withErrors[0] ?? null;
}
