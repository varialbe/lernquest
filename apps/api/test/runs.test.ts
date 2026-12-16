import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { DUEL, EXAM, examGrade, pickQuests, type ExamsResponse, type MasteryResponse, type RunResult, type RunStart } from '@lernquest/shared';
import { buildApp } from '../src/app.ts';
import { importUnit } from '../src/content/import.ts';
import type { DB } from '../src/db/index.ts';
import { answers, duels, quizRuns, reviewItems, users } from '../src/db/schema.ts';
import { expireDuels, listDuels } from '../src/lib/duels.ts';
import { answersFor, makeUnit, testDb } from './helpers.ts';

let db: DB;
let app: FastifyInstance;

beforeEach(async () => {
  db = testDb();
  app = await buildApp(db);
});

async function register(username: string) {
  const res = await app.inject({ method: 'POST', url: '/api/auth/register', headers: { 'accept-language': 'de' }, payload: { inviteCode: 'LQ-TEST-CODE', username, email: `${username}@test.local`, displayName: username, password: 'geheim1234', acceptPrivacy: true } });
  return res.json().token as string;
}
const authed = (token: string) => ({ authorization: `Bearer ${token}` });
const user = (username: string) => db.select().from(users).where(eq(users.username, username)).get()!;
const post = (token: string, url: string, payload: object = {}) => app.inject({ method: 'POST', url, headers: authed(token), payload });
/** Testfragen: richtig ist immer „b“ */
const answer = (run: RunStart, correct: number) => run.questions.map((q, i) => ({ questionId: q.id, selected: i < correct ? ['b'] : ['a'] }));

