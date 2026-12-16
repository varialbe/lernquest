import { z } from 'zod';
import { Option, QuestionContext } from './quiz.ts';

export const LiveCode = z.string().regex(/^\d{6}$/);

export const CreateLiveRoomReq = z
  .object({
    questionIds: z.array(z.string().min(1).max(100)).min(1).max(10),
  })
  .superRefine((body, ctx) => {
    if (new Set(body.questionIds).size !== body.questionIds.length) {
      ctx.addIssue({ code: 'custom', path: ['questionIds'], message: 'Fragen-IDs dürfen sich nicht wiederholen.' });
    }
  });
export type CreateLiveRoomReq = z.infer<typeof CreateLiveRoomReq>;

export const LiveJoinReq = z.object({ playerKey: z.string().min(32).max(100).optional() });
export type LiveJoinReq = z.infer<typeof LiveJoinReq>;

export const LiveAnswerReq = z
  .object({
    playerKey: z.string().min(32).max(100),
    round: z.number().int().positive(),
    selected: z.array(z.string().min(1).max(16)).min(1).max(6),
  })
  .superRefine((body, ctx) => {
    if (new Set(body.selected).size !== body.selected.length) {
      ctx.addIssue({ code: 'custom', path: ['selected'], message: 'Optionen dürfen sich nicht wiederholen.' });
    }
  });
export type LiveAnswerReq = z.infer<typeof LiveAnswerReq>;

export const LiveHostKeyReq = z.object({ hostKey: z.string().min(32).max(100) });
export type LiveHostKeyReq = z.infer<typeof LiveHostKeyReq>;

export const LiveStartReq = LiveHostKeyReq.extend({ durationSec: z.number().int().min(10).max(60).optional() });
export type LiveStartReq = z.infer<typeof LiveStartReq>;

/** Die sichere Frageansicht enthält bewusst weder Antwortschlüssel noch Erklärung. */
export const LiveQuestion = z.object({
  id: z.string(),
  type: z.enum(['single', 'multi', 'truefalse', 'cloze', 'code_output', 'calc', 'diagram']),
  prompt: z.string(),
  context: QuestionContext.optional(),
  options: z.array(Option),
});
export type LiveQuestion = z.infer<typeof LiveQuestion>;

export const LiveResult = z.object({
  distribution: z.array(z.object({ optionId: z.string(), count: z.number().int().nonnegative() })),
  correctOptionIds: z.array(z.string()),
  explanation: z.string(),
});
export type LiveResult = z.infer<typeof LiveResult>;

export const LiveLeaderboardEntry = z.object({ alias: z.string(), points: z.number().int().nonnegative(), correct: z.number().int().nonnegative() });
export type LiveLeaderboardEntry = z.infer<typeof LiveLeaderboardEntry>;

export const LiveSnapshot = z.object({
  code: LiveCode,
  phase: z.enum(['lobby', 'question', 'revealed', 'finished', 'closed']),
  round: z.number().int().nonnegative(),
  rounds: z.number().int().positive(),
  durationSec: z.number().int().min(10).max(60),
  serverTime: z.number().int(),
  deadline: z.number().int().nullable(),
  playerCount: z.number().int().nonnegative(),
  answeredCount: z.number().int().nonnegative(),
  question: LiveQuestion.nullable(),
  result: LiveResult.nullable(),
  leaderboard: z.array(LiveLeaderboardEntry).nullable(),
});
export type LiveSnapshot = z.infer<typeof LiveSnapshot>;

/** Gastansicht omits answer progress that is only useful on the host screen. */
export const LiveGuestSnapshot = LiveSnapshot.omit({ answeredCount: true });
export type LiveGuestSnapshot = z.infer<typeof LiveGuestSnapshot>;

export const LIVE_ROOM_MAX_PLAYERS = 200;

/** Poll interval with phase-aware cadence, bounded jitter and exponential failure backoff. */
export function livePollDelayMs(
  phase: LiveSnapshot['phase'],
  failureCount = 0,
  random = Math.random,
): number {
  const baseMs = phase === 'question' ? 1_500 : 3_000;
  const failures = Math.max(0, Math.floor(failureCount));
  const jitter = Math.floor(Math.min(0.999999, Math.max(0, random())) * 801) - 400;
  return Math.min(10_000, Math.max(500, Math.round(baseMs * 2 ** failures + jitter)));
}

export const CreateLiveRoomRes = z.object({ code: LiveCode, hostKey: z.string(), snapshot: LiveSnapshot });
export type CreateLiveRoomRes = z.infer<typeof CreateLiveRoomRes>;

export const LiveJoinRes = z.object({ playerId: z.string(), playerKey: z.string(), alias: z.string(), snapshot: LiveGuestSnapshot });
export type LiveJoinRes = z.infer<typeof LiveJoinRes>;
