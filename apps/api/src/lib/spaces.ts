import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq, inArray, or } from 'drizzle-orm';
import { MODULE_COLORS, setModuleInfo, shortModuleName, type ModuleId } from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { answers, cardItems, duels, levelProgress, levels, modules, questionReports, questions, quizRuns, reviewItems, spaceMembers, spaces, studyBlocks, units, uploads, users } from '../db/schema.ts';
import type { AnyDb } from './game.ts';
import { badRequest, notFound } from './http.ts';
import { contentDir, knowledgeDir, uploadsDir } from './paths.ts';

export function defaultSpaceName(displayName: string): string {
  const trimmed = displayName.trim();
  if (!trimmed) return 'Mein Wissensbereich';
  return /[sßxz]$/i.test(trimmed) ? `${trimmed}’ Bereich` : `${trimmed}s Bereich`;
}

/** Legt idempotent den eigenen Wissensbereich für einen Account an und trägt ihn als Mitglied ein. */
export function createOwnSpace(
  db: AnyDb,
  user: { id: number; displayName: string },
  opts: { name?: string; now?: number } = {},
) {
  const now = opts.now ?? Date.now();
  let space = db.select().from(spaces).where(eq(spaces.ownerId, user.id)).get();
  if (!space) {
    const id = randomUUID();
    const inviteToken = randomBytes(18).toString('base64url');
    const name = opts.name?.trim() || defaultSpaceName(user.displayName);
    db.insert(spaces)
      .values({ id, ownerId: user.id, name, inviteToken, createdAt: now })
      .onConflictDoNothing()
      .run();
    space = db.select().from(spaces).where(eq(spaces.ownerId, user.id)).get()!;
  }
  db.insert(spaceMembers)
    .values({ spaceId: space.id, userId: user.id, joinedAt: now })
    .onConflictDoNothing()
    .run();
  return space;
}

/** Stellt beim Start sicher, dass jeder bestehende Account einen eigenen Bereich besitzt. */
export function ensureOwnSpaces(db: DB): number {
  const allUsers = db.select({ id: users.id, displayName: users.displayName }).from(users).all();
  const owned = new Set(db.select({ ownerId: spaces.ownerId }).from(spaces).all().map((s) => s.ownerId));
  let created = 0;
  for (const u of allUsers) {
    if (!owned.has(u.id)) created++;
    createOwnSpace(db, u);
  }
  return created;
}

