import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import {
  BONUS_KIND,
  DUEL,
  ECONOMY,
  EXAM,
  LEITNER_INTERVALS,
  LEITNER_MAX_BOX,
  WEAK,
  checkAnswer,
  examGrade,
  moduleInfo,
  type ConceptMastery,
  type ExamTopicSummary,
  type ExamsResponse,
  type MasteryLevel,
  type MasteryResponse,
  type ModuleId,
  type Question,
  type QuestionType,
  type RunKind,
  type RunResult,
  type RunStart,
} from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { answers, levels, questions, quizRuns, reviewItems, units, users } from '../db/schema.ts';
import { accessibleModuleIds, accessibleModules, assertModule } from './access.ts';
import type { AuthUser } from './auth.ts';
import { activePetSnapshot, award, unlockedAchievements, type AnyDb } from './game.ts';
import { badRequest, conflict, forbidden, notFound } from './http.ts';
import { termMatchKeys } from './knowledge.ts';
import { effectiveStreak, leitnerNext } from './streak.ts';
import { berlinDay, berlinMidnight } from './time.ts';

export type PoolQuestion = { id: string; unitId: string; module: ModuleId; data: Question };

/** Alle aktiven Fragen der Haupt-Level (ohne Praxis), optional gefiltert nach Modul oder erlaubten Modulen. */
export function corePool(db: AnyDb, module?: ModuleId, allowedModules?: readonly ModuleId[]): PoolQuestion[] {
  if (allowedModules && !allowedModules.length) return [];
  if (module && allowedModules && !allowedModules.includes(module)) return [];
  const rows = db
    .select({ id: questions.id, unitId: questions.unitId, module: units.module, data: questions.data })
    .from(questions)
    .innerJoin(levels, eq(levels.id, questions.levelId))
    .innerJoin(units, eq(units.id, questions.unitId))
    .where(
      and(
        eq(questions.active, true),
        ne(levels.kind, BONUS_KIND),
        module ? eq(units.module, module) : undefined,
        !module && allowedModules ? inArray(units.module, [...allowedModules]) : undefined,
      ),
    )
    .all();
  return rows.map((r) => ({ ...r, module: r.module as ModuleId, data: r.data as Question }));
}

/** Alle aktiven Fragen eines Moduls (inkl. Praxis-Level, z. B. für Schätzfragen im freien Training). */
function modulePool(db: AnyDb, module: ModuleId): PoolQuestion[] {
  const rows = db
    .select({ id: questions.id, unitId: questions.unitId, module: units.module, data: questions.data })
    .from(questions)
    .innerJoin(levels, eq(levels.id, questions.levelId))
    .innerJoin(units, eq(units.id, questions.unitId))
    .where(and(eq(questions.active, true), eq(units.module, module)))
    .all();
  return rows.map((r) => ({ ...r, module: r.module as ModuleId, data: r.data as Question }));
}

const shuffle = <T>(a: T[]): T[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
};

/** n Fragen gleichmäßig über die Units verteilt (Reihum-Ziehen), danach gemischt. */
export function stratified(pool: PoolQuestion[], n: number): PoolQuestion[] {
  const byUnit = new Map<string, PoolQuestion[]>();
  for (const q of shuffle(pool)) byUnit.set(q.unitId, [...(byUnit.get(q.unitId) ?? []), q]);
  const buckets = shuffle([...byUnit.values()]);
  const out: PoolQuestion[] = [];
  while (out.length < n && buckets.some((b) => b.length)) for (const b of buckets) if (b.length && out.length < n) out.push(b.shift()!);
  return shuffle(out);
}

export function insertRun(
  db: AnyDb,
  userId: number,
  kind: RunKind,
  module: string | null,
  ids: string[],
  duelId: string | null = null,
  timeLimitSec: number | null = null,
) {
  const id = randomUUID();
  db.insert(quizRuns).values({ id, userId, kind, module, questionIds: ids, duelId, timeLimitSec }).run();
  return id;
}

// ---------- Schwächen ----------
export const conceptKey = (module: string, concept: string) => `${module}|${concept.trim().toLowerCase()}`;

export type ConceptStat = { module: ModuleId; concept: string; unitId: string; history: boolean[]; lastAnsweredAt: number };

