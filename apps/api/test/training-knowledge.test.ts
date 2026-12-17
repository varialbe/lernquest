import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  Unit,
  type FreeLevelRewardResponse,
  type KnowledgeEntryQuestionsResponse,
  type KnowledgeModuleResponse,
  type PathResponse,
  type QuestionFoundationsResponse,
  type TrainingNextResponse,
} from '@lernquest/shared';
import { buildApp } from '../src/app.ts';
import { importUnit } from '../src/content/import.ts';
import { openDb, type DB } from '../src/db/index.ts';
import { answers, cardItems, invites, levelProgress, reviewItems, users } from '../src/db/schema.ts';
import { ROOT } from '../src/env.ts';
import { normalizeTerm, termMatchKeys } from '../src/lib/knowledge.ts';
import { answersFor, grantTestModules, makeUnit, testDb } from './helpers.ts';

let db: DB;
let app: FastifyInstance;

beforeEach(async () => {
  process.env.KNOWLEDGE_DIR = resolve(ROOT, 'wissen');
  delete process.env.CONTENT_DIR;
  db = testDb();
  app = await buildApp(db);
});

async function register(username: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    headers: { 'accept-language': 'de' },
    payload: {
      inviteCode: 'LQ-TEST-CODE',
      username,
      email: `${username}@test.local`,
      displayName: username,
      password: 'geheim1234',
      acceptPrivacy: true,
    },
  });
  grantTestModules(db, username);
  return res.json().token as string;
}

const authed = (token: string) => ({ authorization: `Bearer ${token}` });
const user = (username: string) => db.select().from(users).where(eq(users.username, username)).get()!;

