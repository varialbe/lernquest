import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useAuthT, text: authText } = createFeatureT(en);
