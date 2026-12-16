import { THEMES, type ShopItem } from '@lernquest/shared';
import { PetImage } from '../../components/Pet.tsx';
import { assetUrl } from '../../lib/api.ts';
import { frameGradient, shopItemAssetName } from './collectionModel.ts';

/** Einheitliche Vorschaugrafik für jeden Shop-Artikel. */
export function ShopItemVisual({ item, size = 72 }: { item: ShopItem; size?: number }) {
  if (item.category === 'pet') {
    return <PetImage petId={item.id.slice(4)} stage={1} size={size} />;
  }

  if (item.category === 'theme') {
    const theme = THEMES[item.id.slice(6)] ?? THEMES.default!;
    return (
      <div
        className="flex items-center justify-center rounded-[14px] border border-line/40 p-2"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(135deg, ${theme.primary}, ${theme.primaryDark})`,
        }}
        aria-hidden="true"
      >
        <div className="flex h-8 w-11 flex-col justify-between rounded-[8px] border border-white/25 bg-surface/95 p-1.5 shadow-sm">
          <div className="h-1.5 w-6 rounded-full" style={{ background: theme.primary }} />
          <div className="h-1.5 w-8 rounded-full bg-line-strong" />
        </div>
      </div>
    );
  }

  if (item.category === 'frame') {
    const gradient = frameGradient(item.id.slice(6));
    return (
      <div
        className="flex items-center justify-center rounded-full p-1.5"
        style={{ width: size, height: size, background: gradient ?? 'var(--c-border)' }}
        aria-hidden="true"
      >
        <div className="h-full w-full rounded-full border border-line/40 bg-surface-2" />
      </div>
    );
  }

  return (
    <img
      src={assetUrl(shopItemAssetName(item.id))}
      alt=""
      style={{ width: size, height: size }}
      className="object-contain"
      draggable={false}
    />
  );
}
