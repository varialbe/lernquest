import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useTrainT, text: trainText } = createFeatureT(en);
