import { useState } from 'react';
import { PETS, petStage, type MeResponse, type ShopItem } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { PetImage } from '../../components/Pet.tsx';
import { Button, Pill } from '../../components/ui.tsx';
import { translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { getShopItemState, shopItemAssetName } from './collectionModel.ts';
import { PetStageBackdrop } from './PetStageBackdrop.tsx';

type Props = {
  items: ShopItem[];
  me: MeResponse;
  busy: boolean;
  onBuy: (item: ShopItem, previewPetId?: string) => void;
  onEquipAccessory: (petId: string, accessory: string | null) => void;
};

export function ShopAccessoriesPanel({ items, me, busy, onBuy, onEquipAccessory }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();
  const [modelPetId, setModelPetId] = useState<string | null>(null);
  const [tryOnId, setTryOnId] = useState<string | null>(items[0]?.id ?? null);

  const modelPet =
    me.pets.find((p) => p.petId === (modelPetId ?? me.settings.activePet)) ?? me.pets[0];
  const modelDef = modelPet ? PETS.find((p) => p.id === modelPet.petId) : undefined;
  const previewItem = items.find((i) => i.id === tryOnId) ?? items[0];
  const previewState = previewItem ? getShopItemState(previewItem, me, modelPet) : undefined;
  const shownAccessory = tryOnId ?? modelPet?.accessory ?? null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
      {/* Anprobe-Bühne am eigenen Pet */}
      <section
        aria-label={t('Anprobe am eigenen Pet')}
        className="overflow-hidden rounded-[18px] border border-line bg-surface shadow-card lg:sticky lg:top-20"
      >
        <div className="relative px-5 pb-5 pt-4 text-center">
          {modelDef && <PetStageBackdrop petId={modelDef.id} color={modelDef.color} />}

          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t('Anprobe am eigenen Pet')}
            </span>
            {previewItem && previewState && (
              previewState.equipped ? (
                <Pill tone="primary">{t('Ausgerüstet')}</Pill>
              ) : previewState.owned ? (
                <Pill tone="success">{t('Im Besitz')}</Pill>
              ) : (
                <Pill tone="neutral">{t('Vorschau')}</Pill>
              )
            )}
          </div>

          {modelPet && modelDef ? (
            <>
              <div className="relative mx-auto mt-3 flex flex-col items-center">
                <PetImage
                  petId={modelPet.petId}
                  stage={petStage(modelPet.xp)}
                  accessory={shownAccessory}
                  size={144}
                />
                <div className="mt-1 h-2 w-24 rounded-full bg-ink/10 dark:bg-black/35" aria-hidden="true" />
              </div>

              <p className="relative mt-2 font-display text-lg font-bold text-ink">
                {translateGameText(modelDef.stageNames[petStage(modelPet.xp) - 1]!, locale)}
              </p>
              <p className="relative mt-0.5 text-[14px] text-muted">
                {previewItem && shownAccessory === previewItem.id
                  ? t('Anprobe: {name}', { name: translateGameText(previewItem.name, locale) })
                  : t('Wähle ein Accessoire aus, um es direkt an deinem Pet auszuprobieren.')}
              </p>
            </>
          ) : (
            <p className="relative py-10 text-sm text-muted">{t('Noch kein Pet im Besitz.')}</p>
          )}
        </div>

        {/* Model-Pet wechseln, falls mehrere besessen werden */}
        {me.pets.length > 1 && modelPet && (
          <div className="border-t border-line px-4 py-3">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t('Model')}
            </span>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {me.pets.map((p) => {
                const def = PETS.find((item) => item.id === p.petId);
                const selected = modelPet.petId === p.petId;
                return (
                  <button
                    key={p.petId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setModelPetId(p.petId)}
                    className={`shrink-0 rounded-[9px] border px-2.5 py-1 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                      selected
                        ? 'border-primary bg-primary-soft text-primary-text'
                        : 'border-line bg-surface-2/60 text-muted hover:text-ink'
                    }`}
                  >
                    {def ? translateGameText(def.stageNames[petStage(p.xp) - 1]!, locale) : p.petId}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {previewItem && previewState && modelPet && (
          <div className="flex flex-col gap-2 border-t border-line px-4 py-3.5">
            {previewState.owned ? (
              <Button
                full
                size="sm"
                variant={previewState.equipped ? 'secondary' : 'primary'}
                disabled={busy}
                onClick={() =>
                  onEquipAccessory(modelPet.petId, previewState.equipped ? null : previewItem.id)
                }
              >
                <Icon name={previewState.equipped ? 'x' : 'check'} size={15} />
                {previewState.equipped ? t('Abnehmen') : t('Anlegen')}
              </Button>
            ) : (
              <div className="flex gap-2">
                {shownAccessory && (
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    onClick={() => setTryOnId(null)}
                    className="shrink-0"
                  >
                    {t('Absetzen')}
                  </Button>
                )}
                <Button
                  full
                  size="sm"
                  variant={previewState.affordable ? 'primary' : 'secondary'}
                  disabled={busy}
                  onClick={() => onBuy(previewItem, modelPet.petId)}
                >
                  <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
                  {t('Kaufen · {coins}', { coins: formatNumber(previewItem.price, locale) })}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Accessoire-Auswahl */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((item) => {
          const state = getShopItemState(item, me, modelPet);
          const selectedForTryOn = tryOnId === item.id;
          const name = translateGameText(item.name, locale);
          const desc = translateGameText(item.description, locale);

          return (
            <div
              key={item.id}
              className={`flex flex-col rounded-[16px] border bg-surface transition-colors ${
                selectedForTryOn
                  ? 'border-primary ring-2 ring-primary/20'
                  : 'border-line hover:border-line-strong'
              }`}
            >
              <button
                type="button"
                aria-pressed={selectedForTryOn}
                onClick={() => setTryOnId(item.id)}
                className="flex flex-1 flex-col items-center px-3 pt-4 pb-3 text-center focus-visible:outline-2 focus-visible:outline-primary"
              >
                <img
                  src={assetUrl(shopItemAssetName(item.id))}
                  alt=""
                  className="h-16 w-16 object-contain"
                  draggable={false}
                />
                <span className="mt-2 font-display text-base font-bold text-ink">{name}</span>
                <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-muted">{desc}</span>

                <div className="mt-2.5">
                  {state.equipped ? (
                    <Pill tone="primary">{t('Ausgerüstet')}</Pill>
                  ) : state.owned ? (
                    <Pill tone="success">
                      <Icon name="check" size={11} />
                      {t('Im Besitz')}
                    </Pill>
                  ) : (
                    <Pill tone="gold" className="font-mono tabular-nums">
                      <img src={assetUrl('item-coin')} alt="" className="h-3.5 w-3.5" />
                      {formatNumber(item.price, locale)}
                    </Pill>
                  )}
                </div>
              </button>

              <div className="border-t border-line px-3 py-2.5">
                {state.owned && modelPet ? (
                  <Button
                    full
                    size="sm"
                    variant={state.equipped ? 'secondary' : 'primary'}
                    disabled={busy}
                    onClick={() => {
                      setTryOnId(item.id);
                      onEquipAccessory(modelPet.petId, state.equipped ? null : item.id);
                    }}
                  >
                    {state.equipped ? t('Abnehmen') : t('Anlegen')}
                  </Button>
                ) : (
                  <Button
                    full
                    size="sm"
                    variant={state.affordable ? 'secondary' : 'ghost'}
                    disabled={busy}
                    onClick={() => {
                      setTryOnId(item.id);
                      onBuy(item, modelPet?.petId);
                    }}
                  >
                    {t('Kaufen')}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
