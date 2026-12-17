import { createFeatureT } from '../feature.ts';

const en = {
  'Klausur vorbereiten': 'Exam setup',
  'Zurück zum Training': 'Back to training',
  'Fach auswählen': 'Choose a subject',
  'Die Themen konnten nicht geladen werden.': 'Topics could not be loaded.',
  Modul: 'Subject',
  Themenauswahl: 'Topics',
  'Alle Kapitel': 'All units',
  'Auswahl leeren': 'Clear selection',
  '{count} von {total} Kapiteln · {questions} Fragen verfügbar': '{count} of {total} units · {questions} questions available',
  'Kapitel {n}': 'Unit {n}',
  '{count} Fragen': '{count} questions',
  Umfang: 'Length',
  Kurztest: 'Quick check',
  Probeklausur: 'Mock exam',
  '{n} Fragen': '{n} questions',
  Fragen: 'questions',
  Zeitlimit: 'Time limit',
  '{min} Min.': '{min} min',
  'Zeit verlängern': 'Increase time',
  'Zeit verkürzen': 'Decrease time',
  'Standardzeit: {min} Min. (45 Sek./Frage)': 'Standard time: {min} min (45 s/question)',
  'Hinweis zur Wertung': 'Scoring & rewards',
  'Kein Feedback zwischendurch. Bestanden ab 50 % (Note 1,0–4,0). Alle Fehler landen automatisch in deiner Wiederholung.':
    'No feedback during the exam. Pass at 50% (grade 1.0–4.0). Missed questions are added to your review queue.',
  'Gewertete Klausur: bis zu +{xp} XP & +{coins} Coins (max. {limit}× pro Tag).':
    'Rewarded exam: up to +{xp} XP & +{coins} coins (max {limit}× per day).',
  'Kurztest (unter 20 Fragen): zählt für Statistik & Wiederholung, ohne XP und Coins.':
    'Quick check (under 20 questions): counts for stats & review, without XP or coins.',
  'Verlängerte Zeit: zählt für Statistik & Wiederholung, ohne XP und Coins.':
    'Extended time: counts for stats & review, without XP or coins.',
  'In den gewählten Kapiteln gibt es nur {count} Fragen — mindestens 10 nötig.':
    'Only {count} questions available in the selected units — at least 10 required.',
  'In dieser Auswahl sind {available} Fragen verfügbar (es werden {actual} gezogen).':
    '{available} questions available in this selection ({actual} will be drawn).',
  'Klausur starten': 'Start exam',
  'Bisherige Klausuren': 'Past exams',
  'Noch keine Klausur abgeschlossen': 'No exams completed yet',
  'Nach deinem ersten Klausur-Check siehst du hier Note, Trefferquote und Dauer.':
    'After your first exam check you will see your grade, score and duration here.',
  'Note {grade}': 'Grade {grade}',
  '{correct}/{total} ({pct} %)': '{correct}/{total} ({pct}%)',
  'Klausur-Check': 'Exam check',
  Bestanden: 'Passed',
  'Noch nicht bestanden': 'Not passed yet',
  Note: 'Grade',
  Punkte: 'Score',
  '{correct} von {total}': '{correct} of {total}',
  '{accuracy} % Trefferquote': '{accuracy}% accuracy',
  'Ohne XP/Coins (Tageslimit, Kurztest oder verlängerte Zeit).':
    'No XP/coins (daily cap, quick check or extended time).',
  Themenübersicht: 'Topic breakdown',
  'Nächster Schritt': 'Next step',
  'Alle Themen sitzen — starte eine größere Simulation oder wechsle ins nächste Fach.':
    'All topics look solid — try a longer mock exam or switch to the next subject.',
  'Schwerpunkt: Kapitel {n} ({title}) — {wrong} von {total} falsch.':
    'Focus area: Unit {n} ({title}) — {wrong} of {total} missed.',
  'Alle falschen Fragen sind jetzt in deiner Leitner-Wiederholung gespeichert.':
    'All missed questions are now saved in your Leitner review queue.',
  'Falsche Fragen mit Lösung ({count})': 'Missed questions & solutions ({count})',
  'Tippe eine Frage an für deine Antwort, die Lösung und Erklärung.':
    'Tap a question to inspect your answer, the solution and explanation.',
  'Alles richtig — starke Leistung!': 'Everything right — great work!',
  'Deine Antwort:': 'Your answer:',
  'keine (Zeit abgelaufen)': 'none (time ran out)',
  'Richtig:': 'Correct:',
  'Im Wissen nachschlagen': 'Look up in knowledge base',
  'Gezielte Aufgaben starten': 'Start targeted practice',
  'Fehler jetzt wiederholen': 'Review mistakes now',
  Fertig: 'Done',
} as const;

export const { useT: useExamT, text: examText } = createFeatureT(en);
