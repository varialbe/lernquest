import { createHash, randomUUID } from 'node:crypto';
import { openSync, closeSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, utimesSync, writeFileSync, writeSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { FastifyRequest } from 'fastify';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  ALL_UPLOAD_EXTS,
  ModuleId,
  TEXT_UPLOAD_EXTS,
  UPLOAD_LIMITS,
  type UploadDto,
  type UploadKind,
} from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import {
  answers,
  cardItems,
  duels,
  levelProgress,
  levels,
  questionReports,
  questions,
  quizRuns,
  reviewItems,
  spaces,
  units,
  uploadDailyUsage,
  uploads,
} from '../db/schema.ts';
import type { AuthUser } from './auth.ts';
import { assertModule } from './access.ts';
import type { AnyDb } from './game.ts';
import { badRequest, conflict, forbidden, notFound, HttpError } from './http.ts';
import { berlinDay, berlinMidnight } from './time.ts';
import { contentDir, knowledgeDir, uploadsDir, workDir } from './paths.ts';

const MAX_FILENAME = 120;
const SAFE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TEXT_EXTS = new Set<string>(TEXT_UPLOAD_EXTS);

function safeFilename(raw: string): { filename: string; ext: string } {
  const rawBase = basename(raw.replaceAll('\\', '/')).normalize('NFKC');
  const ext = extname(rawBase).toLowerCase();
  if (!(ALL_UPLOAD_EXTS as readonly string[]).includes(ext)) throw badRequest('invalid_file_type', 'Dieses Dateiformat wird nicht unterstützt.');
  const rawStem = rawBase.slice(0, rawBase.length - extname(rawBase).length);
  const stem = [...rawStem.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/]/g, '_').trim()].slice(0, MAX_FILENAME - ext.length).join('');
  return { filename: `${stem || 'upload'}${ext}`, ext };
}

function validateFile(ext: string, raw: Buffer): { kind: UploadKind; bytes: Buffer } {
  if (!raw.length) throw badRequest('empty_file', 'Die Datei ist leer.');
  if (TEXT_EXTS.has(ext)) {
    if (raw.includes(0)) throw badRequest('invalid_text', 'Textdateien dürfen keine NUL-Bytes enthalten.');
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    } catch {
      text = new TextDecoder('windows-1252').decode(raw);
    }
    return { kind: 'text', bytes: Buffer.from(text, 'utf8') };
  }

  const isPdf = ext === '.pdf' && raw.subarray(0, 5).toString('ascii') === '%PDF-';
  const isOle = ['.doc', '.ppt'].includes(ext) && raw.subarray(0, 8).equals(Buffer.from('D0CF11E0A1B11AE1', 'hex'));
  const isRtf = ext === '.rtf' && /^\s*\{\\rtf\d/i.test(raw.subarray(0, 32).toString('latin1'));
  const isZip = ['.docx', '.odt', '.pptx', '.odp'].includes(ext) && raw[0] === 0x50 && raw[1] === 0x4b && [0x03, 0x05, 0x07].includes(raw[2] ?? -1);
  if (!(isPdf || isOle || isRtf || isZip)) throw badRequest('invalid_file_type', 'Dateiendung und Dateiinhalte passen nicht zusammen.');
  return { kind: 'document', bytes: raw };
}

function isUnlimited(user: AuthUser): boolean {
  const names = new Set((process.env.UNLIMITED_USERS ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean));
  return user.role === 'admin' || names.has(user.username.toLowerCase());
}

function uploadDto(row: typeof uploads.$inferSelect): UploadDto {
  return {
    id: row.id,
    spaceId: row.spaceId,
    moduleId: row.moduleId,
    filename: row.filename,
    kind: row.kind,
    size: row.size,
    rightsConfirmedAt: row.rightsConfirmedAt,
    status: row.status,
    progress: row.progress,
    unitId: row.unitId,
    error: row.error,
    attempts: row.attempts,
    notBefore: row.notBefore,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
  };
}

function countUploadsToday(db: AnyDb, userId: number, now: number): number {
  const day = berlinDay(now);
  const saved = db.select({ count: uploadDailyUsage.count }).from(uploadDailyUsage)
    .where(and(eq(uploadDailyUsage.userId, userId), eq(uploadDailyUsage.day, day))).get()?.count ?? 0;
  const from = berlinMidnight(day);
  const live = db.select({ count: sql<number>`count(*)` }).from(uploads)
    .where(and(eq(uploads.userId, userId), sql`${uploads.createdAt} >= ${from}`)).get()?.count ?? 0;
  return Math.max(saved, live);
}

function incrementDailyUsage(db: AnyDb, userId: number, now: number): void {
  const day = berlinDay(now);
  db.insert(uploadDailyUsage).values({ userId, day, count: 1 }).onConflictDoUpdate({
    target: [uploadDailyUsage.userId, uploadDailyUsage.day],
    set: { count: sql`${uploadDailyUsage.count} + 1` },
  }).run();
}

