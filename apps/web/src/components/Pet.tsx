import { useState } from 'react';
import { PETS, petStage } from '@lernquest/shared';
import { frameGradient } from '../features/collection/collectionModel.ts';
import { translateGameText } from '../i18n/catalog.ts';
import { useLocale } from '../i18n/index.tsx';
import { assetUrl } from '../lib/api.ts';

/** Position des Accessoires relativ zum Pet-Bild (in %). */
const ACC_POS: Record<string, { top: string; left: string; width: string; rotate?: number }> = {
  'acc:party_hat': { top: '-14%', left: '30%', width: '40%', rotate: -8 },
  'acc:grad_cap': { top: '-10%', left: '24%', width: '52%', rotate: -6 },
  'acc:crown': { top: '-12%', left: '28%', width: '44%' },
  'acc:glasses': { top: '28%', left: '26%', width: '48%' },
  'acc:headphones': { top: '-2%', left: '12%', width: '76%' },
  'acc:scarf': { top: '52%', left: '22%', width: '56%' },
};

export function PetImage({
  petId,
  stage,
  accessory,
  size = 96,
  className = '',
  silhouette = false,
}: {
  petId: string;
  stage: number;
  accessory?: string | null;
  size?: number;
  className?: string;
  silhouette?: boolean;
}) {
  const { locale } = useLocale();
  const [broken, setBroken] = useState(false);
  const pet = PETS.find((p) => p.id === petId);
  const acc = accessory ? ACC_POS[accessory] : undefined;
  const label = pet ? translateGameText(pet.stageNames[stage - 1] ?? pet.name, locale) : petId;

  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
      {broken ? (
        <div
          className="flex h-full w-full items-center justify-center rounded-full font-display text-3xl font-bold text-on-primary"
          style={{ background: pet?.color ?? 'var(--c-primary)' }}
        >
          {pet?.name[0] ?? '?'}
        </div>
      ) : (
        <img
          src={assetUrl(`pet-${petId}-${stage}`)}
          alt={silhouette ? '' : label}
          className={`h-full w-full object-contain transition-[filter,opacity] duration-150 motion-reduce:transition-none ${
            silhouette
              ? 'opacity-30 brightness-0 contrast-150 dark:invert'
              : 'drop-shadow-[0_6px_8px_rgba(15,20,35,0.2)]'
          }`}
          onError={() => setBroken(true)}
          draggable={false}
        />
      )}
      {acc && !silhouette && (
        <img
          src={assetUrl(accessory!.replace(':', '-'))}
          alt=""
          className="pointer-events-none absolute transition-opacity duration-150 motion-reduce:transition-none"
          style={{ top: acc.top, left: acc.left, width: acc.width, transform: acc.rotate ? `rotate(${acc.rotate}deg)` : undefined }}
          draggable={false}
        />
      )}
    </div>
  );
}

export function PetFromState({ pet, size }: { pet: { petId: string; xp: number; accessory: string | null } | undefined; size?: number }) {
  if (!pet) return null;
  return <PetImage petId={pet.petId} stage={petStage(pet.xp)} accessory={pet.accessory} size={size} />;
}

export function Mascot({ pose = 'happy', size = 140, className = '' }: { pose?: 'happy' | 'cheer' | 'sad' | 'think' | 'sleep' | 'book'; size?: number; className?: string }) {
  return <img src={assetUrl(`mascot-${pose}`)} alt="Lumo" width={size} height={size} className={`object-contain ${className}`} style={{ width: size, height: size }} draggable={false} />;
}

/** Rundes Avatar (aktives Pet) mit optionalem Profilrahmen aus dem Shop. */
export function Avatar({ pet, petStage: stage = 1, frame, size = 48, name }: { pet: string | null; petStage?: number; frame: string | null; size?: number; name: string }) {
  const ring = frameGradient(frame);
  return (
    <div className="shrink-0 rounded-full p-[3px]" style={{ background: ring ?? 'var(--c-border)', width: size, height: size }}>
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-surface-2">
        {pet ? <PetImage petId={pet} stage={stage} size={size * 0.86} /> : <span className="text-lg font-bold text-muted">{name[0]?.toUpperCase()}</span>}
      </div>
    </div>
  );
}
