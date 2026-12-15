import { createFeatureT } from '../feature.ts';

const en = {} as const;

export const { useT: useQuizT, text: quizText } = createFeatureT(en);
