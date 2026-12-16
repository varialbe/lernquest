import { describe, expect, it } from 'vitest';
import { ECONOMY, PETS, SHOP_ITEMS, type MeResponse } from '@lernquest/shared';
import {
  SHOP_CATEGORY_ORDER,
  frameGradient,
  getCollectionSummary,
  getPetStageTimeline,
  getShopItemState,
  itemsInCategory,
  parseShopCategoryParam,
  shopItemAssetName,
} from '../src/features/collection/collectionModel.ts';
import { collectionText } from '../src/i18n/features/collection.ts';

function makeMe(overrides?: Partial<MeResponse>): MeResponse {
  return {
    user: { id: 1, username: 'ada', displayName: 'Ada', role: 'user', mustChangePassword: false },
    stats: {
      xp: 450,
      coins: 110,
      streak: 3,
      longestStreak: 5,
      streakFreezes: 1,
      streakActiveToday: true,
      todayXp: 20,
      dailyGoal: 30,
      league: 'Bronze',
      weekXp: 120,
      dueReviews: 0,
    },
    settings: {
      theme: 'default',
      frame: null,
      soundOn: true,
      weeklyRecap: false,
      locale: null,
      activePet: 'bit',
      newsletter: 'none',
      email: null,
      emailVerified: false,
      google: false,
      hasPassword: true,
    },
    pets: [{ petId: 'bit', xp: 450, stage: 2, accessory: 'acc:glasses' }],
    inventory: ['acc:glasses', 'theme:ocean', 'frame:gold'],
    ...overrides,
  };
}

describe('getPetStageTimeline', () => {
  const bit = PETS.find((p) => p.id === 'bit')!;

  it('berechnet Stufe 1 mit Fortschritt und fehlenden XP zu Stufe 2', () => {
    const timeline = getPetStageTimeline(bit, { petId: 'bit', xp: 150, stage: 1, accessory: null });
    expect(timeline.owned).toBe(true);
    expect(timeline.currentStage).toBe(1);
    expect(timeline.progress).toBeCloseTo(0.5);
    expect(timeline.xpToNext).toBe(150);
    expect(timeline.nextStageThreshold).toBe(300);
    expect(timeline.stages.map((s) => s.unlocked)).toEqual([true, false, false]);
    expect(timeline.stages[1]?.remainingXp).toBe(150);
    expect(timeline.stages[2]?.remainingXp).toBe(850);
  });

  it('berechnet Stufe 2 zwischen 300 und 1000 XP korrekt', () => {
    const timeline = getPetStageTimeline(bit, { petId: 'bit', xp: 650, stage: 2, accessory: null });
    expect(timeline.currentStage).toBe(2);
    expect(timeline.progress).toBeCloseTo(0.5);
    expect(timeline.xpToNext).toBe(350);
    expect(timeline.stages.map((s) => s.unlocked)).toEqual([true, true, false]);
    expect(timeline.stages[1]?.current).toBe(true);
  });

  it('erreicht bei 1000+ XP Stufe 3 als Maximalstufe', () => {
    const timeline = getPetStageTimeline(bit, { petId: 'bit', xp: 1200, stage: 3, accessory: null });
    expect(timeline.currentStage).toBe(3);
    expect(timeline.progress).toBe(1);
    expect(timeline.xpToNext).toBe(0);
    expect(timeline.nextStageThreshold).toBeNull();
    expect(timeline.stages.map((s) => s.unlocked)).toEqual([true, true, true]);
  });

  it('markiert alle Stufen eines unbesessenen Pets als gesperrt mit Ziel-XP', () => {
    const timeline = getPetStageTimeline(bit);
    expect(timeline.owned).toBe(false);
    expect(timeline.currentStage).toBe(1);
    expect(timeline.stages.every((s) => !s.unlocked)).toBe(true);
    expect(timeline.stages.map((s) => s.remainingXp)).toEqual([0, 300, 1000]);
  });
});

describe('getShopItemState', () => {
  it('prüft Besitz, Ausrüstung und fehlende Coins über alle Kategorien', () => {
    const me = makeMe();
    const petBit = SHOP_ITEMS.find((i) => i.id === 'pet:lambda')!; // 120 Coins
    const accOwned = SHOP_ITEMS.find((i) => i.id === 'acc:glasses')!;
    const accNew = SHOP_ITEMS.find((i) => i.id === 'acc:crown')!; // 250 Coins
    const themeOwned = SHOP_ITEMS.find((i) => i.id === 'theme:ocean')!;
    const frameOwned = SHOP_ITEMS.find((i) => i.id === 'frame:gold')!;
    const freeze = SHOP_ITEMS.find((i) => i.id === 'powerup:streak_freeze')!;

    expect(getShopItemState(petBit, me)).toEqual({
      owned: false,
      equipped: false,
      affordable: false,
      missingCoins: 10,
    });

    expect(getShopItemState(accOwned, me)).toEqual({
      owned: true,
      equipped: true,
      affordable: true,
      missingCoins: 0,
    });

    expect(getShopItemState(accNew, me)).toEqual({
      owned: false,
      equipped: false,
      affordable: false,
      missingCoins: 140,
    });

    expect(getShopItemState(themeOwned, me)).toMatchObject({ owned: true, equipped: false });
    expect(getShopItemState(frameOwned, me)).toMatchObject({ owned: true, equipped: false });

    expect(getShopItemState(freeze, me)).toEqual({
      owned: false,
      equipped: false,
      affordable: true,
      missingCoins: 0,
      quantity: { current: 1, max: ECONOMY.maxStreakFreezes },
    });

    const fullFreezeMe = makeMe({ stats: { ...me.stats, streakFreezes: ECONOMY.maxStreakFreezes } });
    expect(getShopItemState(freeze, fullFreezeMe).owned).toBe(true);
  });
});

describe('Sammlung, Shop-Helfer & i18n', () => {
  it('summiert Sammlungsfortschritt ehrlich', () => {
    const summary = getCollectionSummary([
      { petId: 'bit', xp: 1050, stage: 3, accessory: null },
      { petId: 'knoten', xp: 20, stage: 1, accessory: null },
    ]);
    expect(summary).toEqual({ ownedCount: 2, totalCount: PETS.length, maxStageCount: 1 });
  });

  it('parst ?cat Parameter sicher und liefert Kategorien in erwarteter Reihenfolge', () => {
    expect(SHOP_CATEGORY_ORDER).toEqual(['pet', 'accessory', 'theme', 'frame', 'powerup']);
    expect(parseShopCategoryParam('?cat=accessory')).toBe('accessory');
    expect(parseShopCategoryParam('?cat=unknown')).toBe('pet');
    expect(parseShopCategoryParam('')).toBe('pet');
    expect(itemsInCategory(SHOP_ITEMS, 'frame').length).toBe(3);
    expect(shopItemAssetName('powerup:streak_freeze')).toBe('item-streak_freeze');
    expect(shopItemAssetName('acc:grad_cap')).toBe('acc-grad_cap');
    expect(frameGradient('gold')).toContain('var(--c-gold)');
    expect(frameGradient('missing')).toBeUndefined();
  });

  it('übersetzt Collection-Texte vollständig ins Englische', () => {
    expect(collectionText('Stufe {stage} von 3', { stage: 2 }, 'de')).toBe('Stufe 2 von 3');
    expect(collectionText('Stufe {stage} von 3', { stage: 2 }, 'en')).toBe('Stage 2 of 3');
    expect(collectionText('Anprobe: {name}', { name: 'Krone' }, 'en')).toBe('Trying on: Krone');
  });
});
