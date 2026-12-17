import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { and, asc, eq, inArray, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import { importUnit } from '@lernquest/api/import';
import { getDb, type DB } from '@lernquest/api/db';
import { modules, units, uploads } from '@lernquest/api/schema';
import { ALL_UPLOAD_EXTS, setModuleInfo, shortModuleName, Unit } from '@lernquest/shared';
import { generateBonus } from './bonus.ts';
import { RateLimitError } from './codex.ts';
import { config } from './config.ts';
import { convertDocumentToMarkdown } from './convert.ts';
import { PermanentUploadError, UploadCancelledError } from './errors.ts';
import { generateUnit, type PreviousUnit } from './generate.ts';
import { allContentUnits, generateKnowledge, knowledgeStale, readKnowledge, writeKnowledge } from './knowledge.ts';
import { prepareUploadedMarkdown, questionTargetsForLength } from './prepare.ts';
import { generatePrereqs, moduleKnowledge, prereqsStale } from './prereqs.ts';
import { qualityGate } from './quality.ts';

type UploadRow = typeof uploads.$inferSelect;
const ACTIVE_STATUSES = ['converting', 'generating', 'checking', 'knowledge'] as const;

/** Synchronisiert das globale Modulregister aus der Datenbank. */
export function syncModulesFromDb(db: DB): void {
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

/** Setzt nach einem Neustart hängengebliebene Uploads wieder auf `queued`. */
export function recoverStuckUploads(db: DB): number {
  // Unit schon importiert (Abbruch in der Wissensphase): fertig, sonst entstünde sie doppelt. Wissen holt catchUp nach.
  const finished = db
    .update(uploads)
    .set({ status: 'done', progress: 100, finishedAt: Date.now(), error: null })
    .where(and(inArray(uploads.status, [...ACTIVE_STATUSES]), isNotNull(uploads.unitId)))
    .run();
  const res = db
    .update(uploads)
    .set({ status: 'queued', progress: 0, startedAt: null })
    .where(inArray(uploads.status, [...ACTIVE_STATUSES]))
    .run();
  return finished.changes + res.changes;
}

/** Löscht fehlgeschlagene Arbeitsordner, die älter als `maxAgeMs` (Standard: 7 Tage) sind. */
export function cleanupExpiredWorkDirs(
  workRoot = config.engineWorkDir,
  maxAgeMs = config.workerFailedWorkRetentionMs,
  now = Date.now(),
): number {
  if (!existsSync(workRoot)) return 0;
  let removed = 0;
  for (const name of readdirSync(workRoot)) {
    const full = join(workRoot, name);
    try {
      const st = statSync(full);
      if (st.isDirectory() && now - st.mtimeMs > maxAgeMs) {
        rmSync(full, { recursive: true, force: true });
        removed++;
      }
    } catch {
      /* ignorieren */
    }
  }
  return removed;
}

/** Wandelt interne Fehler in sichere, nutzertaugliche deutsche Meldungen ohne Pfade/Logs um. */
export function toUserUploadError(err: unknown): string {
  if (err instanceof PermanentUploadError) return err.userMessage;
  const msg = err instanceof Error ? err.message : String(err);
  if (/timeout|zeitlimit/i.test(msg)) {
    return 'Die Verarbeitung hat zu lange gedauert. Bitte teile die Datei auf oder versuche es erneut.';
  }
  if (/Blind-Test|zu wenige|nur \d+ Fragen|hätte nach dem Blind-Test/i.test(msg)) {
    return 'Aus diesem Lernmaterial konnten nicht genügend eigenständig lösbare Fragen erstellt werden.';
  }
  if (/Sandbox-Konvertierung|Docker-Konvertierung|lq-sandbox/i.test(msg)) {
    return 'Die Dokumentkonvertierung ist fehlgeschlagen. Bitte prüfe die Datei oder nutze Markdown/Text.';
  }
  if (/codex|json/i.test(msg)) {
    return 'Die KI-Verarbeitung ist fehlgeschlagen. Bitte versuche es später erneut.';
  }
  return 'Die Verarbeitung ist fehlgeschlagen. Bitte versuche es erneut.';
}

/** Beansprucht atomar den nächsten wartenden Upload (max. 1 je Fach gleichzeitig, Reihenfolge = createdAt). */
export function claimNextUpload(db: DB, busyModules: ReadonlySet<string>, now = Date.now()): UploadRow | null {
  return db.transaction((tx) => {
    const runningMods = tx
      .select({ moduleId: uploads.moduleId })
      .from(uploads)
      .where(inArray(uploads.status, [...ACTIVE_STATUSES]))
      .all()
      .map((r) => r.moduleId);
    const blocked = new Set([...busyModules, ...runningMods]);

    const candidates = tx
      .select()
      .from(uploads)
      .where(and(eq(uploads.status, 'queued'), or(isNull(uploads.notBefore), lte(uploads.notBefore, now))))
      .orderBy(asc(uploads.createdAt), asc(uploads.id))
      .all();

    const next = candidates.find((c) => !blocked.has(c.moduleId));
    if (!next) return null;

    const status = next.kind === 'document' ? 'converting' : 'generating';
    const progress = next.kind === 'document' ? 5 : 10;
    const res = tx
      .update(uploads)
      .set({
        status,
        progress,
        startedAt: now,
        error: null,
      })
      .where(and(eq(uploads.id, next.id), eq(uploads.status, 'queued')))
      .run();
    if (res.changes !== 1) return null;
    return tx.select().from(uploads).where(eq(uploads.id, next.id)).get() ?? null;
  });
}

function findUploadSourceFile(upload: Pick<UploadRow, 'id' | 'filename'>): { path: string; ext: string } {
  const dir = join(config.uploadsDir, upload.id);
  const ext = extname(upload.filename).toLowerCase();
  if (ext && (ALL_UPLOAD_EXTS as readonly string[]).includes(ext)) {
    const direct = join(dir, `source${ext}`);
    if (existsSync(direct)) return { path: direct, ext };
  }
  if (existsSync(dir)) {
    for (const allowedExt of ALL_UPLOAD_EXTS) {
      const candidate = join(dir, `source${allowedExt}`);
      if (existsSync(candidate)) return { path: candidate, ext: allowedExt };
    }
  }
  throw new PermanentUploadError('Die hochgeladene Datei wurde nicht gefunden.');
}

function safeRm(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true });
  } catch {
    /* ignorieren */
  }
}

