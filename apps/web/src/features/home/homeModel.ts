import {
  MODULES,
  PET_STAGE_XP,
  petStage,
  type CardsOverview,
  type LevelNode,
  type MeResponse,
  type ModuleId,
  type PathResponse,
  type UnitNode,
} from '@lernquest/shared';

export type GreetingKey = 'Guten Morgen, {name}' | 'Guten Tag, {name}' | 'Guten Abend, {name}';

export type ContinueTarget = {
  module: ModuleId;
  unit: UnitNode;
  level: LevelNode;
  isReplay: boolean;
  fromFallbackModule: boolean;
};

export type ModuleOverview = {
  id: ModuleId;
  progress: number;
  doneLevels: number;
  totalLevels: number;
  currentUnit: UnitNode | null;
  allDone: boolean;
};

export type LatestUnitItem = {
  module: ModuleId;
  unit: UnitNode;
  practiceLevelId: string | null;
};

export type SevenDaySummary = {
  days: { day: string; xp: number }[];
  totalXp: number;
  maxXp: number;
};

export type PetEvolutionInfo = {
  petId: string;
  stage: 1 | 2 | 3;
  xp: number;
  accessory: string | null;
  progress: number;
  xpToNext: number;
  nextStageIndex: 1 | 2 | null;
};

export type HomeContextSpec =
  | { kind: 'goal_done_due'; due: number }
  | { kind: 'goal_done_streak'; streak: number }
  | { kind: 'goal_done_plain'; goal: number }
  | { kind: 'remaining_streak_due'; remaining: number; due: number }
  | { kind: 'remaining_streak'; remaining: number; streak: number }
  | { kind: 'today_progress'; today: number; goal: number }
  | { kind: 'due_only'; due: number }
  | { kind: 'start_fresh' };

/** Tageszeitabhängige Begrüßungsformel (05–10 Morgen, 11–17 Tag, sonst Abend). */
export function getGreetingKey(hour: number): GreetingKey {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h <= 10) return 'Guten Morgen, {name}';
  if (h >= 11 && h <= 17) return 'Guten Tag, {name}';
  return 'Guten Abend, {name}';
}

/** Geschätzte Level-Dauer in Minuten (45 Sekunden pro Frage, mindestens 1 Min). */
export function estimateLevelMinutes(questionCount: number): number {
  if (questionCount <= 0) return 1;
  return Math.max(1, Math.round((questionCount * 45) / 60));
}

/** Wählt das nächste offene Level im zuletzt genutzten Modul (mit Fallback auf andere Module). */
export function selectContinueTarget(path: PathResponse | undefined, preferredMod: ModuleId): ContinueTarget | null {
  if (!path?.modules.length) return null;
  const ordered: ModuleId[] = [preferredMod, ...MODULES.filter((m) => m !== preferredMod)];

  for (const modId of ordered) {
    const mod = path.modules.find((m) => m.id === modId);
    if (!mod) continue;
    for (const unit of mod.units) {
      const open = unit.levels.find((l) => l.status === 'open');
      if (open) {
        return {
          module: mod.id,
          unit,
          level: open,
          isReplay: false,
          fromFallbackModule: mod.id !== preferredMod,
        };
      }
    }
  }

  // Alles freigeschaltet und erledigt: sinnvollstes Wiederholungslevel im bevorzugten Modul wählen.
  for (const modId of ordered) {
    const mod = path.modules.find((m) => m.id === modId);
    if (!mod) continue;
    const candidates: { unit: UnitNode; level: LevelNode }[] = [];
    for (const unit of mod.units) {
      for (const level of unit.levels) {
        if (level.status !== 'locked') candidates.push({ unit, level });
      }
    }
    if (!candidates.length) continue;
    candidates.sort((a, b) => a.level.stars - b.level.stars || b.unit.number - a.unit.number || b.level.index - a.level.index);
    const pick = candidates[0]!;
    return {
      module: mod.id,
      unit: pick.unit,
      level: pick.level,
      isReplay: true,
      fromFallbackModule: mod.id !== preferredMod,
    };
  }

  return null;
}

/** Liefert für alle drei Module Fortschritt und aktuelle Vorlesung. */
export function selectModuleOverviews(path: PathResponse | undefined): ModuleOverview[] {
  return MODULES.map((modId) => {
    const mod = path?.modules.find((m) => m.id === modId);
    if (!mod) {
      return { id: modId, progress: 0, doneLevels: 0, totalLevels: 0, currentUnit: null, allDone: false };
    }
    let doneLevels = 0;
    let totalLevels = 0;
    let currentUnit: UnitNode | null = null;
    for (const unit of mod.units) {
      for (const lvl of unit.levels) {
        totalLevels++;
        if (lvl.status === 'done' || lvl.status === 'gold') doneLevels++;
        else if (!currentUnit && lvl.status === 'open') currentUnit = unit;
      }
    }
    if (!currentUnit && mod.units.length > 0) {
      currentUnit = mod.units[mod.units.length - 1] ?? null;
    }
    return {
      id: modId,
      progress: mod.progress,
      doneLevels,
      totalLevels,
      currentUnit,
      allDone: totalLevels > 0 && doneLevels === totalLevels,
    };
  });
}