/** Preserve historical same-day counts before a cascading delete removes upload rows. */
export function preserveDailyUploadUsage(db: AnyDb, userIds: readonly number[], now = Date.now()): void {
  const day = berlinDay(now);
  const from = berlinMidnight(day);
  for (const userId of new Set(userIds)) {
    const liveCount = db.select({ count: sql<number>`count(*)` }).from(uploads)
      .where(and(eq(uploads.userId, userId), sql`${uploads.createdAt} >= ${from}`)).get()?.count ?? 0;
    if (!liveCount) continue;
    const savedCount = db.select({ count: uploadDailyUsage.count }).from(uploadDailyUsage)
      .where(and(eq(uploadDailyUsage.userId, userId), eq(uploadDailyUsage.day, day))).get()?.count ?? 0;
    if (liveCount <= savedCount) continue;
    db.insert(uploadDailyUsage).values({ userId, day, count: liveCount }).onConflictDoUpdate({
      target: [uploadDailyUsage.userId, uploadDailyUsage.day],
      set: { count: liveCount },
    }).run();
  }
}

/** Streams one multipart file to a private temp file, validates it, then atomically reserves quota and queues it. */
export async function receiveUpload(db: DB, user: AuthUser, req: FastifyRequest): Promise<UploadDto> {
  let tempPath: string | null = null;
  let parsed: { moduleId: ModuleId; rights: boolean; filename: string; ext: string; size: number; sha256: string; kind: UploadKind } | null = null;
  const fields = new Map<string, string>();
  let gotFile = false;
  try {
    for await (const part of req.parts({ limits: { fieldNameSize: 32, fieldSize: 16, fields: 2, files: 1, parts: 3, fileSize: UPLOAD_LIMITS.docMaxBytes } })) {
      if (part.type === 'field') {
        if (gotFile) throw badRequest('invalid_multipart_order', 'Felder moduleId und rights müssen vor der Datei stehen.');
        if (!['moduleId', 'rights'].includes(part.fieldname) || fields.has(part.fieldname)) throw badRequest('invalid_multipart_fields', 'Erlaubt sind moduleId, rights und genau eine Datei.');
        if (part.valueTruncated || typeof part.value !== 'string') throw badRequest('invalid_multipart_fields', 'Ungültige Upload-Felder.');
        fields.set(part.fieldname, part.value);
        continue;
      }

      if (gotFile || part.fieldname !== 'file') throw badRequest('invalid_multipart_fields', 'Erlaubt ist genau eine Datei mit dem Feldnamen file.');
      gotFile = true;
      const { filename, ext } = safeFilename(part.filename);
      const maxBytes = TEXT_EXTS.has(ext) ? UPLOAD_LIMITS.textMaxBytes : UPLOAD_LIMITS.docMaxBytes;
      mkdirSync(workDir(), { recursive: true, mode: 0o700 });
      tempPath = join(workDir(), `${randomUUID()}.upload`);
      const fd = openSync(tempPath, 'wx', 0o600);
      let size = 0;
      try {
        for await (const chunk of part.file) {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += bytes.length;
          if (size > maxBytes) throw new HttpError(413, 'file_too_large', `Die Datei darf höchstens ${maxBytes === UPLOAD_LIMITS.textMaxBytes ? '1 MB' : '20 MB'} groß sein.`);
          let offset = 0;
          while (offset < bytes.length) {
            const written = requireWrite(fd, bytes, offset);
            offset += written;
          }
        }
      } finally {
        closeSync(fd);
      }
      if (part.file.truncated) throw new HttpError(413, 'file_too_large', 'Die Datei ist zu groß.');

      const raw = readFileSync(tempPath);
      const validated = validateFile(ext, raw);
      if (!validated.bytes.equals(raw)) writeFileSync(tempPath, validated.bytes, { mode: 0o600 });
      const moduleId = ModuleId.parse((fields.get('moduleId') ?? '').toUpperCase());
      const rights = fields.get('rights') === 'true';
      if (validated.kind === 'document' && !rights) throw badRequest('rights_required', 'Bitte bestätige, dass du das Werk verwenden darfst.');
      parsed = { moduleId, rights, filename, ext, size, sha256: createHash('sha256').update(raw).digest('hex'), kind: validated.kind };
    }

    if (!gotFile || !parsed || !tempPath) throw badRequest('file_required', 'Bitte wähle genau eine Datei aus.');
    if (!fields.has('moduleId')) throw badRequest('module_required', 'Bitte wähle ein Fach.');
    const now = Date.now();
    const id = randomUUID();
    const row = db.transaction((tx) => {
      const mod = assertModule(tx, user, parsed!.moduleId);
      const space = tx.select().from(spaces).where(eq(spaces.id, mod.spaceId)).get();
      if (!space || space.ownerId !== user.id) throw notFound('Fach nicht gefunden');
      if (!user.invitedWith && !isUnlimited(user)) throw forbidden('Zum Hochladen brauchst du einen gültigen Einladungscode.');
      if (!isUnlimited(user) && countUploadsToday(tx, user.id, now) >= UPLOAD_LIMITS.dailyMax) {
        throw new HttpError(429, 'upload_limit', 'Du hast heute bereits drei Dateien hochgeladen.');
      }
      if (tx.select({ id: uploads.id }).from(uploads).where(and(eq(uploads.moduleId, parsed!.moduleId), eq(uploads.sha256, parsed!.sha256), sql`${uploads.status} != 'failed'`)).get()) {
        throw conflict('duplicate_upload', 'Diese Datei wurde in diesem Fach bereits hochgeladen.');
      }

      const uploadDir = join(uploadsDir(), id);
      mkdirSync(uploadDir, { recursive: true, mode: 0o700 });
      const sourcePath = join(uploadDir, `source${parsed!.ext}`);
      try {
        renameSync(tempPath!, sourcePath);
        tempPath = null;
        const inserted = tx.insert(uploads).values({
          id,
          userId: user.id,
          spaceId: space.id,
          moduleId: parsed!.moduleId,
          filename: parsed!.filename,
          kind: parsed!.kind,
          size: parsed!.size,
          sha256: parsed!.sha256,
          rightsConfirmedAt: parsed!.kind === 'document' && parsed!.rights ? now : null,
          status: 'queued',
          progress: 0,
          attempts: 0,
          createdAt: now,
        }).returning().get();
        incrementDailyUsage(tx, user.id, now);
        return inserted;
      } catch (error) {
        removeTree(uploadDir);
        throw error;
      }
    }, { behavior: 'immediate' });
    return uploadDto(row);
  } finally {
    if (tempPath) {
      try { unlinkSync(tempPath); } catch { /* already removed */ }
    }
  }
}

