import { randomBytes } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  CreateModuleReq,
  ModuleId,
  MODULE_COLORS,
  PatchModuleReq,
  PatchSpaceReq,
  SpaceId,
  UPLOAD_LIMITS,
} from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { modules, spaceMembers, spaces, units, users } from '../db/schema.ts';
import { accessibleSpaceIds, assertModule } from '../lib/access.ts';
import { requireAuth } from '../lib/auth.ts';
import { conflict, notFound } from '../lib/http.ts';
import {
  cleanupModuleData,
  cleanupModuleFiles,
  generateModuleId,
  removeSpaceMember,
  syncModuleRegistry,
  addSpaceMember,
} from '../lib/spaces.ts';
import { deleteUpload, listUploads, preserveModuleUploadUsage, receiveUpload, retryUpload } from '../lib/uploads.ts';

const MAX_SPACE_MEMBERS = 50;
const MAX_SPACE_MODULES = 30;

function ownedSpace(db: DB, userId: number, rawId: string) {
  const id = SpaceId.parse(rawId);
  const row = db.select().from(spaces).where(eq(spaces.id, id)).get();
  if (!row || row.ownerId !== userId) throw notFound('Wissensbereich nicht gefunden');
  return row;
}

function moduleOwner(db: DB, userId: number, rawId: string) {
  const id = ModuleId.parse(rawId.toUpperCase());
  const mod = assertModule(db, userId, id);
  const space = db.select().from(spaces).where(eq(spaces.id, mod.spaceId)).get();
  if (!space || space.ownerId !== userId) throw notFound('Fach nicht gefunden');
  return { mod, space };
}

