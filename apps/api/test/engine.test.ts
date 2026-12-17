import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { moduleInfo, UPLOAD_LIMITS, Unit } from '@lernquest/shared';
import { buildApp } from '../src/app.ts';
import { importUnit } from '../src/content/import.ts';
import type { DB } from '../src/db/index.ts';
import { modules, spaceMembers, spaces, units, uploads, users } from '../src/db/schema.ts';
import { addSpaceMember, createModuleInSpace } from '../src/lib/spaces.ts';
import { makeUnit, testDb } from './helpers.ts';

let db: DB;
let app: FastifyInstance;
let tmpDir: string;

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function register(username: string, invited = true) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      ...(invited ? { inviteCode: 'LQ-TEST-CODE' } : {}),
      username,
      email: `${username}@test.local`,
      displayName: `${username} display`,
      password: 'engine-test-password',
      acceptPrivacy: true,
    },
  });
  expect(response.statusCode).toBe(200);
  return response.json().token as string;
}

async function ownModule(token: string, name = 'Graphen') {
  const response = await app.inject({ method: 'POST', url: '/api/modules', headers: auth(token), payload: { name } });
  expect(response.statusCode).toBe(200);
  return response.json() as { id: string; spaceId: string; name: string; color: string };
}

function multipart(fields: Record<string, string>, filename: string, data: Buffer | string, contentType = 'text/plain') {
  const boundary = `lq-${randomUUID()}`;
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`));
  chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(data));
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat(chunks),
  };
}

async function upload(token: string, moduleId: string, filename: string, data: Buffer | string, fields: Record<string, string> = {}) {
  const body = multipart({ moduleId, ...fields }, filename, data);
  return app.inject({ method: 'POST', url: '/api/uploads', headers: { ...auth(token), ...body.headers }, payload: body.payload });
}

beforeEach(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), 'lq-engine-'));
  process.env.ENGINE_DATA_DIR = join(tmpDir, 'engine');
  delete process.env.UNLIMITED_USERS;
  db = testDb();
  app = await buildApp(db);
});

afterEach(async () => {
  await app.close();
  delete process.env.ENGINE_DATA_DIR;
  delete process.env.UNLIMITED_USERS;
  rmSync(tmpDir, { recursive: true, force: true });
});

describe('engine space and module routes', () => {
  it('creates a module, previews and joins an invite idempotently, hides the token, and enforces owner actions', async () => {
    const ownerToken = await register('spaceowner');
    const memberToken = await register('spacemember');
    const created = await ownModule(ownerToken, 'Graphen & Logik');
    const ownerSpaces = (await app.inject({ url: '/api/spaces', headers: auth(ownerToken) })).json().spaces;
    const ownerSpace = ownerSpaces.find((space: { id: string }) => space.id === created.spaceId)!;
    expect(ownerSpace).toMatchObject({ isOwner: true, modules: [{ id: created.id, name: 'Graphen & Logik', unitCount: 0 }] });
    expect(ownerSpace.inviteToken).toBeTruthy();

    const preview = await app.inject({ url: `/api/join/${ownerSpace.inviteToken}` });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toEqual({ spaceName: ownerSpace.name, ownerName: 'spaceowner display' });
    const joined = await app.inject({ method: 'POST', url: `/api/join/${ownerSpace.inviteToken}`, headers: auth(memberToken) });
    expect(joined.statusCode).toBe(200);
    expect(await app.inject({ method: 'POST', url: `/api/join/${ownerSpace.inviteToken}`, headers: auth(memberToken) })).toMatchObject({ statusCode: 200 });

    const memberSpace = (await app.inject({ url: '/api/spaces', headers: auth(memberToken) })).json().spaces.find((space: { id: string }) => space.id === created.spaceId);
    expect(memberSpace.isOwner).toBe(false);
    expect(memberSpace.inviteToken).toBeUndefined();
    expect(memberSpace.members).toHaveLength(2);

    const rename = await app.inject({ method: 'PATCH', url: `/api/spaces/${created.spaceId}`, headers: auth(ownerToken), payload: { name: 'Unser Bereich' } });
    expect(rename.statusCode).toBe(200);
    const rotated = await app.inject({ method: 'POST', url: `/api/spaces/${created.spaceId}/invite/rotate`, headers: auth(ownerToken) });
    expect(rotated.statusCode).toBe(200);
    expect(rotated.json().inviteToken).not.toBe(ownerSpace.inviteToken);
    expect((await app.inject({ url: `/api/join/${ownerSpace.inviteToken}` })).statusCode).toBe(404);

    expect((await app.inject({ method: 'PATCH', url: `/api/spaces/${created.spaceId}`, headers: auth(memberToken), payload: { name: 'Nope' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/spaces/${created.spaceId}/members/spacemember`, headers: auth(memberToken) })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/path', headers: auth(memberToken) })).json().modules).toEqual([]);
    expect((await app.inject({ method: 'DELETE', url: `/api/spaces/${created.spaceId}/members/spaceowner`, headers: auth(ownerToken) })).statusCode).toBe(400);
  });

  it('allows only owners to edit or delete modules and removes their content after commit', async () => {
    const ownerToken = await register('moduleowner');
    const memberToken = await register('modulemember');
    const created = await ownModule(ownerToken);
    const owner = db.select().from(users).where(eq(users.username, 'moduleowner')).get()!;
    addSpaceMember(db, created.spaceId, db.select().from(users).where(eq(users.username, 'modulemember')).get()!.id);
    expect((await app.inject({ method: 'PATCH', url: `/api/modules/${created.id}`, headers: auth(memberToken), payload: { name: 'Nope' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PATCH', url: `/api/modules/${created.id}`, headers: auth(ownerToken), payload: { name: 'Graphen neu', color: '#14b8a6' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: `/api/modules/${created.id}`, headers: auth(ownerToken) })).statusCode).toBe(200);
    expect(db.select().from(modules).where(eq(modules.id, created.id)).get()).toBeUndefined();
    expect(owner.id).toBeGreaterThan(0);
  });

  it('enforces the 30-module and 50-member limits', async () => {
    const ownerToken = await register('limitowner');
    const ownerModule = await ownModule(ownerToken);
    const owner = db.select().from(users).where(eq(users.username, 'limitowner')).get()!;
    const space = db.select().from(spaces).where(eq(spaces.id, ownerModule.spaceId)).get()!;

    for (let i = 1; i < 30; i++) {
      const id = `X${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}AAAAA`;
      db.insert(modules).values({ id, spaceId: space.id, name: `Fach ${i}`, color: '#8570ff', nextNumber: 1 }).run();
    }
    expect((await app.inject({ method: 'POST', url: '/api/modules', headers: auth(ownerToken), payload: { name: 'Fach zu viel' } })).statusCode).toBe(409);

    for (let i = 0; i < 49; i++) {
      const user = db.insert(users).values({ username: `limitmember${i}`, displayName: 'Mitglied', passwordHash: 'unused' }).returning().get();
      addSpaceMember(db, space.id, user.id);
    }
    const nextToken = await register('limitnext');
    const token = space.inviteToken;
    expect((await app.inject({ method: 'POST', url: `/api/join/${token}`, headers: auth(nextToken) })).statusCode).toBe(409);
    expect(db.select().from(spaceMembers).where(eq(spaceMembers.spaceId, space.id)).all()).toHaveLength(50);
    expect(owner.id).toBeGreaterThan(0);
  });

  it('cleans an account-owned area and refreshes the module registry on account deletion', async () => {
    const adminToken = await register('engineadmin');
    const victimToken = await register('enginevictim');
    const mod = await ownModule(victimToken);
    const accepted = await upload(victimToken, mod.id, 'source.md', 'remove with account');
    const sourcePath = join(process.env.ENGINE_DATA_DIR!, 'uploads', accepted.json().id, 'source.md');
    expect(existsSync(sourcePath)).toBe(true);
    db.update(users).set({ role: 'admin' }).where(eq(users.username, 'engineadmin')).run();
    const victim = db.select().from(users).where(eq(users.username, 'enginevictim')).get()!;

    const deleted = await app.inject({ method: 'DELETE', url: `/api/admin/users/${victim.id}`, headers: auth(adminToken) });
    expect(deleted.statusCode).toBe(200);
    expect(db.select().from(users).where(eq(users.id, victim.id)).get()).toBeUndefined();
    expect(db.select().from(modules).where(eq(modules.id, mod.id)).get()).toBeUndefined();
    expect(existsSync(sourcePath)).toBe(false);
    expect(moduleInfo(mod.id).name).toBe(mod.id);
  });
});

describe('engine uploads', () => {
  it('streams safe text uploads, filters list data, checks duplicates, retries, and keeps quota after deletion', async () => {
    const ownerToken = await register('uploadowner');
    const memberToken = await register('uploadmember');
    const mod = await ownModule(ownerToken);
    const member = db.select().from(users).where(eq(users.username, 'uploadmember')).get()!;
    addSpaceMember(db, mod.spaceId, member.id);

    const escapedName = await upload(ownerToken, mod.id, '../../notes.md', 'Grüße aus LernQuest');
    expect(escapedName.statusCode).toBe(200);
    const uploadId = escapedName.json().id as string;
    expect(escapedName.json()).toMatchObject({ filename: 'notes.md', kind: 'text', status: 'queued', rightsConfirmedAt: null });
    const sourcePath = join(process.env.ENGINE_DATA_DIR!, 'uploads', uploadId, 'source.md');
    expect(readFileSync(sourcePath, 'utf8')).toBe('Grüße aus LernQuest');
    expect(statSync(sourcePath).mode & 0o777).toBe(0o600);
    expect(existsSync(join(process.env.ENGINE_DATA_DIR!, 'escape.md'))).toBe(false);

    const list = await app.inject({ url: '/api/uploads', headers: auth(memberToken) });
    expect(list.json().uploads).toHaveLength(1);
    expect(list.json().uploads[0]).not.toHaveProperty('sha256');
    expect(list.json().uploads[0]).not.toHaveProperty('userId');
    expect(list.json().uploads[0]).not.toHaveProperty('path');

    expect((await upload(ownerToken, mod.id, 'same.md', 'Grüße aus LernQuest')).statusCode).toBe(409);
    expect((await upload(memberToken, mod.id, 'member.md', 'Mitglieder laden nicht hoch.')).statusCode).toBe(404);
    const windows1252 = await upload(ownerToken, mod.id, 'windows.txt', Buffer.from([0x47, 0x72, 0xfc, 0xdf, 0x65]));
    expect(windows1252.statusCode).toBe(200);
    expect(readFileSync(join(process.env.ENGINE_DATA_DIR!, 'uploads', windows1252.json().id, 'source.txt'), 'utf8')).toBe('Grüße');
    expect((await upload(ownerToken, mod.id, 'nul.txt', Buffer.from([0x61, 0x00, 0x62]))).statusCode).toBe(400);

    const another = await upload(ownerToken, mod.id, 'retry.md', 'retry me');
    expect(another.statusCode).toBe(200);
    const retryId = another.json().id as string;
    db.update(uploads).set({ status: 'failed', error: 'Fehler' }).where(eq(uploads.id, retryId)).run();
    expect((await app.inject({ method: 'POST', url: `/api/uploads/${retryId}/retry`, headers: auth(ownerToken) })).json()).toMatchObject({ status: 'queued', progress: 0, error: null });

    expect((await app.inject({ method: 'DELETE', url: `/api/uploads/${uploadId}`, headers: auth(ownerToken) })).statusCode).toBe(200);
    const me = await app.inject({ url: '/api/me', headers: auth(ownerToken) });
    expect(me.json().engine.uploadsToday).toBe(3);
    expect((await app.inject({ method: 'DELETE', url: `/api/uploads/${retryId}`, headers: auth(memberToken) })).statusCode).toBe(404);
    await app.inject({ method: 'DELETE', url: `/api/uploads/${retryId}`, headers: auth(ownerToken) });
    await app.inject({ method: 'DELETE', url: `/api/uploads/${windows1252.json().id}`, headers: auth(ownerToken) });
    expect((await app.inject({ url: '/api/me', headers: auth(ownerToken) })).json().engine.uploadsToday).toBe(3);
  });

  it('requires rights for documents and validates extension against file signature', async () => {
    const token = await register('documentowner');
    const mod = await ownModule(token);
    const pdf = Buffer.from('%PDF-1.7\nminimal');
    expect((await upload(token, mod.id, 'slides.pdf', pdf)).statusCode).toBe(400);
    const accepted = await upload(token, mod.id, 'slides.pdf', pdf, { rights: 'true' });
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ kind: 'document', rightsConfirmedAt: expect.any(Number) });
    expect((await upload(token, mod.id, 'fake.pdf', 'not a pdf', { rights: 'true' })).statusCode).toBe(400);
    expect((await upload(token, mod.id, 'bad.exe', 'nope')).statusCode).toBe(400);
    expect((await upload(token, mod.id, 'too-large.md', Buffer.alloc(UPLOAD_LIMITS.textMaxBytes + 1, 0x61))).statusCode).toBe(413);
  });

  it('rejects uploads without invite rights and accepts the atomic limit under parallel requests', async () => {
    const noInvite = await register('noinvite', false);
    const emptyModule = await ownModule(noInvite);
    expect((await upload(noInvite, emptyModule.id, 'blocked.md', 'blocked')).statusCode).toBe(403);
    process.env.UNLIMITED_USERS = 'noinvite';
    expect((await upload(noInvite, emptyModule.id, 'allowed.md', 'unlimited')).statusCode).toBe(200);
    delete process.env.UNLIMITED_USERS;

    const token = await register('parallelowner');
    const mod = await ownModule(token);
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => upload(token, mod.id, `parallel-${i}.md`, `payload-${i}`)));
    expect(results.filter((result) => result.statusCode === 200)).toHaveLength(3);
    expect(results.filter((result) => result.statusCode === 429)).toHaveLength(2);
    expect(db.select().from(uploads).where(eq(uploads.moduleId, mod.id)).all()).toHaveLength(3);
  });

  it('removes a processed unit and its generated knowledge when its upload is deleted', async () => {
    const token = await register('unitowner');
    const mod = await ownModule(token);
    const base = makeUnit('DS', 1);
    const unitId = `${mod.id.toLowerCase()}-01`;
    const unit = Unit.parse({
      ...base,
      id: unitId,
      module: mod.id,
      levels: base.levels.map((level) => ({
        ...level,
        id: `${unitId}-l${level.index}`,
        questions: level.questions.map((question) => ({ ...question, id: question.id.replace(/^ds-01/, unitId) })),
      })),
    });
    importUnit(db, unit);

    const contentFolder = join(process.env.ENGINE_DATA_DIR!, 'content', mod.id.toLowerCase());
    const knowledgeFolder = join(process.env.ENGINE_DATA_DIR!, 'wissen', mod.id.toLowerCase());
    const contentPath = join(contentFolder, '01-unit.json');
    const knowledgePath = join(knowledgeFolder, `${unitId}.json`);
    const graphPath = join(knowledgeFolder, '_voraussetzungen.json');
    mkdirSync(contentFolder, { recursive: true });
    mkdirSync(knowledgeFolder, { recursive: true });
    writeFileSync(contentPath, JSON.stringify(unit));
    writeFileSync(knowledgePath, JSON.stringify({ unitId, entries: [{ id: `${unitId}-k01` }] }));
    writeFileSync(graphPath, JSON.stringify({ units: { [unitId]: {} }, requires: { [`${unitId}-k01`]: [], other: [{ id: `${unitId}-k01`, type: 'related' }] } }));

    const accepted = await upload(token, mod.id, 'finished.md', 'processed');
    const uploadId = accepted.json().id as string;
    db.update(uploads).set({ status: 'done', unitId }).where(eq(uploads.id, uploadId)).run();
    expect((await app.inject({ method: 'DELETE', url: `/api/uploads/${uploadId}`, headers: auth(token) })).statusCode).toBe(200);
    expect(db.select().from(units).where(eq(units.id, unitId)).get()).toBeUndefined();
    expect(existsSync(contentPath)).toBe(false);
    expect(existsSync(knowledgePath)).toBe(false);
    expect(JSON.parse(readFileSync(graphPath, 'utf8'))).toEqual({ units: {}, requires: { other: [] } });
  });
});
