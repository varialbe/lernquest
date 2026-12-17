import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { DUEL, moduleInfo, petStage, type DuelPlayer, type DuelsResponse, type DuelSummary, type ModuleId, type Question, type RunStart } from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { duels, questions, quizRuns, userPets, users } from '../db/schema.ts';
import { accessibleModuleIds, assertModule, peerIds, sharedModuleIds } from './access.ts';
import type { AuthUser } from './auth.ts';
import { badRequest, conflict, notFound } from './http.ts';
import { sendToUser } from './push.ts';
import { corePool, insertRun, stratified } from './runs.ts';

type DuelRow = typeof duels.$inferSelect;
type RunRow = typeof quizRuns.$inferSelect;
type PlayerIndex = Map<number, DuelPlayer>;
type SummaryIndex = { players: PlayerIndex; runsByDuel: Map<string, RunRow[]> };

function player(db: DB, userId: number): DuelPlayer {
  const u = db.select().from(users).where(eq(users.id, userId)).get()!;
  const pet = u.activePet ? db.select().from(userPets).where(and(eq(userPets.userId, u.id), eq(userPets.petId, u.activePet))).get() : undefined;
  return { username: u.username, displayName: u.displayName, pet: u.activePet, petStage: pet ? petStage(pet.xp) : 1, frame: u.frame };
}

const runsOf = (db: DB, duelId: string) => db.select().from(quizRuns).where(eq(quizRuns.duelId, duelId)).all();
const doneRun = (runs: RunRow[], userId: number) => runs.find((r) => r.userId === userId && r.completedAt);

/** Sieger: mehr richtige Antworten, bei Gleichstand die schnellere Zeit. */
function decide(a: RunRow, b: RunRow): number | null {
  if (a.correct !== b.correct) return (a.correct ?? 0) > (b.correct ?? 0) ? a.userId : b.userId;
  if (a.durationSec !== b.durationSec) return (a.durationSec ?? 1e9) < (b.durationSec ?? 1e9) ? a.userId : b.userId;
  return null;
}

export function summarize(db: DB, d: DuelRow, meId: number, index?: SummaryIndex): DuelSummary {
  const runs = index?.runsByDuel.get(d.id) ?? runsOf(db, d.id);
  const otherId = d.challengerId === meId ? d.opponentId : d.challengerId;
  const mine = doneRun(runs, meId);
  const theirs = doneRun(runs, otherId);
  const reveal = !!mine || d.status !== 'open';
  return {
    id: d.id,
    module: d.module as ModuleId,
    status: d.status,
    createdAt: new Date(d.createdAt).toISOString(),
    expiresAt: new Date(d.expiresAt).toISOString(),
    questionCount: d.questionIds.length,
    challengedByMe: d.challengerId === meId,
    opponent: index?.players.get(otherId) ?? player(db, otherId),
    me: { played: !!mine, correct: mine?.correct ?? null, durationSec: mine?.durationSec ?? null },
    them: { played: !!theirs, correct: reveal ? (theirs?.correct ?? null) : null, durationSec: reveal ? (theirs?.durationSec ?? null) : null },
    winner: d.status !== 'done' ? null : d.winnerId === null ? 'draw' : d.winnerId === meId ? 'me' : 'them',
  };
}

export function listDuels(db: DB, u: AuthUser, now = Date.now()): DuelsResponse {
  const since = now - 14 * 24 * 3600_000;
  const peers = new Set(peerIds(db, u.id));
  const allowedMods = new Set(accessibleModuleIds(db, u.id));
  const allRows = db
    .select()
    .from(duels)
    .where(and(or(eq(duels.challengerId, u.id), eq(duels.opponentId, u.id)), or(eq(duels.status, 'open'), sql`${duels.createdAt} >= ${since}`)))
    .orderBy(desc(duels.createdAt))
    .limit(40)
    .all();
  const rows = allRows.filter((d) => {
    const otherId = d.challengerId === u.id ? d.opponentId : d.challengerId;
    return allowedMods.has(d.module) && peers.has(otherId);
  });
  const playerRows = db
    .select({
      id: users.id,
      disabled: users.disabled,
      username: users.username,
      displayName: users.displayName,
      pet: users.activePet,
      frame: users.frame,
      petXp: userPets.xp,
    })
    .from(users)
    .leftJoin(userPets, and(eq(userPets.userId, users.id), eq(userPets.petId, users.activePet)))
    .all();
  const players: PlayerIndex = new Map(playerRows.map((row) => [row.id, {
    username: row.username,
    displayName: row.displayName,
    pet: row.pet,
    petStage: row.petXp === null ? 1 : petStage(row.petXp),
    frame: row.frame,
  }]));
  const runRows = rows.length
    ? db.select().from(quizRuns).where(inArray(quizRuns.duelId, rows.map((row) => row.id))).all()
    : [];
  const runsByDuel = new Map<string, RunRow[]>(rows.map((row) => [row.id, []]));
  for (const run of runRows) {
    if (run.duelId) runsByDuel.set(run.duelId, [...(runsByDuel.get(run.duelId) ?? []), run]);
  }
  const index = { players, runsByDuel };
  const opponents = playerRows
    .filter((row) => row.id !== u.id && !row.disabled && peers.has(row.id))
    .map((row) => players.get(row.id)!);
  return { duels: rows.map((d) => summarize(db, d, u.id, index)), opponents };
}

