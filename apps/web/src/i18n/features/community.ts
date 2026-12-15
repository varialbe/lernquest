import { createFeatureT } from '../feature.ts';

const en = {
  Community: 'Community',
  Duelle: 'Duels',
  Liga: 'League',
  'Live-Challenge': 'Live challenge',
  'Duelle werden geladen …': 'Loading duels…',
  'Duelle gerade nicht verfügbar': 'Duels are unavailable right now',
  'Keine offenen Duelle': 'No open duels',
  '{count} offen · du bist dran': '{count} open · your turn',
  '{count} offen · wartet auf Antwort': '{count} open · waiting for a reply',
  'Ligadaten werden geladen …': 'Loading league details…',
  '{league} · {xp} XP diese Woche': '{league} · {xp} XP this week',
  'Ligadaten gerade nicht verfügbar': 'League details are unavailable right now',
  'Starte eine Runde oder tritt mit einem Code bei.': 'Host a round or join with a code.',
  'Mit Code beitreten': 'Join with a code',
} as const;

export const { useT: useCommunityT, text: communityText } = createFeatureT(en);
