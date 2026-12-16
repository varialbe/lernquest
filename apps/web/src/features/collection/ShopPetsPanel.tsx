import { PETS, petStage, type MeResponse, type ShopItem } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { PetImage } from '../../components/Pet.tsx';
import { Button, Pill } from '../../components/ui.tsx';
import { translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { getShopItemState } from './collectionModel.ts';
import { PetStageBackdrop } from './PetStageBackdrop.tsx';

type Props = {
  items: ShopItem[];
  me: MeResponse;
  busy: boolean;
  onBuy: (item: ShopItem) => void;
  onActivatePet: (petId: string) => void;
};

export function ShopPetsPanel({ items, me, busy, onBuy, onActivatePet }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();
  const ownedPets = new Map(me.pets.map((p) => [p.petId, p]));

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => {
        const petId = item.id.slice(4);
        const def = PETS.find((p) => p.id === petId);
        const ownedState = ownedPets.get(petId);
        const stage = ownedState ? petStage(ownedState.xp) : 1;
        const state = getShopItemState(item, me);
        const name = translateGameText(item.name, locale);
        const desc = translateGameText(item.description, locale);
        const evolutionChain = def
          ? def.stageNames.map((n) => translateGameText(n, locale)).join(' → ')
          : '';

        return (
          <article
            key={item.id}
            className="flex flex-col overflow-hidden rounded-[16px] border border-line bg-surface shadow-card"
          >
            <div className="relative flex flex-col items-center px-4 pb-4 pt-4 text-center">
              {def && <PetStageBackdrop petId={def.id} color={def.color} />}

              <div className="relative flex w-full items-center justify-between gap-2">
                {state.equipped ? (
                  <Pill tone="primary">
                    <Icon name="star" size={11} fill="currentColor" />
                    {t('Aktives Pet')}
                  </Pill>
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

              <div className="relative mt-2">
                <PetImage
                  petId={petId}
                  stage={stage}
                  accessory={ownedState?.accessory}
                  size={104}
                />
              </div>

              <h3 className="relative mt-2 font-display text-lg font-bold text-ink">{name}</h3>
              <p className="relative mt-0.5 text-[14px] leading-snug text-muted">{desc}</p>
              {evolutionChain && (
                <p className="relative mt-1.5 text-[13px] font-medium text-muted">{evolutionChain}</p>
              )}
            </div>

            <div className="mt-auto border-t border-line px-4 py-3">
              {state.equipped ? (
                <Button full size="sm" variant="secondary" disabled>
                  <Icon name="check" size={15} />
                  {t('Aktiv')}
                </Button>
              ) : state.owned ? (
                <Button full size="sm" variant="secondary" disabled={busy} onClick={() => onActivatePet(petId)}>
                  <Icon name="star" size={15} />
                  {t('Als aktives Pet wählen')}
                </Button>
              ) : (
                <Button
                  full
                  size="sm"
                  variant={state.affordable ? 'primary' : 'secondary'}
                  disabled={busy}
                  onClick={() => onBuy(item)}
                >
                  <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
                  {t('Kaufen · {coins} Coins', { coins: formatNumber(item.price, locale) })}
                </Button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
