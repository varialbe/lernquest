import { createFeatureT } from '../feature.ts';

const en = {
  'Fach auswählen': 'Choose a subject',
  'Praxis-Level': 'Practice levels',
  Praxislevel: 'Practice levels',
  'Praxislevel öffnen': 'Open practice levels',
  'Wende deine Inhalte in Alltagsszenarien an.': 'Apply your content in everyday scenarios.',
  Labs: 'Labs',
  'INTERAKTIVE EXPERIMENTE': 'INTERACTIVE EXPERIMENTS',
  'Teste Ideen direkt: Wege finden, Code verfolgen und Speicherzugriffe verstehen.':
    'Try ideas directly: find paths, trace code, and understand memory accesses.',
  'Probiere Wege, Code und Cache direkt aus.': 'Try paths, code, and caches yourself.',
  Experimente: 'Experiments',
  'Finde den kürzesten Weg': 'Find the shortest path',
  'Finde Wege im Graphen mit der Breitensuche.':
    'Find paths in a graph with breadth-first search.',
  'Verfolge ein Java-Programm': 'Trace a Java program',
  'Verfolge Stack, Heap und Laufzeit Schritt für Schritt.':
    'Trace the stack, heap, and runtime step by step.',
  'Warum macht ein Cache Programme schneller?': 'Why does a cache make programs faster?',
  'Erkunde Cache-Treffer und nachgeladene Speicherblöcke.':
    'Explore cache hits and loaded memory blocks.',
  'Experiment öffnen': 'Open experiment',
  ANWENDEN: 'APPLY',
  'Wende Inhalte aus deinen Fächern in Alltagsszenarien an.': 'Apply content from your subjects to everyday scenarios.',
  'Fach wählen': 'Choose a subject',
  'Praxislevel werden geladen.': 'Loading practice levels.',
  'Die Praxislevel konnten nicht geladen werden.': 'Practice levels could not be loaded.',
  'Erneut versuchen': 'Try again',
  'Hier gibt es noch keine Praxislevel.': 'There are no practice levels here yet.',
  'Praxislevel werden aktualisiert.': 'Updating practice levels.',
  'Kapitel {number}': 'Unit {number}',
  'Im Lernpfad gesperrt': 'Locked in the learning path',
  'Abgeschlossen · 3 Sterne': 'Complete · 3 stars',
  Abgeschlossen: 'Complete',
  Offen: 'Open',
  '{count} Fragen': '{count} questions',
  '{count} Schätzfragen': '{count} estimation questions',
  'Frei üben': 'Practise freely',
  Wiederholen: 'Practise again',
  'Level starten': 'Start level',
  Neu: 'New',
} as const;

export const { useT: useLabsHubT, text: labsHubText } = createFeatureT(en);
