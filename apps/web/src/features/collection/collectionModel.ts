import {
  ECONOMY,
  PET_STAGE_XP,
  PETS,
  SHOP_ITEMS,
  petStage,
  type MeResponse,
  type PetDef,
  type PetState,
  type ShopCategory,
  type ShopItem,
} from '@lernquest/shared';

export type StageDescriptor = {
  stage: 1 | 2 | 3;
  name: string;
  requiredXp: number;
  unlocked: boolean;
  current: boolean;
  remainingXp: number;
};

export type PetStageTimeline = {
  owned: boolean;
  xp: number;
  currentStage: 1 | 2 | 3;
  progress: number;
  xpToNext: number;
  nextStageThreshold: number | null;
  stages: StageDescriptor[];
};

export type ShopItemState = {
  owned: boolean;
  equipped: boolean;
  affordable: boolean;
  missingCoins: number;
  quantity?: { current: number; max: number };
};

export const SHOP_CATEGORY_ORDER: readonly ShopCategory[] = ['pet', 'accessory', 'theme', 'frame', 'powerup'];

/** CSS-Verläufe für Profilrahmen ausschließlich über Design-Tokens. */
export const FRAME_GRADIENTS: Record<string, string> = {
  gold: 'conic-gradient(from 0deg, color-mix(in oklab, var(--c-gold) 55%, white), var(--c-gold), var(--c-gold-dark), color-mix(in oklab, var(--c-gold) 55%, white))',
  rainbow: 'conic-gradient(var(--c-error), var(--c-flame), var(--c-gold), var(--c-success), var(--c-sky), var(--c-primary), var(--c-error))',
  circuit: 'repeating-conic-gradient(var(--c-success-dark) 0 12deg, var(--c-success) 12deg 24deg)',
};

/** Liefert den CSS-Verlauf für einen Profilrahmen oder `undefined`. */
export function frameGradient(frame: string | null | undefined): string | undefined {
  if (!frame) return undefined;
  return FRAME_GRADIENTS[frame];
}

/** Berechnet Entwicklungsstufen 1–3, Fortschritt und fehlende XP für ein Pet. */
export function getPetStageTimeline(petDef: PetDef, ownedState?: PetState): PetStageTimeline {
  const owned = Boolean(ownedState);
  const xp = ownedState?.xp ?? 0;
  const currentStage: 1 | 2 | 3 = owned ? petStage(xp) : 1;

  let progress = 0;
  let xpToNext = 0;
  let nextStageThreshold: number | null = null;

  if (!owned) {
    progress = 0;
    xpToNext = PET_STAGE_XP[1];
    nextStageThreshold = PET_STAGE_XP[1];
  } else if (currentStage === 1) {
    const target = PET_STAGE_XP[1];
    progress = Math.min(1, Math.max(0, xp / target));
    xpToNext = Math.max(0, target - xp);
    nextStageThreshold = target;
  } else if (currentStage === 2) {
    const base = PET_STAGE_XP[1];
    const target = PET_STAGE_XP[2];
    progress = Math.min(1, Math.max(0, (xp - base) / (target - base)));
    xpToNext = Math.max(0, target - xp);
    nextStageThreshold = target;
  } else {
    progress = 1;
    xpToNext = 0;
    nextStageThreshold = null;
  }

  const stages: StageDescriptor[] = ([1, 2, 3] as const).map((stage, idx) => {
    const requiredXp = PET_STAGE_XP[idx]!;
    const unlocked = owned && currentStage >= stage;
    return {
      stage,
      name: petDef.stageNames[idx]!,
      requiredXp,
      unlocked,
      current: owned && currentStage === stage,
      remainingXp: owned ? Math.max(0, requiredXp - xp) : requiredXp,
    };
  });

  return {
    owned,
    xp,
    currentStage,
    progress,
    xpToNext,
    nextStageThreshold,
    stages,
  };
}

/** Ermittelt Besitz-, Ausrüstungs- und Preisstatus eines Shop-Artikels für den aktuellen Nutzer. */
export function getShopItemState(item: ShopItem, me: MeResponse, activePetState?: PetState): ShopItemState {
  const coins = me.stats.coins;
  const affordable = coins >= item.price;
  const missingCoins = Math.max(0, item.price - coins);

  if (item.category === 'pet') {
    const petId = item.id.slice(4);
    const owned = me.pets.some((p) => p.petId === petId);
    const equipped = me.settings.activePet === petId;
    return { owned, equipped, affordable, missingCoins };
  }

  if (item.id === 'powerup:streak_freeze') {
    const current = me.stats.streakFreezes;
    const max = ECONOMY.maxStreakFreezes;
    return {
      owned: current >= max,
      equipped: false,
      affordable,
      missingCoins,
      quantity: { current, max },
    };
  }

  const owned = me.inventory.includes(item.id);
  let equipped = false;
  if (item.category === 'accessory') {
    const targetPet = activePetState ?? me.pets.find((p) => p.petId === me.settings.activePet);
    equipped = targetPet?.accessory === item.id;
  } else if (item.category === 'theme') {
    equipped = me.settings.theme === item.id.slice(6);
  } else if (item.category === 'frame') {
    equipped = me.settings.frame === item.id.slice(6);
  }

  return { owned, equipped, affordable, missingCoins };
}

/** Summiert den Sammlungsfortschritt über alle verfügbaren Pets. */
export function getCollectionSummary(pets: PetState[]): { ownedCount: number; totalCount: number; maxStageCount: number } {
  const ownedIds = new Set(pets.map((p) => p.petId));
  const ownedCount = PETS.filter((p) => ownedIds.has(p.id)).length;
  const maxStageCount = pets.filter((p) => petStage(p.xp) === 3).length;
  return { ownedCount, totalCount: PETS.length, maxStageCount };
}

/** Filtert Shop-Artikel für eine Kategorie in Katalog-Reihenfolge. */
export function itemsInCategory(items: ShopItem[], category: ShopCategory): ShopItem[] {
  return items.filter((item) => item.category === category);
}

/** Liest `?cat=...` aus der URL und fällt sicher auf `'pet'` zurück. */
export function parseShopCategoryParam(search: string): ShopCategory {
  const cat = new URLSearchParams(search).get('cat');
  if (cat && (SHOP_CATEGORY_ORDER as readonly string[]).includes(cat)) {
    return cat as ShopCategory;
  }
  return 'pet';
}

/** Bild-Asset-Name für ein Shop-Item (ohne Extension). */
export function shopItemAssetName(itemId: string): string {
  if (itemId === 'powerup:streak_freeze') return 'item-streak_freeze';
  return itemId.replace(':', '-');
}

/** Standard-Katalogfallback, falls Tests ohne API-Antwort arbeiten. */
export { SHOP_ITEMS };