/** Je Modul die neueste Vorlesung (bevorzugt `isNew`, sonst höchste Nummer). */
export function selectLatestUnits(path: PathResponse | undefined): LatestUnitItem[] {
  if (!path) return [];
  const items: LatestUnitItem[] = [];
  for (const modId of MODULES) {
    const mod = path.modules.find((m) => m.id === modId);
    if (!mod || !mod.units.length) continue;
    const newUnits = mod.units.filter((u) => u.isNew);
    const pool = newUnits.length > 0 ? newUnits : mod.units;
    const picked = [...pool].sort((a, b) => b.number - a.number)[0]!;
    const practiceLevel = picked.levels.find((l) => l.kind === 'basics') ?? picked.levels[0] ?? null;
    items.push({
      module: modId,
      unit: picked,
      practiceLevelId: practiceLevel?.id ?? null,
    });
  }
  return items;
}

/** Summiert die XP der letzten 7 Tage aus `profile.calendar`. */
export function recentSevenDays(calendar: { day: string; xp: number }[] | undefined): SevenDaySummary {
  const days = (calendar ?? []).slice(-7);
  const totalXp = days.reduce((sum, d) => sum + d.xp, 0);
  const maxXp = days.reduce((max, d) => Math.max(max, d.xp), 0);
  return { days, totalXp, maxXp };
}

/** Berechnet Stufe und Entwicklungsfortschritt des aktiven Pets anhand `PET_STAGE_XP`. */
export function petEvolutionProgress(pet: MeResponse['pets'][number] | undefined): PetEvolutionInfo | null {
  if (!pet) return null;
  const stage = petStage(pet.xp);
  if (stage === 1) {
    const span = PET_STAGE_XP[1];
    return {
      petId: pet.petId,
      stage,
      xp: pet.xp,
      accessory: pet.accessory,
      progress: Math.min(1, Math.max(0, pet.xp / span)),
      xpToNext: Math.max(0, span - pet.xp),
      nextStageIndex: 1,
    };
  }
  if (stage === 2) {
    const base = PET_STAGE_XP[1];
    const span = PET_STAGE_XP[2] - base;
    return {
      petId: pet.petId,
      stage,
      xp: pet.xp,
      accessory: pet.accessory,
      progress: Math.min(1, Math.max(0, (pet.xp - base) / span)),
      xpToNext: Math.max(0, PET_STAGE_XP[2] - pet.xp),
      nextStageIndex: 2,
    };
  }
  return {
    petId: pet.petId,
    stage,
    xp: pet.xp,
    accessory: pet.accessory,
    progress: 1,
    xpToNext: 0,
    nextStageIndex: null,
  };
}

/** Summiert fällige Karteikarten über alle Module. */
export function totalDueCardsCount(overview: CardsOverview | undefined): number {
  return overview?.modules.reduce((sum, m) => sum + m.due, 0) ?? 0;
}

/** Erzeugt eine ehrliche einzeilige Kontext-Aussage aus echten Nutzerdaten. */
export function buildHomeContext(stats: MeResponse['stats'] | undefined, dueCards: number): HomeContextSpec {
  if (!stats) return { kind: 'start_fresh' };
  const totalDue = stats.dueReviews + dueCards;
  const remaining = Math.max(0, stats.dailyGoal - stats.todayXp);

  if (remaining === 0) {
    if (totalDue > 0) return { kind: 'goal_done_due', due: totalDue };
    if (stats.streak > 0) return { kind: 'goal_done_streak', streak: stats.streak };
    return { kind: 'goal_done_plain', goal: stats.dailyGoal };
  }

  if (stats.streak > 0 && totalDue > 0) {
    return { kind: 'remaining_streak_due', remaining, due: totalDue };
  }
  if (stats.streak > 0) {
    return { kind: 'remaining_streak', remaining, streak: stats.streak };
  }
  if (stats.todayXp > 0) {
    return { kind: 'today_progress', today: stats.todayXp, goal: stats.dailyGoal };
  }
  if (totalDue > 0) {
    return { kind: 'due_only', due: totalDue };
  }
  return { kind: 'start_fresh' };
}

/** Kurzer Wochentagsname (z. B. Mo / Mon) für ein YYYY-MM-DD-Datum. */
export function formatWeekdayShort(isoDay: string, locale: 'de' | 'en'): string {
  const date = new Date(`${isoDay}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDay.slice(-2);
  const raw = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'de-DE', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(date);
  return raw.replace(/\.$/, '').slice(0, locale === 'de' ? 2 : 3);
}
