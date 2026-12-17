import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { importUnit } from '../src/content/import.ts';
import type { DB } from '../src/db/index.ts';
import { users } from '../src/db/schema.ts';
import { createLiveService } from '../src/lib/live.ts';
import { LIVE_ROOM_MAX_PLAYERS, livePollDelayMs } from '@lernquest/shared';
import { grantTestModules, makeUnit, testDb } from './helpers.ts';
import type { ServerResponse } from 'node:http';

let db: DB;
let app: FastifyInstance;
let appClosed = false;

beforeEach(async () => {
  appClosed = false;
  db = testDb();
  app = await buildApp(db);
});

afterEach(async () => {
  if (app && !appClosed) await app.close();
  vi.useRealTimers();
});

async function register(username: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: { inviteCode: 'LQ-TEST-CODE', username, email: `${username}@test.local`, displayName: username, password: 'geheim1234', acceptPrivacy: true },
  });
  expect(res.statusCode).toBe(200);
  grantTestModules(db, username);
  return res.json().token as string;
}

function seedDirectHosts(count = 11) {
  for (let i = 1; i <= count; i++) {
    db.insert(users)
      .values({ id: i, username: `livehost${i}`, displayName: `Live Host ${i}`, passwordHash: 'x' })
      .onConflictDoNothing()
      .run();
    grantTestModules(db, i, ['DS']);
  }
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const questionIds = ['ds-01-l1-q01', 'ds-01-l1-q02'];

async function createRoom(token: string, ids = questionIds) {
  const response = await app.inject({ method: 'POST', url: '/api/live/rooms', headers: auth(token), payload: { questionIds: ids } });
  expect(response.statusCode).toBe(200);
  return response.json() as { code: string; hostKey: string; snapshot: { phase: string } };
}

async function hostAction(token: string, code: string, action: string, hostKey: string, extra: object = {}) {
  return app.inject({ method: 'POST', url: `/api/live/${code}/${action}`, headers: auth(token), payload: { hostKey, ...extra } });
}

describe('Live-Räume', () => {
  it('creates protected rooms, rejects estimates and enforces host ownership and the room cap', async () => {
    importUnit(db, makeUnit('DS', 1, { bonus: true }));
    const token = await register('host');
    const { code, hostKey } = await createRoom(token);
    expect(code).toMatch(/^\d{6}$/);
    expect(hostKey.length).toBeGreaterThan(32);
    expect((await app.inject({ method: 'POST', url: '/api/live/rooms', payload: { questionIds } })).statusCode).toBe(401);
    expect((await hostAction(token, code, 'start', 'f'.repeat(43), { durationSec: 20 })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/live/rooms', headers: auth(token), payload: { questionIds: ['ds-01-l5-q01'] } })).statusCode).toBe(400);
    await createRoom(token);
    expect((await app.inject({ method: 'POST', url: '/api/live/rooms', headers: auth(token), payload: { questionIds } })).statusCode).toBe(409);
    expect((await hostAction(token, code, 'start', hostKey, { durationSec: 9 })).statusCode).toBe(400);
  });

  it('keeps answers private until resolution, accepts one answer, scores on the server and ranks from round two', async () => {
    const token = await register('host');
    const room = await createRoom(token);
    const joinA = (await app.inject({ method: 'POST', url: `/api/live/${room.code}/join`, payload: {} })).json();
    const joinB = (await app.inject({ method: 'POST', url: `/api/live/${room.code}/join`, payload: {} })).json();
    expect(joinA.alias).toMatch(/^\p{Lu}/u);
    expect(joinA.alias).not.toBe(joinB.alias);
    expect((await app.inject({ method: 'POST', url: `/api/live/${room.code}/join`, payload: { playerKey: joinA.playerKey } })).json()).toMatchObject({ playerId: joinA.playerId, alias: joinA.alias });

    const started = await hostAction(token, room.code, 'start', room.hostKey, { durationSec: 20 });
    expect(started.json()).toMatchObject({ phase: 'question', round: 1, deadline: expect.any(Number) });
    const state = await app.inject({ url: `/api/live/${room.code}/state` });
    const json = state.json();
    expect(json.result).toBeNull();
    expect(json.leaderboard).toBeNull();
    expect(JSON.stringify(json)).not.toContain('correctOptionIds');
    expect(JSON.stringify(json)).not.toContain('Weil zwei richtig ist');

    const answerA = await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinA.playerKey, round: 1, selected: ['b'] } });
    expect(answerA.statusCode).toBe(200);
    expect(answerA.json()).toMatchObject({ accepted: true, snapshot: { phase: 'question', result: null } });
    expect(answerA.json().snapshot).not.toHaveProperty('answeredCount');
    expect((await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinA.playerKey, round: 1, selected: ['b'] } })).json().error).toBe('already_answered');

    const answerB = await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinB.playerKey, round: 1, selected: ['a'] } });
    expect(answerB.json()).toMatchObject({ snapshot: { phase: 'revealed', round: 1, result: { correctOptionIds: ['b'], explanation: 'Weil zwei richtig ist.' }, leaderboard: null } });
    expect(answerB.json().snapshot.result.distribution).toEqual([{ optionId: 'a', count: 1 }, { optionId: 'b', count: 1 }, { optionId: 'c', count: 0 }]);

    const next = await hostAction(token, room.code, 'next', room.hostKey, { durationSec: 10 });
    expect(next.json()).toMatchObject({ phase: 'question', round: 2, durationSec: 10, result: null, leaderboard: null });
    await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinA.playerKey, round: 2, selected: ['b'] } });
    const last = await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinB.playerKey, round: 2, selected: ['b'] } });
    expect(last.json().snapshot.phase).toBe('finished');
    expect(last.json().snapshot.leaderboard).toHaveLength(2);
    expect(last.json().snapshot.leaderboard[0].alias).toBe(joinA.alias);
    expect(last.json().snapshot.leaderboard[0].points).toBeGreaterThan(last.json().snapshot.leaderboard[1].points);
  });

  it('returns a small guest state with ETag/304 and keeps the host state protected', async () => {
    const token = await register('etaghost');
    const room = await createRoom(token, [questionIds[0]!]);
    const joinA = (await app.inject({ method: 'POST', url: `/api/live/${room.code}/join`, payload: {} })).json();
    const joinB = (await app.inject({ method: 'POST', url: `/api/live/${room.code}/join`, payload: {} })).json();
    const first = await app.inject({ url: `/api/live/${room.code}/state` });
    expect(first.statusCode).toBe(200);
    expect(first.headers.etag).toMatch(/^"\d+"$/);
    expect(first.headers.connection).toBe('close');
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.json()).not.toHaveProperty('answeredCount');
    expect(first.json().result).toBeNull();
    expect(JSON.stringify(first.json())).not.toContain('correctOptionIds');
    expect(JSON.stringify(first.json())).not.toContain('Weil zwei richtig ist');

    const unchanged = await app.inject({ url: `/api/live/${room.code}/state`, headers: { 'if-none-match': first.headers.etag as string } });
    expect(unchanged.statusCode).toBe(304);
    expect(unchanged.body).toBe('');

    expect((await app.inject({ url: `/api/live/${room.code}/host-state` })).statusCode).toBe(401);
    expect((await app.inject({ url: `/api/live/${room.code}/host-state`, headers: auth(token) })).json()).toHaveProperty('answeredCount');
    expect((await hostAction(token, room.code, 'start', room.hostKey)).statusCode).toBe(200);
    const changed = await app.inject({ url: `/api/live/${room.code}/state`, headers: { 'if-none-match': first.headers.etag as string } });
    expect(changed.statusCode).toBe(200);
    expect(changed.headers.etag).not.toBe(first.headers.etag);
    expect(changed.json()).toMatchObject({ phase: 'question', result: null });
    expect(JSON.stringify(changed.json())).not.toContain('correctOptionIds');

    await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinA.playerKey, round: 1, selected: ['a'] } });
    const privateProgress = await app.inject({ url: `/api/live/${room.code}/state`, headers: { 'if-none-match': changed.headers.etag as string } });
    expect(privateProgress.statusCode).toBe(304);
    await app.inject({ method: 'POST', url: `/api/live/${room.code}/answer`, payload: { playerKey: joinB.playerKey, round: 1, selected: ['b'] } });
    const revealed = await app.inject({ url: `/api/live/${room.code}/state`, headers: { 'if-none-match': changed.headers.etag as string } });
    expect(revealed.statusCode).toBe(200);
    expect(revealed.json()).toMatchObject({ phase: 'finished', result: { correctOptionIds: ['b'] } });
  });

  it('lets the host reveal early, advance, and close an unanswered round', async () => {
    const token = await register('controlhost');
    const room = await createRoom(token);
    expect((await hostAction(token, room.code, 'start', room.hostKey)).json().phase).toBe('question');
    const reveal = await hostAction(token, room.code, 'reveal', room.hostKey);
    expect(reveal.json()).toMatchObject({ phase: 'revealed', round: 1, result: { correctOptionIds: ['b'] }, leaderboard: null });
    expect(reveal.json().result.distribution).toEqual([{ optionId: 'a', count: 0 }, { optionId: 'b', count: 0 }, { optionId: 'c', count: 0 }]);
    expect((await hostAction(token, room.code, 'next', room.hostKey)).json()).toMatchObject({ phase: 'question', round: 2 });
    expect((await hostAction(token, room.code, 'close', room.hostKey)).json()).toMatchObject({ phase: 'closed', round: 2, result: null });
    expect((await app.inject({ url: `/api/live/${room.code}/state` })).json().phase).toBe('closed');
  });

  it('limits failed room-code guesses and caps participants at 200', async () => {
    await register('capacityhost');
    for (let i = 0; i < 30; i += 1) expect((await app.inject({ method: 'POST', url: '/api/live/999999/join', payload: {} })).statusCode).toBe(410);
    expect((await app.inject({ method: 'POST', url: '/api/live/888888/join', payload: {} })).statusCode).toBe(429);

    const service = createLiveService(db);
    const localRoom = service.create(1, [questionIds[0]!]);
    for (let i = 0; i < LIVE_ROOM_MAX_PLAYERS; i += 1) service.join(localRoom.code, 'hall-ip');
    expect(() => service.join(localRoom.code, 'hall-ip')).toThrow('Maximal 200 Teilnehmende.');
    service.closeAll();
  });

  it('uses jittered phase intervals and capped exponential polling backoff', () => {
    expect(livePollDelayMs('question', 0, () => 0)).toBe(1_100);
    expect(livePollDelayMs('question', 0, () => 1)).toBe(1_900);
    expect(livePollDelayMs('lobby', 0, () => 0.5)).toBe(3_000);
    expect(livePollDelayMs('revealed', 1, () => 0.5)).toBe(6_000);
    expect(livePollDelayMs('question', 10, () => 0)).toBe(10_000);
  });

  it('serves no-store, unbuffered SSE snapshots and closes its stream during shutdown', async () => {
    const token = await register('ssehost');
    const room = await createRoom(token, [questionIds[0]!]);
    const address = await app.listen({ host: '127.0.0.1', port: 0 });
    const response = await fetch(`${address}/api/live/${room.code}/events`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('event: snapshot');
    await app.close();
    appClosed = true;
    const final = await reader.read();
    expect(new TextDecoder().decode(final.value)).toContain('event: room_gone');
    expect((await reader.read()).done).toBe(true);
  });
});

