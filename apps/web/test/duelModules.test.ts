import { describe, expect, it } from 'vitest';
import type { SpaceDto, UserModuleDto } from '@lernquest/shared';
import { sharedModulesForMember } from '../src/features/community/duelModules.ts';

const modules: UserModuleDto[] = [
  { id: 'XAAAAAAA', name: 'Analysis', short: 'Analysis', color: '#000000', spaceId: 'space-a' },
  { id: 'XBBBBBBB', name: 'Physik', short: 'Physik', color: '#111111', spaceId: 'space-b' },
];

const spaces: SpaceDto[] = [
  {
    id: 'space-a',
    name: 'Gemeinsam',
    owner: { username: 'anna', displayName: 'Anna' },
    isOwner: true,
    members: [
      { username: 'anna', displayName: 'Anna', isOwner: true },
      { username: 'ben', displayName: 'Ben', isOwner: false },
    ],
    modules: [{ id: 'XAAAAAAA', name: 'Analysis', color: '#000000', unitCount: 2 }],
    inviteToken: 'secret',
  },
  {
    id: 'space-b',
    name: 'Mein anderer Bereich',
    owner: { username: 'anna', displayName: 'Anna' },
    isOwner: true,
    members: [{ username: 'anna', displayName: 'Anna', isOwner: true }],
    modules: [{ id: 'XBBBBBBB', name: 'Physik', color: '#111111', unitCount: 1 }],
    inviteToken: 'other-secret',
  },
];

describe('sharedModulesForMember', () => {
  it('limits duel subjects to modules in spaces shared with the selected person', () => {
    expect(sharedModulesForMember(modules, spaces, 'BEN')).toEqual(['XAAAAAAA']);
  });

  it('returns no modules for someone who is not in a shared space', () => {
    expect(sharedModulesForMember(modules, spaces, 'clara')).toEqual([]);
  });
});
