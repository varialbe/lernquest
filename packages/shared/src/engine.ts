import { z } from 'zod';
import { ModuleId } from './quiz.ts';

export const MODULE_COLORS = [
  '#8570ff',
  '#14b8a6',
  '#f97316',
  '#3b82f6',
  '#ec4899',
  '#22c55e',
  '#eab308',
  '#ef4444',
] as const;

export const ModuleColor = z.enum(MODULE_COLORS);
export type ModuleColor = z.infer<typeof ModuleColor>;

export const UPLOAD_STATUSES = ['queued', 'converting', 'generating', 'checking', 'knowledge', 'done', 'failed'] as const;
export const UploadStatus = z.enum(UPLOAD_STATUSES);
export type UploadStatus = z.infer<typeof UploadStatus>;

export const UploadKind = z.enum(['text', 'document']);
export type UploadKind = z.infer<typeof UploadKind>;

export const TEXT_UPLOAD_EXTS = ['.md', '.txt'] as const;
export const DOC_UPLOAD_EXTS = ['.pdf', '.doc', '.docx', '.odt', '.rtf', '.ppt', '.pptx', '.odp'] as const;
export const ALL_UPLOAD_EXTS = [...TEXT_UPLOAD_EXTS, ...DOC_UPLOAD_EXTS] as const;

export const UPLOAD_LIMITS = {
  dailyMax: 3,
  textMaxBytes: 1024 * 1024,
  docMaxBytes: 20 * 1024 * 1024,
} as const;

export const SpaceId = z.string().min(4).max(64);
export const SpaceName = z.string().trim().min(1).max(60);
export const ModuleName = z.string().trim().min(1).max(80);

export const UserModuleDto = z.object({
  id: ModuleId,
  name: z.string(),
  short: z.string(),
  color: z.string(),
  spaceId: z.string(),
});
export type UserModuleDto = z.infer<typeof UserModuleDto>;

export const EngineBlockReason = z.enum(['no_invite', 'limit']);
export type EngineBlockReason = z.infer<typeof EngineBlockReason>;

export const EngineStatus = z.object({
  canUpload: z.boolean(),
  uploadLimit: z.number().int().positive().nullable(),
  uploadsToday: z.number().int().nonnegative(),
  reason: EngineBlockReason.nullable(),
});
export type EngineStatus = z.infer<typeof EngineStatus>;

export const SpaceMemberDto = z.object({
  username: z.string(),
  displayName: z.string(),
  isOwner: z.boolean(),
});
export type SpaceMemberDto = z.infer<typeof SpaceMemberDto>;

export const SpaceModuleDto = z.object({
  id: ModuleId,
  name: z.string(),
  color: z.string(),
  unitCount: z.number().int().nonnegative(),
});
export type SpaceModuleDto = z.infer<typeof SpaceModuleDto>;

export const SpaceDto = z.object({
  id: z.string(),
  name: z.string(),
  owner: z.object({
    username: z.string(),
    displayName: z.string(),
  }),
  isOwner: z.boolean(),
  members: z.array(SpaceMemberDto),
  modules: z.array(SpaceModuleDto),
  inviteToken: z.string().optional(),
});
export type SpaceDto = z.infer<typeof SpaceDto>;

export const SpacesResponse = z.object({
  spaces: z.array(SpaceDto),
});
export type SpacesResponse = z.infer<typeof SpacesResponse>;

export const PatchSpaceReq = z.object({
  name: SpaceName,
});
export type PatchSpaceReq = z.infer<typeof PatchSpaceReq>;

export const JoinPreviewResponse = z.object({
  spaceName: z.string(),
  ownerName: z.string(),
});
export type JoinPreviewResponse = z.infer<typeof JoinPreviewResponse>;

export const JoinSpaceResponse = z.object({
  spaceId: z.string(),
});
export type JoinSpaceResponse = z.infer<typeof JoinSpaceResponse>;

export const CreateModuleReq = z.object({
  name: ModuleName,
  color: ModuleColor.optional(),
});
export type CreateModuleReq = z.infer<typeof CreateModuleReq>;

export const PatchModuleReq = z
  .object({
    name: ModuleName.optional(),
    color: ModuleColor.optional(),
  })
  .refine((v) => v.name !== undefined || v.color !== undefined, 'Mindestens name oder color angeben.');
export type PatchModuleReq = z.infer<typeof PatchModuleReq>;

export const UploadDto = z.object({
  id: z.string().uuid(),
  spaceId: z.string(),
  moduleId: ModuleId,
  filename: z.string(),
  kind: UploadKind,
  size: z.number().int().nonnegative(),
  rightsConfirmedAt: z.number().int().nullable(),
  status: UploadStatus,
  progress: z.number().int().min(0).max(100),
  unitId: z.string().nullable(),
  error: z.string().nullable(),
  attempts: z.number().int().nonnegative(),
  notBefore: z.number().int().nullable(),
  startedAt: z.number().int().nullable(),
  finishedAt: z.number().int().nullable(),
  createdAt: z.number().int(),
});
export type UploadDto = z.infer<typeof UploadDto>;

export const UploadsResponse = z.object({
  uploads: z.array(UploadDto),
});
export type UploadsResponse = z.infer<typeof UploadsResponse>;

export const CreateUploadFields = z.object({
  moduleId: ModuleId,
  rights: z.literal('true').optional(),
});
export type CreateUploadFields = z.infer<typeof CreateUploadFields>;
