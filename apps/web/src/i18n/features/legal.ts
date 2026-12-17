import { createFeatureT } from '../feature.ts';

const en = {
  AGB: 'Terms',
  Datenschutz: 'Privacy',
  Datenschutzerklärung: 'Privacy notice',
  'Nutzungsbedingungen': 'Terms of Use',
  'English summary': 'English summary',
  'Mit der Registrierung akzeptierst du die': 'By registering, you accept the',
  'und bestätigst, die': 'and confirm that you have read the',
} as const;

export const { useT: useLegalT, text: legalText } = createFeatureT(en);
