import { PETS, petStage, type MeResponse, type ShopItem } from '@lernquest/shared';
import { Avatar, PetImage } from '../../components/Pet.tsx';
import { Button, Modal } from '../../components/ui.tsx';
import { translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { ShopItemVisual } from './ShopItemVisual.tsx';

type Props = {
  item: ShopItem | null;
  me: MeResponse;
  previewPetId?: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: (item: ShopItem, originRect?: DOMRect) => void;
};

export function PurchaseConfirmModal({ item, me, previewPetId, pending, onClose, onConfirm }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();

  if (!item) {
    return (
      <Modal open={false} onClose={onClose}>
        {null}
      </Modal>
    );
  }

  const name = translateGameText(item.name, locale);
  const description = translateGameText(item.description, locale);
  const coins = me.stats.coins;
  const affordable = coins >= item.price;
  const afterCoins = coins - item.price;
  const missing = item.price - coins;

  const targetPet =
    me.pets.find((p) => p.petId === (previewPetId ?? me.settings.activePet)) ?? me.pets[0];
  const petDef = item.category === 'pet' ? PETS.find((p) => p.id === item.id.slice(4)) : undefined;

  return (
    <Modal open={!!item} onClose={onClose} title={t('Kauf bestätigen')} size="md">
      <div className="text-center">
        <div className="mx-auto flex w-fit items-center justify-center rounded-[16px] border border-line bg-surface-2/60 p-4">
          {item.category === 'accessory' && targetPet ? (
            <PetImage
              petId={targetPet.petId}
              stage={petStage(targetPet.xp)}
              accessory={item.id}
              size={104}
            />
          ) : item.category === 'frame' ? (
            <Avatar
              pet={targetPet?.petId ?? null}
              petStage={targetPet ? petStage(targetPet.xp) : 1}
              frame={item.id.slice(6)}
              size={88}
              name={me.user.displayName}
            />
          ) : (
            <ShopItemVisual item={item} size={88} />
          )}
        </div>

        <h3 className="mt-3 font-display text-lg font-bold text-ink">{name}</h3>
        <p className="mt-1 text-sm text-muted">{description}</p>

        {petDef && (
          <p className="mt-1.5 text-[13px] font-medium text-muted">
            {t('Entwickelt sich zu {names}', {
              names: petDef.stageNames
                .slice(1)
                .map((n) => translateGameText(n, locale))
                .join(t(' und ')),
            })}
          </p>
        )}

        <div className="mt-4 divide-y divide-line rounded-[12px] border border-line bg-surface-2/50 px-3.5 text-sm">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted">{t('Preis')}</span>
            <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-ink">
              <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
              {formatNumber(item.price, locale)}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted">{t('Aktuelles Guthaben')}</span>
            <span className="font-mono font-semibold tabular-nums text-ink">
              {formatNumber(coins, locale)}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted">{affordable ? t('Nach dem Kauf') : t('Fehlende Coins')}</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                affordable ? 'text-success-text' : 'text-error-text'
              }`}
            >
              {formatNumber(affordable ? afterCoins : missing, locale)}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" type="button" onClick={onClose} disabled={pending}>
            {t('Abbrechen')}
          </Button>
          <Button
            variant="gold"
            type="button"
            disabled={!affordable || pending}
            onClick={(e) => onConfirm(item, e.currentTarget.getBoundingClientRect())}
          >
            <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
            {affordable
              ? t('Für {coins} Coins kaufen', { coins: formatNumber(item.price, locale) })
              : t('Nicht genug Coins')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
