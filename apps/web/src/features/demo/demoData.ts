import type {
  CardsOverview,
  ClientQuestion,
  ExamsResponse,
  KnowledgeEntry,
  KnowledgeEntryState,
  KnowledgeModuleResponse,
  LevelResponse,
  LevelStatus,
  MasteryResponse,
  MeResponse,
  ModuleId,
  PathResponse,
  ProfileResponse,
  QuestionFoundationsResponse,
  QuestsResponse,
  TrainingNextResponse,
  UnitNode,
  UserModuleDto,
} from '@lernquest/shared';
import type { Locale } from '../../i18n/index.tsx';

export const DEMO_MODULES: UserModuleDto[] = [
  { id: 'DS', short: 'DS', name: 'Diskrete Strukturen', color: '#7c5cff', spaceId: 'demo-space' },
  { id: 'EIP', short: 'EIP', name: 'Einführung in die Programmierung', color: '#14b8a6', spaceId: 'demo-space' },
  { id: 'ERA', short: 'ERA', name: 'Einführung in die Rechnerarchitektur', color: '#f97316', spaceId: 'demo-space' },
];
const DEMO_MODULE_MAP = Object.fromEntries(DEMO_MODULES.map((m) => [m.id, m])) as Record<string, UserModuleDto>;
import rawKnowledgeDs from './fixtures/demo-knowledge-ds.json';
import rawPath from './fixtures/demo-path.json';
import rawQuiz from './fixtures/demo-quiz.json';

type LocalizedText = { de: string; en: string };
type LocalizedList = { de: string[]; en: string[] };

interface RawDemoUnit {
  id: string;
  module: ModuleId;
  number: number;
  title: LocalizedText;
  summary: LocalizedText;
  concepts: LocalizedList;
  levels: {
    id: string;
    index: number;
    kind: LevelResponse['level']['kind'];
    title: LocalizedText;
    questionCount: number;
  }[];
}

const DEMO_PATH_RAW = rawPath as { modules: Record<ModuleId, RawDemoUnit[]> };
const DEMO_KNOWLEDGE_RAW = rawKnowledgeDs as {
  targetEntryId: string;
  de: KnowledgeModuleResponse;
  en: KnowledgeModuleResponse;
};
const DEMO_QUIZ_RAW = rawQuiz as {
  unit: { id: string; number: number; title: LocalizedText };
  level: {
    id: string;
    index: number;
    kind: LevelResponse['level']['kind'];
    title: LocalizedText;
    unitId: string;
    unitTitle: LocalizedText;
    module: ModuleId;
  };
  question: { de: ClientQuestion; en: ClientQuestion };
};

export const DEMO_GRAPH_TARGET_ID = DEMO_KNOWLEDGE_RAW.targetEntryId;
export const DEMO_QUIZ_QUESTION_ID = DEMO_QUIZ_RAW.question.de.id;

export interface DemoSnapshot {
  me: MeResponse;
  path: PathResponse;
  profile: ProfileResponse;
  cards: CardsOverview;
  quests: QuestsResponse;
  mastery: MasteryResponse;
  trainingNext: TrainingNextResponse;
  exams: ExamsResponse;
  knowledgeDs: KnowledgeModuleResponse;
  quizLevel: LevelResponse;
  quizQuestion: ClientQuestion;
  questionFoundations: QuestionFoundationsResponse;
  scriptEntries: KnowledgeEntry[];
}

function buildCalendarDays(today = new Date()): { day: string; xp: number }[] {
  const xpPattern = [20, 45, 30, 50, 15, 40, 24];
  const baseUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return xpPattern.map((xp, idx) => {
    const d = new Date(baseUtc - (xpPattern.length - 1 - idx) * 86_400_000);
    return { day: d.toISOString().slice(0, 10), xp };
  });
}

/** Deterministischer Demo-Fortschritt pro Modul (DS bis VO 15 Vertiefen, EIP/ERA im laufenden Semester). */
const MODULE_DONE_UNITS: Record<ModuleId, number> = {
  DS: 14,
  EIP: 10,
  ERA: 12,
};