describe('klausur-check', () => {
  it('rate limits repeated run creation', async () => {
    const t = await register('runlimit');
    for (let i = 0; i < 20; i += 1) {
      expect((await post(t, '/api/v2/runs/exam', { module: 'DS', questions: 10 })).statusCode).toBe(200);
    }
    expect((await post(t, '/api/v2/runs/exam', { module: 'DS', questions: 10 })).statusCode).toBe(429);
  });

  it('keeps exam answer keys server-side until submission', async () => {
    const t = await register('safequiz');
    const run: RunStart = (await post(t, '/api/v2/runs/exam', { module: 'DS' })).json();
    expect(run.questions[0]).not.toHaveProperty('correct');
    expect(run.questions[0]).not.toHaveProperty('explanation');
    expect((await post(t, `/api/v2/questions/${run.questions[0]!.id}/check`, { selected: ['b'] })).statusCode).toBe(403);

    const result: RunResult = (await post(t, `/api/runs/${run.runId}/complete`, { answers: answer(run, run.questions.length) })).json();
    expect(result.review[0]).toMatchObject({ correct: true, correctOptionIds: ['b'], explanation: 'Weil zwei richtig ist.' });
  });

  it('draws questions from all units, grades once, counts unanswered as wrong and caps daily rewards', async () => {
    const t = await register('anna');
    const run: RunStart = (await post(t, '/api/runs/exam', { module: 'DS' })).json();
    expect(run.questions).toHaveLength(EXAM.questions);
    expect(run.timeLimitSec).toBe(EXAM.questions * EXAM.secondsPerQuestion);
    expect(new Set(run.questions.map((q) => q.id.slice(0, 5)))).toEqual(new Set(['ds-01', 'ds-02']));
    expect(run.questions.every((q) => !q.id.includes('-l5-'))).toBe(true);

    // 12 richtig, 4 falsch, 4 unbeantwortet (Zeit abgelaufen)
    const submitted = answer(run, 12).slice(0, 16);
    db.update(quizRuns).set({ startedAt: Date.now() - 600_000 }).where(eq(quizRuns.id, run.runId)).run();
    const r: RunResult = (await post(t, `/api/runs/${run.runId}/complete`, { answers: submitted, durationSec: 1 })).json();
    expect(r.correctFirstTry).toBe(12);
    expect(r.total).toBe(20);
    expect(r.grade).toBe(examGrade(0.6));
    expect(r.rewarded).toBe(true);
    expect(r.xp).toBe(12 * EXAM.xpPerCorrect + EXAM.passBonusXp);
    expect(r.newAchievements).toContain('exam_pass');
    expect(r.topics).toHaveLength(2);
    expect(r.topics.map((tp) => tp.unitId)).toEqual(['ds-01', 'ds-02']);
    expect(r.topics.reduce((acc, tp) => acc + tp.total, 0)).toBe(20);
    // falsche + unbeantwortete landen in der Wiederholung
    expect(db.select().from(reviewItems).where(eq(reviewItems.userId, user('anna').id)).all()).toHaveLength(8);

    const hist: ExamsResponse = (await app.inject({ url: '/api/exams', headers: authed(t) })).json();
    expect(hist.exams).toHaveLength(1);
    expect(hist.exams[0]).toMatchObject({ id: run.runId, module: 'DS', correct: 12, total: 20, grade: examGrade(0.6), durationSec: 600 });

    expect((await post(t, `/api/runs/${run.runId}/complete`, { answers: submitted })).statusCode).toBe(409);
    const other = await register('bob');
    const r2: RunStart = (await post(t, '/api/runs/exam', { module: 'DS' })).json();
    expect((await post(other, `/api/runs/${r2.runId}/complete`, { answers: answer(r2, 20) })).statusCode).toBe(403);

    await post(t, `/api/runs/${r2.runId}/complete`, { answers: answer(r2, 20) });
    const r3: RunStart = (await post(t, '/api/runs/exam', { module: 'DS' })).json();
    const third = (await post(t, `/api/runs/${r3.runId}/complete`, { answers: answer(r3, 20) })).json();
    expect(third.rewarded).toBe(false);
    expect(third.xp).toBe(0);
  });

  it('refuses modules without enough questions', async () => {
    const t = await register('anna');
    expect((await post(t, '/api/runs/exam', { module: 'ERA' })).statusCode).toBe(400);
  });

  it('supports configurable unitIds, question count and minutes and enforces reward conditions', async () => {
    const t = await register('anna');
    // 1) Weniger als 20 Fragen -> keine Belohnung
    const shortRun: RunStart = (await post(t, '/api/runs/exam', { module: 'DS', unitIds: ['ds-01'], questions: 10, minutes: 10 })).json();
    expect(shortRun.questions).toHaveLength(10);
    expect(shortRun.timeLimitSec).toBe(600);
    expect(shortRun.questions.every((q) => q.id.startsWith('ds-01-'))).toBe(true);
    const shortRes: RunResult = (await post(t, `/api/runs/${shortRun.runId}/complete`, { answers: answer(shortRun, 10), durationSec: 300 })).json();
    expect(shortRes.rewarded).toBe(false);
    expect(shortRes.xp).toBe(0);
    expect(shortRes.coins).toBe(0);
    expect(shortRes.topics).toEqual([{ unitId: 'ds-01', unitNumber: 1, unitTitle: 'Unit 1', correct: 10, total: 10 }]);

    // 2) 20 Fragen, aber Überzeit konfiguriert (60 Min statt 15 Min) -> keine Belohnung
    const longLimitRun: RunStart = (await post(t, '/api/runs/exam', { module: 'DS', questions: 20, minutes: 60 })).json();
    expect(longLimitRun.timeLimitSec).toBe(3600);
    const longLimitRes: RunResult = (await post(t, `/api/runs/${longLimitRun.runId}/complete`, { answers: answer(longLimitRun, 20), durationSec: 300 })).json();
    expect(longLimitRes.rewarded).toBe(false);
    expect(longLimitRes.xp).toBe(0);

    // 3) 20 Fragen mit normalem Limit, aber zu lange gebraucht -> keine Belohnung
    const slowRun: RunStart = (await post(t, '/api/runs/exam', { module: 'DS', questions: 20 })).json();
    db.update(quizRuns).set({ startedAt: Date.now() - 1_200_000 }).where(eq(quizRuns.id, slowRun.runId)).run();
    const slowRes: RunResult = (await post(t, `/api/runs/${slowRun.runId}/complete`, { answers: answer(slowRun, 20), durationSec: 1 })).json();
    expect(slowRes.rewarded).toBe(false);
    expect(slowRes.xp).toBe(0);

    // Ein verkürztes Zeitlimit bleibt maßgeblich; die Browserlaufzeit kann es nicht umgehen.
    const shortTimedRun: RunStart = (await post(t, '/api/runs/exam', { module: 'DS', questions: 20, minutes: 5 })).json();
    db.update(quizRuns).set({ startedAt: Date.now() - 311_000 }).where(eq(quizRuns.id, shortTimedRun.runId)).run();
    const shortTimedRes: RunResult = (await post(t, `/api/runs/${shortTimedRun.runId}/complete`, { answers: answer(shortTimedRun, 20), durationSec: 1 })).json();
    expect(shortTimedRes.rewarded).toBe(false);
    expect(shortTimedRes.xp).toBe(0);

    // 4) 30 Fragen mit normaler Zeit -> belohnt
    const bigRun: RunStart = (await post(t, '/api/runs/exam', { module: 'DS', questions: 30 })).json();
    expect(bigRun.questions).toHaveLength(30);
    expect(bigRun.timeLimitSec).toBe(30 * EXAM.secondsPerQuestion);
    const bigRes: RunResult = (await post(t, `/api/runs/${bigRun.runId}/complete`, { answers: answer(bigRun, 25), durationSec: 900 })).json();
    expect(bigRes.rewarded).toBe(true);
    expect(bigRes.xp).toBe(25 * EXAM.xpPerCorrect + EXAM.passBonusXp);

    const hist: ExamsResponse = (await app.inject({ url: '/api/exams', headers: authed(t) })).json();
    expect(hist.exams).toHaveLength(5);
    expect(hist.exams[0]!.id).toBe(bigRun.runId);
  });
});

