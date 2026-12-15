import { createFeatureT } from '../feature.ts';

const en = {
  Community: 'Community',
} as const;

export const { useT: useCommunityT, text: communityText } = createFeatureT(en);
