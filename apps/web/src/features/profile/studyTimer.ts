import type { ModuleId } from '@lernquest/shared';
import { STUDY } from '@lernquest/shared';

export const STUDY_TIMER_KEY = 'lq.study-timer.v1';
export const STUDY_BLOCK_MS = STUDY.blockMinutes * 60_000;
export const MIN_TIMER_MINUTES = STUDY.blockMinutes;
export const MAX_TIMER_MINUTES = STUDY.blockMinutes * 2;

export type StudyTimerState = {
  module: ModuleId;
  durationMinutes: number;
  elapsedMs: number;
  startedAt: number | null;
  loggedBlocks: number;
};

const validModule = (value: unknown): value is ModuleId => value === 'DS' || value === 'EIP' || value === 'ERA';

export function parseStudyTimer(value: string | null): StudyTimerState | null {
  if (!value) return null;
  try {
    const timer = JSON.parse(value) as Partial<StudyTimerState>;
    if (!validModule(timer.module)) return null;
    if (!Number.isInteger(timer.durationMinutes) || timer.durationMinutes! < MIN_TIMER_MINUTES || timer.durationMinutes! > MAX_TIMER_MINUTES) return null;
    if (!Number.isFinite(timer.elapsedMs) || timer.elapsedMs! < 0) return null;
    if (timer.startedAt !== null && (!Number.isFinite(timer.startedAt) || timer.startedAt! < 0)) return null;
    if (!Number.isInteger(timer.loggedBlocks) || timer.loggedBlocks! < 0 || timer.loggedBlocks! > 2) return null;
    return {
      module: timer.module,
      durationMinutes: timer.durationMinutes!,
      elapsedMs: timer.elapsedMs!,
      startedAt: timer.startedAt ?? null,
      loggedBlocks: timer.loggedBlocks!,
    };
  } catch {
    return null;
  }
}

export function timerElapsedMs(timer: StudyTimerState, now: number): number {
  return Math.max(0, timer.elapsedMs + (timer.startedAt === null ? 0 : now - timer.startedAt));
}

export function timerBlocksReady(timer: StudyTimerState, now: number): number {
  const durationBlocks = Math.floor(timer.durationMinutes / STUDY.blockMinutes);
  return Math.min(durationBlocks, Math.floor(timerElapsedMs(timer, now) / STUDY_BLOCK_MS));
}

export function timerIsComplete(timer: StudyTimerState, now: number): boolean {
  return timerElapsedMs(timer, now) >= timer.durationMinutes * 60_000;
}

export function pauseStudyTimer(timer: StudyTimerState, now: number): StudyTimerState {
  return { ...timer, elapsedMs: timerElapsedMs(timer, now), startedAt: null };
}

export function resumeStudyTimer(timer: StudyTimerState, now: number): StudyTimerState {
  return timer.startedAt === null && !timerIsComplete(timer, now) ? { ...timer, startedAt: now } : timer;
}

export function formatTimerTime(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
