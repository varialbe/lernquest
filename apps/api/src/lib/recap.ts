import { and, eq, gte, inArray, lt, sql, sum } from 'drizzle-orm';
import { RECAP, type RecapResponse } from '@lernquest/shared';
import type { DB } from '../db/index.ts';
import { answers, pushSubscriptions, questions, units, users, xpEvents } from '../db/schema.ts';
import { accessibleModuleIds } from './access.ts';
import type { AuthUser } from './auth.ts';
import { dueCards } from './cards.ts';
import { dueReviews } from './game.ts';
import { pushEnabled, sendPush } from './push.ts';
import { mastery } from './runs.ts';
import { addDays, berlinDay, berlinHour, berlinMidnight, weekStart } from './time.ts';
import { localizedConcept } from './content-locale.ts';
import { localeForUser } from './locale.ts';

/**
 * Wochenrückblick: XP, Fragen, Trefferquote, Streak, wackeligste Konzepte, Fälliges.
 * Web-App: Push sonntags ab 18 Uhr (einmal pro Woche und Gerät). iOS-App: lokal geplant mit GET /api/recap.
 * Nur für Personen mit aktivierten Mitteilungen und eingeschaltetem Wochenrückblick.
 */
const fmt = (n: number, locale: 'de' | 'en') => n.toLocaleString(locale === 'de' ? 'de-DE' : 'en-US');

export function weeklyRecap(db: DB, u: AuthUser, now = Date.now()): RecapResponse {
  const locale = localeForUser(u);
  const de = locale === 'de';
  const monday = weekStart(now);
  const from = berlinMidnight(monday);
  const prevFrom = berlinMidnight(addDays(monday, -7));
  const xpIn = (a: number, b: number) =>
    Number(db.select({ s: sum(xpEvents.amount) }).from(xpEvents).where(and(eq(xpEvents.userId, u.id), gte(xpEvents.createdAt, a), lt(xpEvents.createdAt, b))).get()?.s ?? 0);
  const xp = xpIn(from, now + 1);
  const prevXp = xpIn(prevFrom, from);
  const allowed = accessibleModuleIds(db, u.id);
  const a = allowed.length
    ? db
        .select({ n: sql<number>`count(*)`, ok: sql<number>`coalesce(sum(${answers.correct}), 0)` })
        .from(answers)
        .innerJoin(questions, eq(questions.id, answers.questionId))
        .innerJoin(units, eq(units.id, questions.unitId))
        .where(and(eq(answers.userId, u.id), gte(answers.createdAt, from), inArray(units.module, allowed)))
        .get()
    : { n: 0, ok: 0 };
  const answered = Number(a?.n ?? 0);
  const rate = answered ? Math.round((Number(a?.ok ?? 0) / answered) * 100) : 0;
  const weak = mastery(db, u)
    .modules.flatMap((m) => m.concepts)
    .filter((c) => c.level === 'weak')
    .sort((x, y) => x.score - y.score)
    .slice(0, 2)
    .map((c) => localizedConcept(c.unitId, c.concept, locale));
  const due = dueReviews(db, u.id, berlinDay(now));
  const cards = dueCards(db, u.id, berlinDay(now));

  if (!xp && !answered) {
    return {
      title: de ? '📊 Deine Woche bei LernQuest' : '📊 Your week on LernQuest',
      body: [
        de ? 'Diese Woche war ruhig.' : 'It was a quiet week.',
        cards ? (de ? `${fmt(cards, locale)} Karteikarten warten – 5 Minuten reichen für den Anfang.` : `${fmt(cards, locale)} flashcards are waiting — five minutes is a good start.`) : due ? (de ? `${fmt(due, locale)} Fragen sind zum Wiederholen fällig.` : `${fmt(due, locale)} questions are due for review.`) : (de ? 'Starte mit einem Level oder ein paar Karteikarten.' : 'Start with a level or a few flashcards.'),
      ].join(' '),
      url: cards ? '/karten' : '/',
    };
  }
  const trend = prevXp ? Math.round(((xp - prevXp) / prevXp) * 100) : null;
  const parts = [
    de ? `${fmt(answered, locale)} Fragen, ${rate} % richtig` : `${fmt(answered, locale)} questions, ${rate}% correct`,
    u.streak > 1 ? (de ? `🔥 ${u.streak} Tage Streak` : `🔥 ${u.streak}-day streak`) : null,
    weak.length ? `${de ? 'Wackelig' : 'Needs practice'}: ${weak.join(', ')}` : null,
    due + cards ? `${de ? 'Fällig' : 'Due'}: ${[due ? (de ? `${due} Fragen` : `${due} questions`) : '', cards ? (de ? `${cards} Karten` : `${cards} cards`) : ''].filter(Boolean).join(' + ')}` : null,
  ].filter(Boolean);
  return {
    title: de ? `📊 Deine Woche: ${fmt(xp, locale)} XP${trend === null ? '' : trend >= 0 ? ` (+${trend} %)` : ` (${trend} %)`}` : `📊 Your week: ${fmt(xp, locale)} XP${trend === null ? '' : trend >= 0 ? ` (+${trend}%)` : ` (${trend}%)`}`,
    body: parts.join(' · ').slice(0, 220),
    url: weak.length ? '/mastery' : cards ? '/karten' : '/train',
  };
}

/** Sonntags ab RECAP.hour bis 22 Uhr: einmal pro Woche und Abo. */
export async function recapTick(db: DB, now = Date.now()) {
  if (!pushEnabled()) return 0;
  const weekday = new Date(`${berlinDay(now)}T12:00:00Z`).getUTCDay(); // 0 = So
  if (weekday !== RECAP.weekday || berlinHour(now) < RECAP.hour || berlinHour(now) >= 22) return 0;
  const week = weekStart(now);
  let sent = 0;
  const subs = db.select({ sub: pushSubscriptions, user: users }).from(pushSubscriptions).innerJoin(users, eq(users.id, pushSubscriptions.userId)).all();
  const cache = new Map<number, RecapResponse>();
  for (const { sub, user } of subs) {
    if (sub.lastRecapWeek === week || user.disabled || !user.weeklyRecap) continue;
    db.update(pushSubscriptions).set({ lastRecapWeek: week }).where(eq(pushSubscriptions.id, sub.id)).run();
    if (!cache.has(user.id)) cache.set(user.id, weeklyRecap(db, user, now));
    if (await sendPush(db, sub, cache.get(user.id)!)) sent++;
  }
  return sent;
}
