import { and, asc, eq, inArray } from 'drizzle-orm';
import type { ModuleId } from '@lernquest/shared';
import { levels, modules, questions, spaceMembers, spaces, units } from '../db/schema.ts';
import type { AnyDb } from './game.ts';
import { notFound } from './http.ts';

type UserLike = number | { id: number };
const uid = (user: UserLike) => (typeof user === 'number' ? user : user.id);

/** Alle Wissensbereiche, in denen der Account Mitglied (inkl. eigener Bereich) ist. */
export function accessibleSpaceIds(db: AnyDb, userId: number): string[] {
  const memberRows = db
    .select({ spaceId: spaceMembers.spaceId })
    .from(spaceMembers)
    .where(eq(spaceMembers.userId, userId))
    .all()
    .map((r) => r.spaceId);
  const ownedRows = db
    .select({ id: spaces.id })
    .from(spaces)
    .where(eq(spaces.ownerId, userId))
    .all()
    .map((r) => r.id);
  return [...new Set([...memberRows, ...ownedRows])];
}

/** Alle Fächer aus den zugänglichen Wissensbereichen eines Accounts. */
export function accessibleModules(db: AnyDb, userId: number) {
  const spaceIds = accessibleSpaceIds(db, userId);
  if (!spaceIds.length) return [];
  return db
    .select()
    .from(modules)
    .where(inArray(modules.spaceId, spaceIds))
    .orderBy(asc(modules.createdAt), asc(modules.id))
    .all();
}

export function accessibleModuleIds(db: AnyDb, userId: number): ModuleId[] {
  return accessibleModules(db, userId).map((m) => m.id);
}

/** Prüft Zugriff auf ein Fach; fremdes oder unbekanntes Fach liefert 404. */
export function assertModule(db: AnyDb, user: UserLike, moduleId: string) {
  const id = moduleId.trim().toUpperCase();
  const spaceIds = accessibleSpaceIds(db, uid(user));
  if (!spaceIds.length) throw notFound('Fach nicht gefunden');
  const mod = db
    .select()
    .from(modules)
    .where(and(eq(modules.id, id), inArray(modules.spaceId, spaceIds)))
    .get();
  if (!mod) throw notFound('Fach nicht gefunden');
  return mod;
}

/** Prüft Zugriff auf eine Unit; fremde oder unbekannte Unit liefert 404. */
export function assertUnit(db: AnyDb, user: UserLike, unitId: string) {
  const unit = db.select().from(units).where(eq(units.id, unitId)).get();
  if (!unit) throw notFound('Unit nicht gefunden');
  assertModule(db, user, unit.module);
  return unit;
}

/** Prüft Zugriff auf ein Level; fremdes oder unbekanntes Level liefert 404. */
export function assertLevel(db: AnyDb, user: UserLike, levelId: string) {
  const level = db.select().from(levels).where(eq(levels.id, levelId)).get();
  if (!level) throw notFound('Level nicht gefunden');
  const unit = assertUnit(db, user, level.unitId);
  return { level, unit };
}

/** Prüft Zugriff auf eine Frage; fremde oder unbekannte (oder bei activeOnly inaktive) Frage liefert 404. */
export function assertQuestion(db: AnyDb, user: UserLike, questionId: string, opts: { activeOnly?: boolean } = {}) {
  const question = db.select().from(questions).where(eq(questions.id, questionId)).get();
  if (!question || (opts.activeOnly && !question.active)) throw notFound('Frage nicht gefunden');
  const unit = assertUnit(db, user, question.unitId);
  return { question, unit };
}

/** Prüft Zugriff auf einen Wissenseintrag über seine ID (<modul>-<unit>-k<nr>). */
export function assertEntry(db: AnyDb, user: UserLike, entryId: string, expectedModuleId?: string) {
  const m = /^([a-z]{2,12})-(\d{2,3})-k\d{2,3}$/.exec(entryId);
  if (!m) throw notFound('Wissenseintrag nicht gefunden');
  const modId = m[1]!.toUpperCase();
  if (expectedModuleId && modId !== expectedModuleId.toUpperCase()) {
    throw notFound('Wissenseintrag nicht gefunden');
  }
  const mod = assertModule(db, user, modId);
  const unitId = `${m[1]}-${m[2]}`;
  const unit = assertUnit(db, user, unitId);
  return { module: mod, unit, entryId };
}

/** Alle Accounts, die mindestens einen Wissensbereich mit `userId` teilen (inkl. `userId`). */
export function peerIds(db: AnyDb, userId: number): number[] {
  const spaceIds = accessibleSpaceIds(db, userId);
  if (!spaceIds.length) return [userId];
  const ids = db
    .select({ userId: spaceMembers.userId })
    .from(spaceMembers)
    .where(inArray(spaceMembers.spaceId, spaceIds))
    .all()
    .map((r) => r.userId);
  return [...new Set([userId, ...ids])];
}

/** Fächer, die beide Accounts über mindestens einen gemeinsamen Wissensbereich sehen. */
export function sharedModuleIds(db: AnyDb, userA: number, userB: number): ModuleId[] {
  const spacesA = accessibleSpaceIds(db, userA);
  if (!spacesA.length) return [];
  const spacesB = new Set(accessibleSpaceIds(db, userB));
  const sharedSpaces = spacesA.filter((s) => spacesB.has(s));
  if (!sharedSpaces.length) return [];
  return db
    .select({ id: modules.id })
    .from(modules)
    .where(inArray(modules.spaceId, sharedSpaces))
    .orderBy(asc(modules.createdAt), asc(modules.id))
    .all()
    .map((m) => m.id);
}
