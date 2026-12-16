import type { CardSession, CardsOverview, KnowledgeEntryState, KnowledgeModuleResponse, ModuleId } from '@lernquest/shared';

export type CardCounts = { due: number | null; fresh: number | null; mastered: number | null };
export type CardRoundProgress = {
  queue: string[];
  answered: Record<string, boolean>;
  seen: string[];
  flipped: boolean;
  cardTurn: number;
  reviewSchedule: Record<string, string>;
  pendingReviews: number;
  reviewFailed: boolean;
};

export function restoreCardQueue<T extends { entry: { id: string } }>(cards: T[], queueIds: string[] | undefined): T[] {
  if (!queueIds) return cards;
  const byId = new Map(cards.map((card) => [card.entry.id, card]));
  return queueIds.map((id) => byId.get(id)).filter((card): card is T => Boolean(card));
}

export function cardSessionHref(module: ModuleId, unitId: string | null, start: boolean, round = 0): string {
  const params = new URLSearchParams({ m: module });
  if (unitId) params.set('unit', unitId);
  if (start) params.set('start', '1');
  if (round > 0) params.set('r', String(round));
  return `/karten?${params.toString()}`;
}

export function parseCardRound(search: string): number {
  const value = Number(new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('r'));
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/** Modulzahlen stammen aus der Kartenübersicht; die Unit-Zahlen werden aus ihren Einträgen berechnet. */
export function getCardCounts({
  overview,
  module,
  unitId,
  units,
  session,
  entryStates = {},
  masteredEntryIds = [],
}: {
  overview: CardsOverview | undefined;
  module: ModuleId;
  unitId: string | null;
  units: KnowledgeModuleResponse['units'];
  session: CardSession | undefined;
  entryStates?: Record<string, KnowledgeEntryState>;
  masteredEntryIds?: string[];
}): CardCounts {
  if (!unitId) {
    const stats = overview?.modules.find((item) => item.id === module);
    return { due: stats?.due ?? null, fresh: stats?.fresh ?? null, mastered: stats?.mastered ?? null };
  }

  const unit = units.find((item) => item.unitId === unitId);
  if (!unit) return { due: null, fresh: null, mastered: null };

  const mastered = new Set(masteredEntryIds);
  const freshCount = unit.entries.filter((entry) => {
    if (mastered.has(entry.id)) return false;
    const state = entryStates[entry.id];
    return !state || state.source === 'answers';
  }).length;
  const masteredCount = unit.entries.filter((entry) => mastered.has(entry.id)).length;
  const dueCount = session
    ? session.cards.filter((card) => card.unitId === unitId && card.box !== null).length + session.dueLeft
    : null;

  return { due: dueCount, fresh: freshCount, mastered: masteredCount };
}

export function filterCardUnits<T extends { unitNumber: number; unitTitle: string }>(units: T[], query: string, locale: string): T[] {
  const term = query.trim().toLocaleLowerCase(locale);
  if (!term) return units;
  return units.filter((unit) =>
    `vo ${unit.unitNumber} ${unit.unitNumber} ${unit.unitTitle}`.toLocaleLowerCase(locale).includes(term),
  );
}
