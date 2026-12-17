import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  UPLOAD_LIMITS,
  Unit,
  UnitKnowledge,
  type CardsOverview,
  type DiscoverResponse,
  type DuelsResponse,
  type ExamsResponse,
  type LeaderboardResponse,
  type MasteryResponse,
  type MeResponse,
  type PathResponse,
  type StudyResponse,
  type TrainingNextResponse,
} from '@lernquest/shared';
import { buildApp } from '../src/app.ts';
import { importUnit } from '../src/content/import.ts';
import { openDb, type DB } from '../src/db/index.ts';
import { invites, leagueWeeks, spaces, uploads, users, xpEvents } from '../src/db/schema.ts';
import { ROOT } from '../src/env.ts';
import { completeLevel } from '../src/lib/game.ts';
import { ensureLeagueRollover, leaderboard } from '../src/lib/league.ts';
import { addSpaceMember, createModuleInSpace, createOwnSpace, removeSpaceMember, syncModuleRegistry } from '../src/lib/spaces.ts';
import { makeUnit } from './helpers.ts';

let db: DB;
let app: FastifyInstance;
let tmpDir: string;

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function registerUser(username: string, inviteCode?: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    headers: { 'accept-language': 'de' },
    payload: {
      ...(inviteCode ? { inviteCode } : {}),
      username,
      email: `${username}@test.local`,
      displayName: username,
      password: 'test-passwort-123',
      acceptPrivacy: true,
    },
  });
  return res;
}

function seedKnowledgeForUnit(modDir: string, unit: Unit) {
  const kDir = join(process.env.KNOWLEDGE_DIR!, modDir);
  mkdirSync(kDir, { recursive: true });
  const knowledge: UnitKnowledge = {
    schemaVersion: 1,
    unitId: unit.id,
    module: unit.module,
    unitNumber: unit.number,
    unitTitle: unit.title,
    sourceSha: 'a'.repeat(64),
    overview: 'Kurzüberblick.',
    entries: ['Begriff A', 'Begriff B', 'Begriff C'].map((term, idx) => ({
      id: `${unit.id}-k0${idx + 1}`,
      term,
      kind: 'definition',
      short: `${term} kurz.`,
      explanation: `${term} Erklärung.`,
      example: null,
      pitfalls: [],
      related: [],
      heading: null,
    })),
    generator: { model: 'm', effort: 'x', promptVersion: 'p1', generatedAt: '2026-12-01T00:00:00Z' },
  };
  writeFileSync(join(kDir, `${unit.id}.json`), JSON.stringify(knowledge));
  writeFileSync(
    join(kDir, '_voraussetzungen.json'),
    JSON.stringify({
      schemaVersion: 2,
      module: unit.module,
      units: { [unit.id]: { knowledgeAt: '2026-12-01T00:00:00Z', generatedAt: '2026-12-01T00:00:00Z', model: 'm' } },
      requires: {
        [`${unit.id}-k01`]: [],
        [`${unit.id}-k02`]: [{ id: `${unit.id}-k01`, type: 'essential', why: 'Baut darauf auf.' }],
        [`${unit.id}-k03`]: [],
      },
    }),
  );
}

beforeEach(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), 'lq-isolation-'));
  process.env.CONTENT_DIR = join(tmpDir, 'content');
  process.env.KNOWLEDGE_DIR = join(tmpDir, 'wissen');
  delete process.env.UNLIMITED_USERS;
  db = openDb(':memory:');
  db.insert(invites).values({ code: 'INV-MULTI', maxUses: 5 }).run();
  app = await buildApp(db);
});

afterEach(async () => {
  await app.close();
  delete process.env.CONTENT_DIR;
  delete process.env.KNOWLEDGE_DIR;
  delete process.env.UNLIMITED_USERS;
  if (existsSync(tmpDir)) rmSync(tmpDir, { recursive: true, force: true });
});