/** Trefferquote je Konzept aus den eigenen Antworten (neueste zuerst, höchstens 10 zählen). */
export function conceptStats(db: AnyDb, userId: number, pool: PoolQuestion[]) {
  const byId = new Map(pool.map((q) => [q.id, q]));
  const rows = db
    .select({ qid: answers.questionId, ok: answers.correct, createdAt: answers.createdAt })
    .from(answers)
    .where(eq(answers.userId, userId))
    .orderBy(desc(answers.id))
    .all();
  const stats = new Map<string, ConceptStat>();
  for (const r of rows) {
    const q = byId.get(r.qid);
    if (!q) continue;
    for (const c of q.data.concepts) {
      const k = conceptKey(q.module, c);
      const s = stats.get(k) ?? { module: q.module, concept: c.trim(), unitId: q.unitId, history: [], lastAnsweredAt: r.createdAt };
      if (r.createdAt > s.lastAnsweredAt) s.lastAnsweredAt = r.createdAt;
      if (s.history.length < 10) s.history.push(r.ok);
      stats.set(k, s);
    }
  }
  return stats;
}

export const scoreOf = (h: boolean[]) => (h.length ? h.filter(Boolean).length / h.length : 0);

/** Ein Konzept gilt als unsicher bei < 85 % mit genügend Antworten oder wenn die letzte Antwort falsch war. */
export const isConceptUncertain = (h: boolean[]) =>
  (h.length >= WEAK.minAnswers && scoreOf(h) < 0.85) || h[0] === false;

function levelOf(h: boolean[]): MasteryLevel {
  if (h.length < WEAK.minAnswers) return 'new';
  const s = scoreOf(h);
  return s < 0.6 ? 'weak' : s < 0.85 ? 'ok' : 'strong';
}

export function mastery(db: DB, u: AuthUser): MasteryResponse {
  const mods = accessibleModules(db, u.id);
  const modIds = mods.map((m) => m.id);
  if (!modIds.length) return { modules: [] };
  const pool = corePool(db, undefined, modIds);
  const stats = conceptStats(db, u.id, pool);
  const unitRows = db.select({ id: units.id, module: units.module, number: units.number, title: units.title, concepts: units.concepts }).from(units).where(inArray(units.module, modIds)).all();
  const unitById = new Map(unitRows.map((x) => [x.id, x]));
  return {
    modules: mods.map((m) => {
      const concepts: ConceptMastery[] = [...stats.values()]
        .filter((s) => s.module === m.id)
        .map((s) => {
          const un = unitById.get(s.unitId);
          const correct = s.history.filter(Boolean).length;
          return {
            concept: s.concept,
            unitId: s.unitId,
            unitNumber: un?.number ?? 0,
            unitTitle: un?.title ?? '',
            answered: s.history.length,
            correct,
            score: scoreOf(s.history),
            level: levelOf(s.history),
            lastWrong: s.history[0] === false,
            wrongCount: s.history.length - correct,
            uncertain: isConceptUncertain(s.history),
            lastAnsweredAt: new Date(s.lastAnsweredAt).toISOString(),
          };
        })
        .sort((a, b) => a.score - b.score || b.answered - a.answered);
      const seen = new Set(concepts.map((c) => conceptKey(m.id, c.concept)));
      const all = new Set(unitRows.filter((x) => x.module === m.id).flatMap((x) => x.concepts.map((c) => conceptKey(m.id, c))));
      return { id: m.id, name: m.name, color: m.color, concepts, untouched: [...all].filter((k) => !seen.has(k)).length };
    }),
  };
}

