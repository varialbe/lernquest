import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry } from '@lernquest/shared';
import { activeLeagueEntries, leaguePodium } from '../src/features/community/leagueView.ts';

const entry = (rank: number, value: number): LeaderboardEntry => ({
  rank,
  userId: rank,
  displayName: `User ${rank}`,
  username: `user${rank}`,
  value,
  frame: null,
  pet: null,
  petStage: 1,
  me: rank === 1,
  zone: null,
});

describe('league podium', () => {
  it('does not show a podium with fewer than three active players', () => {
    expect(leaguePodium([entry(1, 4), entry(2, 1), entry(3, 0)])).toBeNull();
  });

  it('requires positive weekly XP and returns the three highest ranks', () => {
    const rows = [entry(1, 8), entry(2, 5), entry(3, 2), entry(4, 0)];
    expect(activeLeagueEntries(rows)).toHaveLength(3);
    expect(leaguePodium(rows)?.map((item) => item.rank)).toEqual([1, 2, 3]);
  });
});
