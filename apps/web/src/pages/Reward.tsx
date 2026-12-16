import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect } from 'react';
import {
  ACHIEVEMENTS,
  DUEL,
  type DuelSummary,
  type FreeLevelRewardResponse,
  type ModuleId,
  type PetDef,
  type RewardResponse,
  type RunResult,
} from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Mascot, PetImage } from '../components/Pet.tsx';
import { Button } from '../components/ui.tsx';
import { translateGameText } from '../i18n/catalog.ts';
import { useQuizT } from '../i18n/features/quiz.ts';
import { useLocale } from '../i18n/index.tsx';
import { assetUrl } from '../lib/api.ts';
import { fx } from '../lib/fx.ts';
import { sfx } from '../lib/sound.ts';

function CountUp({ to, delay = 0 }: { to: number; delay?: number }) {
  const reduced = Boolean(useReducedMotion());
  const v = useMotionValue(reduced ? to : 0);
  const rounded = useTransform(v, (x) => Math.round(x).toString());
  useEffect(() => {
    if (reduced) {
      v.set(to);
      return;
    }
    const c = animate(v, to, { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] });
    return () => c.stop();
  }, [to, delay, v, reduced]);
  return <motion.span>{rounded}</motion.span>;
}

function MetricCard({
  label,
  toneClass,
  icon,
  children,
}: {
  label: string;
  toneClass: string;
  icon?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[14px] border border-line bg-surface px-3 py-3 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <div className={`mt-1 flex items-center justify-center gap-1.5 font-mono text-2xl font-bold tabular-nums ${toneClass}`}>
        {icon && <img src={assetUrl(icon)} alt="" className="h-5 w-5" />}
        {children}
      </div>
    </div>
  );
}

/** Duell-Stand nach der eigenen Runde: Ergebnis gegen den Gegner oder „wartet noch“. */
function DuelBox({ d }: { d: DuelSummary }) {
  const t = useQuizT();
  const verdict =
    d.winner === 'me'
      ? t('Gewonnen! +{coins} Coins', { coins: DUEL.winCoins })
      : d.winner === 'them'
        ? t('Knapp verloren')
        : d.winner === 'draw'
          ? t('Unentschieden')
          : t('{name} ist noch dran', { name: d.opponent.displayName });
  return (
    <div className="w-full rounded-[16px] border border-line bg-surface p-4 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
        {t('Duell gegen {name}', { name: d.opponent.displayName })}
      </p>
      <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-ink">
        <span className="text-primary-text">{d.me.correct ?? '–'}</span>
        <span className="mx-2 text-muted">:</span>
        <span>{d.them.played ? (d.them.correct ?? '?') : '?'}</span>
      </p>
      <p
        className={`mt-1 text-sm font-semibold ${
          d.winner === 'me' ? 'text-success-text' : d.winner === 'them' ? 'text-error-text' : 'text-muted'
        }`}
      >
        {verdict}
      </p>
    </div>
  );
}

