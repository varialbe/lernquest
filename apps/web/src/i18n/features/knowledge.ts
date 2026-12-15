import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useKnowledgeT, text: knowledgeText } = createFeatureT(en);