export function startWeak(db: DB, u: AuthUser, module?: ModuleId): RunStart {
  if (module) assertModule(db, u, module);
  const allowed = accessibleModuleIds(db, u.id);
  const pool = corePool(db, module, allowed);
  const stats = [...conceptStats(db, u.id, pool).values()].filter((s) => s.history.length >= 1);
  if (!stats.length) throw badRequest('no_data', 'Spiel erst ein paar Level – dann sehen wir, wo es noch hakt.');
  const uncertain = stats.filter((s) => isConceptUncertain(s.history));
  if (!uncertain.length) throw badRequest('no_weakness', 'Aktuell gibt es keine offenen Schwächen – alle geübten Konzepte sitzen.');
  const ranked = uncertain.sort(
    (a, b) =>
      scoreOf(a.history) - scoreOf(b.history) ||
      Number(b.history[0] === false) - Number(a.history[0] === false) ||
      b.history.length - a.history.length,
  );
  const focus = new Set(ranked.slice(0, 4).map((s) => conceptKey(s.module, s.concept)));
  const last = new Map(
    db
      .select({ qid: answers.questionId, ok: answers.correct })
      .from(answers)
      .where(eq(answers.userId, u.id))
      .orderBy(asc(answers.id))
      .all()
      .map((r) => [r.qid, r.ok]),
  );
  const matching = pool.filter((q) => q.data.concepts.some((c) => focus.has(conceptKey(q.module, c))));
  // zuletzt falsch > nie gesehen > zuletzt richtig
  const rank = (q: PoolQuestion) => (last.get(q.id) === false ? 0 : last.has(q.id) ? 2 : 1);
  const picked = shuffle(matching)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, WEAK.questions);
  if (picked.length < 3) throw badRequest('no_data', 'Noch zu wenig Fragen zu deinen Schwächen – spiel ein paar weitere Level.');
  const ordered = shuffle(picked);
  const runId = insertRun(db, u.id, 'weak', module ?? null, ordered.map((q) => q.id));
  return { runId, kind: 'weak', title: 'Schwächen üben', module: module ?? null, questions: ordered.map((q) => q.data), timeLimitSec: null, duelId: null };
}

export type ExamOptions = {
  module: ModuleId;
  unitIds?: string[];
  questions?: 10 | 20 | 30 | 40;
  minutes?: number;
};

export function startExam(db: DB, u: AuthUser, input: ModuleId | ExamOptions): RunStart {
  const opts: ExamOptions = typeof input === 'string' ? { module: input } : input;
  const mod = assertModule(db, u, opts.module);
  let pool = corePool(db, mod.id);
  if (opts.unitIds?.length) {
    const allowed = new Set(opts.unitIds);
    pool = pool.filter((q) => allowed.has(q.unitId));
  }
  if (pool.length < 10) throw badRequest('no_data', 'In diesem Modul gibt es noch zu wenige Fragen für einen Klausur-Check.');
  const count = opts.questions ?? EXAM.questions;
  const picked = stratified(pool, count);
  const timeLimitSec = opts.minutes !== undefined ? opts.minutes * 60 : picked.length * EXAM.secondsPerQuestion;
  const runId = insertRun(db, u.id, 'exam', mod.id, picked.map((q) => q.id), null, timeLimitSec);
  return {
    runId,
    kind: 'exam',
    title: `Klausur-Check ${moduleInfo(mod.id).short}`,
    module: mod.id,
    questions: picked.map((q) => q.data),
    timeLimitSec,
    duelId: null,
  };
}

export type CustomRunOptions = {
  module: ModuleId;
  unitIds?: string[];
  concepts?: string[];
  types?: QuestionType[];
  difficulty?: number | number[] | { min?: number; max?: number };
  count: number;
};

export function startCustom(db: DB, u: AuthUser, opts: CustomRunOptions): RunStart {
  const mod = assertModule(db, u, opts.module);
  let pool = modulePool(db, mod.id);
  if (opts.unitIds?.length) {
    const allowed = new Set(opts.unitIds);
    pool = pool.filter((q) => allowed.has(q.unitId));
  }
  if (opts.concepts?.length) {
    const wanted = new Set(opts.concepts.flatMap((c) => termMatchKeys(c)));
    pool = pool.filter((q) => q.data.concepts.some((c) => termMatchKeys(c).some((k) => wanted.has(k))));
  }
  if (opts.types?.length) {
    const types = new Set(opts.types);
    pool = pool.filter((q) => types.has(q.data.type));
  }
  if (opts.difficulty !== undefined) {
    const diff = opts.difficulty;
    if (typeof diff === 'number') {
      pool = pool.filter((q) => q.data.difficulty === diff);
    } else if (Array.isArray(diff)) {
      const set = new Set(diff);
      pool = pool.filter((q) => set.has(q.data.difficulty));
    } else {
      pool = pool.filter((q) => (diff.min == null || q.data.difficulty >= diff.min) && (diff.max == null || q.data.difficulty <= diff.max));
    }
  }
  if (!pool.length) throw badRequest('no_data', 'Keine passenden Fragen für diese Auswahl gefunden.');
  const picked = stratified(pool, opts.count);
  const runId = insertRun(db, u.id, 'custom', mod.id, picked.map((q) => q.id));
  return {
    runId,
    kind: 'custom',
    title: `Freies Training ${moduleInfo(mod.id).short}`,
    module: mod.id,
    questions: picked.map((q) => q.data),
    timeLimitSec: null,
    duelId: null,
  };
}

