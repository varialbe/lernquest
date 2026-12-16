import { createFeatureT } from '../feature.ts';

const en = {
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
  Praxislevel: 'Practice levels',
  'Wende Ideen aus den Vorlesungen in Alltagsszenarien an.': 'Apply ideas from the lectures to everyday scenarios.',
  'Modul wählen': 'Choose a module',
  'Praxislevel werden geladen.': 'Loading practice levels.',
  'Die Praxislevel konnten nicht geladen werden.': 'Practice levels could not be loaded.',
  'Erneut versuchen': 'Try again',
  'Hier gibt es noch keine Praxislevel.': 'There are no practice levels here yet.',
  'Wähle ein anderes Modul oder erkunde eines der Experimente oben.': 'Choose another module or explore one of the experiments above.',
  'Praxislevel werden aktualisiert.': 'Updating practice levels.',
  'Vorlesung {number}': 'Lecture {number}',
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
