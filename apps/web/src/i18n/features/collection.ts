import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useCollectionT, text: collectionText } = createFeatureT(en);