export function examHistory(db: DB, u: AuthUser): ExamsResponse {
  const allowed = accessibleModuleIds(db, u.id);
  if (!allowed.length) return { exams: [] };
  const rows = db
    .select()
    .from(quizRuns)
    .where(and(eq(quizRuns.userId, u.id), eq(quizRuns.kind, 'exam'), isNotNull(quizRuns.completedAt), inArray(quizRuns.module, allowed)))
    .orderBy(desc(quizRuns.completedAt))
    .limit(50)
    .all();
  return {
    exams: rows
      .filter((r) => (r.total ?? 0) > 0 && r.module)
      .map((r) => {
        const total = r.total ?? 0;
        const correct = r.correct ?? 0;
        return {
          id: r.id,
          module: r.module as ModuleId,
          completedAt: new Date(r.completedAt!).toISOString(),
          correct,
          total,
          grade: examGrade(total ? correct / total : 0),
          durationSec: r.durationSec ?? 0,
        };
      }),
  };
}

// ---------- Wertung ----------
function completedToday(db: AnyDb, userId: number, kind: RunKind, now: number) {
  const from = berlinMidnight(berlinDay(now));
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(quizRuns)
      .where(
        and(
          eq(quizRuns.userId, userId),
          eq(quizRuns.kind, kind),
          sql`${quizRuns.completedAt} >= ${from}`,
          sql`(${quizRuns.rewarded} = 1 or ${quizRuns.rewarded} is null)`,
        ),
      )
      .get()?.n ?? 0
  );
}