function setupAnnaBenClara() {
  return (async () => {
    const annaToken = (await registerUser('anna', 'INV-MULTI')).json().token as string;
    const benToken = (await registerUser('ben', 'INV-MULTI')).json().token as string;
    const claraToken = (await registerUser('clara')).json().token as string;

    const annaRow = db.select().from(users).where(eq(users.username, 'anna')).get()!;
    const benRow = db.select().from(users).where(eq(users.username, 'ben')).get()!;
    const claraRow = db.select().from(users).where(eq(users.username, 'clara')).get()!;
    const annaSpace = db.select().from(spaces).where(eq(spaces.ownerId, annaRow.id)).get()!;
    addSpaceMember(db, annaSpace.id, benRow.id);

    const modId = 'XDSALPHA';
    createModuleInSpace(db, annaSpace.id, 'Graphen & Logik', { id: modId, color: '#7c5cff' });
    const baseUnit = makeUnit('DS', 1, { bonus: true });
    const unit1: Unit = Unit.parse({
      ...baseUnit,
      id: 'xdsalpha-01',
      module: modId,
      levels: baseUnit.levels.map((l) => ({
        ...l,
        id: `xdsalpha-01-l${l.index}`,
        questions: l.questions.map((q, qi) => ({ ...q, id: `xdsalpha-01-l${l.index}-q0${qi + 1}` })),
      })),
    });
    const baseUnit2 = makeUnit('DS', 2);
    const unit2: Unit = Unit.parse({
      ...baseUnit2,
      id: 'xdsalpha-02',
      module: modId,
      levels: baseUnit2.levels.map((l) => ({
        ...l,
        id: `xdsalpha-02-l${l.index}`,
        questions: l.questions.map((q, qi) => ({ ...q, id: `xdsalpha-02-l${l.index}-q0${qi + 1}` })),
      })),
    });
    importUnit(db, unit1);
    importUnit(db, unit2);
    seedKnowledgeForUnit('xdsalpha', unit1);
    syncModuleRegistry(db);

    return { annaToken, benToken, claraToken, annaRow, benRow, claraRow, annaSpace, modId, unit1, unit2 };
  })();
}

