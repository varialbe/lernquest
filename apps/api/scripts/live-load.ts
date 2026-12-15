import { readdir, readFile, readlink } from 'node:fs/promises';

type ApiQuestion = { id: string; type: string; options: { id: string }[] };
type Player = { playerId: string; playerKey: string; alias: string };
export {};

const baseUrl = (process.env.LIVE_LOAD_URL ?? 'http://127.0.0.1:3460').replace(/\/$/, '');
const token = process.env.LIVE_LOAD_TOKEN;
const guestCount = Number(process.env.LIVE_LOAD_GUESTS ?? 200);
const rounds = 3;
const latencies: number[] = [];
const failures: string[] = [];
let sseEvents = 0;
let peakRss = process.memoryUsage().rss;

if (!token) throw new Error('LIVE_LOAD_TOKEN fehlt. Übergib ein lokales Testkonto als Bearer-Token.');
if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 300) throw new Error('LIVE_LOAD_GUESTS muss zwischen 1 und 300 liegen.');

function percentile(samples: number[], p: number) {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(p * sorted.length) - 1]! * 100) / 100;
}

async function requestJson(path: string, options: RequestInit = {}, headers: Record<string, string> = {}) {
  const started = performance.now();
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { ...(options.headers as Record<string, string> | undefined), ...headers },
  });
  const elapsed = performance.now() - started;
  latencies.push(elapsed);
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    failures.push(`${options.method ?? 'GET'} ${path} → ${response.status} ${body.error ?? ''} ${body.message ?? ''}`.trim());
    throw new Error(failures.at(-1));
  }
  return body as any;
}

async function host(path: string, body: object) {
  return requestJson(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, { authorization: `Bearer ${token}` });
}

async function apiProcessId() {
  const port = Number(new URL(baseUrl).port || 80).toString(16).toUpperCase().padStart(4, '0');
  const lines = (await readFile('/proc/net/tcp', 'utf8')).split('\n').slice(1);
  const inodes = new Set(lines.flatMap((line) => {
    const fields = line.trim().split(/\s+/);
    return fields[3] === '0A' && fields[1]?.endsWith(`:${port}`) && fields[9] ? [fields[9]] : [];
  }));
  if (!inodes.size) return null;
  for (const pid of await readdir('/proc')) {
    if (!/^\d+$/.test(pid)) continue;
    let fds: string[];
    try { fds = await readdir(`/proc/${pid}/fd`); } catch { continue; }
    for (const fd of fds) {
      try {
        const target = await readlink(`/proc/${pid}/fd/${fd}`);
        const match = /^socket:\[(\d+)\]$/.exec(target);
        if (match && inodes.has(match[1]!)) return Number(pid);
      } catch { /* process ended while scanning */ }
    }
  }
  return null;
}

async function rssMiB(pid: number | null) {
  if (pid === null) return null;
  try {
    const status = await readFile(`/proc/${pid}/status`, 'utf8');
    const rssKb = /^VmRSS:\s+(\d+)\s+kB$/m.exec(status)?.[1];
    return rssKb ? Number(rssKb) / 1024 : null;
  } catch { return null; }
}

const initialRss = process.memoryUsage().rss;
const auth = { authorization: `Bearer ${token}` };
const level = await requestJson('/api/levels/ds-01-l1', {}, auth) as { questions: ApiQuestion[] };
const available = level.questions.filter((q) => q.options.length >= 2 && q.type !== 'estimate');
if (available.length < rounds) throw new Error('Die lokale Unit ds-01-l1 hat weniger als drei Live-Fragen.');
const selectedQuestions = available.slice(0, rounds);
const room = await host('/api/live/rooms', { questionIds: selectedQuestions.map((q) => q.id) }) as { code: string; hostKey: string };
const apiPid = await apiProcessId();
const initialApiRss = await rssMiB(apiPid);
let peakApiRss = initialApiRss;
let sampling = false;
const sampleApi = async () => {
  if (sampling) return;
  sampling = true;
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  const current = await rssMiB(apiPid);
  if (current !== null && (peakApiRss === null || current > peakApiRss)) peakApiRss = current;
  sampling = false;
};
const rssTimer = setInterval(() => void sampleApi(), 100);
rssTimer.unref?.();

const players = await Promise.all(
  Array.from({ length: guestCount }, async () => {
    const player = await requestJson(`/api/live/${room.code}/join`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }) as Player;
    return player;
  }),
);

const streams: { controller: AbortController; reader: ReadableStreamDefaultReader<Uint8Array>; task: Promise<void> }[] = [];
await Promise.all(players.map(async () => {
  const started = performance.now();
  const controller = new AbortController();
  const response = await fetch(`${baseUrl}/api/live/${room.code}/events`, { signal: controller.signal });
  latencies.push(performance.now() - started);
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  if (!response.ok || !response.body) {
    failures.push(`GET /api/live/${room.code}/events → ${response.status}`);
    return;
  }
  const reader = response.body.getReader();
  const task = (async () => {
    const decoder = new TextDecoder();
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        const data = decoder.decode(chunk.value);
        sseEvents += (data.match(/event: snapshot\n/g) ?? []).length;
        peakRss = Math.max(peakRss, process.memoryUsage().rss);
      }
    } catch (error) {
      if (!controller.signal.aborted) failures.push(`SSE-Lesefehler: ${(error as Error).message}`);
    }
  })();
  streams.push({ controller, reader, task });
}));

for (let round = 1; round <= rounds; round += 1) {
  await host(`/api/live/${room.code}/${round === 1 ? 'start' : 'next'}`, { hostKey: room.hostKey, durationSec: 60 });
  const question = selectedQuestions[round - 1]!;
  await Promise.all(players.map((player) => host(`/api/live/${room.code}/answer`, {
    playerKey: player.playerKey,
    round,
    selected: [question.options[0]!.id],
  })));
}

await Promise.all(streams.map(async ({ controller, reader, task }) => {
  controller.abort();
  await reader.cancel().catch(() => undefined);
  await task;
}));
clearInterval(rssTimer);
await sampleApi();

const summary = {
  url: baseUrl,
  guests: guestCount,
  rounds,
  sseConnections: streams.length,
  sseSnapshotEvents: sseEvents,
  latencyMs: { samples: latencies.length, p50: percentile(latencies, 0.50), p95: percentile(latencies, 0.95), max: percentile(latencies, 1) },
  errors: failures.length,
  failures: failures.slice(0, 10),
  memory: {
    apiPidFound: apiPid !== null,
    initialApiRssMiB: initialApiRss === null ? null : Math.round(initialApiRss),
    peakApiRssMiB: peakApiRss === null ? null : Math.round(peakApiRss),
    apiDeltaMiB: initialApiRss === null || peakApiRss === null ? null : Math.round(peakApiRss - initialApiRss),
    clientPeakRssMiB: Math.round(peakRss / 1024 / 1024),
  },
};
console.log(JSON.stringify(summary, null, 2));
if (failures.length || streams.length !== guestCount) process.exitCode = 1;