export function createDuel(db: DB, u: AuthUser, opponentUsername: string, module: ModuleId, now = Date.now()): DuelSummary {
  const mod = assertModule(db, u, module);
  const opp = db.select().from(users).where(eq(users.username, opponentUsername.toLowerCase())).get();
  if (!opp || opp.disabled) throw notFound('Diese Person gibt es nicht.');
  if (opp.id === u.id) throw badRequest('self', 'Gegen dich selbst kannst du nicht antreten.');
  if (!peerIds(db, u.id).includes(opp.id)) throw notFound('Diese Person teilt keinen Wissensbereich mit dir.');
  if (!sharedModuleIds(db, u.id, opp.id).includes(mod.id)) {
    throw badRequest('not_shared', 'Ihr teilt dieses Fach in keinem gemeinsamen Wissensbereich.');
  }
  const open = db.select({ n: sql<number>`count(*)` }).from(duels).where(and(eq(duels.challengerId, u.id), eq(duels.status, 'open'))).get()?.n ?? 0;
  if (open >= DUEL.maxOpen) throw conflict('too_many', `Du hast schon ${DUEL.maxOpen} offene Herausforderungen.`);
  const pool = corePool(db, mod.id);
  if (pool.length < DUEL.questions) throw badRequest('no_data', 'In diesem Modul gibt es noch zu wenige Fragen.');
  const picked = stratified(pool, DUEL.questions).map((q) => q.id);
  const id = randomUUID();
  db.insert(duels).values({ id, module: mod.id, questionIds: picked, challengerId: u.id, opponentId: opp.id, expiresAt: now + DUEL.expiresHours * 3600_000, createdAt: now }).run();
  return summarize(db, db.select().from(duels).where(eq(duels.id, id)).get()!, u.id);
}

export function playDuel(db: DB, u: AuthUser, duelId: string): RunStart {
  const d = db.select().from(duels).where(eq(duels.id, duelId)).get();
  if (!d || (d.challengerId !== u.id && d.opponentId !== u.id)) throw notFound('Duell nicht gefunden');
  if (!sharedModuleIds(db, d.challengerId, d.opponentId).includes(d.module)) throw notFound('Duell nicht gefunden');
  if (d.status !== 'open') throw conflict('closed', 'Dieses Duell ist schon vorbei.');
  const runs = runsOf(db, d.id).filter((r) => r.userId === u.id);
  if (runs.some((r) => r.completedAt)) throw conflict('already_done', 'Du hast dieses Duell schon gespielt.');
  const runId = runs[0]?.id ?? insertRun(db, u.id, 'duel', d.module, d.questionIds, d.id);
  const qs = new Map(
    db
      .select({ id: questions.id, data: questions.data })
      .from(questions)
      .where(inArray(questions.id, d.questionIds))
      .all()
      .map((q) => [q.id, q.data as Question]),
  );
  const other = player(db, d.challengerId === u.id ? d.opponentId : d.challengerId);
  return {
    runId,
    kind: 'duel',
    title: `Duell gegen ${other.displayName}`,
    module: d.module as ModuleId,
    questions: d.questionIds.flatMap((id) => (qs.has(id) ? [qs.get(id)!] : [])),
    timeLimitSec: null,
    duelId: d.id,
  };
}

