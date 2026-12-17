import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { and, inArray, eq } from 'drizzle-orm';
import { LIVE_ROOM_MAX_PLAYERS } from '@lernquest/shared';
import type { Question, LiveAnswerReq, LiveGuestSnapshot, LiveHostKeyReq, LiveSnapshot } from '@lernquest/shared';
import { checkAnswer } from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { questions, units } from '../db/schema.ts';
import { accessibleModuleIds } from './access.ts';
import { conflict, forbidden, HttpError, notFound } from './http.ts';

const MAX_ROOMS = 20;
const MAX_HOST_ROOMS = 2;
const MAX_ACTIVE_CONNECTIONS = 500;
const MAX_ROOM_CONNECTIONS = LIVE_ROOM_MAX_PLAYERS + 10;
const MAX_AGE_MS = 2 * 60 * 60_000;
const END_RETENTION_MS = 15 * 60_000;
const ANSWER_GRACE_MS = 300;
const DEFAULT_DURATION_SEC = 20;
const CODE_FAILURE_LIMIT = 30;
const CODE_FAILURE_WINDOW_MS = 5 * 60_000;
const PLAYER_ATTEMPT_LIMIT = 30;
const PLAYER_ATTEMPT_WINDOW_MS = 60_000;
const MAX_LIMIT_ENTRIES = 20_000;

const adjectives = [
  'Flinker', 'Leiser', 'Wacher', 'Mutiger', 'Ruhiger', 'Kluger', 'Kleiner', 'Schneller', 'Neugieriger', 'Klarer',
  'Geduldiger', 'Heller', 'Starker', 'Junger', 'Freier', 'Roter', 'Blauer', 'Grüner', 'Goldener', 'Silberner',
  'Wilder', 'Sanfter', 'Schlauer', 'Kühner', 'Frischer', 'Fester', 'Runder', 'Sicherer', 'Flinker', 'Heiterer',
];
const nouns = [
  'Vektor', 'Algorithmus', 'Knoten', 'Speicher', 'Cursor', 'Graph', 'Stack', 'Compiler', 'Prozessor', 'Pixel',
  'Puffer', 'Kernel', 'Parser', 'Dijkstra', 'Iterator', 'Quarz', 'Hash', 'Baum', 'Opcode', 'Befehl',
  'Automat', 'Zeiger', 'Block', 'Bus', 'Cache', 'Thread', 'Commit', 'Token',
];
const aliasOptions = [...new Set(adjectives)].flatMap((adjective) => nouns.map((noun) => `${adjective} ${noun}`));

type Phase = 'lobby' | 'question' | 'revealed' | 'finished' | 'closed';
type StoredAnswer = { selected: string[]; correct: boolean; points: number };
type Player = { id: string; keyHash: string; alias: string; answers: Map<number, StoredAnswer> };
type LiveConnection = { response: ServerResponse; heartbeat: ReturnType<typeof setInterval> };
type Room = {
  code: string;
  version: number;
  hostId: number;
  hostKeyHash: string;
  createdAt: number;
  phase: Phase;
  durationSec: number;
  questions: Question[];
  players: Map<string, Player>;
  round: number;
  deadline: number | null;
  revealedRound: number | null;
  endedAt: number | null;
  answersTimer: ReturnType<typeof setTimeout> | null;
  expiryTimer: ReturnType<typeof setTimeout> | null;
  countBroadcastTimer: ReturnType<typeof setTimeout> | null;
  connections: Set<LiveConnection>;
};
type FailureWindow = { count: number; resetAt: number };

const digest = (secret: string) => createHash('sha256').update(secret).digest('hex');

