import { ECONOMY, type MeResponse, type ShopItem } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Button, Pill, ProgressBar } from '../../components/ui.tsx';
import { translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { getShopItemState, shopItemAssetName } from './collectionModel.ts';

type Props = {
  items: ShopItem[];
  me: MeResponse;
  busy: boolean;
  onBuy: (item: ShopItem) => void;
};

export function ShopExtrasPanel({ items, me, busy, onBuy }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {items.map((item) => {
        const state = getShopItemState(item, me);
        const name = translateGameText(item.name, locale);
        const desc = translateGameText(item.description, locale);
        const count = state.quantity?.current ?? me.stats.streakFreezes;
        const max = state.quantity?.max ?? ECONOMY.maxStreakFreezes;

        return (
          <article
            key={item.id}
            className="flex flex-col justify-between rounded-[16px] border border-line bg-surface p-5 shadow-card"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[14px] border border-line bg-surface-2">
                <img
                  src={assetUrl(shopItemAssetName(item.id))}
                  alt=""
                  className="h-12 w-12 object-contain"
                  draggable={false}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-ink">{name}</h3>
                  {state.owned ? (
                    <Pill tone="success">
                      <Icon name="check" size={11} />
                      {t('Voll')}
                    </Pill>
                  ) : (
                    <Pill tone="gold" className="font-mono tabular-nums">
                      <img src={assetUrl('item-coin')} alt="" className="h-3.5 w-3.5" />
                      {formatNumber(item.price, locale)}
                    </Pill>
                  )}
                </div>
                <p className="mt-1 text-[14px] leading-snug text-muted">{desc}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3 border-t border-line pt-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[13px]">
                  <span className="text-muted">{t('{count} / {max} im Besitz', { count, max })}</span>
                  <span className="font-mono font-semibold tabular-nums text-ink">
                    {count}/{max}
                  </span>
                </div>
                <ProgressBar value={max > 0 ? count / max : 0} color="var(--c-sky)" height={8} />
              </div>

              <Button
                full
                size="sm"
                variant={state.owned ? 'secondary' : state.affordable ? 'primary' : 'secondary'}
                disabled={state.owned || busy}
                onClick={() => onBuy(item)}
              >
                {state.owned ? (
                  t('Maximum erreicht ({count}/{max})', { count, max })
                ) : (
                  <>
                    <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
                    {t('Kaufen · {coins} Coins', { coins: formatNumber(item.price, locale) })}
                  </>
                )}
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
