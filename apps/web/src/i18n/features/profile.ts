import { createFeatureT } from '../feature.ts';

const en = {
  Einstellungen: 'Settings',
} as const;

export const { useT: useProfileT, text: profileText } = createFeatureT(en);
