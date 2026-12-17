import './env.ts';
import { ROOT } from './env.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { asc, eq } from 'drizzle-orm';
import {
  KnowledgeGraph,
  Unit,
  UnitKnowledge,
  type ModuleId,
  type Question,
} from '@lernquest/shared';
import { importUnit } from './content/import.ts';
import { getDb, type DB } from './db/index.ts';
import { invites, levels, modules, questions, users } from './db/schema.ts';
import { hashPassword } from './lib/auth.ts';
import { completeLevel } from './lib/game.ts';
import { contentDir, knowledgeDir } from './lib/paths.ts';
import { addStarterPet } from './lib/shop.ts';
import { addSpaceMember, createModuleInSpace, createOwnSpace, syncModuleRegistry } from './lib/spaces.ts';

if (process.env.NODE_ENV === 'production') {
  console.error('seed:engine darf nicht in Produktion ausgeführt werden.');
  process.exit(1);
}

const TEST_PASSWORD = 'test-passwort-123';

type UnitSpec = {
  srcModule: 'ds' | 'eip' | 'era';
  srcContentFile: string;
  srcKnowledgeFile: string;
  newUnitNumber: number;
};

type ModuleSpec = {
  id: ModuleId;
  name: string;
  color: string;
  units: UnitSpec[];
};

const SEED_MODULES: ModuleSpec[] = [
  {
    id: 'XDSGRAPH',
    name: 'Graphen & Logik',
    color: '#7c5cff',
    units: [
      {
        srcModule: 'ds',
        srcContentFile: '01-aussagen-und-logische-ausdruecke.json',
        srcKnowledgeFile: 'ds-01.json',
        newUnitNumber: 1,
      },
      {
        srcModule: 'ds',
        srcContentFile: '15-gerichtete-graphen-und-wege.json',
        srcKnowledgeFile: 'ds-15.json',
        newUnitNumber: 2,
      },
    ],
  },
  {
    id: 'XEIPPROG',
    name: 'Algorithmen & OOP',
    color: '#14b8a6',
    units: [
      {
        srcModule: 'eip',
        srcContentFile: '01-von-anforderungen-zum-algorithmus.json',
        srcKnowledgeFile: 'eip-01.json',
        newUnitNumber: 1,
      },
    ],
  },
];

async function upsertAccount(
  db: DB,
  opts: {
    username: string;
    displayName: string;
    role: 'user' | 'admin';
    invitedWith: string | null;
    petId: 'bit' | 'knoten' | 'pixel';
    passwordHash: string;
  },
) {
  const existing = db.select().from(users).where(eq(users.username, opts.username)).get();
  if (existing) {
    db.update(users)
      .set({
        displayName: opts.displayName,
        role: opts.role,
        passwordHash: opts.passwordHash,
        mustChangePassword: false,
        invitedWith: opts.invitedWith,
      })
      .where(eq(users.id, existing.id))
      .run();
    return { user: db.select().from(users).where(eq(users.id, existing.id)).get()!, created: false };
  }
  const created = db
    .insert(users)
    .values({
      username: opts.username,
      displayName: opts.displayName,
      role: opts.role,
      passwordHash: opts.passwordHash,
      mustChangePassword: false,
      invitedWith: opts.invitedWith,
    })
    .returning()
    .get();
  addStarterPet(db, created.id, opts.petId);
  return { user: created, created: true };
}

function ensureConsumedInvite(db: DB, code: string, adminId: number): void {
  const existing = db.select().from(invites).where(eq(invites.code, code)).get();
  if (existing) return;
  db.insert(invites)
    .values({ code, createdBy: adminId, uses: 1, maxUses: 1, note: 'Seed-Engine' })
    .run();
}

function rewriteUnit(rawUnit: Unit, modId: ModuleId, number: number): Unit {
  const modLower = modId.toLowerCase();
  const unitId = `${modLower}-${String(number).padStart(2, '0')}`;
  return Unit.parse({
    ...rawUnit,
    id: unitId,
    module: modId,
    number,
    levels: rawUnit.levels.map((level) => ({
      ...level,
      id: `${unitId}-l${level.index}`,
      questions: level.questions.map((question, qIdx) => ({
        ...question,
        id: `${unitId}-l${level.index}-q${String(qIdx + 1).padStart(2, '0')}`,
      })),
    })),
  });
}

