import { createFeatureT } from '../feature.ts';

const en = {
  Demo: 'Demo',
} as const;

export const { useT: useDemoT, text: demoText } = createFeatureT(en);
