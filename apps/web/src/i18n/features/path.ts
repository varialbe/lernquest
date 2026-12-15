import { createFeatureT } from '../feature.ts';

const en = {
  Lernpfad: 'Learning path',
} as const;

export const { useT: usePathT, text: pathText } = createFeatureT(en);
