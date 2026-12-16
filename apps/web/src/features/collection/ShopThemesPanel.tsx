import { useEffect, useState } from 'react';
import { THEMES, type MeResponse, type ShopItem } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Button, Pill, ProgressBar } from '../../components/ui.tsx';
import { themeName, translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { getShopItemState } from './collectionModel.ts';

type Props = {
  items: ShopItem[];
  me: MeResponse;
  busy: boolean;
  onBuy: (item: ShopItem) => void;
  onSelectTheme: (themeId: string) => void;
};

export function ShopThemesPanel({ items, me, busy, onBuy, onSelectTheme }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();
  const [previewId, setPreviewId] = useState<string>(me.settings.theme || 'default');

  useEffect(() => {
    setPreviewId(me.settings.theme || 'default');
  }, [me.settings.theme]);

  // Live-Vorschau nur im DOM-Attribut, ohne localStorage zu verändern; beim Verlassen zurücksetzen.
  useEffect(() => {
    document.documentElement.dataset.theme = previewId;
    return () => {
      document.documentElement.dataset.theme = me.settings.theme || 'default';
    };
  }, [previewId, me.settings.theme]);

  const isPreviewingUnsaved = previewId !== (me.settings.theme || 'default');
  const previewShopItem = previewId === 'default' ? undefined : items.find((i) => i.id === `theme:${previewId}`);
  const previewOwned = previewId === 'default' || (previewShopItem ? getShopItemState(previewShopItem, me).owned : false);
  const previewActive = (me.settings.theme || 'default') === previewId;
  const previewThemeDef = THEMES[previewId] ?? THEMES.default!;
  const previewLabel = themeName(previewId, locale) ?? previewThemeDef.name;

  return (
    <div className="space-y-4">
      {isPreviewingUnsaved && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-primary/30 bg-primary-soft px-4 py-2.5 text-sm">
          <div className="flex items-center gap-2 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
            <span>{t('Live-Vorschau: {name}', { name: previewLabel })}</span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewId(me.settings.theme || 'default')}
            className="text-[13px] font-semibold text-primary-text hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {t('Vorschau beenden')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* Theme-Auswahl */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Standard-Theme LernQuest */}
          {(() => {
            const active = me.settings.theme === 'default';
            const selected = previewId === 'default';
            const def = THEMES.default!;
            return (
              <div
                className={`flex flex-col rounded-[16px] border bg-surface transition-colors ${
                  selected ? 'border-primary ring-2 ring-primary/20' : 'border-line hover:border-line-strong'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPreviewId('default')}
                  className="flex flex-1 items-center gap-3.5 p-4 text-left focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] border border-line/40"
                    style={{ background: `linear-gradient(135deg, ${def.primary}, ${def.primaryDark})` }}
                    aria-hidden="true"
                  >
                    <div className="h-5 w-7 rounded-[6px] bg-white/90" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-ink">
                        {themeName('default', locale) ?? def.name}
                      </span>
                      {active ? (
                        <Pill tone="primary">{t('Aktiv')}</Pill>
                      ) : (
                        <Pill tone="neutral">{t('Standard')}</Pill>
                      )}
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted">{t('Standard-Farbschema')}</p>
                  </div>
                </button>
                <div className="border-t border-line px-4 py-2.5">
                  <Button
                    full
                    size="sm"
                    variant={active ? 'secondary' : 'primary'}
                    disabled={active || busy}
                    onClick={() => {
                      setPreviewId('default');
                      onSelectTheme('default');
                    }}
                  >
                    {active ? t('Aktiv') : t('Aktivieren')}
                  </Button>
                </div>
              </div>
            );
          })()}

          {items.map((item) => {
            const themeKey = item.id.slice(6);
            const def = THEMES[themeKey] ?? THEMES.default!;
            const state = getShopItemState(item, me);
            const selected = previewId === themeKey;
            const name = translateGameText(item.name, locale);
            const desc = translateGameText(item.description, locale);

            return (
              <div
                key={item.id}
                className={`flex flex-col rounded-[16px] border bg-surface transition-colors ${
                  selected ? 'border-primary ring-2 ring-primary/20' : 'border-line hover:border-line-strong'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPreviewId(themeKey)}
                  className="flex flex-1 items-center gap-3.5 p-4 text-left focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] border border-line/40"
                    style={{ background: `linear-gradient(135deg, ${def.primary}, ${def.primaryDark})` }}
                    aria-hidden="true"
                  >
                    <div className="h-5 w-7 rounded-[6px] bg-white/90" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-ink">{name}</span>
                      {state.equipped ? (
                        <Pill tone="primary">{t('Aktiv')}</Pill>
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
                    <p className="mt-0.5 text-[13px] text-muted">{desc}</p>
                  </div>
                </button>

                <div className="border-t border-line px-4 py-2.5">
                  {state.equipped ? (
                    <Button full size="sm" variant="secondary" disabled>
                      <Icon name="check" size={15} />
                      {t('Aktiv')}
                    </Button>
                  ) : state.owned ? (
                    <Button
                      full
                      size="sm"
                      variant="primary"
                      disabled={busy}
                      onClick={() => {
                        setPreviewId(themeKey);
                        onSelectTheme(themeKey);
                      }}
                    >
                      {t('Aktivieren')}
                    </Button>
                  ) : (
                    <Button
                      full
                      size="sm"
                      variant={state.affordable ? 'secondary' : 'ghost'}
                      disabled={busy}
                      onClick={() => {
                        setPreviewId(themeKey);
                        onBuy(item);
                      }}
                    >
                      {t('Kaufen · {coins} Coins', { coins: formatNumber(item.price, locale) })}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live-Vorschau-Karte */}
        <section
          data-theme={previewId}
          aria-label={t('Live-Vorschau')}
          className="rounded-[18px] border border-line bg-surface p-5 shadow-card lg:sticky lg:top-20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t('Live-Vorschau')}
            </span>
            <Pill tone="primary">{previewLabel}</Pill>
          </div>

          <div className="mt-4 rounded-[14px] border border-line bg-surface-2/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-bold text-ink">{t('Beispiel-Karte')}</span>
              <span className="font-mono text-xs font-semibold text-primary-text">75 %</span>
            </div>
            <p className="mt-1 text-[13px] text-muted">{t('Primärfarbe in Aktion')}</p>
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between text-xs text-muted">
                <span>{t('Fortschritt')}</span>
                <span className="font-mono tabular-nums">3 / 4</span>
              </div>
              <ProgressBar value={0.75} color="var(--c-primary)" height={8} />
            </div>
            <div className="mt-4">
              <Button full size="sm" type="button" tabIndex={-1} className="pointer-events-none">
                {t('Weiterlernen')}
              </Button>
            </div>
          </div>

          <div className="mt-4">
            {previewActive ? (
              <Button full size="sm" variant="secondary" disabled>
                <Icon name="check" size={15} />
                {t('Aktives Farbschema')}
              </Button>
            ) : previewOwned ? (
              <Button full size="sm" disabled={busy} onClick={() => onSelectTheme(previewId)}>
                {t('Aktivieren')}
              </Button>
            ) : previewShopItem ? (
              <Button full size="sm" disabled={busy} onClick={() => onBuy(previewShopItem)}>
                <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
                {t('Kaufen · {coins} Coins', { coins: formatNumber(previewShopItem.price, locale) })}
              </Button>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
