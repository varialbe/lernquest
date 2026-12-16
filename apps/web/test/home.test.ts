import { describe, expect, it } from 'vitest';
import type { CardsOverview, MeResponse, PathResponse, UnitNode } from '@lernquest/shared';
import {
  buildHomeContext,
  estimateLevelMinutes,
  formatWeekdayShort,
  getGreetingKey,
  petEvolutionProgress,
  recentSevenDays,
  selectContinueTarget,
  selectLatestUnits,
  selectModuleOverviews,
  totalDueCardsCount,
} from '../src/features/home/homeModel.ts';

function unit(id: string, module: 'DS' | 'EIP' | 'ERA', number: number, statuses: ('locked' | 'open' | 'done' | 'gold')[], isNew = false): UnitNode {
  return {
    id,
    module,
    number,
    title: `Unit ${number}`,
    summary: `Summary ${number}`,
    concepts: ['A', 'B'],
    isNew,
    levels: statuses.map((status, idx) => ({
      id: `${id}-l${idx + 1}`,
      index: idx,
      kind: idx === 0 ? 'basics' : idx === 1 ? 'apply' : idx === 2 ? 'deepen' : 'boss',
      title: `Level ${idx + 1}`,
      questionCount: 8,
      status,
      stars: status === 'gold' ? 3 : status === 'done' ? 2 : 0,
      bestAccuracy: status === 'done' || status === 'gold' ? 0.85 : null,
    })),
  };
}

const samplePath: PathResponse = {
  modules: [
    {
      id: 'DS',
      name: 'Diskrete Strukturen',
      color: '#7c5cff',
      progress: 0.5,
      units: [
        unit('ds-01', 'DS', 1, ['gold', 'done', 'done', 'done']),
        unit('ds-02', 'DS', 2, ['open', 'locked', 'locked', 'locked']),
        unit('ds-03', 'DS', 3, ['locked', 'locked', 'locked', 'locked'], true),
      ],
    },
    {
      id: 'EIP',
      name: 'EIP',
      color: '#14b8a6',
      progress: 1,
      units: [unit('eip-01', 'EIP', 1, ['gold', 'gold', 'gold', 'gold'])],
    },
    {
      id: 'ERA',
      name: 'ERA',
      color: '#f97316',
      progress: 0,
      units: [unit('era-01', 'ERA', 1, ['open', 'locked', 'locked', 'locked'])],
    },
  ],
};