function buildModuleUnits(mod: ModuleId, locale: Locale): { units: UnitNode[]; progress: number; doneLevels: number } {
  const rawUnits = DEMO_PATH_RAW.modules[mod] ?? [];
  const doneUnits = MODULE_DONE_UNITS[mod];
  let doneLevels = 0;
  let totalLevels = 0;

  const units: UnitNode[] = rawUnits.map((u, uIdx) => {
    const isCurrentUnit = mod === 'DS' ? u.id === 'ds-15' : uIdx === doneUnits;
    const isPastUnit = uIdx < doneUnits;
    const isLast = uIdx === rawUnits.length - 1;

    const levels = u.levels.map((lvl, lIdx) => {
      totalLevels++;
      let status: LevelStatus = 'locked';
      let stars = 0;
      let bestAccuracy: number | null = null;

      if (isPastUnit) {
        status = lIdx === 0 || (uIdx + lIdx) % 3 === 0 ? 'gold' : 'done';
        stars = status === 'gold' ? 3 : 2;
        bestAccuracy = status === 'gold' ? 1 : 0.85;
        doneLevels++;
      } else if (isCurrentUnit) {
        if (mod === 'DS') {
          if (lIdx < 2) {
            status = lIdx === 0 ? 'gold' : 'done';
            stars = lIdx === 0 ? 3 : 2;
            bestAccuracy = lIdx === 0 ? 1 : 0.82;
            doneLevels++;
          } else if (lIdx === 2) {
            status = 'open';
          }
        } else if (lIdx === 0) {
          status = 'open';
        }
      }

      return {
        id: lvl.id,
        index: lvl.index,
        kind: lvl.kind,
        title: lvl.title[locale],
        questionCount: lvl.questionCount,
        status,
        stars,
        bestAccuracy,
      };
    });

    return {
      id: u.id,
      module: u.module,
      number: u.number,
      title: u.title[locale],
      summary: u.summary[locale],
      concepts: u.concepts[locale],
      isNew: isLast,
      levels,
    };
  });

  const progress = totalLevels > 0 ? doneLevels / totalLevels : 0;
  return { units, progress, doneLevels };
}

function buildDemoEntryStates(): Record<string, KnowledgeEntryState> {
  return {
    'ds-15-k19': { state: 'uncertain', correct: 1, answered: 3, source: 'answers' },
    'ds-15-k16': { state: 'known', correct: 4, answered: 4, source: 'both' },
    'ds-15-k04': { state: 'known', correct: 3, answered: 3, source: 'cards' },
    'ds-15-k02': { state: 'known', correct: 3, answered: 3, source: 'both' },
    'ds-07-k16': { state: 'uncertain', correct: 2, answered: 4, source: 'answers' },
    'ds-04-k02': { state: 'known', correct: 3, answered: 3, source: 'cards' },
    'ds-05-k09': { state: 'known', correct: 2, answered: 2, source: 'cards' },
    'ds-03-k13': { state: 'known', correct: 5, answered: 5, source: 'both' },
    'ds-03-k14': { state: 'known', correct: 3, answered: 3, source: 'cards' },
  };
}