function seedModuleFromRepo(db: DB, spaceId: string, spec: ModuleSpec): number {
  const modLower = spec.id.toLowerCase();
  const modContentDir = join(contentDir(), modLower);
  const modKnowledgeDir = join(knowledgeDir(), modLower);
  mkdirSync(modContentDir, { recursive: true });
  mkdirSync(modKnowledgeDir, { recursive: true });

  const existingModule = db.select().from(modules).where(eq(modules.id, spec.id)).get();
  if (!existingModule) {
    createModuleInSpace(db, spaceId, spec.name, { id: spec.id, color: spec.color });
  } else {
    db.update(modules)
      .set({ spaceId, name: spec.name, color: spec.color })
      .where(eq(modules.id, spec.id))
      .run();
  }

  const entryIdMap = new Map<string, string>();
  const oldUnitIdToNew = new Map<string, string>();
  const sourceGraphs = new Map<string, KnowledgeGraph>();
  let importedUnits = 0;

  for (const unitSpec of spec.units) {
    const rawUnitJson = JSON.parse(
      readFileSync(resolve(ROOT, 'content', unitSpec.srcModule, unitSpec.srcContentFile), 'utf8'),
    ) as Unit;
    const rawKnowledgeJson = JSON.parse(
      readFileSync(resolve(ROOT, 'wissen', unitSpec.srcModule, unitSpec.srcKnowledgeFile), 'utf8'),
    ) as UnitKnowledge;

    const unit = rewriteUnit(Unit.parse(rawUnitJson), spec.id, unitSpec.newUnitNumber);
    const oldKnowledge = UnitKnowledge.parse(rawKnowledgeJson);
    const newUnitId = unit.id;
    oldUnitIdToNew.set(oldKnowledge.unitId, newUnitId);

    const rewrittenEntries = oldKnowledge.entries.map((entry, idx) => {
      const nextId = `${newUnitId}-k${String(idx + 1).padStart(2, '0')}`;
      entryIdMap.set(entry.id, nextId);
      return { ...entry, id: nextId };
    });

    const knowledge = UnitKnowledge.parse({
      ...oldKnowledge,
      unitId: newUnitId,
      module: spec.id,
      unitNumber: unit.number,
      unitTitle: unit.title,
      entries: rewrittenEntries,
    });

    const nr = String(unit.number).padStart(2, '0');
    writeFileSync(join(modContentDir, `${nr}-${unit.slug}.json`), `${JSON.stringify(unit, null, 2)}\n`);
    writeFileSync(join(modKnowledgeDir, `${newUnitId}.json`), `${JSON.stringify(knowledge, null, 2)}\n`);
    importUnit(db, unit);
    importedUnits++;

    if (!sourceGraphs.has(unitSpec.srcModule)) {
      const graphPath = resolve(ROOT, 'wissen', unitSpec.srcModule, '_voraussetzungen.json');
      if (existsSync(graphPath)) {
        sourceGraphs.set(unitSpec.srcModule, KnowledgeGraph.parse(JSON.parse(readFileSync(graphPath, 'utf8'))));
      }
    }
  }

  const graphUnits: KnowledgeGraph['units'] = {};
  const graphRequires: KnowledgeGraph['requires'] = {};
  const graphAliases: Record<string, string> = {};

  for (const sourceGraph of sourceGraphs.values()) {
    for (const [oldUnitId, newUnitId] of oldUnitIdToNew.entries()) {
      if (sourceGraph.units[oldUnitId]) {
        graphUnits[newUnitId] = sourceGraph.units[oldUnitId]!;
      }
    }
    for (const [oldId, newId] of entryIdMap.entries()) {
      const edges = (sourceGraph.requires[oldId] ?? [])
        .filter((edge) => entryIdMap.has(edge.id))
        .map((edge) => ({ ...edge, id: entryIdMap.get(edge.id)! }));
      graphRequires[newId] = edges;
    }
    for (const [aliasFrom, aliasTo] of Object.entries(sourceGraph.aliases ?? {})) {
      const mappedFrom = entryIdMap.get(aliasFrom);
      const mappedTo = entryIdMap.get(aliasTo);
      if (mappedFrom && mappedTo && mappedFrom !== mappedTo) {
        graphAliases[mappedFrom] = mappedTo;
      }
    }
  }

  const targetGraph = KnowledgeGraph.parse({
    schemaVersion: 2,
    module: spec.id,
    units: graphUnits,
    requires: graphRequires,
    ...(Object.keys(graphAliases).length ? { aliases: graphAliases } : {}),
  });
  writeFileSync(join(modKnowledgeDir, '_voraussetzungen.json'), `${JSON.stringify(targetGraph, null, 2)}\n`);

  const maxNumber = Math.max(0, ...spec.units.map((u) => u.newUnitNumber));
  db.update(modules).set({ nextNumber: maxNumber + 1 }).where(eq(modules.id, spec.id)).run();
  return importedUnits;
}

