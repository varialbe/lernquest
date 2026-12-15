import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useHomeT, text: homeText } = createFeatureT(en);
