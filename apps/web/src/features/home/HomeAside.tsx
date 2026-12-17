import type { MeResponse, ModuleId, ProfileResponse } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Mascot, PetImage } from '../../components/Pet.tsx';
import { QuestsCard } from '../../components/Quests.tsx';
import { ProgressBar } from '../../components/ui.tsx';
import { localizedPet } from '../../i18n/catalog.ts';
import { useHomeT } from '../../i18n/features/home.ts';
import { useLocale } from '../../i18n/index.tsx';
import {
  formatWeekdayShort,
  petEvolutionProgress,
  recentSevenDays,
} from './homeModel.ts';

export function HomeAside({
  me,
  profile,
  dueCards,
  activeModule,
  compact = false,
}: {
  me: MeResponse | undefined;
  profile: ProfileResponse | undefined;
  dueCards: number;
  activeModule: ModuleId | null;
  compact?: boolean;
}) {
  const t = useHomeT();
  const { locale } = useLocale();

  const petState = me?.pets.find((p) => p.petId === me.settings.activePet) ?? me?.pets[0];
  const petDef = petState ? localizedPet(petState.petId, locale) : undefined;
  const evo = petEvolutionProgress(petState);

  const stats = me?.stats;
  const dailyGoal = stats?.dailyGoal ?? 30;
  const todayXp = stats?.todayXp ?? 0;
  const goalDone = todayXp >= dailyGoal;
  const seven = recentSevenDays(profile?.calendar);
  const scaleMax = Math.max(dailyGoal, seven.maxXp, 1);
  const dueReviews = stats?.dueReviews ?? 0;

  return (
    <div className={`flex flex-col ${compact ? 'gap-1.5' : 'gap-3'}`}>
      {/* Pet-Begleiter mit Stufe & Entwicklungsfortschritt */}
      {me && (
        <Link
          href="/pets"
          className={`order-2 flex items-center gap-3 rounded-[16px] border border-line bg-surface transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary min-[1280px]:order-1 ${compact ? 'p-2' : 'p-3.5'}`}
        >
          {evo ? (
            <PetImage petId={evo.petId} stage={evo.stage} accessory={evo.accessory} size={compact ? 40 : 56} />
          ) : (
            <Mascot size={compact ? 40 : 56} />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-display text-[15px] font-bold text-ink">
                {petDef ? petDef.stageNames[evo!.stage - 1] : t('Begleiter')}
              </span>
              {evo && (
                <span className="shrink-0 font-mono text-xs font-medium text-muted">
                  {t('Stufe {stage} von 3', { stage: evo.stage })}
                </span>
              )}
            </div>

            {evo && (
              <>
                <ProgressBar
                  value={evo.progress}
                  height={6}
                  color={petDef?.color ?? 'var(--c-primary)'}
                  className="mt-2"
                />
                <p className="mt-1.5 truncate text-[13px] text-muted">
                  {evo.nextStageIndex !== null && petDef
                    ? t('Noch {xp} XP bis {name}', {
                        xp: evo.xpToNext,
                        name: petDef.stageNames[evo.nextStageIndex]!,
                      })
                    : t('Voll entwickelt')}
                </p>
              </>
            )}
          </div>
        </Link>
      )}

      {/* Tagesziel + XP der letzten 7 Tage */}
      <section className={`order-3 rounded-[16px] border border-line bg-surface min-[1280px]:order-2 ${compact ? 'p-2.5' : 'p-4'}`} aria-label={t('XP letzte 7 Tage')}>
        {/* Tagesziel auf Desktop (auf Mobil zeigt MobileTodayBar bereits das Tagesziel) */}
        <div className={`hidden border-b border-line min-[1280px]:block ${compact ? 'mb-2 pb-2' : 'mb-4 pb-3.5'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <Icon name="target" size={15} className="text-primary-text" />
              {t('Tagesziel')}
            </span>
            <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">
              {todayXp} / {dailyGoal} XP
            </span>
          </div>
          <ProgressBar
            value={dailyGoal > 0 ? todayXp / dailyGoal : 0}
            height={7}
            color={goalDone ? 'var(--c-gold)' : 'var(--c-success)'}
            className="mt-2"
          />
          <div className="mt-2 flex items-center justify-between text-[13px] text-muted">
            <span>{goalDone ? t('Ziel erreicht') : t('Heute')}</span>
            {stats && stats.streak > 0 && (
              <span className="inline-flex items-center gap-1 font-mono font-medium text-ink">
                <Icon name="flame" size={13} className="text-flame" />
                {t('{days} Tage Streak', { days: stats.streak })}
              </span>
            )}
          </div>
        </div>

        {/* 7-Tage-XP-Verlauf aus useProfile().calendar */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-ink">{t('XP letzte 7 Tage')}</span>
            <span className="font-mono text-[13px] font-semibold tabular-nums text-primary-text">
              {t('{xp} XP', { xp: seven.totalXp })}
            </span>
          </div>

          {seven.days.length > 0 ? (
            <div className="mt-3 grid grid-cols-7 items-end gap-1.5" role="img" aria-label={`${t('XP letzte 7 Tage')}: ${seven.totalXp} XP`}>
              {seven.days.map((d, i) => {
                const isToday = i === seven.days.length - 1;
                const pct = d.xp > 0 ? Math.max(14, Math.round((d.xp / scaleMax) * 100)) : 6;
                return (
                  <div key={d.day} className="flex flex-col items-center gap-1" title={`${d.day}: ${d.xp} XP`}>
                    <div className={`flex w-full items-end rounded-[6px] bg-surface-2/70 p-0.5 ${compact ? 'h-8' : 'h-14'}`}>
                      <div
                        className="w-full rounded-[4px] transition-[height] duration-200"
                        style={{
                          height: `${pct}%`,
                          background:
                            d.xp === 0
                              ? 'var(--c-border-strong)'
                              : isToday
                                ? 'var(--c-primary)'
                                : d.xp >= dailyGoal
                                  ? 'var(--c-success)'
                                  : 'color-mix(in oklab, var(--c-primary) 55%, var(--c-surface-2))',
                        }}
                      />
                    </div>
                    <span className={`font-mono text-[11px] ${isToday ? 'font-bold text-ink' : 'text-muted'}`}>
                      {formatWeekdayShort(d.day, locale)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-7 gap-1.5" aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-[6px] bg-surface-2 motion-reduce:animate-none" />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Fällige Wiederholungen + Karten (Desktop-Aside; auf Mobil bereits oben in MobileTodayBar) */}
      <section className={`hidden rounded-[16px] border border-line bg-surface min-[1280px]:order-3 min-[1280px]:block ${compact ? 'p-2' : 'p-3.5'}`} aria-label={t('Fällig')}>
        <div className={`${compact ? 'mb-1.5' : 'mb-2'} flex items-center justify-between px-0.5`}>
          <h2 className="font-display text-sm font-bold text-ink">{t('Fällig')}</h2>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={dueReviews > 0 ? '/practice' : '/train'}
            className={`flex flex-col justify-between rounded-[12px] border border-line bg-surface-2/60 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary ${compact ? 'px-2 py-1.5' : 'p-2.5'}`}
          >
            <div className="flex items-center justify-between text-muted">
              <Icon name="dumbbell" size={15} className={dueReviews > 0 ? 'text-primary-text' : 'text-muted'} />
              <span className="font-mono text-base font-bold tabular-nums text-ink">{dueReviews}</span>
            </div>
            <span className={`${compact ? 'mt-0.5' : 'mt-1.5'} text-[13px] font-medium text-muted`}>{t('Wiederholungen')}</span>
          </Link>

          <Link
            href={activeModule ? `/karten?m=${activeModule}` : '/karten'}
            className={`flex flex-col justify-between rounded-[12px] border border-line bg-surface-2/60 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary ${compact ? 'px-2 py-1.5' : 'p-2.5'}`}
          >
            <div className="flex items-center justify-between text-muted">
              <Icon name="cards" size={15} className={dueCards > 0 ? 'text-primary-text' : 'text-muted'} />
              <span className="font-mono text-base font-bold tabular-nums text-ink">{dueCards}</span>
            </div>
            <span className={`${compact ? 'mt-0.5' : 'mt-1.5'} text-[13px] font-medium text-muted`}>{t('Karteikarten')}</span>
          </Link>
        </div>
      </section>

      {/* Tagesaufgaben: auf Mobil zuerst + eingeklappt, auf Desktop unten + ausgeklappt */}
      <div className="order-1 min-[1280px]:order-4">
        <QuestsCard compact={compact} />
      </div>
    </div>
  );
}