function writeSafeErrorLog(workDir: string, err: unknown): void {
  try {
    mkdirSync(workDir, { recursive: true });
    const text = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : String(err);
    writeFileSync(join(workDir, 'error.log'), `[${new Date().toISOString()}] ${text}\n`, 'utf8');
  } catch {
    /* ignorieren */
  }
}

/** Verarbeitet genau einen beanspruchten Upload vollständig. */
export async function processUpload(
  db: DB,
  upload: UploadRow,
  opts: { log?: (msg: string) => void } = {},
): Promise<'done' | 'requeued' | 'retry' | 'failed' | 'cancelled'> {
  const log = opts.log ?? ((msg: string) => console.log(`[upload:${upload.id.slice(0, 8)}] ${msg}`));
  const uploadWorkDir = join(config.engineWorkDir, upload.id);
  let writtenUnitFile: string | null = null;
  let writtenKnowledgeFile: string | null = null;

  const ensureActive = () => {
    const up = db.select({ id: uploads.id }).from(uploads).where(eq(uploads.id, upload.id)).get();
    if (!up) throw new UploadCancelledError(upload.id);
    const mod = db.select().from(modules).where(eq(modules.id, upload.moduleId)).get();
    if (!mod) throw new UploadCancelledError(upload.id);
    return mod;
  };

  const updateStatus = (status: UploadRow['status'], progress: number) => {
    ensureActive();
    db.update(uploads).set({ status, progress }).where(eq(uploads.id, upload.id)).run();
  };

  try {
    ensureActive();
    syncModulesFromDb(db);
    if (upload.kind === 'document' && !upload.rightsConfirmedAt) {
      throw new PermanentUploadError('Die Rechtebestätigung für dieses Dokument fehlt.');
    }

    const source = findUploadSourceFile(upload);
    mkdirSync(uploadWorkDir, { recursive: true });

    let rawMarkdown = '';
    if (upload.kind === 'document') {
      updateStatus('converting', 5);
      const conv = await convertDocumentToMarkdown({
        sourceFile: source.path,
        filename: upload.filename,
        workDir: uploadWorkDir,
        log,
        checkCancelled: ensureActive,
        onExtracted: () => updateStatus('converting', 18),
      });
      rawMarkdown = conv.markdown;
    } else {
      rawMarkdown = readFileSync(source.path, 'utf8');
    }

    ensureActive();
    const prepared = prepareUploadedMarkdown(rawMarkdown);
    const targets = questionTargetsForLength(prepared.stats.chars, true);
    log(`Aufbereitet: ${prepared.stats.chars} Zeichen, Ziel ${targets.perLevel} Fragen/Level (Praxis ${targets.bonus})`);

    const mod = ensureActive();
    const unitNumber = mod.nextNumber;
    const previous: PreviousUnit[] = db
      .select()
      .from(units)
      .where(and(eq(units.module, upload.moduleId), lt(units.number, unitNumber)))
      .orderBy(asc(units.number))
      .all()
      .map((u) => ({
        number: u.number,
        title: u.title,
        concepts: u.concepts,
        keyFacts: u.keyFacts,
        sourceFile: u.sourceFile,
        linked: false,
      }));

    updateStatus('generating', 30);
    const gen = await generateUnit({
      module: upload.moduleId,
      number: unitNumber,
      file: upload.filename,
      sha256: upload.sha256,
      commit: 'upload',
      prepared,
      previous,
      workDir: uploadWorkDir,
      log,
      questionsPerLevel: targets.perLevel,
      minQuestionsPerLevel: targets.minPerLevel,
      untrusted: true,
      checkCancelled: ensureActive,
      onPhase: (phase) => updateStatus('generating', phase === 'draft' ? 40 : 52),
    });

    let unit = gen.unit;
    const raws = gen.raws;

    if (config.generateBonus) {
      updateStatus('generating', 60);
      try {
        const bonus = await generateBonus(
          unit,
          { text: prepared.text, headings: prepared.headings },
          uploadWorkDir,
          log,
          {
            targetQuestions: targets.bonus,
            minQuestions: targets.minBonus,
            minEstimates: targets.minEstimates,
            untrusted: true,
            checkCancelled: ensureActive,
          },
        );
        unit = bonus.unit;
        for (const [k, v] of bonus.raws) raws.set(k, v);
      } catch (err) {
        if (err instanceof UploadCancelledError || err instanceof RateLimitError) throw err;
        log(`  ⚠ Praxis-Level übersprungen: ${(err as Error).message.slice(0, 200)}`);
      }
    }

    if (config.qualityGate) {
      updateStatus('checking', 70);
      const gate = await qualityGate(unit, {
        raws,
        source: { file: upload.filename, headings: prepared.headings, text: prepared.text },
        workDir: uploadWorkDir,
        log,
        untrusted: true,
        minQuestionsPerLevel: targets.minPerLevel,
        checkCancelled: ensureActive,
      });
      unit = gate.unit;
      updateStatus('checking', 82);
    }

    ensureActive();
    const modDir = join(config.contentDir, upload.moduleId.toLowerCase());
    mkdirSync(modDir, { recursive: true });
    const prefix = `${String(unitNumber).padStart(2, '0')}-`;
    const targetFile = join(modDir, `${prefix}${unit.slug}.json`);
    writtenUnitFile = targetFile;
    writeFileSync(targetFile, JSON.stringify(unit, null, 2) + '\n', 'utf8');

    // Atomar prüfen, ob Upload/Fach noch existieren, dann Unit importieren & Nummer hochzählen
    db.transaction((tx) => {
      const stillUp = tx.select({ id: uploads.id }).from(uploads).where(eq(uploads.id, upload.id)).get();
      const stillMod = tx.select({ id: modules.id, nextNumber: modules.nextNumber }).from(modules).where(eq(modules.id, upload.moduleId)).get();
      if (!stillUp || !stillMod) throw new UploadCancelledError(upload.id);
      importUnit(tx as unknown as DB, unit);
      tx.update(modules)
        .set({ nextNumber: Math.max(stillMod.nextNumber, unitNumber + 1) })
        .where(eq(modules.id, upload.moduleId))
        .run();
      tx.update(uploads)
        .set({
          unitId: unit.id,
          status: config.generateKnowledge ? 'knowledge' : 'done',
          progress: config.generateKnowledge ? 90 : 100,
          ...(config.generateKnowledge ? {} : { finishedAt: Date.now(), error: null }),
        })
        .where(eq(uploads.id, upload.id))
        .run();
    });

    if (config.generateKnowledge) {
      try {
        ensureActive();
        const k = await generateKnowledge(
          unit,
          { text: prepared.text, headings: prepared.headings },
          previous.map((p) => ({ number: p.number, title: p.title, concepts: p.concepts })),
          uploadWorkDir,
          log,
          { untrusted: true, checkCancelled: ensureActive },
        );
        ensureActive();
        writtenKnowledgeFile = writeKnowledge(k.knowledge);
        updateStatus('knowledge', 95);
        ensureActive();
        await generatePrereqs(
          k.knowledge,
          moduleKnowledge(unit.module),
          uploadWorkDir,
          log,
          { untrusted: true, checkCancelled: ensureActive },
        );
      } catch (err) {
        if (err instanceof UploadCancelledError) throw err;
        log(`  ⚠ Wissenssammlung/Voraussetzungen fehlgeschlagen (wird später nachgeholt): ${(err as Error).message.slice(0, 200)}`);
      }
    }

    ensureActive();
    db.update(uploads)
      .set({ status: 'done', progress: 100, unitId: unit.id, finishedAt: Date.now(), error: null })
      .where(eq(uploads.id, upload.id))
      .run();
    safeRm(uploadWorkDir);
    log(`✓ Fertig: ${unit.id} „${unit.title}“`);
    return 'done';
  } catch (err) {
    if (err instanceof UploadCancelledError) {
      if (writtenUnitFile) safeRm(writtenUnitFile);
      if (writtenKnowledgeFile) safeRm(writtenKnowledgeFile);
      safeRm(uploadWorkDir);
      log(`Abgebrochen (Upload/Fach/Konto gelöscht): ${upload.id}`);
      return 'cancelled';
    }
    if (err instanceof RateLimitError) {
      const notBefore = Date.now() + config.workerRateLimitCooldownMs;
      db.update(uploads)
        .set({ status: 'queued', progress: 0, startedAt: null, notBefore, error: null })
        .where(eq(uploads.id, upload.id))
        .run();
      safeRm(uploadWorkDir);
      log(`🚦 Rate-Limit – zurück in Warteschlange bis ${new Date(notBefore).toISOString()}`);
      return 'requeued';
    }
    if (err instanceof PermanentUploadError) {
      writeSafeErrorLog(uploadWorkDir, err);
      db.update(uploads)
        .set({ status: 'failed', attempts: upload.attempts + 1, finishedAt: Date.now(), error: err.userMessage })
        .where(eq(uploads.id, upload.id))
        .run();
      log(`✗ Abgelehnt: ${err.userMessage}`);
      return 'failed';
    }

    log(`✗ Fehler (Versuch ${upload.attempts + 1}): ${(err as Error).message}`);
    if (upload.attempts === 0) {
      safeRm(uploadWorkDir);
      db.update(uploads)
        .set({ status: 'queued', attempts: 1, progress: 0, startedAt: null, notBefore: null, error: null })
        .where(eq(uploads.id, upload.id))
        .run();
      return 'retry';
    }

    writeSafeErrorLog(uploadWorkDir, err);
    const userError = toUserUploadError(err);
    db.update(uploads)
      .set({ status: 'failed', attempts: upload.attempts + 1, finishedAt: Date.now(), error: userError })
      .where(eq(uploads.id, upload.id))
      .run();
    return 'failed';
  }
}

