import { describe, expect, it } from 'vitest';
import type { EngineStatus, SpaceDto } from '@lernquest/shared';
import { canUploadContent } from '../src/features/content/permissions.ts';

const ready: EngineStatus = { canUpload: true, uploadLimit: 3, uploadsToday: 0, reason: null };
const limited: EngineStatus = { canUpload: false, uploadLimit: 3, uploadsToday: 3, reason: 'limit' };
const ownerSpace: SpaceDto = {
  id: 'space-a',
  name: 'Mein Wissensbereich',
  owner: { username: 'anna', displayName: 'Anna' },
  isOwner: true,
  members: [{ username: 'anna', displayName: 'Anna', isOwner: true }],
  modules: [],
  inviteToken: 'token',
};
const memberSpace: SpaceDto = { ...ownerSpace, isOwner: false };

describe('canUploadContent', () => {
  it('requires upload permission and ownership of a knowledge space', () => {
    expect(canUploadContent(ready, [ownerSpace])).toBe(true);
    expect(canUploadContent(ready, [memberSpace])).toBe(false);
    expect(canUploadContent(limited, [ownerSpace])).toBe(false);
    expect(canUploadContent(undefined, [ownerSpace])).toBe(false);
    expect(canUploadContent(ready, undefined)).toBe(false);
  });
});