export function Reward({
  result,
  practice,
  free = false,
  custom = false,
  boss = false,
  module,
  petName,
  onContinue,
  onRetry,
  heading,
  note,
  duel,
}: {
  result: RewardResponse | FreeLevelRewardResponse | RunResult | 'offline';
  practice: boolean;
  free?: boolean;
  custom?: boolean;
  boss?: boolean;
  module?: ModuleId | null;
  petName: (id: string) => PetDef | undefined;
  onContinue: (to: string) => void;
  onRetry?: () => void;
  heading?: string;
  note?: string;
  duel?: DuelSummary | null;
}) {
  const t = useQuizT();
  const { locale } = useLocale();
  const reduced = Boolean(useReducedMotion());

  const isFree = free || (result !== 'offline' && 'free' in result && result.free);
  const noCoinsOrStars = isFree || custom;

  useEffect(() => {
    if (result === 'offline') return;
    const lost = duel?.winner === 'them';
    const isPerfect = result.accuracy >= 1;
    const evolved = Boolean(result.pet?.evolved);
    const bigMoment = !lost && (boss || evolved || (!noCoinsOrStars && isPerfect));

    if (bigMoment) fx.celebrate();

    const at = (ms: number, f: () => void) => setTimeout(f, ms);
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (!noCoinsOrStars && result.coins > 0) timers.push(at(520, () => sfx.coin()));
    if (!practice && !noCoinsOrStars) {
      for (let s = 1; s <= result.stars; s++) timers.push(at(240 + s * 140, () => sfx.star(s)));
    }
    if (duel?.winner === 'me') timers.push(at(450, () => sfx.duelWin()));
    if (lost) timers.push(at(450, () => sfx.duelLose()));
    if (result.streakIncreased) timers.push(at(650, () => sfx.streak()));
    if (evolved) {
      timers.push(
        at(850, () => {
          sfx.evolve();
          fx.sparkle(document.querySelector('[data-fx="pet"]'), true);
        }),
      );
    }
    if (result.newAchievements.length) {
      timers.push(
        at(1000, () => {
          sfx.achievement();
          fx.sparkle(document.querySelector('[data-fx="badge"]'));
        }),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [result, practice, duel, boss, noCoinsOrStars]);

  if (result === 'offline') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-bg p-6 text-center text-ink">
        <Mascot pose="think" size={140} />
        <h1 className="font-display text-2xl font-bold">{t('Offline gespeichert')}</h1>
        <p className="max-w-sm text-[15px] text-muted">
          {t('Sobald du wieder online bist, wird dein Ergebnis übertragen und XP, Coins und Streak werden gutgeschrieben.')}
        </p>
        <Button className="mt-3" onClick={() => onContinue('/')}>
          {t('Weiter')}
        </Button>
      </div>
    );
  }

  const r = result;
  const hasWrongAnswers = r.total > r.correctFirstTry;
  const canRepeatErrors =
    hasWrongAnswers &&
    (!practice || isFree || custom || ('kind' in r && r.kind === 'duel'));
  const pet = r.pet ? petName(r.pet.petId) : undefined;
  const nextLevel = r.unlocked[0];
  const isPerfect = r.accuracy >= 1;
  const title =
    heading ??
    (isFree
      ? t('Freies Üben abgeschlossen!')
      : custom
        ? t('Freies Training')
        : practice
          ? t('Übung geschafft!')
          : boss
            ? t('Boss besiegt!')
            : isPerfect
              ? t('Perfekt!')
              : t('Level geschafft!'));

  return (
    <div className="safe-top flex min-h-dvh flex-col justify-center bg-bg px-4 py-6 text-ink">
      <motion.main
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto flex w-full max-w-lg flex-col items-center gap-4"
      >
        <div className="flex flex-col items-center text-center">
          <Mascot pose="cheer" size={112} />
          {isFree && (
            <span className="mt-2 inline-flex rounded-[8px] border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">
              {t('Freies Üben – ohne XP')}
            </span>
          )}
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>

          {!practice && !noCoinsOrStars && (
            <div className="mt-2.5 flex gap-2" aria-label={t('{stars} von 3 Sternen', { stars: r.stars })}>
              {[1, 2, 3].map((s) => (
                <motion.span
                  key={s}
                  initial={reduced ? false : { scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: reduced ? 0 : 0.1 + s * 0.1, duration: 0.2 }}
                >
                  <Icon
                    name="star"
                    size={32}
                    weight={1.5}
                    className={s <= r.stars ? 'text-gold' : 'text-locked-dark'}
                    fill="currentColor"
                  />
                </motion.span>
              ))}
            </div>
          )}
        </div>

        {/* Kompakte Kennzahlen */}
        {noCoinsOrStars ? (
          <div className="grid w-full grid-cols-2 gap-3">
            <MetricCard label={t('Richtig')} toneClass="text-primary-text">
              <span className="tabular-nums">
                {r.correctFirstTry}/{r.total}
              </span>
            </MetricCard>
            <MetricCard label={t('Genau')} toneClass="text-success-text" icon="badge-perfect">
              <CountUp to={Math.round(r.accuracy * 100)} delay={0.15} />%
            </MetricCard>
          </div>
        ) : (
          <div className="grid w-full grid-cols-3 gap-2.5">
            <MetricCard label={t('XP')} toneClass="text-primary-text" icon="item-xp">
              <CountUp to={r.xp} delay={0.1} />
            </MetricCard>
            <MetricCard label={t('Coins')} toneClass="text-gold-dark" icon="item-coin">
              <CountUp to={r.coins} delay={0.2} />
            </MetricCard>
            <MetricCard label={t('Genau')} toneClass="text-success-text" icon="badge-perfect">
              <CountUp to={Math.round(r.accuracy * 100)} delay={0.3} />%
            </MetricCard>
          </div>
        )}

        {duel && <DuelBox d={duel} />}

        {note && (
          <p className="w-full rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5 text-center text-sm text-muted">
            {note}
          </p>
        )}

        {/* Zusatzereignisse kompakt gestapelt */}
        {!noCoinsOrStars && r.streakIncreased && (
          <div className="flex w-full items-center gap-3 rounded-[14px] border border-warning/35 bg-surface px-3.5 py-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-warning-soft text-flame">
              <Icon name="flame" size={20} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-ink">
                {t(r.streak === 1 ? '{days} Tag Streak!' : '{days} Tage Streak!', { days: r.streak })}
              </p>
              <p className="text-[13px] text-muted">{t('Komm morgen wieder, um ihn zu verlängern.')}</p>
            </div>
          </div>
        )}

        {!noCoinsOrStars && r.dailyGoalReached && (
          <div className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-success/30 bg-success-soft px-3.5 py-2 text-sm font-semibold text-success-text">
            <Icon name="target" size={16} />
            {t('Tagesziel erreicht – +5 Bonus-Coins')}
          </div>
        )}

        {!noCoinsOrStars && r.pet && pet && (
          <div className="flex w-full items-center gap-3 rounded-[14px] border border-line bg-surface px-3.5 py-2.5">
            <motion.div
              data-fx="pet"
              animate={
                reduced
                  ? undefined
                  : r.pet.evolved
                    ? { scale: [1, 1.15, 1] }
                    : { y: [0, -4, 0] }
              }
              transition={{ delay: 0.4, duration: 0.45 }}
            >
              <PetImage petId={r.pet.petId} stage={r.pet.stage} accessory={r.pet.accessory} size={56} />
            </motion.div>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-semibold text-ink">
                {r.pet.evolved && <Icon name="sparkle" size={15} className="text-primary-text" />}
                {r.pet.evolved
                  ? t('{name} hat sich entwickelt!', { name: translateGameText(pet.name, locale) })
                  : t('{name} freut sich!', { name: translateGameText(pet.stageNames[r.pet.stage - 1]!, locale) })}
              </p>
              <p className="text-[13px] text-muted">
                {r.pet.evolved
                  ? t('Jetzt: {name}', { name: translateGameText(pet.stageNames[r.pet.stage - 1]!, locale) })
                  : `+${r.xp} Pet-XP`}
              </p>
            </div>
          </div>
        )}

        {!noCoinsOrStars && r.newAchievements.length > 0 && (
          <div className="w-full space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('Neues Abzeichen')}</p>
            {r.newAchievements.map((id) => {
              const a = ACHIEVEMENTS.find((x) => x.id === id);
              return a ? (
                <div
                  key={id}
                  data-fx="badge"
                  className="flex items-center gap-3 rounded-[14px] border border-gold/40 bg-surface px-3 py-2.5"
                >
                  <img src={assetUrl(a.icon)} alt="" className="h-10 w-10" />
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{translateGameText(a.name, locale)}</p>
                    <p className="text-[13px] text-muted">{translateGameText(a.description, locale)}</p>
                  </div>
                </div>
              ) : null;
            })}
          </div>
        )}

        {/* Klare nächste Schritte */}
        <div className="mt-1 flex w-full flex-col gap-2 sm:flex-row-reverse">
          {nextLevel && !practice && !noCoinsOrStars ? (
            <>
              <Button full onClick={() => onContinue(`/level/${nextLevel}`)}>
                {t('Nächstes Level')}
                <Icon name="arrowRight" size={16} />
              </Button>
              <Button full variant="secondary" onClick={() => onContinue(canRepeatErrors ? '/practice' : '/')}>
                {canRepeatErrors ? t('Fehler wiederholen') : t('Zum Lernpfad')}
              </Button>
            </>
          ) : isFree || custom ? (
            <>
              {onRetry ? (
                <Button full onClick={onRetry}>
                  <Icon name="refresh" size={16} />
                  {t('Noch einmal üben')}
                </Button>
              ) : (
                <Button full onClick={() => onContinue(custom ? '/train' : '/lernpfad')}>
                  {t('Weiter')}
                </Button>
              )}
              {canRepeatErrors ? (
                <Button full variant="secondary" onClick={() => onContinue('/practice')}>
                  <Icon name="refresh" size={16} />
                  {t('Fehler wiederholen')}
                </Button>
              ) : module && r.accuracy < 0.8 ? (
                <Button full variant="secondary" onClick={() => onContinue(`/wissen?m=${module}`)}>
                  <Icon name="book" size={16} />
                  {t('In die Wissenssammlung')}
                </Button>
              ) : (
                <Button full variant="secondary" onClick={() => onContinue(custom ? '/train' : '/lernpfad')}>
                  {custom ? t('Zum Training') : t('Zum Lernpfad')}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button full onClick={() => onContinue('/')}>
                {t('Weiter')}
                <Icon name="arrowRight" size={16} />
              </Button>
              {canRepeatErrors && (
                <Button full variant="secondary" onClick={() => onContinue('/practice')}>
                  <Icon name="refresh" size={16} />
                  {t('Fehler wiederholen')}
                </Button>
              )}
            </>
          )}
        </div>
      </motion.main>
    </div>
  );
}
