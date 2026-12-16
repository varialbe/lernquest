import { describe, expect, it } from 'vitest';
import {
  parseStudyTimer,
  pauseStudyTimer,
  resumeStudyTimer,
  timerBlocksReady,
  timerElapsedMs,
  timerIsComplete,
  type StudyTimerState,
} from '../src/features/profile/studyTimer.ts';

describe('Lernblock-Timer', () => {
  it('trägt einen Block erst nach vollen 90 Minuten ein', () => {
    const timer: StudyTimerState = { module: 'DS', durationMinutes: 120, elapsedMs: 0, startedAt: 1_000, loggedBlocks: 0 };
    expect(timerBlocksReady(timer, 1_000 + 89 * 60_000 + 59_000)).toBe(0);
    expect(timerBlocksReady(timer, 1_000 + 90 * 60_000)).toBe(1);
    expect(timerBlocksReady(timer, 1_000 + 120 * 60_000)).toBe(1);
  });

  it('zählt bei 180 Minuten höchstens zwei volle Blöcke', () => {
    const timer: StudyTimerState = { module: 'ERA', durationMinutes: 180, elapsedMs: 0, startedAt: 0, loggedBlocks: 0 };
    expect(timerBlocksReady(timer, 90 * 60_000)).toBe(1);
    expect(timerBlocksReady(timer, 180 * 60_000)).toBe(2);
    expect(timerIsComplete(timer, 180 * 60_000)).toBe(true);
  });

  it('pausiert und setzt fort, ohne verstrichene Zeit zu verlieren', () => {
    const running: StudyTimerState = { module: 'EIP', durationMinutes: 90, elapsedMs: 10_000, startedAt: 20_000, loggedBlocks: 0 };
    const paused = pauseStudyTimer(running, 35_000);
    expect(paused).toMatchObject({ elapsedMs: 25_000, startedAt: null });
    expect(timerElapsedMs(paused, 100_000)).toBe(25_000);
    expect(resumeStudyTimer(paused, 100_000).startedAt).toBe(100_000);
  });

  it('stellt einen laufenden Timer nach dem Neuladen wieder her', () => {
    const saved: StudyTimerState = { module: 'DS', durationMinutes: 150, elapsedMs: 4_000, startedAt: 10_000, loggedBlocks: 0 };
    const restored = parseStudyTimer(JSON.stringify(saved));
    expect(restored).toEqual(saved);
    expect(timerElapsedMs(restored!, 20_000)).toBe(14_000);
    expect(parseStudyTimer('{invalid')).toBeNull();
  });
});
