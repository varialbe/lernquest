import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'wouter';
import type { PetDef, PetState, ShopItem } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { PetImage } from '../../components/Pet.tsx';
import { Button, Pill, ProgressBar } from '../../components/ui.tsx';
import { translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { getPetStageTimeline, shopItemAssetName } from './collectionModel.ts';
import { PetStageBackdrop } from './PetStageBackdrop.tsx';

type Props = {
  petDef: PetDef;
  ownedState?: PetState;
  isActive: boolean;
  ownedAccessories: ShopItem[];
  onSetActive: (petId: string) => void;
  onEquipAccessory: (petId: string, accessory: string | null) => void;
  busy?: boolean;
};

export function PetStageCard({
  petDef,
  ownedState,
  isActive,
  ownedAccessories,
  onSetActive,
  onEquipAccessory,
  busy = false,
}: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();
  const reduced = useReducedMotion();
  const timeline = getPetStageTimeline(petDef, ownedState);
  const currentName = timeline.owned ? petDef.stageNames[timeline.currentStage - 1]! : petDef.name;
  const nextStage =
    timeline.currentStage === 1
      ? petDef.stageNames[1]
      : timeline.currentStage === 2
        ? petDef.stageNames[2]
        : undefined;

  return (
    <section
      aria-label={t('Pet-Bühne')}
      className="overflow-hidden rounded-[18px] border border-line bg-surface shadow-card"
    >
      {/* Bühne mit Pet-spezifischem Motiv */}
      <div className="relative px-5 pb-5 pt-4">
        <PetStageBackdrop petId={petDef.id} color={petDef.color} />

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          {timeline.owned ? (
            isActive ? (
              <Pill tone="primary">
                <Icon name="star" size={12} fill="currentColor" />
                {t('Aktives Pet')}
              </Pill>
            ) : (
              <Pill tone="neutral">{t('In Sammlung')}</Pill>
            )
          ) : (
            <Pill tone="neutral">
              <Icon name="lock" size={12} />
              {t('Noch nicht freigeschaltet')}
            </Pill>
          )}

          {timeline.owned ? (
            <Pill tone="neutral" className="font-mono tabular-nums">
              {t('Stufe {stage} von 3', { stage: timeline.currentStage })}
            </Pill>
          ) : petDef.price > 0 ? (
            <Pill tone="gold" className="font-mono tabular-nums">
              <img src={assetUrl('item-coin')} alt="" className="h-3.5 w-3.5" />
              {t('{coins} Coins', { coins: formatNumber(petDef.price, locale) })}
            </Pill>
          ) : (
            <Pill tone="neutral">{t('Starter-Pet')}</Pill>
          )}
        </div>

        <div className="relative mt-2 flex flex-col items-center text-center">
          <motion.div
            key={`${petDef.id}-${timeline.currentStage}-${ownedState?.accessory ?? 'none'}-${timeline.owned ? '1' : '0'}`}
            initial={reduced ? { opacity: 1 } : { scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={timeline.owned ? 'animate-float' : ''}
          >
            <PetImage
              petId={petDef.id}
              stage={timeline.currentStage}
              accessory={ownedState?.accessory}
              size={156}
              silhouette={!timeline.owned}
            />
          </motion.div>
          <div className="mt-1 h-2 w-24 rounded-full bg-ink/10 dark:bg-black/35" aria-hidden="true" />

          <h2 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink">{currentName}</h2>
          <p className="mt-0.5 max-w-sm text-[15px] text-muted">{petDef.blurb}</p>

          {timeline.owned ? (
            <div className="mt-3.5 w-full max-w-md">
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {t('{xp} XP', { xp: formatNumber(timeline.xp, locale) })}
                </span>
                {nextStage ? (
                  <span className="text-muted">
                    {t('Noch {xp} XP bis {name}', {
                      xp: formatNumber(timeline.xpToNext, locale),
                      name: nextStage,
                    })}
                  </span>
                ) : (
                  <span className="font-semibold text-gold-dark">{t('Maximalstufe erreicht')}</span>
                )}
              </div>
              <ProgressBar value={timeline.progress} color={petDef.color} height={10} />
            </div>
          ) : petDef.price > 0 ? (
            <div className="mt-3.5">
              <Link
                href="/shop?cat=pet"
                className="btn3d min-h-[42px] border-primary-dark/30 bg-primary px-4 text-sm text-on-primary hover:brightness-105"
              >
                <Icon name="store" size={16} />
                {t('Im Shop freischalten')}
              </Link>
            </div>
          ) : (
            <p className="mt-3 text-[13px] font-medium text-muted">
              {t('Starter-Pet – bei Registrierung wählbar')}
            </p>
          )}
        </div>
      </div>

      {/* Entwicklungsstufen 1–3 */}
      <div className="border-t border-line bg-surface-2/40 px-4 py-3 sm:px-5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('Entwicklungsstufen')}</p>
        <div className="mt-2.5 grid grid-cols-3 gap-2.5">
          {timeline.stages.map((stage) => {
            const thresholdText =
              stage.unlocked
                ? stage.current
                  ? t('Aktuell')
                  : t('Erreicht')
                : timeline.owned && stage.remainingXp > 0
                  ? t('Noch {xp} XP bis {name}', { xp: formatNumber(stage.remainingXp, locale), name: '' }).trim()
                  : t('Ab {xp} XP', { xp: formatNumber(stage.requiredXp, locale) });

            return (
              <div
                key={stage.stage}
                className={`flex flex-col items-center rounded-[12px] border px-2 py-2.5 text-center transition-colors ${
                  stage.current
                    ? 'border-primary/45 bg-primary-soft/60'
                    : stage.unlocked
                      ? 'border-line bg-surface'
                      : 'border-dashed border-line bg-surface/60'
                }`}
              >
                <PetImage
                  petId={petDef.id}
                  stage={stage.stage}
                  size={56}
                  silhouette={!stage.unlocked}
                />
                <span className="mt-1.5 line-clamp-1 text-[13px] font-semibold text-ink">
                  {stage.name}
                </span>
                <span className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                  {stage.unlocked
                    ? stage.current
                      ? t('Aktuell')
                      : t('Erreicht')
                    : t('Ab {xp} XP', { xp: formatNumber(stage.requiredXp, locale) })}
                </span>
                {!stage.unlocked && timeline.owned && stage.remainingXp > 0 && (
                  <span className="sr-only">{thresholdText}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Aktivieren & Accessoires für besessene Pets */}
      {timeline.owned && (
        <div className="space-y-3.5 border-t border-line px-5 py-4">
          {!isActive && (
            <Button full disabled={busy} onClick={() => onSetActive(petDef.id)}>
              <Icon name="star" size={16} />
              {t('Als aktives Pet wählen')}
            </Button>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('Accessoire')}</span>
              <Link
                href="/shop?cat=accessory"
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-text hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {t('Mehr im Shop')}
                <Icon name="chevronRight" size={14} />
              </Link>
            </div>

            {ownedAccessories.length > 0 ? (
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={!ownedState?.accessory}
                  onClick={() => onEquipAccessory(petDef.id, null)}
                  className={`flex h-14 min-w-[60px] shrink-0 items-center justify-center rounded-[12px] border px-2.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                    !ownedState?.accessory
                      ? 'border-primary bg-primary-soft text-primary-text'
                      : 'border-line bg-surface-2/60 text-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {t('Ohne')}
                </button>
                {ownedAccessories.map((acc) => {
                  const equipped = ownedState?.accessory === acc.id;
                  const accName = translateGameText(acc.name, locale);
                  return (
                    <button
                      type="button"
                      key={acc.id}
                      disabled={busy}
                      aria-label={accName}
                      aria-pressed={equipped}
                      title={accName}
                      onClick={() => onEquipAccessory(petDef.id, acc.id)}
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] border transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                        equipped
                          ? 'border-primary bg-primary-soft'
                          : 'border-line bg-surface-2/60 hover:border-line-strong'
                      }`}
                    >
                      <img src={assetUrl(shopItemAssetName(acc.id))} alt="" className="h-10 w-10 object-contain" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <Link
                href="/shop?cat=accessory"
                className="flex items-center justify-between gap-2 rounded-[12px] border border-dashed border-line bg-surface-2/50 px-3.5 py-2.5 text-[13px] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                <span>{t('Noch keine Accessoires – im Shop anprobieren')}</span>
                <Icon name="chevronRight" size={16} className="shrink-0" />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Ehrliche XP-Regel aus packages/shared/src/game.ts & apps/api */}
      <div className="flex items-start gap-2 border-t border-line bg-surface-2/30 px-5 py-3 text-[13px] leading-snug text-muted">
        <Icon name="info" size={15} className="mt-0.5 shrink-0 text-primary-text" />
        <p>
          {t(
            'Dein aktives Pet sammelt alle XP mit, die du in Leveln, Wiederholungen, Klausur-Checks und Duellen verdienst (Stufe 2 ab 300 XP, Stufe 3 ab 1.000 XP).',
          )}
        </p>
      </div>
    </section>
  );
}
