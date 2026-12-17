import { createFeatureT } from '../feature.ts';

const en = {
  'Noch kein Fach vorhanden': 'No subject yet',
  Fach: 'Subject',
  'Fach auswählen': 'Choose a subject',
  'Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.':
    'Your knowledge space is empty. Add a subject to see learning content here.',
  'Noch keine Units in diesem Fach': 'No units in this subject yet',
  'Noch keine Praxis-Level in diesem Fach': 'No practice levels in this subject yet',
  'Wissen wird noch aufgebaut': 'Knowledge is still being prepared',
  'Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.':
    'Learning content will appear here once it is available for this subject.',
  'Stoff wird gerade verarbeitet': 'Your material is being processed',
  'Das dauert meist 30 bis 60 Minuten. Deine Lerninhalte erscheinen hier automatisch.':
    'This usually takes 30 to 60 minutes. Your learning content will appear here automatically.',
  'Fortschritt ansehen': 'View progress',
  'Stoff hochladen': 'Upload material',
  'Uploads sind für dein Konto aktuell nicht freigeschaltet. Bitte eine uploadberechtigte Person aus deinem Wissensbereich, Inhalte einzustellen.':
    'Uploads are not enabled for your account. Ask someone with upload access in your knowledge space to add material.',
  'Dein tägliches Uploadlimit ist erreicht. Morgen kannst du wieder Stoff hochladen.':
    'You have reached today’s upload limit. You can upload material again tomorrow.',
  'Nur die Besitzerperson eines Wissensbereichs kann Stoff hochladen. Bitte die Besitzerperson, Inhalte einzustellen.':
    'Only the owner of a knowledge space can upload material. Ask the owner to add content.',
} as const;

export const { useT: useContentT, text: contentText } = createFeatureT(en);