export function engineRoutes(app: FastifyInstance, db: DB) {
  const auth = { preHandler: requireAuth(db) };

  app.get('/api/spaces', auth, async (req) => {
    const ids = accessibleSpaceIds(db, req.user.id);
    if (!ids.length) return { spaces: [] };
    const rows = db.select().from(spaces).where(inArray(spaces.id, ids)).all();
    const modRows = db.select().from(modules).where(inArray(modules.spaceId, ids)).all();
    const modIds = modRows.map((row) => row.id);
    const unitCounts = modIds.length
      ? new Map(db.select({ module: units.module, count: sql<number>`count(*)` }).from(units)
          .where(inArray(units.module, modIds)).groupBy(units.module).all().map((row) => [row.module, row.count]))
      : new Map<string, number>();

    return {
      spaces: rows.map((space) => {
        const owner = db.select({ username: users.username, displayName: users.displayName }).from(users)
          .where(eq(users.id, space.ownerId)).get()!;
        const memberRows = db.select({ username: users.username, displayName: users.displayName, userId: users.id })
          .from(spaceMembers).innerJoin(users, eq(users.id, spaceMembers.userId))
          .where(eq(spaceMembers.spaceId, space.id)).all();
        const members = memberRows.map((member) => ({
          username: member.username,
          displayName: member.displayName,
          isOwner: member.userId === space.ownerId,
        }));
        if (!members.some((member) => member.isOwner)) members.unshift({ username: owner.username, displayName: owner.displayName, isOwner: true });
        const isOwner = space.ownerId === req.user.id;
        return {
          id: space.id,
          name: space.name,
          owner: { username: owner.username, displayName: owner.displayName },
          isOwner,
          members,
          modules: modRows.filter((mod) => mod.spaceId === space.id).map((mod) => ({
            id: mod.id,
            name: mod.name,
            color: mod.color,
            unitCount: unitCounts.get(mod.id) ?? 0,
          })),
          ...(isOwner ? { inviteToken: space.inviteToken } : {}),
        };
      }),
    };
  });

  app.patch<{ Params: { id: string } }>('/api/spaces/:id', auth, async (req) => {
    const body = PatchSpaceReq.parse(req.body);
    const space = ownedSpace(db, req.user.id, req.params.id);
    db.update(spaces).set({ name: body.name }).where(eq(spaces.id, space.id)).run();
    return { id: space.id, name: body.name };
  });

  app.post<{ Params: { id: string } }>('/api/spaces/:id/invite/rotate', auth, async (req) => {
    const space = ownedSpace(db, req.user.id, req.params.id);
    const inviteToken = randomBytes(24).toString('base64url');
    db.update(spaces).set({ inviteToken }).where(eq(spaces.id, space.id)).run();
    return { inviteToken };
  });

  app.delete<{ Params: { id: string; username: string } }>('/api/spaces/:id/members/:username', auth, async (req) => {
    const spaceId = SpaceId.parse(req.params.id);
    const space = db.select().from(spaces).where(eq(spaces.id, spaceId)).get();
    if (!space) throw notFound('Wissensbereich nicht gefunden');
    const target = db.select({ id: users.id, username: users.username }).from(users)
      .where(eq(users.username, req.params.username.toLowerCase())).get();
    if (!target) throw notFound('Mitglied nicht gefunden');

    const isOwner = space.ownerId === req.user.id;
    const isSelf = target.id === req.user.id;
    if (!isOwner && !isSelf) throw notFound('Mitglied nicht gefunden');
    removeSpaceMember(db, space.id, target.id);
    return { ok: true };
  });

  // Preview exposes only the public area and owner display names.
  app.get<{ Params: { token: string } }>('/api/join/:token', {
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  }, async (req) => {
    const space = db.select().from(spaces).where(eq(spaces.inviteToken, req.params.token)).get();
    if (!space) throw notFound('Einladungslink nicht gefunden');
    const owner = db.select({ displayName: users.displayName }).from(users).where(eq(users.id, space.ownerId)).get();
    if (!owner) throw notFound('Einladungslink nicht gefunden');
    return { spaceName: space.name, ownerName: owner.displayName };
  });

  app.post<{ Params: { token: string } }>('/api/join/:token', auth, async (req) => {
    return db.transaction((tx) => {
      const space = tx.select().from(spaces).where(eq(spaces.inviteToken, req.params.token)).get();
      if (!space) throw notFound('Einladungslink nicht gefunden');
      if (tx.select({ userId: spaceMembers.userId }).from(spaceMembers)
        .where(and(eq(spaceMembers.spaceId, space.id), eq(spaceMembers.userId, req.user.id))).get()) {
        return { spaceId: space.id };
      }
      const count = tx.select({ count: sql<number>`count(*)` }).from(spaceMembers)
        .where(eq(spaceMembers.spaceId, space.id)).get()?.count ?? 0;
      if (count >= MAX_SPACE_MEMBERS) throw conflict('space_member_limit', 'Dieser Wissensbereich hat bereits 50 Mitglieder.');
      addSpaceMember(tx, space.id, req.user.id);
      return { spaceId: space.id };
    }, { behavior: 'immediate' });
  });

  app.post('/api/modules', auth, async (req) => {
    const body = CreateModuleReq.parse(req.body);
    const created = db.transaction((tx) => {
      const space = tx.select().from(spaces).where(eq(spaces.ownerId, req.user.id)).get();
      if (!space) throw notFound('Wissensbereich nicht gefunden');
      const count = tx.select({ count: sql<number>`count(*)` }).from(modules)
        .where(eq(modules.spaceId, space.id)).get()?.count ?? 0;
      if (count >= MAX_SPACE_MODULES) throw conflict('space_module_limit', 'Ein Wissensbereich kann höchstens 30 Fächer enthalten.');
      const id = generateModuleId(tx);
      const color = body.color ?? MODULE_COLORS[count % MODULE_COLORS.length]!;
      return tx.insert(modules).values({ id, spaceId: space.id, name: body.name, color, nextNumber: 1 }).returning().get();
    }, { behavior: 'immediate' });
    syncModuleRegistry(db);
    return { id: created.id, name: created.name, color: created.color, spaceId: created.spaceId };
  });

  app.patch<{ Params: { id: string } }>('/api/modules/:id', auth, async (req) => {
    const body = PatchModuleReq.parse(req.body);
    const { mod } = moduleOwner(db, req.user.id, req.params.id);
    const updated = db.update(modules).set(body).where(eq(modules.id, mod.id)).returning().get()!;
    syncModuleRegistry(db);
    return { id: updated.id, name: updated.name, color: updated.color, spaceId: updated.spaceId };
  });

  app.delete<{ Params: { id: string } }>('/api/modules/:id', auth, async (req) => {
    const { mod } = moduleOwner(db, req.user.id, req.params.id);
    const moduleId = ModuleId.parse(mod.id);
    const uploadIds = db.transaction((tx) => {
      const ids = preserveModuleUploadUsage(tx, moduleId);
      cleanupModuleData(tx, moduleId, ids, { removeFiles: false });
      tx.delete(modules).where(eq(modules.id, moduleId)).run();
      return ids;
    }, { behavior: 'immediate' });
    cleanupModuleFiles(moduleId, uploadIds);
    syncModuleRegistry(db);
    return { ok: true };
  });

  app.get('/api/uploads', auth, async (req) => ({ uploads: listUploads(db, accessibleSpaceIds(db, req.user.id)) }));

  app.post('/api/uploads', {
    ...auth,
    bodyLimit: UPLOAD_LIMITS.docMaxBytes + 64 * 1024,
  }, async (req) => receiveUpload(db, req.user, req));

  app.delete<{ Params: { id: string } }>('/api/uploads/:id', auth, async (req) => {
    deleteUpload(db, req.user.id, req.params.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/uploads/:id/retry', auth, async (req) => retryUpload(db, req.user.id, req.params.id));
}
