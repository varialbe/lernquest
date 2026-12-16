import { useEffect, useState } from 'react';
import { Link, useSearch } from 'wouter';
import type { MeResponse, ShopCategory, ShopItem } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Spinner, Tabs, Toast } from '../components/ui.tsx';
import {
  SHOP_CATEGORY_ORDER,
  itemsInCategory,
  parseShopCategoryParam,
} from '../features/collection/collectionModel.ts';
import { PurchaseConfirmModal } from '../features/collection/PurchaseConfirmModal.tsx';
import { ShopAccessoriesPanel } from '../features/collection/ShopAccessoriesPanel.tsx';
import { ShopExtrasPanel } from '../features/collection/ShopExtrasPanel.tsx';
import { ShopFramesPanel } from '../features/collection/ShopFramesPanel.tsx';
import { ShopPetsPanel } from '../features/collection/ShopPetsPanel.tsx';
import { ShopThemesPanel } from '../features/collection/ShopThemesPanel.tsx';
import { useFlashToast } from '../features/collection/useFlashToast.ts';
import { translateGameText } from '../i18n/catalog.ts';
import { useCollectionT } from '../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../i18n/index.tsx';
import { api, assetUrl } from '../lib/api.ts';
import { fx } from '../lib/fx.ts';
import { useMe, useMeMutation, useShop } from '../lib/queries.ts';
import { sfx } from '../lib/sound.ts';
import { applyTheme } from '../lib/theme.ts';

export default function Shop() {
  const t = useCollectionT();
  const { locale } = useLocale();
  const search = useSearch();
  const { data: me } = useMe();
  const { data: shop } = useShop();

  const [category, setCategory] = useState<ShopCategory>(() => parseShopCategoryParam(search));
  const [confirmState, setConfirmState] = useState<{ item: ShopItem; previewPetId?: string } | null>(null);
  const { toast, flash } = useFlashToast();

  useEffect(() => {
    if (search) {
      setCategory(parseShopCategoryParam(search));
    }
  }, [search]);

  const buy = useMeMutation((itemId: string) =>
    api<MeResponse>('/api/shop/buy', { method: 'POST', body: { itemId } }),
  );
  const saveSettings = useMeMutation((body: Record<string, unknown>) =>
    api<MeResponse>('/api/me/settings', { method: 'PATCH', body }),
  );
  const equipAccessory = useMeMutation((body: { petId: string; accessory: string | null }) =>
    api<MeResponse>('/api/pets/equip', { method: 'POST', body }),
  );

  if (!me || !shop) {
    return (
      <Page title={t('Shop')} width="wide">
        <Spinner />
      </Page>
    );
  }

  const categoryLabels: Record<ShopCategory, string> = {
    pet: t('Pets'),
    accessory: t('Accessoires'),
    theme: t('Themes'),
    frame: t('Rahmen'),
    powerup: t('Extras'),
  };

  const busy = buy.isPending || saveSettings.isPending || equipAccessory.isPending;

  const tabs = SHOP_CATEGORY_ORDER.map((cat) => ({
    value: cat,
    label: categoryLabels[cat],
    badge: itemsInCategory(shop.items, cat).length,
  }));

  const currentItems = itemsInCategory(shop.items, category);

  const openBuyModal = (item: ShopItem, previewPetId?: string) => {
    setConfirmState({ item, previewPetId });
  };

  const handleConfirmPurchase = (item: ShopItem, originRect?: DOMRect) => {
    buy.mutate(item.id, {
      onSuccess: () => {
        sfx.claim();
        fx.coins(originRect);
        flash(t('{name} gekauft!', { name: translateGameText(item.name, locale) }), 'success');
        setConfirmState(null);
      },
      onError: (err) => flash((err as Error).message, 'error'),
    });
  };

  return (
    <Page title={t('Shop')} width="wide">
      {/* Kopfzeile mit Guthaben & Link zur Sammlung */}
      <header className="mb-5 flex flex-col gap-4 rounded-[18px] border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-gold/25 bg-gold/15">
            <img src={assetUrl('item-coin')} alt="" className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                {t('Shop')}
              </h1>
              <span className="inline-flex items-baseline gap-1 font-mono text-xl font-bold tabular-nums text-gold-dark">
                {formatNumber(me.stats.coins, locale)}
                <span className="font-sans text-sm font-semibold">{t('Coins')}</span>
              </span>
            </div>
            <p className="mt-0.5 text-[14px] leading-snug text-muted">
              {t(
                'Coins erhältst du für abgeschlossene Level, 100 % Genauigkeit, Bosse, Fehler-Übungen, Klausur-Checks, gewonnene Duelle und Tagesaufgaben.',
              )}
            </p>
          </div>
        </div>

        <Link
          href="/pets"
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-line bg-surface-2/60 px-3.5 text-sm font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Icon name="paw" size={16} className="text-primary-text" />
          {t('Zu deinen Pets')}
        </Link>
      </header>

      {/* Kategorien-Navigation */}
      <nav aria-label={t('Kategorien')} className="mb-5">
        <Tabs value={category} onChange={setCategory} items={tabs} />
      </nav>

      {/* Aktive Kategorie */}
      <section aria-label={categoryLabels[category]}>
        {category === 'pet' && (
          <ShopPetsPanel
            items={currentItems}
            me={me}
            busy={busy}
            onBuy={(item) => openBuyModal(item)}
            onActivatePet={(petId) =>
              saveSettings.mutate(
                { activePet: petId },
                {
                  onSuccess: () => flash(t('Aktives Pet geändert.')),
                  onError: (err) => flash((err as Error).message, 'error'),
                },
              )
            }
          />
        )}

        {category === 'accessory' && (
          <ShopAccessoriesPanel
            items={currentItems}
            me={me}
            busy={busy}
            onBuy={(item, previewPetId) => openBuyModal(item, previewPetId)}
            onEquipAccessory={(petId, accessory) =>
              equipAccessory.mutate(
                { petId, accessory },
                {
                  onSuccess: () => flash(accessory ? t('Accessoire angelegt.') : t('Accessoire abgenommen.')),
                  onError: (err) => flash((err as Error).message, 'error'),
                },
              )
            }
          />
        )}

        {category === 'theme' && (
          <ShopThemesPanel
            items={currentItems}
            me={me}
            busy={busy}
            onBuy={(item) => openBuyModal(item)}
            onSelectTheme={(themeId) =>
              saveSettings.mutate(
                { theme: themeId },
                {
                  onSuccess: () => {
                    applyTheme(themeId);
                    flash(t('Theme aktiviert.'));
                  },
                  onError: (err) => flash((err as Error).message, 'error'),
                },
              )
            }
          />
        )}

        {category === 'frame' && (
          <ShopFramesPanel
            items={currentItems}
            me={me}
            busy={busy}
            onBuy={(item) => openBuyModal(item)}
            onSelectFrame={(frame) =>
              saveSettings.mutate(
                { frame },
                {
                  onSuccess: () => flash(frame ? t('Rahmen angelegt.') : t('Rahmen entfernt.')),
                  onError: (err) => flash((err as Error).message, 'error'),
                },
              )
            }
          />
        )}

        {category === 'powerup' && (
          <ShopExtrasPanel
            items={currentItems}
            me={me}
            busy={busy}
            onBuy={(item) => openBuyModal(item)}
          />
        )}
      </section>

      <PurchaseConfirmModal
        item={confirmState?.item ?? null}
        previewPetId={confirmState?.previewPetId}
        me={me}
        pending={buy.isPending}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmPurchase}
      />

      <Toast message={toast?.msg ?? null} kind={toast?.kind} />
    </Page>
  );
}