export function declineDuel(db: DB, u: AuthUser, duelId: string) {
  const d = db.select().from(duels).where(eq(duels.id, duelId)).get();
  if (!d || d.opponentId !== u.id) throw notFound('Duell nicht gefunden');
  if (!sharedModuleIds(db, d.challengerId, d.opponentId).includes(d.module)) throw notFound('Duell nicht gefunden');
  if (d.status !== 'open') throw conflict('closed', 'Dieses Duell ist schon vorbei.');
  db.update(duels).set({ status: 'declined', finishedAt: Date.now() }).where(eq(duels.id, d.id)).run();
  void sendToUser(db, d.challengerId, { title: 'Duell abgelehnt', body: `${u.displayName} hat dein Duell abgelehnt.`, en: { title: 'Duel declined', body: `${u.displayName} declined your duel.` }, url: '/duels' });
}

function finish(db: DB, d: DuelRow, winnerId: number | null, now: number) {
  db.transaction((tx) => {
    const res = tx.update(duels).set({ status: 'done', winnerId, finishedAt: now }).where(and(eq(duels.id, d.id), eq(duels.status, 'open'))).run();
    if (res.changes && winnerId !== null) tx.update(users).set({ coins: sql`${users.coins} + ${DUEL.winCoins}` }).where(eq(users.id, winnerId)).run();
  });
}

/** Nach jeder Duell-Runde: sind beide fertig, wird ausgewertet und beide bekommen eine Nachricht. */
export function resolveDuel(db: DB, duelId: string, viewerId: number, now = Date.now()): DuelSummary | null {
  const d = db.select().from(duels).where(eq(duels.id, duelId)).get();
  if (!d) return null;
  const runs = runsOf(db, d.id);
  const a = doneRun(runs, d.challengerId);
  const b = doneRun(runs, d.opponentId);
  if (d.status === 'open' && a && b) {
    const winnerId = decide(a, b);
    finish(db, d, winnerId, now);
    for (const [me, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const won = winnerId === me.userId;
      const draw = winnerId === null;
      const name = player(db, other.userId).displayName;
      void sendToUser(db, me.userId, {
        title: draw ? '🤝 Unentschieden!' : won ? '🏆 Duell gewonnen!' : 'Duell verloren',
        body: `${me.correct}:${other.correct} gegen ${name}${won ? ` · +${DUEL.winCoins} Coins` : ''}`,
        en: { title: draw ? '🤝 It is a draw!' : won ? '🏆 Duel won!' : 'Duel lost', body: `${me.correct}:${other.correct} against ${name}${won ? ` · +${DUEL.winCoins} coins` : ''}` },
        url: '/duels',
      });
    }
  } else if (d.status === 'open' && (a || b)) {
    // Benachrichtigung erst, wenn vorgelegt wurde – dann weiß die andere Seite, was zu schlagen ist
    const run = (a ?? b)!;
    const waiting = run.userId === d.challengerId ? d.opponentId : d.challengerId;
    const name = player(db, run.userId).displayName;
    const modShort = moduleInfo(d.module).short;
    void sendToUser(db, waiting, {
      title: run.userId === d.challengerId ? `⚔️ ${name} fordert dich heraus` : '⚔️ Du bist dran',
      body: `${modShort}-Duell: ${name} hat ${run.correct}/${d.questionIds.length} vorgelegt. Noch ${Math.max(1, Math.round((d.expiresAt - now) / 3600_000))} Std.`,
      en: { title: run.userId === d.challengerId ? `⚔️ ${name} challenged you` : '⚔️ Your turn', body: `${modShort} duel: ${name} scored ${run.correct}/${d.questionIds.length}. ${Math.max(1, Math.round((d.expiresAt - now) / 3600_000))} hours left.` },
      url: '/duels',
    });
  }
  return summarize(db, db.select().from(duels).where(eq(duels.id, duelId)).get()!, viewerId);
}

/** Abgelaufene Duelle: hat nur eine Seite gespielt, gewinnt sie; sonst verfällt das Duell. */
export function expireDuels(db: DB, now = Date.now()) {
  const stale = db.select().from(duels).where(and(eq(duels.status, 'open'), lt(duels.expiresAt, now))).all();
  for (const d of stale) {
    const runs = runsOf(db, d.id);
    const a = doneRun(runs, d.challengerId);
    const b = doneRun(runs, d.opponentId);
    if (a && !b) finish(db, d, d.challengerId, now);
    else if (b && !a) finish(db, d, d.opponentId, now);
    else db.update(duels).set({ status: 'expired', finishedAt: now }).where(eq(duels.id, d.id)).run();
  }
  return stale.length;
}
