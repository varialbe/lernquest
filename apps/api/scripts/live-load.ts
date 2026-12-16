import { readdir, readFile, readlink } from 'node:fs/promises';
import { LIVE_ROOM_MAX_PLAYERS, livePollDelayMs } from '@lernquest/shared';

type ApiQuestion = { id: string; type: string; options: { id: string }[] };
type Player = { playerId: string; playerKey: string; alias: string };
type Guest = Player & { etag: string | null; failures: number; answeredRound: number; resolvedRound: number };
type GuestState = { phase: 'lobby' | 'question' | 'revealed' | 'finished' | 'closed'; round: number; question: ApiQuestion | null };

function parseArgs(args: string[]) {
  const parsed = { base: process.env.LIVE_LOAD_URL ?? 'http://127.0.0.1:3460', guests: Number(process.env.LIVE_LOAD_GUESTS ?? 200), rounds: 3 };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--base' && value) { parsed.base = value; i += 1; }
    else if (arg === '--guests' && value) { parsed.guests = Number(value); i += 1; }
    else if (arg === '--rounds' && value) { parsed.rounds = Number(value); i += 1; }
    else if (arg === '--help') {
      console.log('Usage: pnpm --filter @lernquest/api exec tsx scripts/live-load.ts [--base URL] [--guests N] [--rounds N]');
      process.exit(0);
    } else throw new Error(`Unbekannte Option: ${arg}`);
  }
  return parsed;
}

const args = parseArgs(process.argv.slice(2));
const baseUrl = args.base.replace(/\/$/, '');
const basePath = new URL(baseUrl).pathname.replace(/\/$/, '');
const apiBase = basePath.endsWith('/api') ? baseUrl : `${baseUrl}/api`;
const token = process.env.LIVE_LOAD_TOKEN;
const guestCount = args.guests;
const rounds = args.rounds;
const failures: string[] = [];
const stateLatencies: number[] = [];
let stateRequests = 0;
let stateErrors = 0;
let notModified = 0;
let changedStates = 0;
let peakRss = process.memoryUsage().rss;
let stop = false;
let abortReason: string | null = null;

if (!token) throw new Error('LIVE_LOAD_TOKEN fehlt. Übergib ein lokales Testkonto als Bearer-Token.');
if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > LIVE_ROOM_MAX_PLAYERS) throw new Error(`--guests muss zwischen 1 und ${LIVE_ROOM_MAX_PLAYERS} liegen.`);
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10) throw new Error('--rounds muss zwischen 1 und 10 liegen.');

function percentile(samples: number[], p: number) {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(p * sorted.length) - 1]! * 100) / 100;
}

function pause(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function checkFailureRate() {
  if (stateRequests > 0 && stateErrors / stateRequests > 0.05) {
    abortReason = `State-Fehlerquote ${((stateErrors / stateRequests) * 100).toFixed(2)} % überschreitet 5 %.`;
    stop = true;
  }
}

async function requestJson(path: string, options: RequestInit = {}, headers: Record<string, string> = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: { ...(options.headers as Record<string, string> | undefined), ...headers },
  });
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = `${options.method ?? 'GET'} ${path} → ${response.status} ${body.error ?? ''} ${body.message ?? ''}`.trim();
    failures.push(message);
    throw new Error(message);
  }
  return body as any;
}

async function host(path: string, body: object) {
  return requestJson(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, { authorization: `Bearer ${token}` });
}

async function apiProcessId() {
  const url = new URL(baseUrl);
  if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) return null;
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80)).toString(16).toUpperCase().padStart(4, '0');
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

async function pollState(guest: Guest) {
  const started = performance.now();
  stateRequests += 1;
  try {
    const response = await fetch(`${apiBase}/live/${room!.code}/state`, {
      headers: guest.etag ? { 'if-none-match': guest.etag } : {},
    });
    stateLatencies.push(performance.now() - started);
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    if (response.status === 304) {
      notModified += 1;
      guest.failures = 0;
      return null;
    }
    if (!response.ok) throw new Error(`GET state → ${response.status}`);
    guest.etag = response.headers.get('etag');
    changedStates += 1;
    guest.failures = 0;
    return await response.json() as GuestState;
  } catch (error) {
    if (stateLatencies.length < stateRequests) stateLatencies.push(performance.now() - started);
    stateErrors += 1;
    guest.failures += 1;
    const message = `GET state → ${(error as Error).message}`;
    failures.push(message);
    checkFailureRate();
    return null;
  }
}

const initialRss = process.memoryUsage().rss;
let room: { code: string; hostKey: string } | null = null;
let apiPid: number | null = null;
let initialApiRss: number | null = null;
let peakApiRss: number | null = null;
let sampling = false;
let rssTimer: ReturnType<typeof setInterval> | null = null;
const players: Guest[] = [];
let pollers: Promise<void>[] = [];

