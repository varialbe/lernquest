import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useSearchT, text: searchText } = createFeatureT(en);
