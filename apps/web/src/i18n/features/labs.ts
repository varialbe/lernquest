import { createFeatureT } from '../feature.ts';

const en = {
  Labs: 'Labs',
  'Wissensgraph': 'Knowledge graph',
  'Cache-Labor': 'Cache lab',
  'Java-Labor': 'Java lab',
} as const;

export const { useT: useLabsT, text: labsText } = createFeatureT(en);
