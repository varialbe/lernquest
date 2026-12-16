import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { MODULE_INFO, STUDY, type StudyResponse } from '@lernquest/shared';
import { api, assetUrl } from '../lib/api.ts';
import { fx } from '../lib/fx.ts';
import { sfx } from '../lib/sound.ts';
import { moduleColor } from '../lib/theme.ts';
import { useCommonT } from '../i18n/common.ts';
import { useLocale } from '../i18n/index.tsx';
import { moduleName } from '../i18n/catalog.ts';
import { useProfileT } from '../i18n/features/profile.ts';
import { Icon } from './icons.tsx';
import { Button, Card, ProgressBar, SectionTitle, Toast } from './ui.tsx';
import {
  formatTimerTime,
  MAX_TIMER_MINUTES,
  MIN_TIMER_MINUTES,
  parseStudyTimer,
  pauseStudyTimer,
  resumeStudyTimer,
  STUDY_BLOCK_MS,
  STUDY_TIMER_KEY,
  timerBlocksReady,
  timerElapsedMs,
  timerIsComplete,
  type StudyTimerState,
} from '../features/profile/studyTimer.ts';

/** Reihenfolge wie im Stundenplan */
const ORDER = ['EIP', 'ERA', 'DS'] as const;
const hours = (blocks: number) => ((blocks * STUDY.blockMinutes) / 60).toLocaleString(undefined, { maximumFractionDigits: 1 });
const dm = (day: string, locale: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'numeric', timeZone: 'UTC' });

function loadTimer(): StudyTimerState | null {
  try {
    return parseStudyTimer(localStorage.getItem(STUDY_TIMER_KEY));
  } catch {
    return null;
  }
}

function saveTimer(timer: StudyTimerState | null) {
  try {
    if (timer) localStorage.setItem(STUDY_TIMER_KEY, JSON.stringify(timer));
    else localStorage.removeItem(STUDY_TIMER_KEY);
  } catch {
    // Der manuelle Eintrag bleibt auch ohne verfügbaren lokalen Speicher nutzbar.
  }
}

