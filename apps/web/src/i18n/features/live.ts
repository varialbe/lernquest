import { createFeatureT } from '../feature.ts';

const en = {
  'Live-Session starten': 'Host live session',
  'Live-Session beitreten': 'Join live session',
} as const;

export const { useT: useLiveT, text: liveText } = createFeatureT(en);