function requireWrite(fd: number, bytes: Buffer, offset: number): number {
  // Node's sync write may write fewer bytes than requested.
  return writeSync(fd, bytes, offset, bytes.length - offset, null);
}

function removeTree(path: string): void {
  try { rmSync(path, { recursive: true, force: true }); } catch { /* best effort cleanup */ }
}

export function listUploads(db: DB, spaceIds: readonly string[]): UploadDto[] {
  if (!spaceIds.length) return [];
  return db.select().from(uploads).where(inArray(uploads.spaceId, [...spaceIds]))
    .orderBy(sql`${uploads.createdAt} desc`, sql`${uploads.id} desc`).all().map(uploadDto);
}

function assertUploadOwner(db: AnyDb, userId: number, id: string) {
  if (!SAFE_ID.test(id)) throw notFound('Upload nicht gefunden');
  const row = db.select().from(uploads).where(eq(uploads.id, id)).get();
  if (!row) throw notFound('Upload nicht gefunden');
  const space = db.select().from(spaces).where(eq(spaces.id, row.spaceId)).get();
  if (!space || space.ownerId !== userId) throw notFound('Upload nicht gefunden');
  return row;
}

export function retryUpload(db: DB, userId: number, id: string): UploadDto {
  return db.transaction((tx) => {
    const row = assertUploadOwner(tx, userId, id);
    if (row.status !== 'failed') throw conflict('upload_not_failed', 'Nur fehlgeschlagene Uploads kannst du erneut starten.');
    const sourcePath = join(uploadsDir(), row.id, `source${extname(row.filename).toLowerCase()}`);
    if (!existsSync(sourcePath)) throw conflict('source_missing', 'Die Quelldatei ist nicht mehr verfügbar.');
    const updated = tx.update(uploads).set({ status: 'queued', progress: 0, error: null, notBefore: null, startedAt: null, finishedAt: null })
      .where(eq(uploads.id, row.id)).returning().get();
    return uploadDto(updated);
  }, { behavior: 'immediate' });
}

