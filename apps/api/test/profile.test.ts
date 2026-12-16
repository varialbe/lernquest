import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import type { DB } from '../src/db/index.ts';
import { addDays, berlinDay, weekStart } from '../src/lib/time.ts';
import { testDb } from './helpers.ts';

let db: DB;
let app: FastifyInstance;

beforeEach(async () => {
  db = testDb();
  app = await buildApp(db);
});

afterEach(async () => {
  await app.close();
});

describe('Profil-Aktivitätskalender', () => {
  it('liefert ab dem Montag vor 25 Wochen bis heute und füllt keine Zukunftstage auf', async () => {
    const registration = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { inviteCode: 'LQ-TEST-CODE', username: 'profilecalendar', email: 'profilecalendar@test.local', displayName: 'Profil', password: 'geheim1234', acceptPrivacy: true },
    });
    expect(registration.statusCode).toBe(200);
    const token = registration.json().token as string;
    const currentWeek = weekStart(Date.now());
    const expectedStart = addDays(currentWeek, -25 * 7);
    const expectedToday = berlinDay(Date.now());

    const response = await app.inject({ method: 'GET', url: '/api/profile/me', headers: { authorization: `Bearer ${token}` } });
    expect(response.statusCode).toBe(200);
    const days = response.json().calendar as { day: string; xp: number }[];
    expect(days[0]!.day).toBe(expectedStart);
    expect(days.at(-1)!.day).toBe(expectedToday);
    expect(days.length).toBeGreaterThanOrEqual(26 * 7 - 6);
    expect(days.length).toBeLessThanOrEqual(26 * 7);
    expect(new Date(`${days[0]!.day}T12:00:00Z`).getUTCDay()).toBe(1);
    expect(days.every((day) => day.xp === 0)).toBe(true);
  });
});
