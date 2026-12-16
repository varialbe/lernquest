import { useState } from 'react';
import { petStage, type MeResponse, type ShopItem } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { Avatar } from '../../components/Pet.tsx';
import { Button, Pill } from '../../components/ui.tsx';
import { translateGameText } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';
import { frameGradient, getShopItemState } from './collectionModel.ts';

type Props = {
  items: ShopItem[];
  me: MeResponse;
  busy: boolean;
  onBuy: (item: ShopItem) => void;
  onSelectFrame: (frame: string | null) => void;
};

export function ShopFramesPanel({ items, me, busy, onBuy, onSelectFrame }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();
  const [previewFrame, setPreviewFrame] = useState<string | null>(me.settings.frame);

  const activePet = me.pets.find((p) => p.petId === me.settings.activePet) ?? me.pets[0];
  const previewItem = previewFrame ? items.find((i) => i.id === `frame:${previewFrame}`) : undefined;
  const previewState = previewItem ? getShopItemState(previewItem, me) : undefined;
  const previewActive = me.settings.frame === previewFrame;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
      {/* Avatar-Rahmen-Vorschau */}
      <section
        aria-label={t('Avatar-Vorschau')}
        className="rounded-[18px] border border-line bg-surface p-5 text-center shadow-card lg:sticky lg:top-20"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t('Avatar-Vorschau')}
          </span>
          {previewFrame ? (
            previewState?.equipped ? (
              <Pill tone="primary">{t('Ausgerüstet')}</Pill>
            ) : previewState?.owned ? (
              <Pill tone="success">{t('Im Besitz')}</Pill>
            ) : (
              <Pill tone="neutral">{t('Vorschau')}</Pill>
            )
          ) : (
            <Pill tone="neutral">{t('Ohne Rahmen')}</Pill>
          )}
        </div>

        <div className="mt-4 flex flex-col items-center">
          <Avatar
            pet={activePet?.petId ?? null}
            petStage={activePet ? petStage(activePet.xp) : 1}
            frame={previewFrame}
            size={92}
            name={me.user.displayName}
          />
          <p className="mt-3 font-display text-lg font-bold text-ink">{me.user.displayName}</p>
          <p className="font-mono text-xs text-muted">@{me.user.username}</p>
          <p className="mt-2 max-w-xs text-[13px] text-muted">
            {t('So erscheint dein Profil in Liga, Duellen und deinem Profil.')}
          </p>
        </div>

        <div className="mt-4 border-t border-line pt-4">
          {!previewFrame ? (
            <Button
              full
              size="sm"
              variant={previewActive ? 'secondary' : 'primary'}
              disabled={previewActive || busy}
              onClick={() => onSelectFrame(null)}
            >
              {previewActive ? t('Aktiv') : t('Abnehmen')}
            </Button>
          ) : previewState?.owned ? (
            <Button
              full
              size="sm"
              variant={previewActive ? 'secondary' : 'primary'}
              disabled={busy}
              onClick={() => onSelectFrame(previewActive ? null : previewFrame)}
            >
              <Icon name={previewActive ? 'x' : 'check'} size={15} />
              {previewActive ? t('Abnehmen') : t('Anlegen')}
            </Button>
          ) : previewItem ? (
            <Button full size="sm" disabled={busy} onClick={() => onBuy(previewItem)}>
              <img src={assetUrl('item-coin')} alt="" className="h-4 w-4" />
              {t('Kaufen · {coins} Coins', { coins: formatNumber(previewItem.price, locale) })}
            </Button>
          ) : null}
        </div>
      </section>

      {/* Rahmen-Katalog */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          className={`flex flex-col rounded-[16px] border bg-surface transition-colors ${
            previewFrame === null ? 'border-primary ring-2 ring-primary/20' : 'border-line hover:border-line-strong'
          }`}
        >
          <button
            type="button"
            aria-pressed={previewFrame === null}
            onClick={() => setPreviewFrame(null)}
            className="flex flex-1 items-center gap-3.5 p-4 text-left focus-visible:outline-2 focus-visible:outline-primary"
          >
            <div className="h-14 w-14 shrink-0 rounded-full border-2 border-line-strong bg-surface-2" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold text-ink">{t('Ohne Rahmen')}</span>
                {me.settings.frame === null && <Pill tone="neutral">{t('Aktiv')}</Pill>}
              </div>
              <p className="mt-0.5 text-[13px] text-muted">{t('Standard')}</p>
            </div>
          </button>
          <div className="border-t border-line px-4 py-2.5">
            <Button
              full
              size="sm"
              variant="secondary"
              disabled={me.settings.frame === null || busy}
              onClick={() => {
                setPreviewFrame(null);
                onSelectFrame(null);
              }}
            >
              {me.settings.frame === null ? t('Aktiv') : t('Auswählen')}
            </Button>
          </div>
        </div>

        {items.map((item) => {
          const frameKey = item.id.slice(6);
          const state = getShopItemState(item, me);
          const selected = previewFrame === frameKey;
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
                onClick={() => setPreviewFrame(frameKey)}
                className="flex flex-1 items-center gap-3.5 p-4 text-left focus-visible:outline-2 focus-visible:outline-primary"
              >
                <div
                  className="h-14 w-14 shrink-0 rounded-full p-1"
                  style={{ background: frameGradient(frameKey) ?? 'var(--c-border)' }}
                  aria-hidden="true"
                >
                  <div className="h-full w-full rounded-full bg-surface-2" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-ink">{name}</span>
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
                  <p className="mt-0.5 text-[13px] text-muted">{desc}</p>
                </div>
              </button>

              <div className="border-t border-line px-4 py-2.5">
                {state.owned ? (
                  <Button
                    full
                    size="sm"
                    variant={state.equipped ? 'secondary' : 'primary'}
                    disabled={busy}
                    onClick={() => {
                      setPreviewFrame(frameKey);
                      onSelectFrame(state.equipped ? null : frameKey);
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
                      setPreviewFrame(frameKey);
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
    </div>
  );
}