describe('Live-Service-Limits', () => {
  beforeEach(() => {
    seedDirectHosts(11);
  });
  it('caps concurrent event streams per room and releases their capacity on shutdown', () => {
    const service = createLiveService(db);
    const room = service.create(1, [questionIds[0]!]);
    const maxConnections = LIVE_ROOM_MAX_PLAYERS + 10;
    const responses: ServerResponse[] = [];
    const makeResponse = () => {
      const response = {
        destroyed: false,
        writableEnded: false,
        setHeader() { return this; },
        flushHeaders() {},
        write() { return true; },
        on() { return this; },
        end(this: { writableEnded: boolean }) { this.writableEnded = true; return this; },
      } as unknown as ServerResponse;
      responses.push(response);
      return response;
    };

    for (let i = 0; i < maxConnections; i += 1) service.subscribe(room.code, 'same-ip', makeResponse(), () => {});
    expect(() => service.subscribe(room.code, 'same-ip', makeResponse(), () => {})).toThrow('zu viele Live-Verbindungen');

    service.closeAll();
    const nextRoom = service.create(2, [questionIds[0]!]);
    expect(() => service.subscribe(nextRoom.code, 'same-ip', makeResponse(), () => {})).not.toThrow();
    service.closeAll();
    expect(responses.every((response, index) => index === maxConnections || response.writableEnded)).toBe(true);
  });

  it('auto-resolves at the deadline, rejects late answers and expires 15 minutes after the final round', async () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const service = createLiveService(db);
    const room = service.create(1, [questionIds[0]!]);
    const player = service.join(room.code, 'test-ip');
    service.start(room.code, 'test-ip', 1, { hostKey: room.hostKey, durationSec: 10 });
    vi.setSystemTime(now + 10_301);
    let lateError: unknown;
    try {
      service.answer(room.code, 'test-ip', { playerKey: player.playerKey, round: 1, selected: ['b'] });
    } catch (error) {
      lateError = error;
    }
    expect(lateError).toMatchObject({ code: 'answer_too_late' });
    await vi.advanceTimersByTimeAsync(10_301);
    expect(service.state(room.code, 'test-ip').phase).toBe('finished');
    vi.setSystemTime(now + 15 * 60_000 + 10_302);
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    let goneError: unknown;
    try {
      service.state(room.code, 'test-ip');
    } catch (error) {
      goneError = error;
    }
    expect(goneError).toMatchObject({ code: 'room_gone' });
    service.closeAll();
  });

  it('removes active rooms no later than two hours after creation', async () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const service = createLiveService(db);
    const room = service.create(1, [questionIds[0]!]);
    vi.setSystemTime(now + 2 * 60 * 60_000 + 1);
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000 + 1);
    expect(() => service.state(room.code, 'test-ip')).toThrow('Dieser Raum ist nicht mehr verfügbar.');
    service.closeAll();
  });

  it('enforces 20 open rooms globally and two per host', () => {
    const service = createLiveService(db);
    for (let i = 0; i < 10; i += 1) {
      service.create(i + 1, [questionIds[0]!]);
      service.create(i + 1, [questionIds[0]!]);
    }
    expect(() => service.create(11, [questionIds[0]!])).toThrow('Gerade sind alle Live-Räume belegt.');
    expect(() => service.create(1, [questionIds[0]!])).toThrow('Du kannst höchstens zwei offene Räume gleichzeitig haben.');
    service.closeAll();
  });

  it('rate-limits answer attempts per player key', () => {
    const service = createLiveService(db);
    const room = service.create(1, [questionIds[0]!]);
    const player = service.join(room.code, 'test-ip');
    for (let i = 0; i < 30; i += 1) {
      expect(() => service.answer(room.code, 'test-ip', { playerKey: player.playerKey, round: 1, selected: ['b'] })).toThrow('Diese Runde nimmt gerade keine Antworten an.');
    }
    expect(() => service.answer(room.code, 'test-ip', { playerKey: player.playerKey, round: 1, selected: ['b'] })).toThrow('Zu viele Antworten. Bitte warte kurz.');
    service.closeAll();
  });

  it('sends full SSE snapshots as 15-second heartbeats with server time', async () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const service = createLiveService(db);
    const room = service.create(1, [questionIds[0]!]);
    const chunks: string[] = [];
    let ended = false;
    const response = {
      statusCode: 0,
      destroyed: false,
      get writableEnded() { return ended; },
      setHeader: () => undefined,
      flushHeaders: () => undefined,
      write: (chunk: string) => { chunks.push(chunk); return true; },
      end: () => { ended = true; },
      on: () => response,
    } as unknown as ServerResponse;
    service.subscribe(room.code, 'test-ip', response, () => undefined);
    expect(chunks[0]).toContain('event: snapshot');
    vi.setSystemTime(now + 15_000);
    await vi.advanceTimersByTimeAsync(15_000);
    const heartbeat = chunks.find((chunk) => chunk.startsWith('event: heartbeat'))!;
    const data = JSON.parse(heartbeat.split('data: ')[1]!);
    expect(data).toMatchObject({ code: room.code, phase: 'lobby', round: 0, playerCount: 0, answeredCount: 0 });
    expect(data.serverTime).toBeGreaterThan(now);
    service.closeAll();
  });
});