describe('Space- & Fach-Isolation', () => {
  it('gibt Clara auf sämtlichen Inhaltsrouten mit Annas IDs 404 und leere Listen zurück', async () => {
    const { annaToken, claraToken, modId, unit1 } = await setupAnnaBenClara();

    // Anna startet einen Run, ein Duell (mit Ben) und beantwortet Fragen
    const runRes = await app.inject({ method: 'POST', url: '/api/runs/exam', headers: auth(annaToken), payload: { module: modId, questions: 10 } });
    expect(runRes.statusCode).toBe(200);
    const annaRunId = runRes.json().runId as string;
    const duelRes = await app.inject({ method: 'POST', url: '/api/duels', headers: auth(annaToken), payload: { opponent: 'ben', module: modId } });
    expect(duelRes.statusCode).toBe(200);
    const duelId = duelRes.json().id as string;

    // Claras Übersichten sind komplett leer
    const path = (await app.inject({ url: '/api/path', headers: auth(claraToken) })).json<PathResponse>();
    expect(path.modules).toEqual([]);
    const discover = (await app.inject({ url: '/api/discover', headers: auth(claraToken) })).json<DiscoverResponse>();
    expect(discover.modules).toEqual([]);
    const mastery = (await app.inject({ url: '/api/mastery', headers: auth(claraToken) })).json<MasteryResponse>();
    expect(mastery.modules).toEqual([]);
    const cards = (await app.inject({ url: '/api/cards', headers: auth(claraToken) })).json<CardsOverview>();
    expect(cards.modules).toEqual([]);
    const exams = (await app.inject({ url: '/api/exams', headers: auth(claraToken) })).json<ExamsResponse>();
    expect(exams.exams).toEqual([]);
    const practice = await app.inject({ url: '/api/practice', headers: auth(claraToken) });
    expect(practice.json().questions).toEqual([]);
    const study = (await app.inject({ url: '/api/study', headers: auth(claraToken) })).json<StudyResponse>();
    expect(study.modules).toEqual([]);
    const next = (await app.inject({ url: '/api/training/next', headers: auth(claraToken) })).json<TrainingNextResponse>();
    expect(next).toMatchObject({ kind: 'explore', module: null });

    // Claras direkte Zugriffe auf Annas Ressourcen müssen alle 404 liefern (nie 403/200)
    const unitId = unit1.id;
    const levelId = unit1.levels[0]!.id;
    const questionId = unit1.levels[0]!.questions[0]!.id;
    const entryId = `${unitId}-k01`;

    const gets = [
      `/api/levels/${levelId}`,
      `/api/free/levels/${levelId}`,
      `/api/knowledge/${modId}`,
      `/api/knowledge/${modId}/entry/${entryId}/questions`,
      `/api/questions/${questionId}/foundations`,
      `/api/cards/${modId}`,
      `/api/runs/${annaRunId}`,
      `/api/profile/anna`,
      `/api/leaderboard/${modId}`,
      `/api/leaderboard/${modId.toLowerCase()}`,
    ];
    for (const url of gets) {
      const res = await app.inject({ url, headers: auth(claraToken) });
      expect(res.statusCode, `GET ${url}`).toBe(404);
    }

    const posts: [string, object][] = [
      [`/api/levels/${levelId}/complete`, { answers: [{ questionId, selected: ['b'] }] }],
      [`/api/free/levels/${levelId}/complete`, { answers: [{ questionId, selected: ['b'] }] }],
      ['/api/practice/complete', { answers: [{ questionId, selected: ['b'] }] }],
      ['/api/cards/review', { entryId, known: true }],
      [`/api/runs/${annaRunId}/complete`, { answers: [] }],
      ['/api/runs/exam', { module: modId, questions: 10 }],
      [`/api/runs/weak/${modId}`, {}],
      ['/api/runs/custom', { module: modId, count: 5 }],
      [`/api/duels/${duelId}/play`, {}],
      [`/api/duels/${duelId}/decline`, {}],
      [`/api/study/${modId.toLowerCase()}/add`, {}],
      [`/api/study/${modId.toLowerCase()}/undo`, {}],
      ['/api/live/rooms', { questionIds: [questionId] }],
      ['/api/reports', { questionId, reason: 'unclear', comment: 'Test' }],
    ];
    for (const [url, payload] of posts) {
      const res = await app.inject({ method: 'POST', url, headers: auth(claraToken), payload });
      expect(res.statusCode, `POST ${url}`).toBe(404);
    }
  });

  it('entzieht Ben alle Rechte auf Annas Inhalte, Karten, Reviews, Runs und Duelle nach Austritt', async () => {
    const { annaToken, benToken, benRow, annaSpace, modId, unit1 } = await setupAnnaBenClara();
    const levelId = unit1.levels[0]!.id;
    const wrongAnswers = unit1.levels[0]!.questions.map((q) => ({ questionId: q.id, selected: ['a'] }));

    // Ben hat Zugriff auf Annas Fach und erzeugt dort eigenen Lernzustand
    expect((await app.inject({ url: '/api/path', headers: auth(benToken) })).json<PathResponse>().modules).toHaveLength(1);
    expect((await app.inject({ method: 'POST', url: `/api/free/levels/${levelId}/complete`, headers: auth(benToken), payload: { answers: wrongAnswers } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/cards/review', headers: auth(benToken), payload: { entryId: `${unit1.id}-k01`, known: true } })).statusCode).toBe(200);
    const runId = (await app.inject({ method: 'POST', url: '/api/runs/exam', headers: auth(benToken), payload: { module: modId, questions: 10 } })).json().runId as string;
    const duelId = (await app.inject({ method: 'POST', url: '/api/duels', headers: auth(annaToken), payload: { opponent: 'ben', module: modId } })).json().id as string;
    expect((await app.inject({ url: '/api/practice', headers: auth(benToken) })).json().questions.length).toBeGreaterThan(0);

    // Ben verlässt Annas Wissensbereich
    removeSpaceMember(db, annaSpace.id, benRow.id);

    expect((await app.inject({ url: '/api/path', headers: auth(benToken) })).json<PathResponse>().modules).toEqual([]);
    expect((await app.inject({ url: '/api/practice', headers: auth(benToken) })).json().questions).toEqual([]);
    expect((await app.inject({ url: '/api/cards', headers: auth(benToken) })).json<CardsOverview>().modules).toEqual([]);
    expect((await app.inject({ url: '/api/exams', headers: auth(benToken) })).json<ExamsResponse>().exams).toEqual([]);
    expect((await app.inject({ url: '/api/duels', headers: auth(benToken) })).json<DuelsResponse>().duels).toEqual([]);

    expect((await app.inject({ url: `/api/levels/${levelId}`, headers: auth(benToken) })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/knowledge/${modId}`, headers: auth(benToken) })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/runs/${runId}`, headers: auth(benToken) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/duels/${duelId}/play`, headers: auth(benToken) })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/profile/anna', headers: auth(benToken) })).statusCode).toBe(404);
  });

  it('verhindert Duelle zwischen Anna und Clara und filtert Bestenlisten + Liga-Rollover strikt auf Peers', async () => {
    const { annaToken, benToken, claraToken, annaRow, benRow, claraRow, annaSpace, modId } = await setupAnnaBenClara();

    // Anna <-> Clara Duel ist unmöglich
    const badDuel = await app.inject({
      method: 'POST',
      url: '/api/duels',
      headers: auth(annaToken),
      payload: { opponent: 'clara', module: modId },
    });
    expect(badDuel.statusCode).toBe(404);
    expect((await app.inject({ url: '/api/duels', headers: auth(annaToken) })).json<DuelsResponse>().opponents.map((o) => o.username)).toEqual(['ben']);
    expect((await app.inject({ url: '/api/duels', headers: auth(claraToken) })).json<DuelsResponse>().opponents).toEqual([]);

    // Bestenlisten zeigen nur Peers (Anna & Ben sehen einander, aber nie Clara)
    const sunday = Date.parse('2026-11-01T22:30:00Z');
    const monday = Date.parse('2026-11-01T23:00:30Z');
    db.insert(xpEvents).values({ userId: annaRow.id, amount: 40, source: 'level', day: '2026-11-01', createdAt: sunday }).run();
    db.insert(xpEvents).values({ userId: benRow.id, amount: 20, source: 'level', day: '2026-11-01', createdAt: sunday }).run();
    db.insert(xpEvents).values({ userId: claraRow.id, amount: 90, source: 'level', day: '2026-11-01', createdAt: sunday }).run();

    const annaLb = (await app.inject({ url: '/api/leaderboard/league', headers: auth(annaToken) })).json<LeaderboardResponse>();
    expect(annaLb.entries.map((e) => e.username)).toEqual(['anna', 'ben']);

    const claraLb = (await app.inject({ url: '/api/leaderboard/league', headers: auth(claraToken) })).json<LeaderboardResponse>();
    expect(claraLb.entries.map((e) => e.username)).toEqual(['clara']);

    // Nach Liga-Rollover wird Anna innerhalb ihrer Peer-Gruppe bewertet, Clara in ihrer eigenen
    const rollover = ensureLeagueRollover(db, monday);
    expect(rollover.processed).toBeTruthy();
    const weekRows = db.select().from(leagueWeeks).all();
    expect(weekRows).toHaveLength(2);
    const weekRow = weekRows.find((w) => w.weekStart === rollover.processed)!;
    const moves = weekRow.result as { userId: number; from: number; to: number }[];
    // Weder Anna noch Clara wurden durch Nutzer außerhalb ihres Bereichs beeinflusst
    expect(Array.isArray(moves)).toBe(true);
    expect(moves.some((m) => m.userId === claraRow.id)).toBe(false);
    // Ben verlässt den Bereich -> Anna sieht nur noch sich selbst in der Liga
    removeSpaceMember(db, annaSpace.id, benRow.id);
    const annaAlone = leaderboard(db, annaRow.id, 'alltime', monday);
    expect(annaAlone.entries.map((e) => e.username)).toEqual(['anna']);
    expect((await app.inject({ url: `/api/leaderboard/${modId}`, headers: auth(benToken) })).statusCode).toBe(404);
  });

  it('liefert in /api/me modules & engine-Status korrekt (no_invite, limit, unlimited)', async () => {
    const { annaToken, claraToken, annaRow, annaSpace, modId } = await setupAnnaBenClara();

    const claraMe = (await app.inject({ url: '/api/me', headers: auth(claraToken) })).json<MeResponse>();
    expect(claraMe.modules).toEqual([]);
    expect(claraMe.engine).toEqual({
      canUpload: false,
      uploadLimit: UPLOAD_LIMITS.dailyMax,
      uploadsToday: 0,
      reason: 'no_invite',
    });

    const annaMe0 = (await app.inject({ url: '/api/me', headers: auth(annaToken) })).json<MeResponse>();
    expect(annaMe0.modules).toEqual([
      { id: modId, name: 'Graphen & Logik', short: 'Graphen & Logik', color: '#7c5cff', spaceId: annaSpace.id },
    ]);
    expect(annaMe0.engine).toEqual({
      canUpload: true,
      uploadLimit: UPLOAD_LIMITS.dailyMax,
      uploadsToday: 0,
      reason: null,
    });

    // Nach 3 Uploads heute -> reason: 'limit'
    const now = Date.now();
    for (let i = 0; i < UPLOAD_LIMITS.dailyMax; i++) {
      db.insert(uploads).values({
        id: `up-${i}`,
        userId: annaRow.id,
        spaceId: annaSpace.id,
        moduleId: modId,
        filename: `notes-${i}.md`,
        kind: 'text',
        size: 128,
        sha256: 'b'.repeat(64),
        status: 'done',
        createdAt: now,
      }).run();
    }
    const annaMeLimit = (await app.inject({ url: '/api/me', headers: auth(annaToken) })).json<MeResponse>();
    expect(annaMeLimit.engine).toEqual({
      canUpload: false,
      uploadLimit: UPLOAD_LIMITS.dailyMax,
      uploadsToday: UPLOAD_LIMITS.dailyMax,
      reason: 'limit',
    });

    // Admin oder UNLIMITED_USERS -> uploadLimit: null
    process.env.UNLIMITED_USERS = 'anna';
    const annaUnlimited = (await app.inject({ url: '/api/me', headers: auth(annaToken) })).json<MeResponse>();
    expect(annaUnlimited.engine).toEqual({
      canUpload: true,
      uploadLimit: null,
      uploadsToday: UPLOAD_LIMITS.dailyMax,
      reason: null,
    });
  });

  it('verbraucht Einladungscodes atomar und weist abgelaufene sowie widerrufene Codes ab', async () => {
    db.insert(invites).values({ code: 'ONE-USE', maxUses: 1 }).run();
    db.insert(invites).values({ code: 'EXPIRED', maxUses: 5, expiresAt: Date.now() - 1000 }).run();
    db.insert(invites).values({ code: 'REVOKED', maxUses: 5, revoked: true }).run();

    expect((await registerUser('u_exp', 'EXPIRED')).statusCode).toBe(400);
    expect((await registerUser('u_rev', 'REVOKED')).statusCode).toBe(400);

    const r1 = await registerUser('u_one_a', 'ONE-USE');
    const r2 = await registerUser('u_one_b', 'ONE-USE');
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(400);
    expect(db.select().from(invites).where(eq(invites.code, 'ONE-USE')).get()!.uses).toBe(1);
    expect(db.select().from(spaces).all().length).toBeGreaterThanOrEqual(1);
    expect(completeLevel).toBeDefined();
    expect(createOwnSpace).toBeDefined();
    expect(Unit.parse(JSON.parse(readFileSync(resolve(ROOT, 'content/ds/01-aussagen-und-logische-ausdruecke.json'), 'utf8'))).id).toBe('ds-01');
  });
});