describe('freies üben', () => {
  it('allows any existing level regardless of lock, saves answers(free) & reviews without changing progress/XP/coins', async () => {
    const token = await register('anna');
    // Normaler Zugriff auf ds-02-l1 ist gesperrt
    expect((await app.inject({ url: '/api/levels/ds-02-l1', headers: authed(token) })).statusCode).toBe(403);

    // Freies Üben erlaubt ds-02-l1 trotzdem
    const freeGet = await app.inject({ url: '/api/free/levels/ds-02-l1', headers: authed(token) });
    expect(freeGet.statusCode).toBe(200);
    expect(freeGet.json().level.id).toBe('ds-02-l1');
    expect(freeGet.json().questions).toHaveLength(8);

    const unit2 = makeUnit('DS', 2);
    const res = await app.inject({
      method: 'POST',
      url: '/api/free/levels/ds-02-l1/complete',
      headers: authed(token),
      payload: { answers: answersFor(unit2, 0, 3) },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<FreeLevelRewardResponse>();
    expect(body).toMatchObject({
      free: true,
      correctFirstTry: 5,
      total: 8,
      xp: 0,
      coins: 0,
      streak: 0,
      streakIncreased: false,
      dailyGoalReached: false,
      unlocked: [],
      newAchievements: [],
    });
    expect(body.review).toHaveLength(8);
    expect(body.review.filter((r) => !r.correct)).toHaveLength(3);

    // Kein Fortschritt, keine XP/Coins, Level bleibt gesperrt
    const uid = user('anna').id;
    expect(user('anna')).toMatchObject({ xp: 0, coins: 0, streak: 0 });
    expect(db.select().from(levelProgress).where(eq(levelProgress.userId, uid)).all()).toHaveLength(0);
    expect(db.select().from(answers).where(eq(answers.userId, uid)).all().every((a) => a.context === 'free')).toBe(true);
    expect(db.select().from(reviewItems).where(eq(reviewItems.userId, uid)).all()).toHaveLength(3);

    const path = (await app.inject({ url: '/api/path', headers: authed(token) })).json<PathResponse>();
    const ds2 = path.modules.find((m) => m.id === 'DS')!.units[1]!;
    expect(ds2.levels[0]!.status).toBe('locked');
    expect(ds2.levels[0]!.stars).toBe(0);

    expect((await app.inject({ url: '/api/free/levels/ds-99-l1', headers: authed(token) })).statusCode).toBe(404);
  });
});

describe('empfehlung (/api/training/next)', () => {
  it('deterministically recommends continue -> review -> weak -> cards -> explore from real user data', async () => {
    const token = await register('anna');
    const uid = user('anna').id;

    // 1. Neuer Nutzer -> nächstes offenes Level (continue)
    const n1 = (await app.inject({ url: '/api/training/next', headers: authed(token) })).json<TrainingNextResponse>();
    expect(n1).toMatchObject({
      kind: 'continue',
      module: 'DS',
      count: 8,
      evidence: null,
      href: '/level/ds-01-l1',
    });

    // 2. Level mit Fehlern gespielt -> fällige Wiederholungen (review)
    const unit1 = makeUnit('DS', 1);
    await app.inject({
      method: 'POST',
      url: '/api/levels/ds-01-l1/complete',
      headers: authed(token),
      payload: { answers: answersFor(unit1, 0, 4) },
    });
    const n2 = (await app.inject({ url: '/api/training/next', headers: authed(token) })).json<TrainingNextResponse>();
    expect(n2).toMatchObject({
      kind: 'review',
      module: 'DS',
      count: 4,
      evidence: null,
      href: '/practice',
    });

    // 3. Wiederholungen in die Zukunft verschoben, aber Konzept weiterhin unsicher -> weak mit evidence
    db.update(reviewItems).set({ dueDay: '2099-01-01' }).where(eq(reviewItems.userId, uid)).run();
    const n3 = (await app.inject({ url: '/api/training/next', headers: authed(token) })).json<TrainingNextResponse>();
    expect(n3).toMatchObject({
      kind: 'weak',
      module: 'DS',
      concept: 'K',
      evidence: { correct: 4, answered: 8 },
      href: '/weak/DS',
    });

    // 4. Konzept auf >= 85% verbessert -> fällige Karteikarte (cards)
    for (let i = 0; i < 6; i++) {
      db.insert(answers).values({ userId: uid, questionId: 'ds-01-l1-q01', correct: true, context: 'level', createdAt: Date.now() + i }).run();
    }
    db.insert(cardItems)
      .values({ userId: uid, entryId: 'ds-01-k01', unitId: 'ds-01', module: 'DS', box: 1, dueDay: '2020-01-01', reviews: 1, lapses: 1 })
      .run();
    const n4 = (await app.inject({ url: '/api/training/next', headers: authed(token) })).json<TrainingNextResponse>();
    expect(n4).toMatchObject({
      kind: 'cards',
      module: 'DS',
      count: 1,
      evidence: null,
      href: '/karten?m=DS',
    });

    // 5. Alle Pfad-Level abgeschlossen, keine offenen Karten -> explore
    db.delete(cardItems).where(eq(cardItems.userId, uid)).run();
    const unit2 = makeUnit('DS', 2);
    for (const [idx, lvl] of unit1.levels.entries()) {
      if (idx === 0) continue;
      await app.inject({ method: 'POST', url: `/api/levels/${lvl.id}/complete`, headers: authed(token), payload: { answers: answersFor(unit1, idx) } });
    }
    for (const [idx, lvl] of unit2.levels.entries()) {
      await app.inject({ method: 'POST', url: `/api/levels/${lvl.id}/complete`, headers: authed(token), payload: { answers: answersFor(unit2, idx) } });
    }
    const n5 = (await app.inject({ url: '/api/training/next', headers: authed(token) })).json<TrainingNextResponse>();
    expect(n5.kind).toBe('explore');
    expect(n5.module).toBe('DS');
    expect(n5.evidence).toBeNull();
  });
});

describe('grundlagenfragen & wissensstand (echte inhalte)', () => {
  it('normalizes terms honestly without guessing', () => {
    expect(normalizeTerm('Natürliche Zahlen $\\mathbb{N}_0$')).toBe('natuerliche zahlen n 0');
    expect(normalizeTerm('Natuerliche Zahlen \\mathbb N_0')).toBe('natuerliche zahlen n 0');
    expect(termMatchKeys('Gerichteter Graph (Digraph)')).toEqual(
      expect.arrayContaining(['gerichteter graph digraph', 'gerichteter graph', 'digraph']),
    );
    expect(termMatchKeys('Befehlssatzarchitektur (Instruction Set Architecture, ISA)')).toEqual(
      expect.arrayContaining(['befehlssatzarchitektur', 'instruction set architecture', 'isa']),
    );
  });

  it('returns foundations for ds-15-l3-q07, matching entry questions and efficient entryStates', async () => {
    process.env.KNOWLEDGE_DIR = resolve(ROOT, 'wissen');
    const realDb = openDb(':memory:');
    realDb.insert(invites).values({ code: 'LQ-TEST-CODE', maxUses: 100 }).run();
    const unit15 = Unit.parse(JSON.parse(readFileSync(resolve(ROOT, 'content/ds/15-gerichtete-graphen-und-wege.json'), 'utf8')));
    importUnit(realDb, unit15);
    const realApp = await buildApp(realDb);

    const reg = await realApp.inject({
      method: 'POST',
      url: '/api/auth/register',
      headers: { 'accept-language': 'de' },
      payload: {
        inviteCode: 'LQ-TEST-CODE',
        username: 'student',
        email: 's@test.local',
        displayName: 'Student',
        password: 'geheim1234',
        acceptPrivacy: true,
      },
    });
    grantTestModules(realDb, 'student', ['DS']);
    const token = reg.json().token as string;
    const h = authed(token);

    // Frage ds-15-l3-q07 ist auch für neuen Nutzer (Level noch gesperrt) abrufbar
    const f0Res = await realApp.inject({ url: '/api/questions/ds-15-l3-q07/foundations', headers: h });
    expect(f0Res.statusCode).toBe(200);
    const f0 = f0Res.json<QuestionFoundationsResponse>();
    expect(f0.module).toBe('DS');
    expect(f0.entries.map((e) => ({ id: e.id, term: e.term, relation: e.relation }))).toEqual([
      { id: 'ds-15-k19', term: 'Distanz', relation: 'concept' },
      { id: 'ds-15-k16', term: 'Gerichteter Pfad', relation: 'concept' },
      { id: 'ds-15-k04', term: 'Gerichtete Kante', relation: 'prerequisite' },
    ]);
    expect(f0.entries.every((e) => e.state === 'untested' && e.correct === 0 && e.answered === 0 && e.unitNumber === 15)).toBe(true);

    // Wissensstand anfangs leer
    const k0 = (await realApp.inject({ url: '/api/knowledge/ds', headers: h })).json<KnowledgeModuleResponse>();
    expect(k0.entryStates).toEqual({});

    // Passende Fragen zum Eintrag "Distanz" (ds-15-k19) und Klammerzusatz "Gerichteter Graph (Digraph)" (ds-15-k02)
    const eqRes = await realApp.inject({ url: '/api/knowledge/ds/entry/ds-15-k19/questions?limit=3', headers: h });
    expect(eqRes.statusCode).toBe(200);
    const eqBody = eqRes.json<KnowledgeEntryQuestionsResponse>();
    expect(eqBody.entryId).toBe('ds-15-k19');
    expect(eqBody.questions.length).toBeGreaterThan(0);
    expect(eqBody.questions.length).toBeLessThanOrEqual(3);
    expect(eqBody.questions.every((q) => q.concepts.includes('Distanz'))).toBe(true);

    // Eintrag ohne passende Fragen in importierter Unit -> leere Liste (nicht raten)
    const emptyEq = (await realApp.inject({ url: '/api/knowledge/ds/entry/ds-15-k01/questions?limit=3', headers: h })).json<KnowledgeEntryQuestionsResponse>();
    expect(Array.isArray(emptyEq.questions)).toBe(true);
    expect(emptyEq.questions.every((q) => q.concepts.some((c) => termMatchKeys(c).includes('kontrollflussgraph')))).toBe(true);

    // ds-15-l3-q07 im freien Üben falsch beantworten -> Distanz & Gerichteter Pfad werden 'uncertain'
    const l3 = unit15.levels[2]!;
    const submitted = l3.questions.map((q) => ({
      questionId: q.id,
      selected: q.id === 'ds-15-l3-q07' ? ['a'] : q.correct,
    }));
    await realApp.inject({ method: 'POST', url: '/api/free/levels/ds-15-l3/complete', headers: h, payload: { answers: submitted } });

    // Karteikarte für Voraussetzung ds-15-k04 als gewusst markieren -> 'known' (source 'cards')
    await realApp.inject({ method: 'POST', url: '/api/cards/review', headers: h, payload: { entryId: 'ds-15-k04', known: true } });
    // Karteikarte für ds-15-k19 zusätzlich üben -> source 'both'
    await realApp.inject({ method: 'POST', url: '/api/cards/review', headers: h, payload: { entryId: 'ds-15-k19', known: true } });

    const f1 = (await realApp.inject({ url: '/api/questions/ds-15-l3-q07/foundations', headers: h })).json<QuestionFoundationsResponse>();
    expect(f1.entries.find((e) => e.id === 'ds-15-k19')).toMatchObject({ state: 'uncertain', relation: 'concept' });
    expect(f1.entries.find((e) => e.id === 'ds-15-k16')).toMatchObject({ state: 'uncertain', relation: 'concept' });
    expect(f1.entries.find((e) => e.id === 'ds-15-k04')).toMatchObject({ state: 'known', relation: 'prerequisite', correct: 1, answered: 1 });

    const k1 = (await realApp.inject({ url: '/api/knowledge/ds', headers: h })).json<KnowledgeModuleResponse>();
    expect(k1.entryStates?.['ds-15-k19']).toMatchObject({ state: 'uncertain', source: 'both' });
    expect(k1.entryStates?.['ds-15-k16']).toMatchObject({ state: 'uncertain', source: 'answers' });
    expect(k1.entryStates?.['ds-15-k04']).toMatchObject({ state: 'known', source: 'cards', correct: 1, answered: 1 });
    // Unberührte Einträge tauchen nicht in entryStates auf
    expect(k1.entryStates?.['ds-15-k21']).toBeUndefined();
  });
});