try {
  const auth = { authorization: `Bearer ${token}` };
  const level = await requestJson('/free/levels/ds-01-l1', {}, auth) as { questions: ApiQuestion[] };
  const available = level.questions.filter((q) => q.options.length >= 2 && q.type !== 'estimate');
  if (available.length < rounds) throw new Error(`Die lokale Unit ds-01-l1 hat weniger als ${rounds} Live-Fragen.`);
  const selectedQuestions = available.slice(0, rounds);

  room = await host('/live/rooms', { questionIds: selectedQuestions.map((q) => q.id) }) as { code: string; hostKey: string };
  const activeRoom = room;

  apiPid = await apiProcessId();
  initialApiRss = await rssMiB(apiPid);
  peakApiRss = initialApiRss;
  const sampleApi = async () => {
    if (sampling) return;
    sampling = true;
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    const current = await rssMiB(apiPid);
    if (current !== null && (peakApiRss === null || current > peakApiRss)) peakApiRss = current;
    sampling = false;
  };
  rssTimer = setInterval(() => void sampleApi(), 100);
  rssTimer.unref?.();

  const joined = await Promise.all(Array.from({ length: guestCount }, async () =>
    await requestJson(`/live/${activeRoom.code}/join`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } }) as Player,
  ));
  players.push(...joined.map((player) => ({ ...player, etag: null, failures: 0, answeredRound: 0, resolvedRound: 0 })));

  pollers = players.map(async (guest) => {
    while (!stop) {
      const state = await pollState(guest);
      if (abortReason) return;
      if (state) {
        if (state.phase === 'question' && state.round > guest.answeredRound) {
          guest.answeredRound = state.round;
          const question = selectedQuestions[state.round - 1];
          if (question) {
            try {
              await requestJson(`/live/${activeRoom.code}/answer`, {
                method: 'POST',
                body: JSON.stringify({ playerKey: guest.playerKey, round: state.round, selected: [question.options[0]!.id] }),
                headers: { 'content-type': 'application/json' },
              });
            } catch (error) {
              failures.push(`Antwort Runde ${state.round}: ${(error as Error).message}`);
            }
          }
        }
        if ((state.phase === 'revealed' || state.phase === 'finished') && state.round > guest.resolvedRound) guest.resolvedRound = state.round;
        if (state.phase === 'finished' || state.phase === 'closed') return;
      }
      const delay = livePollDelayMs(state?.phase ?? 'lobby', guest.failures);
      await pause(delay);
    }
  });

  for (let round = 1; round <= rounds; round += 1) {
    if (abortReason) throw new Error(abortReason);
    await host(`/live/${activeRoom.code}/${round === 1 ? 'start' : 'next'}`, { hostKey: activeRoom.hostKey, durationSec: 60 });
    const deadline = Date.now() + 30_000;
    while (!players.every((guest) => guest.resolvedRound >= round)) {
      if (abortReason) throw new Error(abortReason);
      if (Date.now() > deadline) throw new Error(`Gäste haben Runde ${round} nicht rechtzeitig aufgelöst gesehen.`);
      await pause(100);
    }
    if (round < rounds) await pause(3_500); // gibt dem Client einen echten unveränderten Poll mit 304
  }

  checkFailureRate();
  if (abortReason) throw new Error(abortReason);
} finally {
  stop = true;
  await Promise.all(pollers);
  if (rssTimer) clearInterval(rssTimer);
  if (room) {
    await host(`/live/${room.code}/close`, { hostKey: room.hostKey }).catch((error) => {
      failures.push(`Host-close: ${(error as Error).message}`);
    });
  }
  if (apiPid !== null) {
    const current = await rssMiB(apiPid);
    if (current !== null && (peakApiRss === null || current > peakApiRss)) peakApiRss = current;
  }
}

const summary = {
  url: baseUrl,
  mode: 'polling',
  guests: guestCount,
  rounds,
  stateRequests,
  stateLatencyMs: { samples: stateLatencies.length, p50: percentile(stateLatencies, 0.50), p95: percentile(stateLatencies, 0.95), max: percentile(stateLatencies, 1) },
  errors: { count: stateErrors, rate: stateRequests ? Number((stateErrors / stateRequests).toFixed(4)) : 0 },
  notModified: { count: notModified, share: stateRequests ? Number((notModified / stateRequests).toFixed(4)) : 0 },
  changedStates,
  failures: failures.slice(0, 10),
  memory: {
    apiPidFound: apiPid !== null,
    initialApiRssMiB: initialApiRss === null ? null : Math.round(initialApiRss),
    peakApiRssMiB: peakApiRss === null ? null : Math.round(peakApiRss),
    apiDeltaMiB: initialApiRss === null || peakApiRss === null ? null : Math.round(peakApiRss - initialApiRss),
    clientPeakRssMiB: Math.round(peakRss / 1024 / 1024),
    initialClientRssMiB: Math.round(initialRss / 1024 / 1024),
  },
};
console.log(JSON.stringify(summary, null, 2));
if (stateRequests && stateErrors / stateRequests > 0.05) process.exitCode = 1;
