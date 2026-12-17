import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { DB } from './db/index.ts';
import { localeForUser } from './lib/locale.ts';
import { HttpError } from './lib/http.ts';
import { syncModuleRegistry } from './lib/spaces.ts';
import { adminRoutes } from './routes/admin.ts';
import { passkeyRoutes } from './routes/passkeys.ts';
import { accountRoutes } from './routes/account.ts';
import { userRoutes } from './routes/user.ts';
import { liveRoutes } from './routes/live.ts';
import { engineRoutes } from './routes/engine.ts';

export async function buildApp(db: DB, opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  syncModuleRegistry(db);
  // Request-Logs ohne IP-Adresse und Header (Datensparsamkeit; IPs stehen nur 14 Tage im Apache-Log)
  const app = Fastify({ logger: opts.logger ? { level: 'info', serializers: { req: (r: { method: string; url: string }) => ({ method: r.method, url: r.url.replace(/\?.*$/, '') }) } } : false, trustProxy: '127.0.0.1', bodyLimit: 256 * 1024 });

  const origins = new Set(['capacitor://localhost', 'http://localhost', 'https://localhost', ...(process.env.WEB_ORIGIN ?? '').split(',').map((s) => s.trim()).filter(Boolean)]);
  await app.register(cors, {
    origin: (origin, cb) => cb(null, !origin || origins.has(origin) || /^http:\/\/localhost:\d+$/.test(origin)),
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type', 'accept-language', 'x-lq-locale', 'x-lq-device-locale'],
    maxAge: 86400,
  });
  // Cache API matches Vary headers, so offline responses remain separate per account and language.
  app.addHook('onSend', async (req, reply, payload) => {
    if (req.url.startsWith('/api/')) {
      const existing = reply.getHeader('vary');
      const vary = new Map<string, string>();
      for (const name of [String(existing ?? ''), 'Authorization, Accept-Language, X-Lq-Locale, X-Lq-Device-Locale'].join(',').split(',')) {
        const field = name.trim();
        if (field) vary.set(field.toLowerCase(), field);
      }
      reply.header('vary', [...vary.values()].join(', '));
      if (req.user) {
        reply.header('content-language', localeForUser(req.user));
        if (!reply.hasHeader('cache-control')) reply.header('cache-control', 'private');
      }
    }
    return payload;
  });
  // global großzügig; Login/Registrierung haben eigene, strenge Limits (siehe routes/user.ts)
  await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute', keyGenerator: (req) => req.ip });
  await app.register(multipart, {
    attachFieldsToBody: false,
    throwFileSizeLimit: true,
    limits: { fields: 2, files: 1, parts: 3, fileSize: 20 * 1024 * 1024 },
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: 'validation', message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') });
    }
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.code, message: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) return reply.code(429).send({ error: 'rate_limited', message: 'Zu viele Versuche – bitte warte kurz.' });
    if (status && status < 500) return reply.code(status).send({ error: 'bad_request', message: (err as Error).message });
    req.log.error(err);
    return reply.code(500).send({ error: 'internal', message: 'Interner Fehler' });
  });

  // Liste aller Routen (für den Sicherheitstest: jede nicht-öffentliche Route braucht Anmeldung)
  const routes: { method: string; url: string }[] = [];
  app.addHook('onRoute', (r) => {
    for (const m of [r.method].flat()) if (m !== 'HEAD' && m !== 'OPTIONS') routes.push({ method: m, url: r.url });
  });
  app.decorate('routeList', routes);

  userRoutes(app, db);
  passkeyRoutes(app, db);
  accountRoutes(app, db);
  adminRoutes(app, db);
  liveRoutes(app, db);
  engineRoutes(app, db);
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    routeList: { method: string; url: string }[];
  }
}
