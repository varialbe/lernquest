import { and, eq, gte, lt, sum } from 'drizzle-orm';
import { LEAGUES, leagueZones, moduleInfo, petStage, type LeaderboardEntry, type LeaderboardResponse } from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { leagueWeeks, spaceMembers, spaces, userPets, users, xpEvents } from '../db/schema.ts';
import { assertModule, peerIds } from './access.ts';
import { addDays, berlinDay, berlinMidnight, daysBetween, weekStart } from './time.ts';

/** XP pro Nutzer im Zeitfenster [from, to). */
function xpInWindow(db: DB, from: number, to: number): Map<number, number> {
  return new Map(
    db
      .select({ userId: xpEvents.userId, s: sum(xpEvents.amount) })
      .from(xpEvents)
      .where(and(gte(xpEvents.createdAt, from), lt(xpEvents.createdAt, to)))
      .groupBy(xpEvents.userId)
      .all()
      .map((r) => [r.userId, Number(r.s ?? 0)]),
  );
}

/**
 * Wöchentlicher Liga-Reset (Montag 00:00 Berlin): Die abgelaufene Woche wird genau einmal ausgewertet.
 * Rang und Auf-/Abstieg werden je Person innerhalb ihrer sichtbaren Peer-Gruppe (gleiche Liga-Stufe)
 * berechnet, passend zu dem, was die Rangliste anzeigt.
 */
export function ensureLeagueRollover(db: DB, now = Date.now()): { processed: string | null } {
  const current = weekStart(now);
  const previous = addDays(current, -7);
  if (db.select().from(leagueWeeks).where(eq(leagueWeeks.weekStart, previous)).get()) return { processed: null };

  const xp = xpInWindow(db, berlinMidnight(previous), berlinMidnight(current));
  const all = db.select({ id: users.id, tier: users.leagueTier, disabled: users.disabled }).from(users).all().filter((u) => !u.disabled);

  const spacesByUser = new Map<number, Set<string>>();
  const usersBySpace = new Map<string, Set<number>>();
  const addLink = (spaceId: string, userId: number) => {
    if (!spacesByUser.has(userId)) spacesByUser.set(userId, new Set());
    spacesByUser.get(userId)!.add(spaceId);
    if (!usersBySpace.has(spaceId)) usersBySpace.set(spaceId, new Set());
    usersBySpace.get(spaceId)!.add(userId);
  };
  for (const m of db.select({ spaceId: spaceMembers.spaceId, userId: spaceMembers.userId }).from(spaceMembers).all()) addLink(m.spaceId, m.userId);
  for (const s of db.select({ id: spaces.id, ownerId: spaces.ownerId }).from(spaces).all()) addLink(s.id, s.ownerId);

  const peersFor = (userId: number): Set<number> => {
    const out = new Set<number>([userId]);
    for (const sid of spacesByUser.get(userId) ?? []) {
      for (const uid of usersBySpace.get(sid) ?? []) out.add(uid);
    }
    return out;
  };

  const moves: { userId: number; from: number; to: number }[] = [];
  for (const u of all) {
    const peers = peersFor(u.id);
    const group = all
      .filter((v) => v.tier === u.tier && peers.has(v.id))
      .map((v) => ({ id: v.id, xp: xp.get(v.id) ?? 0 }))
      .sort((a, b) => b.xp - a.xp || a.id - b.id);
    const { promote, demote } = leagueZones(group.length);
    const idx = group.findIndex((v) => v.id === u.id);
    const uXp = xp.get(u.id) ?? 0;
    if (idx >= 0 && idx < promote && uXp > 0 && u.tier < LEAGUES.length - 1) {
      moves.push({ userId: u.id, from: u.tier, to: u.tier + 1 });
    } else if (idx >= 0 && idx >= group.length - demote && u.tier > 0) {
      moves.push({ userId: u.id, from: u.tier, to: u.tier - 1 });
    }
  }
  db.transaction((tx) => {
    // Race-sicher: nur der erste Request schreibt die Woche
    const res = tx.insert(leagueWeeks).values({ weekStart: previous, result: moves }).onConflictDoNothing().run();
    if (res.changes === 0) return;
    for (const m of moves) tx.update(users).set({ leagueTier: m.to }).where(eq(users.id, m.userId)).run();
  });
  return { processed: previous };
}

