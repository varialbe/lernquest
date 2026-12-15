import { createFeatureT } from '../feature.ts';

const en = {
  Einstellungen: 'Settings',
} as const;

export const { useT: useShellT, text: shellText } = createFeatureT(en);