/** Synchronisiert das globale Modulregister aus der Datenbank. */
export function syncModuleRegistry(db: AnyDb): void {
  const rows = db.select({ id: modules.id, name: modules.name, color: modules.color, spaceId: modules.spaceId }).from(modules).all();
  setModuleInfo(
    rows.map((m) => ({
      id: m.id,
      name: m.name,
      short: shortModuleName(m.name),
      color: m.color,
      spaceId: m.spaceId,
    })),
  );
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const UPLOAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Erzeugt eine eindeutige Fach-ID: X + 7 zufällige Großbuchstaben. */
export function generateModuleId(db: AnyDb): ModuleId {
  for (let attempt = 0; attempt < 40; attempt++) {
    let id = 'X';
    for (let i = 0; i < 7; i++) id += LETTERS[randomInt(LETTERS.length)]!;
    if (!db.select({ id: modules.id }).from(modules).where(eq(modules.id, id)).get()) {
      return id;
    }
  }
  throw new Error('Konnte keine eindeutige Fach-ID erzeugen.');
}

/** Legt ein Fach in einem Wissensbereich an und aktualisiert das Modulregister. */
export function createModuleInSpace(
  db: DB,
  spaceId: string,
  name: string,
  opts: { id?: ModuleId; color?: string; now?: number } = {},
) {
  const existingCount = db.select({ id: modules.id }).from(modules).where(eq(modules.spaceId, spaceId)).all().length;
  const color = opts.color ?? MODULE_COLORS[existingCount % MODULE_COLORS.length]!;
  const id = opts.id ?? generateModuleId(db);
  const row = db
    .insert(modules)
    .values({ id, spaceId, name: name.trim(), color, nextNumber: 1, createdAt: opts.now ?? Date.now() })
    .returning()
    .get();
  syncModuleRegistry(db);
  return row;
}

/** Fügt einen Account einem Wissensbereich als Mitglied hinzu (idempotent). */
export function addSpaceMember(db: AnyDb, spaceId: string, userId: number, now = Date.now()) {
  db.insert(spaceMembers)
    .values({ spaceId, userId, joinedAt: now })
    .onConflictDoNothing()
    .run();
}

/**
 * Entfernt ein Mitglied aus einem Wissensbereich (Besitzer kann nicht entfernt werden).
 * Offene Duelle auf Fächern dieses Bereichs werden beendet, damit sie nicht mehr spielbar sind.
 */
export function removeSpaceMember(db: DB, spaceId: string, targetUserId: number, now = Date.now()): void {
  const space = db.select().from(spaces).where(eq(spaces.id, spaceId)).get();
  if (!space) throw notFound('Wissensbereich nicht gefunden');
  if (space.ownerId === targetUserId) throw badRequest('owner_cannot_leave', 'Als Besitzer kannst du deinen eigenen Bereich nicht verlassen.');

  db.transaction((tx) => {
    const res = tx
      .delete(spaceMembers)
      .where(and(eq(spaceMembers.spaceId, spaceId), eq(spaceMembers.userId, targetUserId)))
      .run();
    if (!res.changes) throw notFound('Mitgliedschaft nicht gefunden');

    const spaceModIds = tx.select({ id: modules.id }).from(modules).where(eq(modules.spaceId, spaceId)).all().map((m) => m.id);
    if (spaceModIds.length) {
      tx.update(duels)
        .set({ status: 'expired', finishedAt: now })
        .where(
          and(
            eq(duels.status, 'open'),
            inArray(duels.module, spaceModIds),
            or(eq(duels.challengerId, targetUserId), eq(duels.opponentId, targetUserId)),
          ),
        )
        .run();
    }
  });
}

function safeRm(path: string) {
  try {
    rmSync(path, { recursive: true, force: true });
  } catch {
    /* Datei bereits weg */
  }
}

/** Entfernt alle DB- und Dateireste eines Fachs (Units -> Levels/Fragen per Cascade, Karten, Duelle, Blöcke, Dateien). */
export function cleanupModuleData(db: AnyDb, moduleId: ModuleId, uploadIds: string[] = [], opts: { removeFiles?: boolean } = {}): void {
  const modUnits = db.select({ id: units.id }).from(units).where(eq(units.module, moduleId)).all().map((u) => u.id);
  if (modUnits.length) {
    const levelIds = db.select({ id: levels.id }).from(levels).where(inArray(levels.unitId, modUnits)).all().map((l) => l.id);
    const qIds = db.select({ id: questions.id }).from(questions).where(inArray(questions.unitId, modUnits)).all().map((q) => q.id);
    if (levelIds.length) db.delete(levelProgress).where(inArray(levelProgress.levelId, levelIds)).run();
    if (qIds.length) {
      db.delete(reviewItems).where(inArray(reviewItems.questionId, qIds)).run();
      db.delete(answers).where(inArray(answers.questionId, qIds)).run();
      db.delete(questionReports).where(inArray(questionReports.questionId, qIds)).run();
    }
    db.delete(units).where(inArray(units.id, modUnits)).run();
  }
  db.delete(cardItems).where(eq(cardItems.module, moduleId)).run();
  db.delete(duels).where(eq(duels.module, moduleId)).run();
  db.delete(studyBlocks).where(eq(studyBlocks.module, moduleId)).run();
  db.delete(quizRuns).where(eq(quizRuns.module, moduleId)).run();

  if (opts.removeFiles !== false) cleanupModuleFiles(moduleId, uploadIds);
}

/** Removes module-generated files after its DB transaction has committed. */
export function cleanupModuleFiles(moduleId: ModuleId, uploadIds: string[] = []): void {
  const slug = moduleId.toLowerCase();
  safeRm(join(contentDir(), slug));
  safeRm(join(knowledgeDir(), slug));
  for (const uid of uploadIds) if (UPLOAD_ID_RE.test(uid)) safeRm(join(uploadsDir(), uid));
}

/** Bereinigt vor oder beim Löschen eines Kontos dessen eigenen Bereich inkl. Fächer, Units und Dateien. */
export function cleanupOwnedSpaceBeforeUserDelete(db: DB, userId: number): void {
  const owned = db.select().from(spaces).where(eq(spaces.ownerId, userId)).get();
  if (!owned) return;
  const modIds = db.select({ id: modules.id }).from(modules).where(eq(modules.spaceId, owned.id)).all().map((m) => m.id);
  const uploadRows = db.select({ id: uploads.id, moduleId: uploads.moduleId }).from(uploads).where(eq(uploads.spaceId, owned.id)).all();
  db.transaction((tx) => {
    for (const modId of modIds) {
      cleanupModuleData(
        tx,
        modId,
        uploadRows.filter((u) => u.moduleId === modId).map((u) => u.id),
        { removeFiles: false },
      );
    }
  });
  for (const modId of modIds) {
    cleanupModuleFiles(modId, uploadRows.filter((u) => u.moduleId === modId).map((u) => u.id));
  }
}