function deleteUnitRows(tx: Parameters<Parameters<DB['transaction']>[0]>[0], unitId: string, moduleId: ModuleId, now: number): void {
  const unit = tx.select().from(units).where(and(eq(units.id, unitId), eq(units.module, moduleId))).get();
  if (!unit) return;
  const unitLevels = tx.select({ id: levels.id }).from(levels).where(eq(levels.unitId, unit.id)).all().map((row) => row.id);
  const qIds = tx.select({ id: questions.id }).from(questions).where(eq(questions.unitId, unit.id)).all().map((row) => row.id);
  if (qIds.length) {
    tx.delete(reviewItems).where(inArray(reviewItems.questionId, qIds)).run();
    tx.delete(answers).where(inArray(answers.questionId, qIds)).run();
    tx.delete(questionReports).where(inArray(questionReports.questionId, qIds)).run();
  }
  if (unitLevels.length) tx.delete(levelProgress).where(inArray(levelProgress.levelId, unitLevels)).run();
  tx.delete(cardItems).where(eq(cardItems.unitId, unit.id)).run();
  if (qIds.length) {
    const qIdSet = new Set(qIds);
    for (const run of tx.select().from(quizRuns).all()) {
      if ((run.questionIds as string[]).some((questionId) => qIdSet.has(questionId))) tx.delete(quizRuns).where(eq(quizRuns.id, run.id)).run();
    }
    for (const duel of tx.select().from(duels).where(and(eq(duels.module, moduleId), eq(duels.status, 'open'))).all()) {
      if ((duel.questionIds as string[]).some((questionId) => qIdSet.has(questionId))) {
        tx.update(duels).set({ status: 'expired', finishedAt: now }).where(eq(duels.id, duel.id)).run();
      }
    }
  }
  tx.delete(units).where(eq(units.id, unit.id)).run();
}

function cleanPrerequisiteGraph(moduleId: ModuleId, unitId: string): void {
  const file = join(knowledgeDir(), moduleId.toLowerCase(), '_voraussetzungen.json');
  if (!existsSync(file)) return;
  try {
    const graph = JSON.parse(readFileSync(file, 'utf8')) as { units?: Record<string, unknown>; requires?: Record<string, unknown> };
    if (graph.units) delete graph.units[unitId];
    if (graph.requires) {
      for (const [entryId, links] of Object.entries(graph.requires)) {
        if (entryId.startsWith(`${unitId}-k`)) {
          delete graph.requires[entryId];
        } else if (Array.isArray(links)) {
          graph.requires[entryId] = links.filter((link) => typeof link !== 'object' || link === null || !('id' in link) || typeof link.id !== 'string' || !link.id.startsWith(`${unitId}-k`));
        }
      }
    }
    writeFileSync(file, `${JSON.stringify(graph, null, 2)}\n`, { mode: 0o600 });
    const updatedAt = new Date(Date.now() + 1000);
    utimesSync(file, updatedAt, updatedAt);
  } catch {
    // A malformed graph is already ignored by the reader; leave it for an explicit repair.
  }
}

function deleteUnitFiles(moduleId: ModuleId, unitId: string): void {
  const slug = moduleId.toLowerCase();
  if (!/^[a-z]{2,12}-\d{2,3}$/.test(unitId) || !unitId.startsWith(`${slug}-`)) return;
  const contentModuleDir = join(contentDir(), slug);
  for (const directory of [contentModuleDir, join(contentModuleDir, 'en')]) {
    if (!existsSync(directory)) continue;
    for (const name of readdirSync(directory)) {
      if (!name.endsWith('.json')) continue;
      const path = join(directory, name);
      try {
        const parsed = JSON.parse(readFileSync(path, 'utf8')) as { id?: unknown };
        if (parsed.id === unitId) unlinkSync(path);
      } catch { /* malformed unrelated content is left intact */ }
    }
  }
  for (const path of [
    join(knowledgeDir(), slug, `${unitId}.json`),
    join(knowledgeDir(), slug, 'en', `${unitId}.json`),
  ]) {
    try { unlinkSync(path); } catch { /* already absent */ }
  }
  cleanPrerequisiteGraph(moduleId, unitId);
}

export function deleteUpload(db: DB, userId: number, id: string): void {
  const unitToRemove = db.transaction((tx) => {
    const row = assertUploadOwner(tx, userId, id);
    if (['converting', 'generating', 'checking', 'knowledge'].includes(row.status)) throw conflict('upload_running', 'Der Upload wird gerade verarbeitet.');
    preserveDailyUploadUsage(tx, [row.userId]);
    if (row.unitId) deleteUnitRows(tx, row.unitId, ModuleId.parse(row.moduleId), Date.now());
    tx.delete(uploads).where(eq(uploads.id, row.id)).run();
    return row;
  }, { behavior: 'immediate' });
  if (unitToRemove.unitId) deleteUnitFiles(ModuleId.parse(unitToRemove.moduleId), unitToRemove.unitId);
  removeTree(join(uploadsDir(), unitToRemove.id));
}

/** Creates/updates the module's allocated upload count before a module cascade removes upload rows. */
export function preserveModuleUploadUsage(db: AnyDb, moduleId: ModuleId): string[] {
  const rows = db.select({ id: uploads.id, userId: uploads.userId }).from(uploads).where(eq(uploads.moduleId, moduleId)).all();
  preserveDailyUploadUsage(db, rows.map((row) => row.userId));
  return rows.map((row) => row.id);
}

