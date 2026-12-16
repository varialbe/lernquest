import type { LeaderboardEntry } from '@lernquest/shared';

export function activeLeagueEntries(entries: LeaderboardEntry[]) {
  return entries.filter((entry) => entry.value > 0);
}

/** A podium only communicates competition once three people have earned XP this week. */
export function leaguePodium(entries: LeaderboardEntry[]) {
  const active = activeLeagueEntries(entries);
  return active.length >= 3 ? active.slice(0, 3) : null;
}