describe('homeModel', () => {
  it('picks greeting keys by hour of day', () => {
    expect(getGreetingKey(6)).toBe('Guten Morgen, {name}');
    expect(getGreetingKey(10)).toBe('Guten Morgen, {name}');
    expect(getGreetingKey(11)).toBe('Guten Tag, {name}');
    expect(getGreetingKey(17)).toBe('Guten Tag, {name}');
    expect(getGreetingKey(18)).toBe('Guten Abend, {name}');
    expect(getGreetingKey(0)).toBe('Guten Abend, {name}');
    expect(getGreetingKey(4)).toBe('Guten Abend, {name}');
  });

  it('estimates duration honestly from question count', () => {
    expect(estimateLevelMinutes(0)).toBe(1);
    expect(estimateLevelMinutes(8)).toBe(6);
    expect(estimateLevelMinutes(12)).toBe(9);
  });

  it('selects the next open level in the preferred module first, then falls back cleanly', () => {
    const dsTarget = selectContinueTarget(samplePath, 'DS');
    expect(dsTarget?.level.id).toBe('ds-02-l1');
    expect(dsTarget?.isReplay).toBe(false);
    expect(dsTarget?.fromFallbackModule).toBe(false);

    const eipFallback = selectContinueTarget(samplePath, 'EIP');
    expect(eipFallback?.module).toBe('DS');
    expect(eipFallback?.level.id).toBe('ds-02-l1');
    expect(eipFallback?.fromFallbackModule).toBe(true);

    const allDonePath: PathResponse = {
      modules: [
        { id: 'DS', name: 'DS', color: '#7c5cff', progress: 1, units: [unit('ds-01', 'DS', 1, ['gold', 'done'])] },
      ],
    };
    const replay = selectContinueTarget(allDonePath, 'DS');
    expect(replay?.isReplay).toBe(true);
    expect(replay?.level.id).toBe('ds-01-l2');
  });

  it('computes module overviews with progress and current unit', () => {
    const overviews = selectModuleOverviews(samplePath);
    expect(overviews).toHaveLength(3);
    expect(overviews[0]).toMatchObject({ id: 'DS', doneLevels: 4, totalLevels: 12, allDone: false });
    expect(overviews[0]?.currentUnit?.id).toBe('ds-02');
    expect(overviews[1]).toMatchObject({ id: 'EIP', doneLevels: 4, totalLevels: 4, allDone: true });
    expect(overviews[2]?.currentUnit?.id).toBe('era-01');
  });

  it('selects latest units preferring isNew and otherwise highest number', () => {
    const latest = selectLatestUnits(samplePath);
    expect(latest.map((x) => [x.module, x.unit.id, x.unit.isNew, x.practiceLevelId])).toEqual([
      ['DS', 'ds-03', true, 'ds-03-l1'],
      ['EIP', 'eip-01', false, 'eip-01-l1'],
      ['ERA', 'era-01', false, 'era-01-l1'],
    ]);
  });

  it('summarizes 7-day calendar XP and pet evolution stages', () => {
    const cal = Array.from({ length: 10 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, xp: i * 10 }));
    const seven = recentSevenDays(cal);
    expect(seven.days).toHaveLength(7);
    expect(seven.totalXp).toBe(30 + 40 + 50 + 60 + 70 + 80 + 90);
    expect(seven.maxXp).toBe(90);

    expect(petEvolutionProgress({ petId: 'bit', xp: 150, stage: 1, accessory: null })).toMatchObject({
      stage: 1,
      progress: 0.5,
      xpToNext: 150,
      nextStageIndex: 1,
    });
    expect(petEvolutionProgress({ petId: 'bit', xp: 650, stage: 2, accessory: null })).toMatchObject({
      stage: 2,
      progress: 0.5,
      xpToNext: 350,
      nextStageIndex: 2,
    });
    expect(petEvolutionProgress({ petId: 'bit', xp: 1200, stage: 3, accessory: null })).toMatchObject({
      stage: 3,
      progress: 1,
      xpToNext: 0,
      nextStageIndex: null,
    });
  });

  it('builds honest context specs and weekday labels', () => {
    const baseStats: MeResponse['stats'] = {
      xp: 120,
      coins: 30,
      streak: 4,
      longestStreak: 4,
      streakFreezes: 1,
      streakActiveToday: true,
      todayXp: 10,
      dailyGoal: 30,
      league: 'Bronze',
      weekXp: 80,
      dueReviews: 3,
    };
    expect(buildHomeContext(baseStats, 2)).toEqual({ kind: 'remaining_streak_due', remaining: 20, due: 5 });
    expect(buildHomeContext({ ...baseStats, todayXp: 35 }, 0)).toEqual({ kind: 'goal_done_due', due: 3 });
    expect(buildHomeContext({ ...baseStats, todayXp: 35, dueReviews: 0 }, 0)).toEqual({ kind: 'goal_done_streak', streak: 4 });
    expect(buildHomeContext({ ...baseStats, todayXp: 0, streak: 0, dueReviews: 0 }, 0)).toEqual({ kind: 'start_fresh' });

    const cards: CardsOverview = {
      modules: [
        { id: 'DS', total: 20, due: 4, fresh: 5, learning: 3, mastered: 2 },
        { id: 'EIP', total: 10, due: 1, fresh: 2, learning: 1, mastered: 0 },
        { id: 'ERA', total: 10, due: 0, fresh: 10, learning: 0, mastered: 0 },
      ],
    };
    expect(totalDueCardsCount(cards)).toBe(5);
    expect(formatWeekdayShort('2026-12-14', 'de')).toBe('Mo');
    expect(formatWeekdayShort('2026-12-14', 'en')).toBe('Mon');
  });
});