export async function runSeedEngine(db: DB = getDb()): Promise<void> {
  const passwordHash = await hashPassword(TEST_PASSWORD);

  const admin = await upsertAccount(db, {
    username: 'admin',
    displayName: 'Admin',
    role: 'admin',
    invitedWith: 'SEED-ADMIN',
    petId: 'bit',
    passwordHash,
  });
  createOwnSpace(db, admin.user, { name: 'Admin-Bereich' });

  ensureConsumedInvite(db, 'SEED-ANNA-01', admin.user.id);
  ensureConsumedInvite(db, 'SEED-BEN-01', admin.user.id);

  const anna = await upsertAccount(db, {
    username: 'anna',
    displayName: 'Anna',
    role: 'user',
    invitedWith: 'SEED-ANNA-01',
    petId: 'knoten',
    passwordHash,
  });
  const annaSpace = createOwnSpace(db, anna.user, { name: 'Annas Bereich' });

  const ben = await upsertAccount(db, {
    username: 'ben',
    displayName: 'Ben',
    role: 'user',
    invitedWith: 'SEED-BEN-01',
    petId: 'pixel',
    passwordHash,
  });
  createOwnSpace(db, ben.user, { name: 'Bens Bereich' });
  addSpaceMember(db, annaSpace.id, ben.user.id);

  const clara = await upsertAccount(db, {
    username: 'clara',
    displayName: 'Clara',
    role: 'user',
    invitedWith: null,
    petId: 'bit',
    passwordHash,
  });
  createOwnSpace(db, clara.user, { name: 'Claras Bereich' });

  let unitCount = 0;
  for (const modSpec of SEED_MODULES) {
    unitCount += seedModuleFromRepo(db, annaSpace.id, modSpec);
  }
  syncModuleRegistry(db);

  // Kleinen Startfortschritt für Anna anlegen (nur beim ersten Seed)
  if (anna.user.xp === 0) {
    const firstLevel = db
      .select()
      .from(levels)
      .where(eq(levels.unitId, 'xdsgraph-01'))
      .orderBy(asc(levels.idx))
      .get();
    if (firstLevel) {
      const qs = db.select().from(questions).where(eq(questions.levelId, firstLevel.id)).all();
      const answers = qs.map((q) => ({ questionId: q.id, selected: (q.data as Question).correct }));
      if (answers.length) completeLevel(db, anna.user, firstLevel.id, answers);
    }
  }

  console.log(`Seed-Engine abgeschlossen: 4 Accounts, 2 Fächer (${SEED_MODULES.map((m) => m.id).join(', ')}), ${unitCount} Units.`);
}

const isCli = process.argv[1]?.endsWith('seedEngine.ts') || process.argv[1]?.endsWith('seedEngine.js');
if (isCli) {
  await runSeedEngine();
}