/** Eigenstudium je Fach: manuell oder mit einem Timer für volle 90-Minuten-Blöcke. */
export function StudyBlocks() {
  const { locale } = useLocale();
  const ct = useCommonT();
  const t = useProfileT();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['study'], queryFn: () => api<StudyResponse>('/api/study'), staleTime: 15_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [timer, setTimer] = useState<StudyTimerState | null>(loadTimer);
  const [timerError, setTimerError] = useState(false);
  const [duration, setDuration] = useState<number>(MIN_TIMER_MINUTES);
  const [now, setNow] = useState(Date.now);
  const processing = useRef(false);

  useEffect(() => saveTimer(timer), [timer]);
  useEffect(() => {
    if (!timer?.startedAt) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [timer?.startedAt]);

  const setMsg = (next: string) => {
    setMessage(next);
    window.setTimeout(() => setMessage(null), 3000);
  };

  const feedbackAfterBlock = (module: string, goal: number, before: number) => {
    if (before + 1 === goal) {
      fx.coins();
      sfx.achievement();
      setMsg(ct('{p0}: Wochenziel geschafft! 🎉', { p0: MODULE_INFO[module as keyof typeof MODULE_INFO].short }));
    } else if (before + 1 > goal) {
      setMsg(ct('Ziel ist schon erreicht – denk auch an Pausen 😌'));
    } else sfx.correct();
  };

  const run = async (key: string, url: string) => {
    if (busy) return null;
    setBusy(key);
    try {
      const result = await api<StudyResponse & { coins?: number }>(url, { method: 'POST' });
      qc.setQueryData(['study'], result);
      return result;
    } catch (error) {
      setMsg((error as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const add = async (module: string, goal: number, before: number) => {
    const result = await run(`add-${module}`, `/api/study/${module.toLowerCase()}/add`);
    if (result) feedbackAfterBlock(module, goal, before);
  };

  const claim = async (week: string, element: HTMLElement) => {
    const result = await run(`claim-${week}`, `/api/study/claim/${week}`);
    if (!result?.coins) return;
    fx.coins(element);
    sfx.claim();
    setMsg(ct('+{p0} Coins für deine Lernwoche!', { p0: result.coins }));
    void qc.invalidateQueries({ queryKey: ['me'] });
  };

  useEffect(() => {
    if (!timer?.startedAt || busy || processing.current) return;
    const checkedAt = Date.now();
    const ready = timerBlocksReady(timer, checkedAt);
    const complete = timerIsComplete(timer, checkedAt);
    if (ready <= timer.loggedBlocks && !complete) return;

    processing.current = true;
    void (async () => {
      let logged = timer.loggedBlocks;
      try {
        while (logged < ready) {
          const current = qc.getQueryData<StudyResponse>(['study']) ?? data;
          const moduleState = current?.modules.find((item) => item.module === timer.module);
          const result = await api<StudyResponse>(`/api/study/${timer.module.toLowerCase()}/add`, { method: 'POST' });
          qc.setQueryData(['study'], result);
          feedbackAfterBlock(timer.module, moduleState?.goalBlocks ?? 0, moduleState?.blocks ?? 0);
          logged += 1;
          setTimer((active) => active ? { ...active, loggedBlocks: logged } : null);
        }
        if (complete) {
          setTimer(null);
          setTimerError(false);
          setMsg(timer.durationMinutes > STUDY.blockMinutes ? t('{count} Lernblöcke eingetragen.', { count: logged }) : t('{count} Lernblock eingetragen.', { count: logged }));
        }
      } catch (error) {
        setTimer((active) => active ? pauseStudyTimer(active, Date.now()) : null);
        setTimerError(true);
        setMsg((error as Error).message);
      } finally {
        processing.current = false;
      }
    })();
  }, [timer, now, busy, data, qc]);

  if (!data) return null;
  const reward = data.reward;
  const elapsed = timer ? timerElapsedMs(timer, now) : 0;
  const remaining = timer ? Math.max(0, timer.durationMinutes * 60_000 - elapsed) : 0;
  const remainingToBlock = timer ? Math.max(0, STUDY_BLOCK_MS - (elapsed % STUDY_BLOCK_MS)) : 0;

  return (
    <>
      <SectionTitle action={<span className="text-xs font-semibold text-muted">{ct('bis So')} {dm(data.weekEnd, locale)}</span>}>{ct('Lernblöcke')}</SectionTitle>

      {data.pending.map((week) => (
        <Card key={week.week} className="mb-3 border-gold/50 bg-[color-mix(in_oklab,var(--c-gold)_10%,var(--c-surface))]">
          <div className="flex items-center gap-3">
            <img src={assetUrl('item-coin')} alt="" className="h-9 w-9 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{ct('Woche {p0}–{p1} geschafft', { p0: dm(week.week, locale), p1: dm(new Date(Date.parse(`${week.week}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10), locale) })}</p>
              <p className="text-sm font-medium text-muted">{ct('{p0} Blöcke · {p1}/3 Ziele', { p0: Object.values(week.blocks).reduce((a, b) => a + b, 0), p1: week.reward.goalsReached })}</p>
            </div>
            <Button onClick={(event) => void claim(week.week, event.currentTarget)} disabled={!!busy} size="sm">+{week.reward.total}</Button>
          </div>
        </Card>
      ))}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl bg-surface-2 p-3">
          <label className="min-w-0">
            <span className="block text-sm font-bold">{t('Timerdauer (Minuten)')}</span>
            <input type="number" min={MIN_TIMER_MINUTES} max={MAX_TIMER_MINUTES} step={1} value={duration} disabled={!!timer} onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isInteger(next)) setDuration(Math.min(MAX_TIMER_MINUTES, Math.max(MIN_TIMER_MINUTES, next)));
            }} className="mt-1.5 h-10 w-28 rounded-[10px] border border-line bg-surface px-3 font-mono font-bold outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60" />
          </label>
          <p className="max-w-[27rem] text-xs font-medium leading-relaxed text-muted">{t('Volle 90-Minuten-Blöcke werden eingetragen. Angefangene Zeit zählt nicht.')}</p>
        </div>

        {ORDER.map((id) => data.modules.find((item) => item.module === id)!).map((module) => {
          const done = module.blocks >= module.goalBlocks;
          const color = moduleColor(module.module);
          const active = timer?.module === module.module;
          const ready = timer && active ? timerBlocksReady(timer, now) : 0;
          const canDiscard = timer && active ? ready <= timer.loggedBlocks || timerError : true;
          return <div key={module.module}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="font-bold" title={moduleName(module.module, locale)}>
                {MODULE_INFO[module.module].short} {done && <Icon name="check" size={16} className="inline text-success" />}
              </span>
              <span className="text-xs font-mono font-semibold tabular-nums text-muted">
                {ct('{p0}/{p1} Blöcke · {p2}/{p3} h', { p0: module.blocks, p1: module.goalBlocks, p2: hours(module.blocks), p3: hours(module.goalBlocks) })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><ProgressBar value={Math.min(1, module.blocks / module.goalBlocks)} color={color} height={10} /></div>
              {module.blocks > 0 && <button type="button" onClick={() => void run(`undo-${module.module}`, `/api/study/${module.module.toLowerCase()}/undo`)} disabled={!!busy || !!timer} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line text-muted hover:bg-surface-2 disabled:opacity-40" aria-label={ct('Letzten {p0}-Block zurücknehmen', { p0: moduleName(module.module, locale) })}><Icon name="minus" /></button>}
              <button type="button" onClick={() => void add(module.module, module.goalBlocks, module.blocks)} disabled={!!busy || !!timer || module.today >= STUDY.maxPerModuleDay} className="h-9 shrink-0 rounded-[10px] px-3 text-sm font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" style={{ backgroundColor: color }} aria-label={ct('{p0}: 90 Minuten eintragen', { p0: moduleName(module.module, locale) })}>+90 min</button>
              {!timer && module.today < STUDY.maxPerModuleDay && <button type="button" aria-label={t('{module}: Timer starten', { module: MODULE_INFO[module.module].short })} onClick={() => { setTimerError(false); setTimer({ module: module.module, durationMinutes: duration, elapsedMs: 0, startedAt: Date.now(), loggedBlocks: 0 }); }} disabled={!!busy} className="flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-line px-2.5 text-xs font-bold hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"><Icon name="clock" size={16} /><span className="hidden min-[440px]:inline">{t('Timer starten')}</span></button>}
            </div>

            {module.today >= STUDY.maxPerModuleDay && <p className="mt-1 text-xs font-medium text-muted">{ct('Für heute genug')} {MODULE_INFO[module.module].short} {ct('– morgen geht es weiter.')}</p>}
            {active && timer && <div className="mt-3 rounded-xl border border-primary/20 bg-primary-soft p-3" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-primary-text">{timer.startedAt === null ? t('Timer pausiert') : t('Timer läuft')}</p>
                  <p role="timer" aria-label={t('Noch {time}', { time: formatTimerTime(remaining) })} className="font-mono text-2xl font-bold tabular-nums tracking-tight">{formatTimerTime(remaining)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {timer.startedAt === null && <Button size="sm" onClick={() => { setTimerError(false); setTimer(resumeStudyTimer(timer, Date.now())); }}>{ready > timer.loggedBlocks ? t('Timer-Eintrag erneut versuchen') : t('Timer fortsetzen')}</Button>}
                  {timer.startedAt !== null && <Button size="sm" variant="secondary" onClick={() => setTimer(pauseStudyTimer(timer, Date.now()))}>{t('Timer pausieren')}</Button>}
                  <button type="button" disabled={!canDiscard} onClick={() => { setTimerError(false); setTimer(null); }} className="min-h-9 rounded-[10px] px-2 text-xs font-bold text-muted hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40">{t('Timer verwerfen')}</button>
                </div>
              </div>
              {ready <= timer.loggedBlocks && !timerIsComplete(timer, now) && <p className="mt-2 text-xs font-medium text-muted">{t('Noch {time} bis zum nächsten Lernblock', { time: formatTimerTime(remainingToBlock) })}</p>}
              {timer.loggedBlocks > 0 && <p className="mt-1 text-xs font-semibold text-success-text">{t('Ein voller Block dauert 90 Minuten.')} · {timer.loggedBlocks}/{Math.floor(timer.durationMinutes / STUDY.blockMinutes)}</p>}
            </div>}
          </div>;
        })}

        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          <div className="flex items-center justify-between gap-2 font-bold">
            <span>{ct('Belohnung am Montag')}</span>
            <span className="flex items-center gap-1.5"><img src={assetUrl('item-coin')} alt="" className="h-5 w-5" />{reward.total}</span>
          </div>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-muted">
            {ct('{p0} pro Block bis zum Ziel · +{p1} je erreichtem Ziel · +{p2} wenn alle drei klappen. Darüber gibt es nur noch {p3} pro Block (max. {p4} je Fach), denn Pausen gehören dazu.', { p0: STUDY.coinsPerBlock, p1: STUDY.goalBonus, p2: STUDY.allGoalsBonus, p3: STUDY.coinsPerExtraBlock, p4: STUDY.extraMax })}
          </p>
        </div>
      </Card>
      <Toast message={message} />
    </>
  );
}
