import { PETS, petStage, type PetState } from '@lernquest/shared';
import { Icon } from '../../components/icons.tsx';
import { PetImage } from '../../components/Pet.tsx';
import { Pill } from '../../components/ui.tsx';
import { localizedPet } from '../../i18n/catalog.ts';
import { useCollectionT } from '../../i18n/features/collection.ts';
import { formatNumber, useLocale } from '../../i18n/index.tsx';
import { assetUrl } from '../../lib/api.ts';

type Props = {
  ownedMap: Map<string, PetState>;
  activePetId: string | null;
  selectedPetId: string;
  onSelectPet: (petId: string) => void;
};

export function PetCollectionGrid({ ownedMap, activePetId, selectedPetId, onSelectPet }: Props) {
  const t = useCollectionT();
  const { locale } = useLocale();

  return (
    <section aria-labelledby="pets-collection-heading">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="pets-collection-heading" className="font-display text-lg font-bold tracking-tight text-ink">
          {t('Sammlung')}
        </h2>
        <span className="font-mono text-[13px] font-medium tabular-nums text-muted">
          {t('{owned} von {total} im Besitz', { owned: ownedMap.size, total: PETS.length })}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
        {PETS.map((raw) => {
          const pet = localizedPet(raw.id, locale) ?? raw;
          const owned = ownedMap.get(pet.id);
          const stage = owned ? petStage(owned.xp) : 1;
          const isSelected = selectedPetId === pet.id;
          const isActive = activePetId === pet.id;
          const displayName = owned ? pet.stageNames[stage - 1]! : pet.name;

          return (
            <button
              key={pet.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectPet(pet.id)}
              className={`group relative flex flex-col items-center rounded-[16px] border px-3 py-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                isSelected
                  ? 'border-primary bg-primary-soft/50'
                  : owned
                    ? 'border-line bg-surface hover:border-line-strong'
                    : 'border-dashed border-line bg-surface/60 hover:border-line-strong'
              }`}
            >
              {isActive && (
                <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-on-primary" title={t('Aktives Pet')}>
                  <Icon name="star" size={11} fill="currentColor" />
                </span>
              )}

              <PetImage
                petId={pet.id}
                stage={stage}
                accessory={owned?.accessory}
                size={76}
                silhouette={!owned}
              />

              <span className="mt-1.5 line-clamp-1 font-display text-[15px] font-bold text-ink">
                {displayName}
              </span>

              {owned ? (
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <Pill tone="neutral" className="font-mono">
                    {t('Stufe {stage}', { stage })}
                  </Pill>
                  <span className="font-mono tabular-nums">{formatNumber(owned.xp, locale)} XP</span>
                </div>
              ) : pet.price > 0 ? (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-gold/25 bg-gold/15 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-gold-dark">
                  <img src={assetUrl('item-coin')} alt="" className="h-3.5 w-3.5" />
                  {formatNumber(pet.price, locale)}
                </span>
              ) : (
                <Pill tone="neutral" className="mt-1">
                  {t('Starter-Pet')}
                </Pill>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
