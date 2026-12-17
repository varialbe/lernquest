import { createFeatureT } from '../feature.ts';

const en = {
  Einstellungen: 'Settings',
  Übersicht: 'Overview',
  Lernpfad: 'Learning path',
  Wissen: 'Knowledge',
  Training: 'Training',
  Labs: 'Labs',
  'Mein Stoff': 'My materials',
  Duelle: 'Duels',
  Liga: 'League',
  'Live-Challenge': 'Live challenge',
  Wissensbereich: 'Knowledge space',
  Sammlung: 'Collection',
  Shop: 'Shop',
  Profil: 'Profile',
  Community: 'Community',
  Lernen: 'Learn',
  Üben: 'Practice',
  LernQuest: 'LernQuest',
  'LernQuest Übersicht': 'LernQuest overview',
  Hauptnavigation: 'Main navigation',
  Navigation: 'Navigation',
  'Zum Inhalt springen': 'Skip to content',
  'Suche nach Themen und Begriffen': 'Search topics and terms',
  'Strg K / ⌘ K': 'Ctrl K / ⌘ K',
  Coins: 'Coins',
  '{days} Tage Streak': '{days}-day streak',
  '{count} fällige Wiederholungen': '{count} reviews due',
} as const;

export const { useT: useShellT, text: shellText } = createFeatureT(en);
export type ShellMessage = keyof typeof en;