/** Holt fehlende Wissenssammlungen/Voraussetzungen bestehender Engine-Units nach, wenn die Queue leer ist. */
export async function catchUpMissingKnowledge(
  db: DB,
  opts: { cooldownUntil: Map<string, number>; log?: (msg: string) => void } = { cooldownUntil: new Map() },
): Promise<boolean> {
  if (!config.generateKnowledge) return false;
  const now = Date.now();
  const log = opts.log ?? ((msg: string) => console.log(`[knowledge-catchup] ${msg}`));
  syncModulesFromDb(db);

  const dbUnits = new Set(db.select({ id: units.id }).from(units).all().map((u) => u.id));
  const candidate = allContentUnits().find((u) => {
    if (!dbUnits.has(u.id)) return false;
    if ((opts.cooldownUntil.get(u.id) ?? 0) > now) return false;
    if (knowledgeStale(u)) return true;
    const k = readKnowledge(u.id);
    return !!k && prereqsStale(k);
  });
  if (!candidate) return false;

  const workDir = join(config.engineWorkDir, `knowledge-${candidate.id}`);
  mkdirSync(workDir, { recursive: true });
  const checkExists = () => {
    const stillUnit = db.select({ id: units.id }).from(units).where(eq(units.id, candidate.id)).get();
    const stillMod = db.select({ id: modules.id }).from(modules).where(eq(modules.id, candidate.module)).get();
    if (!stillUnit || !stillMod) throw new UploadCancelledError(candidate.id);
  };

  try {
    checkExists();
    let k = readKnowledge(candidate.id);
    if (!k || knowledgeStale(candidate)) {
      const previous = db
        .select()
        .from(units)
        .where(and(eq(units.module, candidate.module), lt(units.number, candidate.number)))
        .orderBy(asc(units.number))
        .all()
        .map((u) => ({ number: u.number, title: u.title, concepts: u.concepts }));
      const res = await generateKnowledge(candidate, null, previous, workDir, log, { untrusted: true, checkCancelled: checkExists });
      checkExists();
      writeKnowledge(res.knowledge);
      k = res.knowledge;
    }
    if (k && prereqsStale(k)) {
      checkExists();
      await generatePrereqs(k, moduleKnowledge(candidate.module), workDir, log, { untrusted: true, checkCancelled: checkExists });
    }
    safeRm(workDir);
    return true;
  } catch (err) {
    if (err instanceof UploadCancelledError) {
      safeRm(workDir);
      return false;
    }
    const waitMs = err instanceof RateLimitError ? config.workerRateLimitCooldownMs : 10 * 60_000;
    opts.cooldownUntil.set(candidate.id, Date.now() + waitMs);
    log(`⚠ Nachholen für ${candidate.id} fehlgeschlagen: ${(err as Error).message.slice(0, 200)}`);
    return false;
  }
}

