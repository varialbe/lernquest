import type { EngineStatus, SpaceDto } from '@lernquest/shared';

export function canUploadContent(engine: EngineStatus | undefined, spaces: readonly SpaceDto[] | undefined): boolean {
  return Boolean(engine?.canUpload && spaces?.some((space) => space.isOwner));
}
