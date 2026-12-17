import { createFeatureT } from '../feature.ts';

const en = {
  // Navigation & Seitentitel
  'Mein Stoff': 'My materials',
  Wissensbereich: 'Knowledge space',
  Nutzungsbedingungen: 'Terms of use',
  'LERNEN / EIGENER STOFF': 'LEARN / YOUR MATERIALS',
  'COMMUNITY / WISSENSBEREICH': 'COMMUNITY / KNOWLEDGE SPACE',

  // /stoff Kopf & Kontingent
  'Lade deine eigenen Vorlesungsnotizen oder Folien hoch und lerne daraus.':
    'Upload your own lecture notes or slides and turn them into interactive study material.',
  'Noch {remaining} von {limit} heute': '{remaining} of {limit} left today',
  'Tageskontingent ausgeschöpft ({limit} von {limit})': 'Daily limit reached ({limit} of {limit})',
  'Unbegrenztes Kontingent': 'Unlimited uploads',
  'Hochgeladener Stoff wird mit KI (OpenAI) verarbeitet.':
    'Uploaded materials are processed with AI (OpenAI).',
  Datenschutz: 'Privacy policy',
  'Die Erstellung dauert meist 30 bis 60 Minuten. Du kannst die Seite danach einfach schließen.':
    'Generation usually takes 30 to 60 minutes. You can safely close this page afterwards.',

  // Ohne Upload-Recht / Limit
  'Eigene Uploads sind nicht freigeschaltet': 'Own uploads are not enabled',
  'Eigene Dateien kannst du nur hochladen, wenn du dich mit einem gültigen Einladungscode registriert hast. Nachträglich lässt sich das leider nicht freischalten.':
    'Uploading your own files is only available for accounts registered with a valid invitation code. This cannot be unlocked afterwards.',
  'Du kannst aber jederzeit über einen Einladungslink einem Wissensbereich beitreten und dort mitlernen.':
    'You can still join any knowledge space via an invite link and learn together.',
  'Zum Wissensbereich': 'Go to knowledge space',
  'Zum Lernpfad': 'Go to learning path',
  'Tageslimit erreicht': 'Daily limit reached',
  'Du hast heute bereits {limit} Dateien hochgeladen. Morgen ab Mitternacht kannst du wieder neuen Stoff hochladen.':
    'You have already uploaded {limit} files today. Your daily limit resets at midnight (Berlin time).',
  'Fehlgeschlagene Dateien kannst du trotzdem erneut versuchen, ohne dass es auf dein Tageslimit zählt.':
    'You can still retry failed files without counting against your daily limit.',

  // Fächer (Module)
  '1. Fach wählen oder anlegen': '1. Choose or create a subject',
  'Meine Fächer': 'My subjects',
  '+ Neues Fach': '+ New subject',
  'Fach anlegen': 'Create subject',
  'Erstes Fach anlegen': 'Create first subject',
  'Name des Fachs': 'Subject name',
  'z. B. Lineare Algebra': 'e.g. Linear Algebra',
  Farbe: 'Colour',
  'Farbe auswählen: {color}': 'Select colour: {color}',
  Anlegen: 'Create',
  Umbenennen: 'Rename',
  'Fach bearbeiten': 'Edit subject',
  'Fach löschen': 'Delete subject',
  'Fach „{name}“ löschen?': 'Delete subject “{name}”?',
  'Alle Vorlesungen, Level, Fragen, Wissenseinträge, Karteikarten und offenen Duelle in diesem Fach werden unwiderruflich gelöscht.':
    'All units, levels, questions, knowledge entries, flashcards and open duels in this subject will be permanently deleted.',
  'Fach angelegt': 'Subject created',
  'Fach aktualisiert': 'Subject updated',
  'Fach gelöscht': 'Subject deleted',
  'Noch kein Fach angelegt. Lege zuerst ein Fach an, in das dein Stoff gehört.':
    'No subject yet. Create your first subject before uploading.',
  '{count} Vorlesung': '{count} unit',
  '{count} Vorlesungen': '{count} units',

  // Ablagefläche & Dokumente
  '2. Dateien hochladen': '2. Upload files',
  'Dateien hierher ziehen oder antippen': 'Drop files here or tap to browse',
  '.md und .txt empfohlen': '.md and .txt recommended',
  'Auch PDF, DOC, DOCX, ODT, RTF, PPT, PPTX, ODP werden unterstützt (Text bis 1 MB, Dokumente bis 20 MB).':
    'PDF, DOC, DOCX, ODT, RTF, PPT, PPTX and ODP are also supported (text up to 1 MB, documents up to 20 MB).',
  'Du kannst mehrere Dateien nacheinander auswählen.': 'You can add multiple files one after another.',
  'Dateien auswählen': 'Choose files',
  'Wartende Dokumente': 'Pending documents',
  'Wartende Dateien': 'Pending files',
  'Hinweis zu Dokumenten: Die Umwandlung dauert länger und die Qualität der Fragen kann niedriger sein als bei .md oder .txt.':
    'Note about documents: Conversion takes longer and question quality may be lower than with .md or .txt.',
  'Das Werk gehört mir oder ich darf es hier verwenden. LernQuest prüft das nicht.':
    'I own this material or have permission to use it here. LernQuest does not verify this.',
  'Nutzungsbedingungen (/agb)': 'Terms of use (/agb)',
  'Hochladen starten': 'Start upload',
  'Aus Liste entfernen': 'Remove from queue',
  'Wird hochgeladen … {pct} %': 'Uploading… {pct}%',
  'Wartet auf Upload …': 'Waiting to upload…',
  'Bitte wähle zuerst ein Fach aus oder lege eines an.': 'Please select or create a subject first.',
  '„{name}“ wird nicht unterstützt. Erlaubt sind .md, .txt sowie PDF, DOC/DOCX, ODT, RTF und PPT/PPTX/ODP.':
    '“{name}” is not supported. Allowed formats are .md, .txt as well as PDF, DOC/DOCX, ODT, RTF and PPT/PPTX/ODP.',
  '„{name}“ ist leer.': '“{name}” is empty.',
  '„{name}“ ist zu groß (max. {limit}).': '“{name}” is too large (max {limit}).',
  'Nicht genügend Kontingent für alle ausgewählten Dateien.': 'Not enough daily quota left for all selected files.',
  'Datei hochgeladen': 'File uploaded',

  // Upload-Liste
  'Verarbeitung & Uploads': 'Processing & uploads',
  'Aktualisiert automatisch alle 5 Sekunden, solange etwas läuft.':
    'Updates automatically every 5 seconds while processing.',
  'Noch keine Dateien hochgeladen': 'No files uploaded yet',
  'Sobald du Notizen oder Folien hochlädst, siehst du hier den aktuellen Schritt.':
    'Once you upload notes or slides, you will see each processing step here.',
  'In der Warteschlange': 'Queued',
  'Dokument wird gelesen': 'Reading document',
  'Fragen und Übungen werden erstellt': 'Creating questions and exercises',
  'Qualität wird geprüft': 'Checking quality',
  'Wissenssammlung wird erstellt': 'Building knowledge collection',
  Fertig: 'Ready',
  Fehlgeschlagen: 'Failed',
  'Nochmal versuchen': 'Try again',
  'Jetzt lernen': 'Learn now',
  Löschen: 'Delete',
  'Datei löschen?': 'Delete file?',
  'Wenn du „{name}“ löschst, verschwinden auch die daraus erzeugte Unit (Vorlesung), alle Level, Fragen und die Wissenssammlung dazu.':
    'Deleting “{name}” will also permanently remove the generated unit, its levels, questions and knowledge entries.',
  'Endgültig löschen': 'Delete permanently',
  'Datei gelöscht': 'File deleted',
  'Neuer Versuch gestartet': 'Retry queued',
  'Unbekannter Fehler bei der Verarbeitung.': 'An error occurred while processing this file.',
  Dokument: 'Document',
  Text: 'Text',

  // /bereich
  'Teile deine Fächer per Einladungslink oder lerne in fremden Bereichen mit.':
    'Share your subjects via invite link or learn together in joined spaces.',
  'Was Mitglieder sehen': 'What members see',
  'Mitglieder eines Wissensbereichs sehen alle Fächer, Vorlesungen, Fragen und Wissenseinträge darin. Außerdem sind Anzeigename, XP, Streak, Ligaplatzierung und Duelle für andere Mitglieder sichtbar.':
    'Members of a knowledge space can see all subjects, units, questions and knowledge entries in it. Display name, XP, streak, league standing and duels are also visible to members of the same space.',
  'Mein eigener Bereich': 'My own space',
  'Bereichsname': 'Space name',
  'Name gespeichert': 'Name saved',
  Speichern: 'Save',
  Abbrechen: 'Cancel',
  Einladungslink: 'Invite link',
  'Jede Person mit diesem Link kann beitreten und deine Fächer lernen (ohne eigenes Upload-Recht).':
    'Anyone with this link can join and study your subjects (without upload rights).',
  'Link kopieren': 'Copy link',
  'Link kopiert': 'Link copied',
  Teilen: 'Share',
  'Link erneuern': 'Rotate link',
  'Einladungslink erneuern?': 'Rotate invite link?',
  'Der bisherige Einladungslink wird sofort ungültig. Bereits beigetretene Mitglieder bleiben im Bereich.':
    'The current invite link will stop working immediately. Existing members will remain in the space.',
  'Neuer Einladungslink erstellt': 'New invite link created',
  'Mitglieder ({count})': 'Members ({count})',
  Besitzer: 'Owner',
  Entfernen: 'Remove',
  'Mitglied entfernen?': 'Remove member?',
  '„{name}“ (@{username}) sieht danach keine Fächer, Fragen oder Ranglisten dieses Bereichs mehr.':
    '“{name}” (@{username}) will no longer see any subjects, questions or leaderboards from this space.',
  'Mitglied entfernt': 'Member removed',
  'Noch keine weiteren Mitglieder. Teile deinen Link, um gemeinsam zu lernen.':
    'No other members yet. Share your link to study together.',
  'Stoff verwalten': 'Manage materials',
  'Fächer in diesem Bereich': 'Subjects in this space',
  'Noch keine Fächer in diesem Bereich.': 'No subjects in this space yet.',
  'Beigetretene Bereiche': 'Joined spaces',
  'Noch keinem anderen Bereich beigetreten': 'Not a member of any other space yet',
  'Wenn dir jemand einen Einladungslink schickt, kannst du dem Wissensbereich beitreten und gemeinsam lernen.':
    'If someone sends you an invite link, you can join their knowledge space and learn together.',
  'von {name}': 'by {name}',
  'Nur Lernzugriff': 'Study access',
  'Nur Lernzugriff – nur der Besitzer lädt hoch': 'Study access only — only the owner uploads',
  'Bereich verlassen': 'Leave space',
  'Wissensbereich verlassen?': 'Leave knowledge space?',
  'Du verlierst den Zugriff auf alle Fächer, Fragen, Karteikarten und offenen Duelle aus „{name}“.':
    'You will lose access to all subjects, questions, flashcards and open duels in “{name}”.',
  Verlassen: 'Leave',
  'Du hast den Bereich verlassen': 'You left the space',
  'Du bist dem Wissensbereich beigetreten!': 'You joined the knowledge space!',
  'Wissensbereich konnte nicht geladen werden.': 'Could not load knowledge spaces.',

  // /join/:token
  'Prüfe Einladungslink …': 'Checking invite link…',
  'Einladung zum Wissensbereich': 'Invitation to knowledge space',
  'Wissensbereich beitreten?': 'Join knowledge space?',
  'Als Mitglied siehst und lernst du die Fächer, Vorlesungen und Fragen in diesem Bereich. Andere Mitglieder sehen deinen Anzeigenamen, XP, Streak und deine Rangliste. Ein Beitritt gibt kein eigenes Upload-Recht.':
    'As a member you can view and study the subjects, units and questions in this space. Other members see your display name, XP, streak and leaderboard standing. Joining does not grant upload rights.',
  'Anmelden & beitreten': 'Sign in & join',
  'Konto erstellen': 'Create an account',
  'Jetzt beitreten': 'Join now',
  'Wird beigetreten …': 'Joining…',
  'Ungültiger Einladungslink': 'Invalid invite link',
  'Dieser Einladungslink ist ungültig oder wurde vom Besitzer erneuert.':
    'This invite link is invalid or has been rotated by the owner.',
  'Zu viele Anfragen – bitte warte einen Moment.': 'Too many requests — please wait a moment.',
  'Zur Startseite': 'Back to home',

  // /agb
  'Zurück': 'Back',
} as const;

export const { useT: useEngineT, text: engineText } = createFeatureT(en);
export type EngineMessage = keyof typeof en;