export type WorkerController = {
  stop: () => Promise<void>;
  waitForIdle: () => Promise<void>;
};

/** Startet den Upload-Worker (2 parallel, max. 1 pro Fach, 3s Poll / sofort nach Abschluss). */
export function startWorker(
  db: DB = getDb(),
  opts: {
    pollMs?: number;
    maxConcurrent?: number;
    enableKnowledgeCatchUp?: boolean;
    log?: (msg: string) => void;
  } = {},
): WorkerController {
  const pollMs = opts.pollMs ?? config.workerPollMs;
  const maxConcurrent = opts.maxConcurrent ?? config.workerMaxConcurrent;
  const enableKnowledgeCatchUp = opts.enableKnowledgeCatchUp ?? true;
  const log = opts.log ?? ((msg: string) => console.log(`[worker] ${msg}`));

  const recovered = recoverStuckUploads(db);
  if (recovered) log(`${recovered} hängengebliebene(r) Upload(s) wieder auf queued gesetzt.`);
  const cleaned = cleanupExpiredWorkDirs();
  if (cleaned) log(`${cleaned} abgelaufene(r) Arbeitsordner (> 7 Tage) bereinigt.`);

  let stopping = false;
  let wakeupTimer: ReturnType<typeof setTimeout> | null = null;
  let lastCleanupAt = Date.now();
  const activeTasks = new Map<string, { moduleId: string; promise: Promise<unknown> }>();
  const knowledgeCooldown = new Map<string, number>();
  let knowledgeRunning = false;
  let loopWakeResolve: (() => void) | null = null;
  const idleWaiters: (() => void)[] = [];

  const notifyLoop = () => {
    if (wakeupTimer) {
      clearTimeout(wakeupTimer);
      wakeupTimer = null;
    }
    const r = loopWakeResolve;
    loopWakeResolve = null;
    r?.();
  };

  const checkIdleWaiters = () => {
    if (activeTasks.size === 0 && !knowledgeRunning) {
      while (idleWaiters.length) idleWaiters.shift()!();
    }
  };

  const busyModules = () => new Set([...activeTasks.values()].map((t) => t.moduleId));

  const loopPromise = (async () => {
    while (!stopping) {
      if (Date.now() - lastCleanupAt > 3_600_000) {
        cleanupExpiredWorkDirs();
        lastCleanupAt = Date.now();
      }

      let claimedAny = false;
      while (!stopping && activeTasks.size < maxConcurrent) {
        const job = claimNextUpload(db, busyModules());
        if (!job) break;
        claimedAny = true;
        const p = processUpload(db, job, { log })
          .catch((err) => log(`Unerwarteter Worker-Fehler: ${(err as Error).message}`))
          .finally(() => {
            activeTasks.delete(job.id);
            checkIdleWaiters();
            notifyLoop();
          });
        activeTasks.set(job.id, { moduleId: job.moduleId, promise: p });
      }

      if (!stopping && enableKnowledgeCatchUp && !claimedAny && activeTasks.size === 0 && !knowledgeRunning) {
        knowledgeRunning = true;
        const caughtUp = await catchUpMissingKnowledge(db, { cooldownUntil: knowledgeCooldown, log }).finally(() => {
          knowledgeRunning = false;
          checkIdleWaiters();
        });
        if (caughtUp) continue;
      }

      if (stopping) break;
      await new Promise<void>((resolve) => {
        loopWakeResolve = resolve;
        wakeupTimer = setTimeout(() => {
          loopWakeResolve = null;
          wakeupTimer = null;
          resolve();
        }, pollMs);
      });
    }
    await Promise.all([...activeTasks.values()].map((t) => t.promise));
  })();

  return {
    async stop() {
      stopping = true;
      notifyLoop();
      await loopPromise;
    },
    async waitForIdle() {
      if (activeTasks.size === 0 && !knowledgeRunning) return;
      await new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
  };
}

const isCli =
  !!process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isCli) {
  const db = getDb();
  const controller = startWorker(db);
  let shuttingDown = false;
  const shutdown = async (sig: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[worker] ${sig} empfangen – fahre sauber herunter…`);
    await controller.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
