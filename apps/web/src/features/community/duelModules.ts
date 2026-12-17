import type { ModuleId, SpaceDto, UserModuleDto } from '@lernquest/shared';

/** Eigene Fächer, die in mindestens einem Wissensbereich mit der Person geteilt werden. */
export function sharedModulesForMember(
  modules: readonly UserModuleDto[],
  spaces: readonly SpaceDto[],
  username: string,
): ModuleId[] {
  const memberName = username.toLowerCase();
  const sharedIds = new Set(
    spaces
      .filter((space) => space.members.some((member) => member.username.toLowerCase() === memberName))
      .flatMap((space) => space.modules.map((module) => module.id)),
  );
  return modules.filter((module) => sharedIds.has(module.id)).map((module) => module.id);
}
