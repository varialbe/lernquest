import type { FastifyInstance } from 'fastify';
import { CreateLiveRoomReq, LiveAnswerReq, LiveCode, LiveHostKeyReq, LiveJoinReq, LiveStartReq } from '@lernquest/shared';
import { z } from 'zod';
import type { DB } from '../db/index.ts';
import { requireAuth } from '../lib/auth.ts';
import { createLiveService } from '../lib/live.ts';

const CodeParams = z.object({ code: LiveCode });
const HighVolume = { config: { rateLimit: { max: 20_000, timeWindow: '1 minute' } } };
const HostLimit = { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } };

export function liveRoutes(app: FastifyInstance, db: DB) {
  const live = createLiveService(db);
  const auth = { preHandler: requireAuth(db) };
  app.addHook('preClose', async () => live.closeAll());
  app.addHook('onClose', async () => live.closeAll());

  app.post('/api/live/rooms', { ...auth, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    const body = CreateLiveRoomReq.parse(req.body);
    return live.create(req.user.id, body.questionIds);
  });

  app.post('/api/live/:code/join', HighVolume, async (req) => {
    const { code } = CodeParams.parse(req.params);
    const body = LiveJoinReq.parse(req.body ?? {});
    return live.join(code, req.ip, body.playerKey);
  });

  app.post('/api/live/:code/answer', HighVolume, async (req) => {
    const { code } = CodeParams.parse(req.params);
    const body = LiveAnswerReq.parse(req.body);
    return live.answer(code, req.ip, body);
  });

  app.get('/api/live/:code/state', HighVolume, async (req) => {
    const { code } = CodeParams.parse(req.params);
    return live.state(code, req.ip);
  });

  app.get('/api/live/:code/events', HighVolume, async (req, reply) => {
    const { code } = CodeParams.parse(req.params);
    // Der Dienst prüft den Code, bevor Fastify die Antwort an den SSE-Stream übergibt.
    live.subscribe(code, req.ip, reply.raw, () => reply.hijack());
    return reply;
  });

  app.post('/api/live/:code/start', { ...auth, ...HostLimit }, async (req) => {
    const { code } = CodeParams.parse(req.params);
    const body = LiveStartReq.parse(req.body);
    return live.start(code, req.ip, req.user.id, body);
  });

  app.post('/api/live/:code/reveal', { ...auth, ...HostLimit }, async (req) => {
    const { code } = CodeParams.parse(req.params);
    const body = LiveHostKeyReq.parse(req.body);
    return live.reveal(code, req.ip, req.user.id, body);
  });

  app.post('/api/live/:code/next', { ...auth, ...HostLimit }, async (req) => {
    const { code } = CodeParams.parse(req.params);
    const body = LiveStartReq.parse(req.body);
    return live.next(code, req.ip, req.user.id, body);
  });

  app.post('/api/live/:code/close', { ...auth, ...HostLimit }, async (req) => {
    const { code } = CodeParams.parse(req.params);
    const body = LiveHostKeyReq.parse(req.body);
    return live.close(code, req.ip, req.user.id, body);
  });
}
