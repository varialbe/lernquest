import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { LEVEL_KINDS, type ModuleId, type Unit } from '@lernquest/shared';
import { importUnit } from '../src/content/import.ts';
import { openDb, type DB } from '../src/db/index.ts';
import { invites, modules, spaces, users } from '../src/db/schema.ts';
import { addSpaceMember, createModuleInSpace, createOwnSpace, syncModuleRegistry } from '../src/lib/spaces.ts';

export function makeUnit(module: 'DS' | 'EIP' | 'ERA', number: number, opts: { questions?: number; variant?: string; bonus?: boolean } = {}): Unit {
  const id = `${module.toLowerCase()}-${String(number).padStart(2, '0')}`;
  const n = opts.questions ?? 8;
  return {
    schemaVersion: 1,
    id,
    module,
    number,
    slug: `unit-${number}`,
    title: `Unit ${number}${opts.variant ?? ''}`,
    summary: 'Eine Zusammenfassung der Unit.',
    concepts: ['K'],
    keyFacts: ['F'],
    tags: [],
    links: [],
    source: { file: `${module}/01_Vorlesungen/VO${number}.md`, sha256: 'a'.repeat(64), commit: 'abc' },
    generator: { model: 'm', effort: 'x', reviewEffort: 'h', promptVersion: 'v2', generatedAt: '2026-10-31T00:00:00Z', review: { checked: 0, fixed: 0, removed: 0, notes: '' } },
    levels: [...LEVEL_KINDS, ...(opts.bonus ? (['bonus'] as const) : [])].map((kind, li) => ({
      id: `${id}-l${li + 1}`,
      index: li + 1,
      kind,
      title: kind,
      questions: Array.from({ length: n }, (_, qi) =>
        kind === 'bonus' && qi === 0
          ? {
              id: `${id}-l${li + 1}-q01`,
              type: 'estimate' as const,
              prompt: 'Wie viele Teilmengen hat eine 6-elementige Menge?',
              options: [],
              correct: [],
              slider: { min: 0, max: 100, step: 1, answer: 64, tolerance: 0, unit: null, scale: 'linear' as const },
              explanation: 'Es sind 2^6 = 64.',
              source: { file: `${module}/01_Vorlesungen/VO${number}.md`, heading: null },
              difficulty: 2,
              concepts: ['K'],
            }
          : {
        id: `${id}-l${li + 1}-q${String(qi + 1).padStart(2, '0')}`,
        type: 'single' as const,
        prompt: `Frage ${qi + 1}${opts.variant ?? ''}?`,
        options: [
          { id: 'a', text: 'eins' },
          { id: 'b', text: 'zwei' },
          { id: 'c', text: 'drei' },
        ],
        correct: ['b'],
        explanation: 'Weil zwei richtig ist.',
        source: { file: `${module}/01_Vorlesungen/VO${number}.md`, heading: 'Intro' },
        difficulty: 2,
        concepts: ['K'],
            },
      ),
    })),
  };
}

export function testDb(): DB {
  const db = openDb(':memory:');
  importUnit(db, makeUnit('DS', 1));
  importUnit(db, makeUnit('DS', 2));
  db.insert(invites).values({ code: 'LQ-TEST-CODE', maxUses: 100 }).run();
  return db;
}

const SHARED_TEST_SPACE_ID = '__test_shared__';
const TEST_MODULE_NAMES: Record<string, { name: string; color: string }> = {
  DS: { name: 'Diskrete Strukturen', color: '#7c5cff' },
  EIP: { name: 'Einführung in die Programmierung', color: '#14b8a6' },
  ERA: { name: 'Einführung in die Rechnerarchitektur', color: '#f97316' },
};

/** Fügt einen Test-Account dem gemeinsamen Test-Bereich hinzu und legt fehlende Test-Fächer an. */
export function grantTestModules(
  db: DB,
  userIdOrUsername: number | string,
  moduleIds: readonly ModuleId[] = ['DS', 'EIP', 'ERA'],
): void {
  const userRow =
    typeof userIdOrUsername === 'number'
      ? db.select({ id: users.id, displayName: users.displayName }).from(users).where(eq(users.id, userIdOrUsername)).get()!
      : db.select({ id: users.id, displayName: users.displayName }).from(users).where(eq(users.username, userIdOrUsername.toLowerCase())).get()!;
  let shared = db.select().from(spaces).where(eq(spaces.name, 'Test-Bereich')).get();
  if (!shared) {
    const owned = createOwnSpace(db, userRow, { name: 'Test-Bereich' });
    if (owned.name !== 'Test-Bereich') {
      db.update(spaces).set({ name: 'Test-Bereich' }).where(eq(spaces.id, owned.id)).run();
    }
    shared = db.select().from(spaces).where(eq(spaces.id, owned.id)).get()!;
  }
  for (const modId of moduleIds) {
    if (!db.select({ id: modules.id }).from(modules).where(eq(modules.id, modId)).get()) {
      const meta = TEST_MODULE_NAMES[modId] ?? { name: modId, color: '#7c5cff' };
      createModuleInSpace(db, shared.id, meta.name, { id: modId, color: meta.color });
    }
  }
  addSpaceMember(db, shared.id, userRow.id);
  syncModuleRegistry(db);
}

/** Antworten für ein Level: alle richtig bzw. die ersten `wrong` falsch. */
export function answersFor(unit: Unit, levelIdx: number, wrong = 0) {
  return unit.levels[levelIdx]!.questions.map((q, i) => ({ questionId: q.id, selected: i < wrong ? ['a'] : ['b'] }));
}