export function completeRun(
  db: DB,
  u: AuthUser,
  runId: string,
  submitted: { questionId: string; selected: string[] }[],
  durationSec: number | undefined,
  hooks: { afterDuelRun?: (duelId: string) => RunResult['duel'] } = {},
  now = Date.now(),
): RunResult {
  const run = db.select().from(quizRuns).where(eq(quizRuns.id, runId)).get();
  if (!run) throw notFound('Runde nicht gefunden');
  const allowed = new Set(accessibleModuleIds(db, u.id));
  if (run.module && !allowed.has(run.module)) throw notFound('Runde nicht gefunden');
  if (run.userId !== u.id) throw forbidden('Das ist nicht deine Runde.');
  if (run.completedAt) throw conflict('already_done', 'Diese Runde ist schon gewertet.');
  const kind = run.kind as RunKind;
  const qRows = db
    .select({ id: questions.id, unitId: questions.unitId, data: questions.data })
    .from(questions)
    .where(inArray(questions.id, run.questionIds.length ? run.questionIds : ['']))
    .all();
  const data = new Map(qRows.map((q) => [q.id, { unitId: q.unitId, data: q.data as Question }]));
  const unitRows = db.select({ id: units.id, number: units.number, title: units.title }).from(units).all();
  const unitMeta = new Map(unitRows.map((un) => [un.id, un]));
  const given = new Map<string, string[]>();
  for (const a of submitted) if (!given.has(a.questionId)) given.set(a.questionId, a.selected);
  // Weak/Duell/Custom: alle Fragen müssen beantwortet sein; im Klausur-Check zählt Unbeantwortetes (Zeit abgelaufen) als falsch
  if (kind !== 'exam' && run.questionIds.some((id) => data.has(id) && !given.has(id))) throw badRequest('incomplete', 'Bitte beantworte alle Fragen.');

  const achievementsBefore = unlockedAchievements(db, u.id);
  const day = berlinDay(now);
  const module = run.module ?? null;
  const rewardedBefore = kind === 'custom' ? 0 : completedToday(db, u.id, kind, now);
  // The client duration is useful for legacy callers, but it is never authoritative for rewards.
  const usedSec = Math.max(0, Math.round((now - run.startedAt) / 1000));

  const result = db.transaction((tx) => {
    const review: RunResult['review'] = [];
    const byTopic = new Map<string, ExamTopicSummary>();
    for (const qid of run.questionIds) {
      const entry = data.get(qid);
      if (!entry) continue;
      const sel = given.get(qid) ?? [];
      const ok = checkAnswer(entry.data, sel);
      review.push({ questionId: qid, selected: sel, correct: ok });
      const um = unitMeta.get(entry.unitId);
      const topic = byTopic.get(entry.unitId) ?? { unitId: entry.unitId, unitNumber: um?.number ?? 0, unitTitle: um?.title ?? '', correct: 0, total: 0 };
      topic.total++;
      if (ok) topic.correct++;
      byTopic.set(entry.unitId, topic);

      tx.insert(answers).values({ userId: u.id, questionId: qid, correct: ok, context: kind, createdAt: now }).run();
      const where = and(eq(reviewItems.userId, u.id), eq(reviewItems.questionId, qid));
      const item = tx.select().from(reviewItems).where(where).get();
      if (kind === 'weak' && item) {
        const next = leitnerNext(item.box, ok, day, LEITNER_INTERVALS, LEITNER_MAX_BOX);
        if (next) tx.update(reviewItems).set({ ...next, updatedAt: now }).where(where).run();
        else tx.delete(reviewItems).where(where).run();
      } else if (!ok) {
        tx.insert(reviewItems)
          .values({ userId: u.id, questionId: qid, box: 1, dueDay: day })
          .onConflictDoUpdate({ target: [reviewItems.userId, reviewItems.questionId], set: { box: 1, dueDay: day, updatedAt: now } })
          .run();
      }
    }
    const total = review.length;
    const correct = review.filter((r) => r.correct).length;
    const accuracy = total ? correct / total : 0;
    const topics = [...byTopic.values()].sort((a, b) => a.unitNumber - b.unitNumber);

    let rewarded = false;
    let xp = 0;
    let coins = 0;
    if (kind === 'weak') {
      rewarded = rewardedBefore < WEAK.rewardedPerDay;
      if (rewarded) {
        xp = ECONOMY.practiceXpBonus + ECONOMY.practiceXpPerCorrect * correct;
        coins = ECONOMY.practiceCoins;
      }
    } else if (kind === 'exam') {
      const normalLimit = total * EXAM.secondsPerQuestion;
      const selectedLimit = run.timeLimitSec ?? normalLimit;
      const normalTime = selectedLimit <= normalLimit && usedSec <= Math.min(normalLimit, selectedLimit) + 10;
      rewarded = rewardedBefore < EXAM.rewardedPerDay && total >= EXAM.questions && normalTime;
      if (rewarded) {
        const passed = accuracy >= EXAM.passAt;
        xp = EXAM.xpPerCorrect * correct + (passed ? EXAM.passBonusXp : 0);
        coins = passed ? EXAM.passCoins : 0;
      }
    } else if (kind === 'duel') {
      rewarded = rewardedBefore < DUEL.rewardedPerDay;
      if (rewarded) {
        xp = DUEL.xpBase + DUEL.xpPerCorrect * correct;
      }
    }

    tx.update(quizRuns).set({ completedAt: now, correct, total, durationSec: usedSec, rewarded }).where(eq(quizRuns.id, runId)).run();
    const fresh = tx.select().from(users).where(eq(users.id, u.id)).get()!;
    const a = kind === 'custom'
      ? { coins: 0, goalReached: false, streak: effectiveStreak(fresh, day), streakIncreased: false, pet: activePetSnapshot(tx, fresh) }
      : award(tx, fresh, xp, coins, module, kind, now);
    return {
      correctFirstTry: correct,
      total,
      accuracy,
      stars: ECONOMY.stars(accuracy),
      xp,
      coins: a.coins,
      streak: a.streak,
      streakIncreased: a.streakIncreased,
      dailyGoalReached: a.goalReached,
      pet: a.pet,
      kind,
      rewarded,
      review,
      grade: kind === 'exam' ? examGrade(accuracy) : null,
      topics,
    };
  });

  const duel = run.duelId && hooks.afterDuelRun ? hooks.afterDuelRun(run.duelId) : null;
  const newAchievements = kind === 'custom' ? [] : unlockedAchievements(db, u.id).filter((x) => !achievementsBefore.includes(x));
  return { ...result, duel, newAchievements, unlocked: [] };
}
