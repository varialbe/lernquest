import { and, eq, inArray, lte } from 'drizzle-orm';
import { CARDS, WEAK, type ModuleId, type TrainingNextResponse } from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { questions, reviewItems, units } from '../db/schema.ts';
import { accessibleModuleIds } from './access.ts';
import type { AuthUser } from './auth.ts';
import { cardsOverview } from './cards.ts';
import { localizeDiscover, localizePath, localizedConcept } from './content-locale.ts';
import { buildDiscover, buildPath } from './game.ts';
import { localeForUser } from './locale.ts';
import { conceptKey, conceptStats, corePool, isConceptUncertain, scoreOf } from './runs.ts';
import { berlinDay } from './time.ts';

/**
 * Liefert genau eine deterministische, datenbasierte Lernempfehlung für den eingeloggten Nutzer.
 * Priorität: fällige Wiederholungen → unsichere Konzepte → fällige Karteikarten → nächstes offenes Level → Erkunden.
 */
export function trainingNext(db: DB, u: AuthUser, now = Date.now()): TrainingNextResponse {
  const today = berlinDay(now);
  const locale = localeForUser(u);
  const allowed = accessibleModuleIds(db, u.id);

  if (!allowed.length) {
    return {
      kind: 'explore',
      module: null,
      evidence: null,
      estimateMin: 5,
      href: '/',
    };
  }

  // 1. Fällige Fragen-Wiederholungen (Leitner)
  const dueRows = db
    .select({ module: units.module })
    .from(reviewItems)
    .innerJoin(questions, eq(questions.id, reviewItems.questionId))
    .innerJoin(units, eq(units.id, questions.unitId))
    .where(and(eq(reviewItems.userId, u.id), lte(reviewItems.dueDay, today), eq(questions.active, true), inArray(units.module, allowed)))
    .all();
  if (dueRows.length > 0) {
    const counts = new Map<ModuleId, number>();
    for (const r of dueRows) {
      const m = r.module as ModuleId;
      counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    const topModule = allowed.filter((m) => (counts.get(m) ?? 0) > 0)
      .sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))[0]!;
    return {
      kind: 'review',
      module: topModule,
      count: dueRows.length,
      evidence: null,
      estimateMin: Math.max(1, Math.round(Math.min(dueRows.length, 10) * 0.6)),
      href: '/practice',
    };
  }

  // 2. Unsichere Konzepte (nur echte Schwächen mit mindestens 3 passenden Fragen)
  const pool = corePool(db, undefined, allowed);
  const stats = [...conceptStats(db, u.id, pool).values()];
  const unitNumberById = new Map(
    db.select({ id: units.id, number: units.number }).from(units).where(inArray(units.module, allowed)).all().map((un) => [un.id, un.number]),
  );
  const weakCandidates = stats
    .filter((s) => isConceptUncertain(s.history))
    .map((s) => {
      const key = conceptKey(s.module, s.concept);
      const matchingCount = pool.filter(
        (q) => q.module === s.module && q.data.concepts.some((c) => conceptKey(q.module, c) === key),
      ).length;
      return {
        stat: s,
        score: scoreOf(s.history),
        lastWrong: s.history[0] === false,
        wrongCount: s.history.filter((ok) => !ok).length,
        unitNumber: unitNumberById.get(s.unitId) ?? 0,
        matchingCount,
      };
    })
    .filter((c) => c.matchingCount >= 3)
    .sort(
      (a, b) =>
        a.score - b.score ||
        Number(b.lastWrong) - Number(a.lastWrong) ||
        b.wrongCount - a.wrongCount ||
        a.unitNumber - b.unitNumber ||
        allowed.indexOf(a.stat.module) - allowed.indexOf(b.stat.module) ||
        a.stat.concept.localeCompare(b.stat.concept),
    );
  if (weakCandidates.length > 0) {
    const top = weakCandidates[0]!;
    const count = Math.min(WEAK.questions, top.matchingCount);
    const answered = top.stat.history.length;
    const correct = top.stat.history.filter(Boolean).length;
    return {
      kind: 'weak',
      module: top.stat.module,
      concept: localizedConcept(top.stat.unitId, top.stat.concept, locale),
      count,
      evidence: { correct, answered },
      estimateMin: Math.max(2, Math.round(count * 0.6)),
      href: `/weak/${top.stat.module}`,
    };
  }

  // 3. Fällige Karteikarten
  const cards = cardsOverview(db, u, today);
  const dueCards = cards.modules
    .filter((m) => m.due > 0)
    .sort((a, b) => b.due - a.due || allowed.indexOf(a.id) - allowed.indexOf(b.id));
  if (dueCards.length > 0) {
    const top = dueCards[0]!;
    return {
      kind: 'cards',
      module: top.id,
      count: top.due,
      evidence: null,
      estimateMin: Math.max(1, Math.round(Math.min(top.due, CARDS.perSession) * 0.3)),
      href: `/karten?m=${top.id}`,
    };
  }

  // 4. Nächstes offenes Level im Lernpfad
  const path = localizePath(buildPath(db, u, now), locale);
  const openModules = path.modules
    .map((mod) => {
      for (const unit of mod.units) {
        const level = unit.levels.find((l) => l.status === 'open');
        if (level) return { mod, unit, level };
      }
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => {
      const aStarted = a.mod.progress > 0 && a.mod.progress < 1 ? 0 : 1;
      const bStarted = b.mod.progress > 0 && b.mod.progress < 1 ? 0 : 1;
      if (aStarted !== bStarted) return aStarted - bStarted;
      if (aStarted === 0 && a.mod.progress !== b.mod.progress) return b.mod.progress - a.mod.progress;
      return allowed.indexOf(a.mod.id) - allowed.indexOf(b.mod.id);
    });
  if (openModules.length > 0) {
    const { mod, unit, level } = openModules[0]!;
    return {
      kind: 'continue',
      module: mod.id,
      title: `${unit.title} · ${level.title}`,
      count: level.questionCount,
      evidence: null,
      estimateMin: Math.max(2, Math.round(level.questionCount * 0.5)),
      href: `/level/${level.id}`,
    };
  }

  // 5. Erkunden (offenes Praxis-Level, neue Karteikarten oder Wissenssammlung)
  const discover = localizeDiscover(buildDiscover(db, u, now), locale);
  for (const mod of discover.modules) {
    const item = mod.items.find((l) => l.status === 'open');
    if (item) {
      return {
        kind: 'explore',
        module: mod.id,
        title: `${item.unitTitle} · ${item.title}`,
        count: item.questionCount,
        evidence: null,
        estimateMin: Math.max(2, Math.round(item.questionCount * 0.5)),
        href: `/level/${item.id}`,
      };
    }
  }
  const freshCards = cards.modules.find((m) => m.fresh > 0);
  if (freshCards) {
    return {
      kind: 'explore',
      module: freshCards.id,
      count: freshCards.fresh,
      evidence: null,
      estimateMin: Math.max(1, Math.round(Math.min(freshCards.fresh, CARDS.newPerSession) * 0.3)),
      href: `/karten?m=${freshCards.id}`,
    };
  }
  const fallbackModule = path.modules.find((m) => m.units.length > 0)?.id ?? allowed[0] ?? null;
  return {
    kind: 'explore',
    module: fallbackModule,
    evidence: null,
    estimateMin: 5,
    href: fallbackModule ? `/wissen?m=${fallbackModule}` : '/wissen',
  };
}
