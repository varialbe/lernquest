import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useCardsT, text: cardsText } = createFeatureT(en);
