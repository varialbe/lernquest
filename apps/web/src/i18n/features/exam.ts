import { createFeatureT } from '../feature.ts';

const en = {
  'Klausur vorbereiten': 'Exam setup',
} as const;

export const { useT: useExamT, text: examText } = createFeatureT(en);