/** Erzeugt einen vollständigen, in sich konsistenten Demo-Datensatz (rein lokal, ohne Netz). */
export function buildDemoSnapshot(locale: Locale, now = new Date()): DemoSnapshot {
  const calendar = buildCalendarDays(now);
  const todayXp = calendar[calendar.length - 1]?.xp ?? 24;
  const weekXp = calendar.reduce((sum, d) => sum + d.xp, 0);

  const dsBuilt = buildModuleUnits('DS', locale);
  const eipBuilt = buildModuleUnits('EIP', locale);
  const eraBuilt = buildModuleUnits('ERA', locale);

  const path: PathResponse = {
    modules: [
      { id: 'DS', name: DEMO_MODULE_MAP.DS.name, color: DEMO_MODULE_MAP.DS.color, units: dsBuilt.units, progress: dsBuilt.progress },
      { id: 'EIP', name: DEMO_MODULE_MAP.EIP.name, color: DEMO_MODULE_MAP.EIP.color, units: eipBuilt.units, progress: eipBuilt.progress },
      { id: 'ERA', name: DEMO_MODULE_MAP.ERA.name, color: DEMO_MODULE_MAP.ERA.color, units: eraBuilt.units, progress: eraBuilt.progress },
    ],
  };

  const me: MeResponse = {
    user: {
      id: 0,
      username: 'demo',
      displayName: locale === 'de' ? 'Demo-Modus' : 'Demo Mode',
      role: 'user',
      mustChangePassword: false,
    },
    stats: {
      xp: 1840,
      coins: 145,
      streak: 6,
      longestStreak: 11,
      streakFreezes: 1,
      streakActiveToday: true,
      todayXp,
      dailyGoal: 30,
      league: 'Gold',
      weekXp,
      dueReviews: 4,
    },
    settings: {
      theme: 'default',
      frame: null,
      soundOn: false,
      weeklyRecap: false,
      locale,
      activePet: 'knoten',
      newsletter: 'none',
      email: null,
      emailVerified: false,
      google: false,
      hasPassword: false,
    },
    pets: [
      {
        petId: 'knoten',
        xp: 640,
        stage: 2,
        accessory: 'acc:glasses',
      },
    ],
    inventory: ['acc:glasses'],
    modules: DEMO_MODULES,
    engine: { canUpload: false, uploadLimit: null, uploadsToday: 0, reason: null },
  };

  const totalLevelsDone = dsBuilt.doneLevels + eipBuilt.doneLevels + eraBuilt.doneLevels;
  const profile: ProfileResponse = {
    user: me.user,
    pet: me.pets[0]!,
    joinedAt: calendar[0]!.day,
    stats: {
      ...me.stats,
      levelsDone: totalLevelsDone,
      perfectLevels: 18,
      questionsAnswered: 312,
      accuracy: 0.84,
    },
    calendar,
    achievements: [
      { id: 'first_level', unlocked: true },
      { id: 'streak_3', unlocked: true },
      { id: 'xp_500', unlocked: true },
      { id: 'evolve', unlocked: true },
    ],
    moduleProgress: DEMO_MODULES.map((m) => {
      const modNode = path.modules.find((x) => x.id === m.id)!;
      const done = modNode.units.reduce((n, u) => n + u.levels.filter((l) => l.status === 'done' || l.status === 'gold').length, 0);
      const total = modNode.units.reduce((n, u) => n + u.levels.length, 0);
      return { module: m.id, done, total };
    }),
  };

  const cards: CardsOverview = {
    modules: [
      { id: 'DS', total: 48, due: 5, fresh: 6, learning: 14, mastered: 28 },
      { id: 'EIP', total: 52, due: 3, fresh: 12, learning: 16, mastered: 24 },
      { id: 'ERA', total: 64, due: 4, fresh: 18, learning: 20, mastered: 26 },
    ],
  };

  const quests: QuestsResponse = {
    day: calendar[calendar.length - 1]!.day,
    quests: [
      {
        id: 'demo-q1',
        title: 'Beantworte 15 Fragen richtig',
        icon: 'item-xp',
        target: 15,
        progress: 15,
        coins: 15,
        done: true,
        claimed: false,
      },
      {
        id: 'demo-q2',
        title: 'Mach eine Wiederholungsrunde',
        icon: 'badge-practice',
        target: 1,
        progress: 0,
        coins: 10,
        done: false,
        claimed: false,
      },
      {
        id: 'demo-q3',
        title: 'Mach einen Klausur-Check',
        icon: 'item-flame',
        target: 1,
        progress: 0,
        coins: 20,
        done: false,
        claimed: false,
      },
    ],
  };

  const dsUnit15Title = DEMO_QUIZ_RAW.unit.title[locale];
  const nowIso = now.toISOString();
  const mastery: MasteryResponse = {
    modules: [
      {
        id: 'DS',
        name: DEMO_MODULE_MAP.DS.name,
        color: DEMO_MODULE_MAP.DS.color,
        untouched: 4,
        concepts: [
          {
            concept: locale === 'de' ? 'Distanz' : 'Distance',
            unitId: 'ds-15',
            unitNumber: 15,
            unitTitle: dsUnit15Title,
            answered: 3,
            correct: 1,
            score: 0.33,
            level: 'weak',
            lastWrong: true,
            wrongCount: 2,
            uncertain: true,
            lastAnsweredAt: nowIso,
          },
          {
            concept: locale === 'de' ? 'Binäre Relation' : 'Binary relation',
            unitId: 'ds-07',
            unitNumber: 7,
            unitTitle: dsBuilt.units[6]?.title ?? 'Fibonacci, Induktion, Relationen',
            answered: 4,
            correct: 2,
            score: 0.5,
            level: 'weak',
            lastWrong: false,
            wrongCount: 2,
            uncertain: true,
            lastAnsweredAt: nowIso,
          },
          {
            concept: locale === 'de' ? 'Relationpotenz' : 'Relation power',
            unitId: 'ds-15',
            unitNumber: 15,
            unitTitle: dsUnit15Title,
            answered: 3,
            correct: 2,
            score: 0.67,
            level: 'ok',
            lastWrong: false,
            wrongCount: 1,
            uncertain: true,
            lastAnsweredAt: nowIso,
          },
          {
            concept: locale === 'de' ? 'Gerichteter Pfad' : 'Directed path',
            unitId: 'ds-15',
            unitNumber: 15,
            unitTitle: dsUnit15Title,
            answered: 4,
            correct: 4,
            score: 1,
            level: 'strong',
            lastWrong: false,
            wrongCount: 0,
            uncertain: false,
            lastAnsweredAt: nowIso,
          },
        ],
      },
      {
        id: 'EIP',
        name: DEMO_MODULE_MAP.EIP.name,
        color: DEMO_MODULE_MAP.EIP.color,
        untouched: 6,
        concepts: [
          {
            concept: locale === 'de' ? 'Polymorphie' : 'Polymorphism',
            unitId: 'eip-10',
            unitNumber: 10,
            unitTitle: eipBuilt.units[9]?.title ?? 'Vererbung und Polymorphie',
            answered: 4,
            correct: 2,
            score: 0.5,
            level: 'weak',
            lastWrong: true,
            wrongCount: 2,
            uncertain: true,
            lastAnsweredAt: nowIso,
          },
        ],
      },
      {
        id: 'ERA',
        name: DEMO_MODULE_MAP.ERA.name,
        color: DEMO_MODULE_MAP.ERA.color,
        untouched: 8,
        concepts: [
          {
            concept: locale === 'de' ? 'Cache-Assoziativität' : 'Cache associativity',
            unitId: 'era-13',
            unitNumber: 13,
            unitTitle: eraBuilt.units[12]?.title ?? 'Caches: Aufbau, Misses, Strategien',
            answered: 5,
            correct: 3,
            score: 0.6,
            level: 'ok',
            lastWrong: true,
            wrongCount: 2,
            uncertain: true,
            lastAnsweredAt: nowIso,
          },
        ],
      },
    ],
  };

  const trainingNext: TrainingNextResponse = {
    kind: 'weak',
    module: 'DS',
    concept: locale === 'de' ? 'Distanz' : 'Distance',
    evidence: { correct: 1, answered: 3 },
    estimateMin: 4,
    href: '/weak/DS',
  };

  const exams: ExamsResponse = { exams: [] };

  const baseKnowledge = locale === 'en' ? DEMO_KNOWLEDGE_RAW.en : DEMO_KNOWLEDGE_RAW.de;
  const entryStates = buildDemoEntryStates();
  const masteredEntryIds = Object.entries(entryStates)
    .filter(([, s]) => s.state === 'known')
    .map(([id]) => id);

  const knowledgeDs: KnowledgeModuleResponse = {
    ...baseKnowledge,
    entryStates,
    masteredEntryIds,
  };

  const quizQuestion = DEMO_QUIZ_RAW.question[locale];
  const quizLevel: LevelResponse = {
    level: {
      id: DEMO_QUIZ_RAW.level.id,
      index: DEMO_QUIZ_RAW.level.index,
      kind: DEMO_QUIZ_RAW.level.kind,
      title: DEMO_QUIZ_RAW.level.title[locale],
      unitId: DEMO_QUIZ_RAW.level.unitId,
      unitTitle: DEMO_QUIZ_RAW.level.unitTitle[locale],
      module: DEMO_QUIZ_RAW.level.module,
    },
    questions: [quizQuestion],
  };

  const entryById = new Map<string, KnowledgeEntry & { unitNumber: number }>();
  for (const unit of knowledgeDs.units) {
    for (const entry of unit.entries) {
      entryById.set(entry.id, { ...entry, unitNumber: unit.unitNumber });
    }
  }

  const questionFoundations: QuestionFoundationsResponse = {
    module: 'DS',
    entries: [
      {
        id: 'ds-15-k19',
        term: entryById.get('ds-15-k19')?.term ?? (locale === 'de' ? 'Distanz' : 'Distance'),
        unitNumber: 15,
        relation: 'concept',
        state: 'uncertain',
        correct: 1,
        answered: 3,
      },
      {
        id: 'ds-15-k16',
        term: entryById.get('ds-15-k16')?.term ?? (locale === 'de' ? 'Gerichteter Pfad' : 'Directed path'),
        unitNumber: 15,
        relation: 'concept',
        state: 'known',
        correct: 4,
        answered: 4,
      },
      {
        id: 'ds-15-k04',
        term: entryById.get('ds-15-k04')?.term ?? (locale === 'de' ? 'Gerichtete Kante' : 'Directed edge'),
        unitNumber: 15,
        relation: 'prerequisite',
        state: 'known',
        correct: 3,
        answered: 3,
      },
    ],
  };

  const scriptIds = ['ds-15-k02', 'ds-15-k16', 'ds-15-k19', 'ds-15-k20'];
  const scriptEntries = scriptIds
    .map((id) => entryById.get(id))
    .filter((x): x is KnowledgeEntry & { unitNumber: number } => Boolean(x));

  return {
    me,
    path,
    profile,
    cards,
    quests,
    mastery,
    trainingNext,
    exams,
    knowledgeDs,
    quizLevel,
    quizQuestion,
    questionFoundations,
    scriptEntries,
  };
}