describe('schwächen', () => {
  it('needs history, ranks concepts and serves recently wrong questions first', async () => {
    const t = await register('anna');
    expect((await post(t, '/api/runs/weak')).statusCode).toBe(400);
    const unit = makeUnit('DS', 1);
    await post(t, `/api/levels/ds-01-l1/complete`, { answers: answersFor(unit, 0, 5) });

    const m: MasteryResponse = (await app.inject({ url: '/api/mastery', headers: authed(t) })).json();
    const ds = m.modules.find((x) => x.id === 'DS')!;
    expect(ds.concepts[0]).toMatchObject({ concept: 'K', answered: 8, correct: 3, level: 'weak', wrongCount: 5, uncertain: true });
    expect(typeof ds.concepts[0]!.lastWrong).toBe('boolean');
    expect(ds.concepts[0]!.lastAnsweredAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const run: RunStart = (await post(t, '/api/runs/weak', { module: 'DS' })).json();
    const wrongIds = unit.levels[0]!.questions.slice(0, 5).map((q) => q.id);
    expect(run.questions.map((q) => q.id)).toEqual(expect.arrayContaining(wrongIds));
    expect((await post(t, `/api/runs/${run.runId}/complete`, { answers: answer(run, 1).slice(0, 2) })).statusCode).toBe(400); // unvollständig

    await post(t, `/api/runs/${run.runId}/complete`, { answers: answer(run, run.questions.length) });
    const boxes = db.select().from(reviewItems).where(eq(reviewItems.userId, user('anna').id)).all();
    expect(boxes.filter((b) => wrongIds.includes(b.questionId)).every((b) => b.box === 2)).toBe(true);
  });

  it('never treats a 100% concept as weakness and returns no_weakness', async () => {
    const t = await register('anna');
    const unit = makeUnit('DS', 1);
    await post(t, '/api/levels/ds-01-l1/complete', { answers: answersFor(unit, 0, 0) });

    const m: MasteryResponse = (await app.inject({ url: '/api/mastery', headers: authed(t) })).json();
    const k = m.modules.find((x) => x.id === 'DS')!.concepts[0]!;
    expect(k).toMatchObject({ concept: 'K', answered: 8, correct: 8, score: 1, level: 'strong', lastWrong: false, wrongCount: 0, uncertain: false });

    const res = await post(t, '/api/runs/weak', { module: 'DS' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('no_weakness');
  });

  it('marks a concept as uncertain when the latest answer was wrong and excludes strong concepts from focus', async () => {
    const unit = makeUnit('DS', 1);
    // Zwei Konzepte: "Stark" in L1 (100% richtig) und "Wackelig" in L2 (9/10 richtig, letzte falsch!)
    unit.levels[0]!.questions.forEach((q) => {
      q.concepts = ['Stark'];
    });
    unit.levels[1]!.questions.forEach((q) => {
      q.concepts = ['Wackelig'];
    });
    importUnit(db, unit);

    const t = await register('anna');
    await post(t, '/api/levels/ds-01-l1/complete', { answers: answersFor(unit, 0, 0) });
    await post(t, '/api/levels/ds-01-l2/complete', { answers: answersFor(unit, 1, 0) });
    // Letzte Antwort zu "Wackelig" ist falsch (9/10 = 90%, aber lastWrong = true)
    const uid = user('anna').id;
    db.insert(answers).values({ userId: uid, questionId: 'ds-01-l2-q01', correct: false, context: 'level', createdAt: Date.now() + 1000 }).run();

    const m: MasteryResponse = (await app.inject({ url: '/api/mastery', headers: authed(t) })).json();
    const concepts = m.modules.find((x) => x.id === 'DS')!.concepts;
    expect(concepts.find((c) => c.concept === 'Stark')).toMatchObject({ uncertain: false, lastWrong: false, wrongCount: 0 });
    expect(concepts.find((c) => c.concept === 'Wackelig')).toMatchObject({ uncertain: true, lastWrong: true, wrongCount: 1 });

    const run: RunStart = (await post(t, '/api/runs/weak', { module: 'DS' })).json();
    expect(run.questions.every((q) => q.concepts.includes('Wackelig'))).toBe(true);
    expect(run.questions.some((q) => q.concepts.includes('Stark'))).toBe(false);
  });
});

describe('freies training (custom runs)', () => {
  it('filters questions by unit, concept, type and difficulty without awarding XP, coins or streak', async () => {
    const unit = makeUnit('DS', 1, { bonus: true });
    unit.levels[0]!.questions[0]!.concepts = ['Graphen'];
    unit.levels[0]!.questions[0]!.difficulty = 4;
    unit.levels[0]!.questions[1]!.concepts = ['Graphen'];
    unit.levels[0]!.questions[1]!.difficulty = 4;
    importUnit(db, unit);

    const t = await register('anna');
    // Schätzfragen (aus Praxis-Level) per type-Filter + count
    const estRun: RunStart = (await post(t, '/api/runs/custom', { module: 'DS', unitIds: ['ds-01'], types: ['estimate'], count: 5 })).json();
    expect(estRun.kind).toBe('custom');
    expect(estRun.questions).toHaveLength(1);
    expect(estRun.questions[0]!.type).toBe('estimate');

    // Normales freies Training mit Filter
    const runRes = await post(t, '/api/runs/custom', { module: 'DS', unitIds: ['ds-01'], types: ['single'], difficulty: 2, count: 6 });
    expect(runRes.statusCode).toBe(200);
    const run: RunStart = runRes.json();
    expect(run.kind).toBe('custom');
    expect(run.questions).toHaveLength(6);
    expect(run.questions.every((q) => q.id.startsWith('ds-01-') && q.type === 'single' && q.difficulty === 2)).toBe(true);
    expect((await post(t, `/api/v2/questions/${run.questions[0]!.id}/check`, { selected: ['b'] })).statusCode).toBe(403);

    const done: RunResult = (await post(t, `/api/runs/${run.runId}/complete`, { answers: answer(run, 4) })).json();
    expect(done).toMatchObject({ kind: 'custom', rewarded: false, xp: 0, coins: 0, streak: 0, streakIncreased: false, correctFirstTry: 4, total: 6 });
    expect(user('anna')).toMatchObject({ xp: 0, coins: 0, streak: 0 });
    expect(db.select().from(answers).where(eq(answers.userId, user('anna').id)).all().every((a) => a.context === 'custom')).toBe(true);
    expect(db.select().from(reviewItems).where(eq(reviewItems.userId, user('anna').id)).all()).toHaveLength(2);

    // Validierung und leere Auswahl
    expect((await post(t, '/api/runs/custom', { module: 'DS', count: 3 })).statusCode).toBe(400);
    expect((await post(t, '/api/runs/custom', { module: 'DS', concepts: ['Unbekannt'] })).statusCode).toBe(400);
  });
});

describe('duelle', () => {
  it('keeps new duel answer keys hidden until submission', async () => {
    const host = await register('safehost');
    await register('safeguest');
    const duel = (await post(host, '/api/duels', { opponent: 'safeguest', module: 'DS' })).json();
    const run: RunStart = (await post(host, `/api/v2/duels/${duel.id}/play`)).json();

    expect(run.questions[0]).not.toHaveProperty('correct');
    expect(run.questions[0]).not.toHaveProperty('explanation');
    expect((await post(host, `/api/v2/questions/${run.questions[0]!.id}/check`, { selected: ['b'] })).statusCode).toBe(403);
  });

  it('loads duel profiles and runs with a fixed number of queries', async () => {
    const host = await register('duelhost');
    await register('duelguest1');
    await register('duelguest2');
    await post(host, '/api/duels', { opponent: 'duelguest1', module: 'DS' });
    await post(host, '/api/duels', { opponent: 'duelguest2', module: 'DS' });

    let selects = 0;
    const trackedDb = new Proxy(db, {
      get(target, property) {
        const value = Reflect.get(target, property, target);
        if (property !== 'select') return value;
        return (...args: unknown[]) => {
          selects += 1;
          return Reflect.apply(value, target, args);
        };
      },
    }) as DB;
    const response = listDuels(trackedDb, user('duelhost') as Parameters<typeof listDuels>[1]);

    expect(selects).toBe(3);
    expect(response.duels).toHaveLength(2);
    expect(response.opponents.map((opponent) => opponent.username).sort()).toEqual(['duelguest1', 'duelguest2']);
  });

  it('hides the score until you played, decides by correct answers and pays the winner', async () => {
    const a = await register('anna');
    const b = await register('bob');
    expect((await post(a, '/api/duels', { opponent: 'anna', module: 'DS' })).statusCode).toBe(400);
    const duel = (await post(a, '/api/duels', { opponent: 'bob', module: 'DS' })).json();
    expect(duel).toMatchObject({ status: 'open', challengedByMe: true, questionCount: DUEL.questions });

    const runA: RunStart = (await post(a, `/api/duels/${duel.id}/play`)).json();
    expect(runA.questions).toHaveLength(DUEL.questions);
    await post(a, `/api/runs/${runA.runId}/complete`, { answers: answer(runA, 8), durationSec: 90 });
    expect((await post(a, `/api/duels/${duel.id}/play`)).statusCode).toBe(409);

    const forBob = (await app.inject({ url: '/api/duels', headers: authed(b) })).json();
    expect(forBob.duels[0].them).toEqual({ played: true, correct: null, durationSec: null });
    expect(forBob.opponents.map((o: { username: string }) => o.username)).toEqual(['anna']);

    const coinsBefore = user('anna').coins;
    const runB: RunStart = (await post(b, `/api/duels/${duel.id}/play`)).json();
    expect(runB.questions.map((q) => q.id)).toEqual(runA.questions.map((q) => q.id));
    const res = (await post(b, `/api/runs/${runB.runId}/complete`, { answers: answer(runB, 6), durationSec: 60 })).json();
    expect(res.duel).toMatchObject({ status: 'done', winner: 'them', me: { correct: 6 }, them: { correct: 8 } });
    expect(user('anna').coins).toBe(coinsBefore + DUEL.winCoins);
  });

  it('can be declined and expires in favour of whoever played', async () => {
    const a = await register('anna');
    const b = await register('bob');
    const d1 = (await post(a, '/api/duels', { opponent: 'bob', module: 'DS' })).json();
    expect((await post(a, `/api/duels/${d1.id}/decline`)).statusCode).toBe(404); // nur die herausgeforderte Person
    expect((await post(b, `/api/duels/${d1.id}/decline`)).statusCode).toBe(200);
    expect((await post(b, `/api/duels/${d1.id}/play`)).statusCode).toBe(409);

    const d2 = (await post(a, '/api/duels', { opponent: 'bob', module: 'DS' })).json();
    const run: RunStart = (await post(a, `/api/duels/${d2.id}/play`)).json();
    await post(a, `/api/runs/${run.runId}/complete`, { answers: answer(run, 3) });
    expireDuels(db, Date.now() + (DUEL.expiresHours + 1) * 3600_000);
    expect(db.select().from(duels).where(eq(duels.id, d2.id)).get()).toMatchObject({ status: 'done', winnerId: user('anna').id });
  });
});

describe('tagesaufgaben', () => {
  it('always includes the XP quest, tracks progress and pays out exactly once', async () => {
    const t = await register('anna');
    const id = user('anna').id;
    const q0 = (await app.inject({ url: '/api/quests', headers: authed(t) })).json();
    expect(q0.quests.map((q: { id: string }) => q.id)).toEqual(pickQuests(id, q0.day).map((q) => q.id));
    expect(q0.quests[0]).toMatchObject({ id: 'xp', progress: 0, done: false });
    expect((await post(t, '/api/quests/xp/claim')).statusCode).toBe(400);

    const unit = makeUnit('DS', 1);
    for (const [i, l] of ['ds-01-l1', 'ds-01-l2'].entries()) await post(t, `/api/levels/${l}/complete`, { answers: answersFor(unit, i) });
    const before = user('anna').coins;
    const q1 = (await post(t, '/api/quests/xp/claim')).json();
    expect(q1.quests[0]).toMatchObject({ id: 'xp', done: true, claimed: true });
    expect(user('anna').coins).toBe(before + 10);
    expect((await post(t, '/api/quests/xp/claim')).statusCode).toBe(409);
    expect((await post(t, '/api/quests/nope/claim')).statusCode).toBe(404);
    expect(db.select().from(reviewItems).where(and(eq(reviewItems.userId, id))).all()).toHaveLength(0);
  });
});

describe('ios live update', () => {
  it('records failed updates from the app as admin notification', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/app/diag', headers: { origin: 'capacitor://localhost' }, payload: { version: 'abc', stage: 'download', error: 'Checksum required' } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('capacitor://localhost');
    const { adminNotifications } = await import('../src/db/schema.ts');
    expect(db.select().from(adminNotifications).all().at(-1)).toMatchObject({ level: 'warn', body: 'App-Version abc: Checksum required' });
  });
});
