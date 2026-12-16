import { createFeatureT } from '../feature.ts';

const en = {
  Demo: 'Demo',
  'Demo-Daten': 'Demo data',
  'Präsentationsmodus': 'Presentation mode',
  'Vollbild': 'Fullscreen',
  'Vollbild beenden': 'Exit fullscreen',
  'Demo zurücksetzen': 'Reset demo',
  'Zurücksetzen bestätigen: nochmal R drücken': 'Confirm reset: press R again',
  'Zurückgesetzt': 'Reset complete',
  'Vorherige Szene': 'Previous scene',
  'Nächste Szene': 'Next scene',
  'Szene {current} von {total}': 'Scene {current} of {total}',
  'Steuerung: ← / →, Leertaste oder Klicker · R zum Zurücksetzen': 'Controls: ← / →, Space or clicker · R to reset',

  // Szenen-Titel
  '1 · Problem': '1 · Problem',
  '2 · Produkt': '2 · Product',
  '3 · Quiz': '3 · Quiz',
  '4 · Wissensgraph': '4 · Knowledge graph',
  '5 · Playground': '5 · Playground',
  '6 · Personalisierung': '6 · Personalization',
  '7 · Live-Challenge': '7 · Live challenge',
  '8 · Abschluss': '8 · Closing',

  // Szene 1: Problem
  'Vorlesungsmitschrift · Diskrete Strukturen (VO 15)': 'Lecture notes · Discrete Structures (Lecture 15)',
  'Dichte Definitionen ohne Rückmeldung': 'Dense definitions without feedback',
  'Definition 15.1 — Gerichteter Graph (Digraph)': 'Definition 15.1 — Directed Graph (Digraph)',
  'Definition 15.2 — Gerichteter Pfad': 'Definition 15.2 — Directed Path',
  'Definition 15.3 — Distanz': 'Definition 15.3 — Distance',
  'Definition 15.4 — Erreichbarkeit & Zyklus': 'Definition 15.4 — Reachability & Cycle',
  'Typische Hürde beim Nachlesen': 'Typical hurdle while reading',
  'Alle Symbole stehen auf dem Blatt – aber ob man $d(s,t)$ am konkreten Graphen sicher bestimmt und welche Vorlesungsgrundlage noch wackelt, bleibt offen.':
    'All symbols are on the page — yet whether you can determine $d(s,t)$ on a concrete graph and which earlier concept is still shaky remains hidden.',
  'Sitzungspause: Weiter zu LernQuest →': 'Next: How LernQuest turns this into active practice →',

  // Szene 2: Produkt
  'Drei Module, ein Lernsystem': 'Three modules, one learning system',
  'Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade.':
    'Lecture notes and their accompanying slides become interactive exercises, flashcards, and learning paths.',

  // Szene 3: Quiz
  'Aktives Prüfen statt passivem Lesen': 'Active checking instead of passive reading',
  'Klicke im Graphen einen Weg von s nach t (oder wähle eine Option) und prüfe – eine falsche Antwort deckt die Wissenslücke direkt auf.':
    'Click a path from s to t in the graph (or pick an option) and check — a wrong answer immediately uncovers the knowledge gap.',
  'Fehlversuch zeigen': 'Show wrong attempt',
  'Frage neu starten': 'Reset question',
  'Klicke „Warum verstehe ich das noch nicht?“ oder „Distanz“, um die Grundlagen zu entfalten.':
    'Click “Why don’t I understand this yet?” or “Distance” to unfold the foundations.',

  // Szene 4: Wissensgraph
  'Grundlagen entfalten: Warum hakt „Distanz“?': 'Unfold foundations: Why is “Distance” tricky?',
  'Jeder Begriff zeigt seine Voraussetzungen bis zurück zur ersten Vorlesung – inklusive eigenem Lernstand.':
    'Every concept shows its prerequisites back to the first lecture — including your own mastery state.',
  'Ausgangspunkt: Distanz': 'Target: Distance',

  // Szene 5: Playground
  'Selbst ausprobieren im Graph Playground': 'Explore interactively in the Graph Playground',
  'Der Graph aus der Aufgabe – Kanten ändern, BFS Schritt für Schritt durchlaufen und Distanzen live beobachten.':
    'The exact graph from the question — edit edges, step through BFS, and watch distances update live.',

  // Szene 6: Personalisierung
  'Gezielt nachschärfen statt alles wiederholen': 'Target gaps instead of repeating everything',
  'Wiederholungen, erkannte Wissenslücken und Begleiter wachsen aus deinen echten Antworten.':
    'Spaced reviews, detected knowledge gaps, and companion progress grow from your actual answers.',
  'Wiederholen': 'Review',
  'Fällige Fragen und Karteikarten auf einen Blick': 'Due questions and flashcards at a glance',
  'Leitner-Fragen': 'Leitner questions',
  '{count} fällig': '{count} due',
  'Karteikarten ({module})': 'Flashcards ({module})',
  '{due} fällig · {mastered}/{total} gemeistert': '{due} due · {mastered}/{total} mastered',
  'Im Demo-Quiz üben': 'Practise in demo quiz',
  'Begleiter': 'Companion',
  'Stufe {stage} von 3': 'Stage {stage} of 3',
  'Noch {xp} XP bis {name}': '{xp} XP left until {name}',
  'Voll entwickelt': 'Fully evolved',
  'Tagesziel: {today} / {goal} XP · {streak} Tage Streak': 'Daily goal: {today} / {goal} XP · {streak}-day streak',

  // Szene 7: Live-Challenge
  'Live im Hörsaal': 'Live in the lecture hall',
  'Alle spielen gleichzeitig auf dem eigenen Gerät mit – per QR-Code oder 6-stelligem Raumcode.':
    'Everyone joins simultaneously on their own device — via QR code or 6-digit room code.',
  'Live-Host öffnen': 'Open live host',
  'Öffnet /live/host zum Starten einer echten Hörsaal-Runde (Anmeldung erforderlich).':
    'Opens /live/host to start a real lecture-hall session (sign-in required).',
  'So läuft eine Live-Runde ab': 'How a live round works',
  '1. Raum erstellen & QR-Code auf dem Beamer zeigen': '1. Create room & show QR code on the projector',
  '2. Studierende steigen ohne App-Installation unter /live ein': '2. Students join without installing an app at /live',
  '3. Timer, Live-Antwortverteilung & Bestenliste nach jeder Frage': '3. Timer, live answer distribution & leaderboard after each question',
  'Offline-Modus · Handzeichen-Variante': 'Offline mode · Show-of-hands variant',
  'Keine Internetverbindung – stelle die Frage direkt per Handzeichen im Hörsaal.':
    'No internet connection — run this question directly by show of hands in the lecture hall.',
  'Frage für den Hörsaal': 'Question for the lecture hall',
  'Handzeichen 1–4 abfragen, dann Lösung einblenden.': 'Ask for a show of hands 1–4, then reveal the answer.',
  'Lösung aufdecken': 'Reveal answer',
  'Lösung ausblenden': 'Hide answer',
  'Richtige Antwort: {answer}': 'Correct answer: {answer}',

  // Szene 8: Abschluss
  'Aus Vorlesungen werden spielbare Lernwelten.': 'Lectures become playable worlds of learning.',
  'Jetzt selbst ausprobieren': 'Try it yourself now',
  'QR-Code scannen oder Link im Browser öffnen:': 'Scan the QR code or open the link in your browser:',
  'Von vorn starten': 'Restart from scene 1',
  'Drei Fächer: DS · EIP · ERA': 'Three subjects: DS · EIP · ERA',
  'Wissensgraph mit Voraussetzungen': 'Prerequisite knowledge graph',
  'Interaktive Graph-, Cache- & Java-Labs': 'Interactive Graph, Cache & Java Labs',
  'Karteikarten & gezieltes Training': 'Flashcards & targeted practice',
} as const;

export const { useT: useDemoT, text: demoText } = createFeatureT(en);