function safeEqualDigest(raw: string, expected: string): boolean {
  const actual = Buffer.from(digest(raw), 'hex');
  const wanted = Buffer.from(expected, 'hex');
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

function safeQuestion(q: Question): LiveSnapshot['question'] {
  return { id: q.id, type: q.type as NonNullable<LiveSnapshot['question']>['type'], prompt: q.prompt, context: q.context, options: q.options };
}

function open(phase: Phase) {
  return phase !== 'closed' && phase !== 'finished';
}

export type LiveService = ReturnType<typeof createLiveService>;

/** Alle Räume und Geheimnisse bleiben ausschließlich im Prozessspeicher. */
export function createLiveService(db: DB) {
  const rooms = new Map<string, Room>();
  const codeFailures = new Map<string, FailureWindow>();
  const playerAttempts = new Map<string, FailureWindow>();
  let activeConnections = 0;

  const snapshot = (room: Room, now = Date.now()): LiveSnapshot => {
    const question = room.round > 0 ? room.questions[room.round - 1] : null;
    const resolved = room.revealedRound === room.round && room.round > 0;
    const distribution = question ? question.options.map((o) => ({ optionId: o.id, count: 0 })) : [];
    if (resolved && question) {
      const counts = new Map(distribution.map((x) => [x.optionId, 0]));
      for (const player of room.players.values()) {
        const answer = player.answers.get(room.round);
        for (const selected of answer?.selected ?? []) counts.set(selected, (counts.get(selected) ?? 0) + 1);
      }
      for (const item of distribution) item.count = counts.get(item.optionId) ?? 0;
    }
    const leaderboard = resolved && room.round >= 2
      ? [...room.players.values()]
          .map((player) => {
            const answers = [...player.answers.values()];
            return { alias: player.alias, points: answers.reduce((sum, answer) => sum + answer.points, 0), correct: answers.filter((answer) => answer.correct).length };
          })
          .sort((a, b) => b.points - a.points || b.correct - a.correct || a.alias.localeCompare(b.alias, 'de'))
          .slice(0, 5)
      : null;
    const result = resolved && question
      ? { distribution, correctOptionIds: [...question.correct], explanation: question.explanation }
      : null;
    return {
      code: room.code,
      phase: room.phase,
      round: room.round,
      rounds: room.questions.length,
      durationSec: room.durationSec,
      serverTime: now,
      deadline: room.phase === 'question' ? room.deadline : null,
      playerCount: room.players.size,
      answeredCount: room.phase === 'question' ? [...room.players.values()].filter((p) => p.answers.has(room.round)).length : resolved ? [...room.players.values()].filter((p) => p.answers.has(room.round)).length : 0,
      question: question ? safeQuestion(question) : null,
      result,
      leaderboard,
    };
  };

  const guestSnapshot = (room: Room, now = Date.now()): LiveGuestSnapshot => {
    const { answeredCount: _answeredCount, ...result } = snapshot(room, now);
    return result;
  };

  function touch(room: Room) {
    room.version += 1;
  }

  function etag(room: Room) {
    return `"${room.version}"`;
  }

  function matchesEtag(header: string | undefined, current: string) {
    return Boolean(header?.split(',').some((value) => {
      const candidate = value.trim();
      return candidate === '*' || candidate.replace(/^W\//, '') === current;
    }));
  }

  const event = (name: string, data: unknown) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

  function send(room: Room, name = 'snapshot', data: unknown = snapshot(room)) {
    for (const connection of room.connections) {
      if (connection.response.destroyed || connection.response.writableEnded) {
        detach(room, connection);
        continue;
      }
      try {
        connection.response.write(event(name, data));
      } catch {
        detach(room, connection);
      }
    }
  }

  function detach(room: Room, connection: LiveConnection) {
    clearInterval(connection.heartbeat);
    if (room.connections.delete(connection)) activeConnections = Math.max(0, activeConnections - 1);
  }

  function clearRoundTimer(room: Room) {
    if (room.answersTimer) clearTimeout(room.answersTimer);
    room.answersTimer = null;
  }

  function endConnections(room: Room, name = 'snapshot') {
    send(room, name, name === 'room_gone' ? { error: 'room_gone' } : snapshot(room));
    for (const connection of room.connections) {
      detach(room, connection);
      if (!connection.response.writableEnded) connection.response.end();
    }
  }

  function removeRoom(room: Room) {
    clearRoundTimer(room);
    if (room.expiryTimer) clearTimeout(room.expiryTimer);
    if (room.countBroadcastTimer) clearTimeout(room.countBroadcastTimer);
    room.expiryTimer = null;
    room.countBroadcastTimer = null;
    if (room.connections.size) endConnections(room, 'room_gone');
    rooms.delete(room.code);
  }

  function expireAt(room: Room) {
    return Math.min(room.createdAt + MAX_AGE_MS, room.endedAt === null ? room.createdAt + MAX_AGE_MS : room.endedAt + END_RETENTION_MS);
  }

  function scheduleExpiry(room: Room) {
    if (room.expiryTimer) clearTimeout(room.expiryTimer);
    room.expiryTimer = setTimeout(() => removeRoom(room), Math.max(0, expireAt(room) - Date.now()));
    room.expiryTimer.unref?.();
  }

  function expireRooms(now = Date.now()) {
    for (const room of rooms.values()) if (now >= expireAt(room)) removeRoom(room);
    for (const [ip, failed] of codeFailures) if (failed.resetAt <= now) codeFailures.delete(ip);
    for (const [key, failed] of playerAttempts) if (failed.resetAt <= now) playerAttempts.delete(key);
  }

  function roomForCode(code: string, ip: string): Room {
    expireRooms();
    const failed = codeFailures.get(ip);
    if (failed && failed.resetAt > Date.now() && failed.count >= CODE_FAILURE_LIMIT) {
      throw new HttpError(429, 'rate_limited', 'Zu viele ungültige Raumcodes. Bitte warte kurz.');
    }
    const room = rooms.get(code);
    if (!room) {
      const now = Date.now();
      const current = codeFailures.get(ip);
      if (!current || current.resetAt <= now) {
        if (codeFailures.size >= MAX_LIMIT_ENTRIES) codeFailures.delete(codeFailures.keys().next().value!);
        codeFailures.set(ip, { count: 1, resetAt: now + CODE_FAILURE_WINDOW_MS });
      }
      else current.count += 1;
      throw new HttpError(410, 'room_gone', 'Dieser Raum ist nicht mehr verfügbar.');
    }
    return room;
  }

  function checkPlayerAttempt(room: Room, playerKey: string) {
    const key = `${room.code}:${digest(playerKey)}`;
    const now = Date.now();
    const current = playerAttempts.get(key);
    if (current && current.resetAt > now && current.count >= PLAYER_ATTEMPT_LIMIT) {
      throw new HttpError(429, 'rate_limited', 'Zu viele Antworten. Bitte warte kurz.');
    }
    if (!current || current.resetAt <= now) {
      if (playerAttempts.size >= MAX_LIMIT_ENTRIES) playerAttempts.delete(playerAttempts.keys().next().value!);
      playerAttempts.set(key, { count: 1, resetAt: now + PLAYER_ATTEMPT_WINDOW_MS });
    }
    else current.count += 1;
  }

  function playerForKey(room: Room, playerKey: string): Player | undefined {
    const keyHash = digest(playerKey);
    return [...room.players.values()].find((player) => safeEqualDigest(playerKey, player.keyHash) && player.keyHash === keyHash);
  }

  function aliasFor(room: Room) {
    const start = randomInt(aliasOptions.length);
    for (let offset = 0; offset < aliasOptions.length; offset += 1) {
      const alias = aliasOptions[(start + offset) % aliasOptions.length]!;
      if (![...room.players.values()].some((player) => player.alias === alias)) return alias;
    }
    throw new HttpError(503, 'aliases_full', 'Gerade sind keine freien Gäste-Aliase verfügbar.');
  }

  function publishCounts(room: Room) {
    if (room.countBroadcastTimer) return;
    room.countBroadcastTimer = setTimeout(() => {
      room.countBroadcastTimer = null;
      if (rooms.get(room.code) === room) send(room);
    }, 250);
    room.countBroadcastTimer.unref?.();
  }

  function reveal(room: Room) {
    if (room.phase !== 'question') return false;
    clearRoundTimer(room);
    const finalRound = room.round >= room.questions.length;
    room.phase = finalRound ? 'finished' : 'revealed';
    room.deadline = null;
    room.revealedRound = room.round;
    touch(room);
    if (room.countBroadcastTimer) clearTimeout(room.countBroadcastTimer);
    room.countBroadcastTimer = null;
    if (finalRound) {
      room.endedAt = Date.now();
      scheduleExpiry(room);
      endConnections(room);
    } else send(room);
    return true;
  }

  function beginRound(room: Room, durationSec: number) {
    room.durationSec = durationSec;
    room.round += 1;
    room.phase = 'question';
    room.revealedRound = null;
    room.deadline = Date.now() + durationSec * 1000;
    touch(room);
    clearRoundTimer(room);
    room.answersTimer = setTimeout(() => reveal(room), durationSec * 1000 + ANSWER_GRACE_MS);
    room.answersTimer.unref?.();
    send(room);
  }

  function assertHost(room: Room, userId: number, body: LiveHostKeyReq) {
    if (room.hostId !== userId || !safeEqualDigest(body.hostKey, room.hostKeyHash)) throw forbidden('Nur die Gastgeberin oder der Gastgeber kann diesen Raum steuern.');
  }

  function makeSnapshot(room: Room) {
    expireRooms();
    if (!rooms.has(room.code)) throw new HttpError(410, 'room_gone', 'Dieser Raum ist nicht mehr verfügbar.');
    return snapshot(room);
  }

  return {
    create(hostId: number, ids: string[]) {
      expireRooms();
      const openRooms = [...rooms.values()].filter((room) => open(room.phase));
      if (openRooms.filter((room) => room.hostId === hostId).length >= MAX_HOST_ROOMS) throw conflict('room_limit', 'Du kannst höchstens zwei offene Räume gleichzeitig haben.');
      if (rooms.size >= MAX_ROOMS) throw conflict('room_limit', 'Gerade sind alle Live-Räume belegt.');
      const allowed = accessibleModuleIds(db, hostId);
      const found = allowed.length
        ? db
            .select({ id: questions.id, data: questions.data })
            .from(questions)
            .innerJoin(units, eq(units.id, questions.unitId))
            .where(and(eq(questions.active, true), eq(questions.disabledByAdmin, false), inArray(questions.id, ids), inArray(units.module, allowed)))
            .all()
        : [];
      const byId = new Map(found.map((row) => [row.id, row.data as Question]));
      const selected = ids.map((id) => byId.get(id));
      if (selected.some((question) => !question)) throw notFound('Mindestens eine Frage ist nicht verfügbar.');
      if (selected.some((question) => question!.type === 'estimate' || question!.options.length < 2)) {
        throw new HttpError(400, 'invalid_questions', 'Live-Räume brauchen Fragen mit Antwortoptionen.');
      }
      let code = '';
      for (let attempt = 0; attempt < 20; attempt += 1) {
        code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        if (!rooms.has(code)) break;
        code = '';
      }
      if (!code) throw new HttpError(503, 'room_codes_full', 'Gerade konnte kein Raumcode vergeben werden.');
      const hostKey = randomBytes(32).toString('base64url');
      const room: Room = {
        code,
        version: 1,
        hostId,
        hostKeyHash: digest(hostKey),
        createdAt: Date.now(),
        phase: 'lobby',
        durationSec: DEFAULT_DURATION_SEC,
        questions: selected as Question[],
        players: new Map(),
        round: 0,
        deadline: null,
        revealedRound: null,
        endedAt: null,
        answersTimer: null,
        expiryTimer: null,
        countBroadcastTimer: null,
        connections: new Set(),
      };
      rooms.set(code, room);
      scheduleExpiry(room);
      return { code, hostKey, snapshot: snapshot(room) };
    },

    join(code: string, ip: string, playerKey?: string) {
      const room = roomForCode(code, ip);
      if (playerKey) {
        const returning = playerForKey(room, playerKey);
        if (!returning) throw new HttpError(403, 'invalid_player_key', 'Der Wiedereintrittsschlüssel ist ungültig.');
        return { playerId: returning.id, playerKey, alias: returning.alias, snapshot: guestSnapshot(room) };
      }
      if (room.phase !== 'lobby') throw conflict('room_started', 'Dieser Raum hat schon begonnen.');
      if (room.players.size >= LIVE_ROOM_MAX_PLAYERS) throw conflict('room_full', `Dieser Raum ist voll. Maximal ${LIVE_ROOM_MAX_PLAYERS} Teilnehmende.`);
      const key = randomBytes(32).toString('base64url');
      const player: Player = { id: randomUUID(), keyHash: digest(key), alias: aliasFor(room), answers: new Map() };
      room.players.set(player.id, player);
      touch(room);
      publishCounts(room);
      return { playerId: player.id, playerKey: key, alias: player.alias, snapshot: guestSnapshot(room) };
    },

    answer(code: string, ip: string, body: LiveAnswerReq) {
      const room = roomForCode(code, ip);
      checkPlayerAttempt(room, body.playerKey);
      const player = playerForKey(room, body.playerKey);
      if (!player) throw new HttpError(403, 'invalid_player_key', 'Der Spielerschlüssel ist ungültig.');
      if (room.phase !== 'question') throw conflict('round_not_active', 'Diese Runde nimmt gerade keine Antworten an.');
      if (body.round !== room.round) throw conflict('wrong_round', 'Die Rundennummer passt nicht.');
      if (player.answers.has(room.round)) throw conflict('already_answered', 'Deine Antwort für diese Runde ist schon angekommen.');
      const now = Date.now();
      if (room.deadline === null || now > room.deadline + ANSWER_GRACE_MS) throw conflict('answer_too_late', 'Die Zeit für diese Antwort ist abgelaufen.');
      const question = room.questions[room.round - 1]!;
      if (body.selected.some((id) => !question.options.some((option) => option.id === id))) {
        throw new HttpError(400, 'invalid_selection', 'Eine ausgewählte Option gehört nicht zu dieser Frage.');
      }
      const correct = checkAnswer(question, body.selected);
      const remaining = Math.max(0, (room.deadline ?? now) - now);
      const points = correct ? 1000 + Math.floor(500 * remaining / (room.durationSec * 1000)) : 0;
      player.answers.set(room.round, { selected: [...body.selected], correct, points });
      if (room.players.size > 0 && [...room.players.values()].every((candidate) => candidate.answers.has(room.round))) reveal(room);
      else publishCounts(room);
      // Antworten bekommen keine private Wertungsrückmeldung, bevor alle gelöst haben.
      return { accepted: true as const, snapshot: guestSnapshot(room) };
    },

    guestState(code: string, ip: string, ifNoneMatch?: string) {
      const room = roomForCode(code, ip);
      const currentEtag = etag(room);
      return { etag: currentEtag, snapshot: matchesEtag(ifNoneMatch, currentEtag) ? null : guestSnapshot(room) };
    },

    hostState(code: string, ip: string, userId: number) {
      const room = roomForCode(code, ip);
      if (room.hostId !== userId) throw forbidden('Nur die Gastgeberin oder der Gastgeber kann diesen Raum ansehen.');
      return snapshot(room);
    },

    state(code: string, ip: string) {
      return snapshot(roomForCode(code, ip));
    },

    start(code: string, ip: string, userId: number, body: LiveHostKeyReq & { durationSec?: number }) {
      const room = roomForCode(code, ip);
      assertHost(room, userId, body);
      if (room.phase !== 'lobby') throw conflict('room_already_started', 'Dieser Raum hat schon begonnen.');
      beginRound(room, body.durationSec ?? DEFAULT_DURATION_SEC);
      return makeSnapshot(room);
    },

    reveal(code: string, ip: string, userId: number, body: LiveHostKeyReq) {
      const room = roomForCode(code, ip);
      assertHost(room, userId, body);
      if (!reveal(room)) throw conflict('round_not_active', 'Es läuft gerade keine offene Runde.');
      return makeSnapshot(room);
    },

    next(code: string, ip: string, userId: number, body: LiveHostKeyReq & { durationSec?: number }) {
      const room = roomForCode(code, ip);
      assertHost(room, userId, body);
      if (room.phase !== 'revealed') throw conflict('round_not_revealed', 'Löse die aktuelle Runde erst auf.');
      if (room.round >= room.questions.length) {
        room.phase = 'finished';
        room.deadline = null;
        room.endedAt = Date.now();
        touch(room);
        scheduleExpiry(room);
        endConnections(room);
        return makeSnapshot(room);
      }
      beginRound(room, body.durationSec ?? room.durationSec);
      return makeSnapshot(room);
    },

    close(code: string, ip: string, userId: number, body: LiveHostKeyReq) {
      const room = roomForCode(code, ip);
      assertHost(room, userId, body);
      if (room.phase === 'closed') throw conflict('room_already_ended', 'Dieser Raum ist schon beendet.');
      clearRoundTimer(room);
      room.phase = 'closed';
      room.deadline = null;
      room.endedAt = Date.now();
      touch(room);
      scheduleExpiry(room);
      endConnections(room);
      return makeSnapshot(room);
    },

    subscribe(code: string, ip: string, response: ServerResponse, beforeStart: () => void) {
      const room = roomForCode(code, ip);
      if (activeConnections >= MAX_ACTIVE_CONNECTIONS || room.connections.size >= MAX_ROOM_CONNECTIONS) {
        throw new HttpError(429, 'live_connections_full', 'Gerade sind zu viele Live-Verbindungen offen. Bitte nutze die Aktualisierung.');
      }
      beforeStart();
      response.statusCode = 200;
      response.setHeader('content-type', 'text/event-stream; charset=utf-8');
      response.setHeader('cache-control', 'no-store');
      response.setHeader('connection', 'keep-alive');
      response.setHeader('x-accel-buffering', 'no');
      response.setHeader('vary', 'Authorization, Accept-Language, X-Lq-Locale, X-Lq-Device-Locale');
      response.flushHeaders();
      const connection: LiveConnection = {
        response,
        heartbeat: setInterval(() => {
          if (!response.destroyed && !response.writableEnded) response.write(event('heartbeat', snapshot(room)));
        }, 15_000),
      };
      connection.heartbeat.unref?.();
      room.connections.add(connection);
      activeConnections += 1;
      response.write(event('snapshot', snapshot(room)));
      const cleanup = () => detach(room, connection);
      response.on('close', cleanup);
    },

    /** Für App-Shutdown und deterministische Tests. */
    closeAll() {
      for (const room of rooms.values()) removeRoom(room);
      codeFailures.clear();
      playerAttempts.clear();
    },
  };
}