function entries(db: DB, meId: number, rows: { userId: number; value: number }[]): LeaderboardEntry[] {
  const info = new Map(
    db
      .select({ id: users.id, displayName: users.displayName, username: users.username, frame: users.frame, pet: users.activePet, disabled: users.disabled })
      .from(users)
      .all()
      .map((u) => [u.id, u]),
  );
  const petXp = new Map(db.select().from(userPets).all().map((p) => [`${p.userId}:${p.petId}`, p.xp]));
  return rows
    .filter((r) => info.has(r.userId) && !info.get(r.userId)!.disabled)
    .sort((a, b) => b.value - a.value || a.userId - b.userId)
    .map((r, i) => {
      const u = info.get(r.userId)!;
      return {
        rank: i + 1,
        userId: u.id,
        displayName: u.displayName,
        username: u.username,
        value: r.value,
        frame: u.frame,
        pet: u.pet,
        petStage: u.pet ? petStage(petXp.get(`${u.id}:${u.pet}`) ?? 0) : 1,
        me: u.id === meId,
      };
    });
}

export function leaderboard(db: DB, meId: number, kind: string, now = Date.now()): LeaderboardResponse {
  ensureLeagueRollover(db, now);
  const peers = new Set(peerIds(db, meId));
  const allUsers = db
    .select({ id: users.id, xp: users.xp, longest: users.longestStreak, tier: users.leagueTier })
    .from(users)
    .all()
    .filter((u) => peers.has(u.id));

  if (kind === 'league') {
    const me = allUsers.find((u) => u.id === meId)!;
    const from = berlinMidnight(weekStart(now));
    const to = berlinMidnight(addDays(weekStart(now), 7));
    const xp = xpInWindow(db, from, to);
    const list = entries(db, meId, allUsers.filter((u) => u.tier === me.tier).map((u) => ({ userId: u.id, value: xp.get(u.id) ?? 0 })));
    const { promote, demote } = leagueZones(list.length);
    for (const e of list) {
      e.zone = e.rank <= promote && e.value > 0 && me.tier < LEAGUES.length - 1 ? 'promote' : e.rank > list.length - demote && me.tier > 0 ? 'demote' : null;
    }
    return { kind, title: `${LEAGUES[me.tier]}-Liga`, league: LEAGUES[me.tier], resetsAt: new Date(to).toISOString(), entries: list };
  }
  if (kind === 'alltime') return { kind, title: 'Allzeit-XP', entries: entries(db, meId, allUsers.map((u) => ({ userId: u.id, value: u.xp }))) };
  if (kind === 'streak') return { kind, title: 'Längste Streaks', entries: entries(db, meId, allUsers.map((u) => ({ userId: u.id, value: u.longest }))) };

  const mod = assertModule(db, meId, kind.toUpperCase());
  const rows = db
    .select({ userId: xpEvents.userId, s: sum(xpEvents.amount) })
    .from(xpEvents)
    .where(eq(xpEvents.module, mod.id))
    .groupBy(xpEvents.userId)
    .all();
  const xp = new Map(rows.map((r) => [r.userId, Number(r.s ?? 0)]));
  return { kind, title: `${moduleInfo(mod.id).short} – XP`, entries: entries(db, meId, allUsers.map((u) => ({ userId: u.id, value: xp.get(u.id) ?? 0 }))) };
}

/** XP der letzten `days` Tage für den Streak-Kalender. */
export function calendar(db: DB, userId: number, days = 35, now = Date.now()) {
  const today = berlinDay(now);
  const from = addDays(today, -(days - 1));
  return calendarRange(db, userId, from, today);
}

/** XP der letzten `weeks` Kalenderwochen ab Montag, bis einschließlich heute. */
export function calendarWeeks(db: DB, userId: number, weeks = 26, now = Date.now()) {
  const today = berlinDay(now);
  const from = addDays(weekStart(now), -(weeks - 1) * 7);
  return calendarRange(db, userId, from, today);
}

function calendarRange(db: DB, userId: number, from: string, today: string) {
  const rows = new Map(
    db
      .select({ day: xpEvents.day, s: sum(xpEvents.amount) })
      .from(xpEvents)
      .where(and(eq(xpEvents.userId, userId), gte(xpEvents.day, from)))
      .groupBy(xpEvents.day)
      .all()
      .map((r) => [r.day, Number(r.s ?? 0)]),
  );
  return Array.from({ length: daysBetween(from, today) + 1 }, (_, i) => {
    const day = addDays(from, i);
    return { day, xp: rows.get(day) ?? 0 };
  });
}
