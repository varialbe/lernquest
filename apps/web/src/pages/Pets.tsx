import { useState } from 'react';
import { Link } from 'wouter';
import { PETS, SHOP_ITEMS, type MeResponse } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Spinner, Toast } from '../components/ui.tsx';
import { PetCollectionGrid } from '../features/collection/PetCollectionGrid.tsx';
import { PetStageCard } from '../features/collection/PetStageCard.tsx';
import { useFlashToast } from '../features/collection/useFlashToast.ts';
import { localizedPet } from '../i18n/catalog.ts';
import { useCollectionT } from '../i18n/features/collection.ts';
import { useLocale } from '../i18n/index.tsx';
import { api } from '../lib/api.ts';
import { useMe, useMeMutation } from '../lib/queries.ts';

export default function Pets() {
  const t = useCollectionT();
  const { locale } = useLocale();
  const { data: me } = useMe();
  const [focusId, setFocusId] = useState<string | null>(null);
  const { toast, flash } = useFlashToast();

  const setActive = useMeMutation((petId: string) =>
    api<MeResponse>('/api/me/settings', { method: 'PATCH', body: { activePet: petId } }),
  );
  const equip = useMeMutation((body: { petId: string; accessory: string | null }) =>
    api<MeResponse>('/api/pets/equip', { method: 'POST', body }),
  );

  if (!me) {
    return (
      <Page title={t('Sammlung')} width="wide">
        <Spinner />
      </Page>
    );
  }

  const ownedMap = new Map(me.pets.map((p) => [p.petId, p]));
  const selectedId = focusId ?? me.settings.activePet ?? me.pets[0]?.petId ?? PETS[0]!.id;
  const petDef = localizedPet(selectedId, locale) ?? PETS[0]!;
  const ownedState = ownedMap.get(petDef.id);
  const ownedAccessories = SHOP_ITEMS.filter((item) => item.category === 'accessory' && me.inventory.includes(item.id));
  const busy = setActive.isPending || equip.isPending;

  return (
    <Page title={t('Sammlung')} width="wide">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
            {t('Pets')}
          </h1>
          <p className="mt-0.5 text-[15px] text-muted">
            {t('{owned} von {total} im Besitz', { owned: ownedMap.size, total: PETS.length })}
          </p>
        </div>

        <Link
          href="/shop"
          className="inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Icon name="store" size={16} className="text-primary-text" />
          {t('Zum Shop')}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start">
        <PetStageCard
          petDef={petDef}
          ownedState={ownedState}
          isActive={me.settings.activePet === petDef.id}
          ownedAccessories={ownedAccessories}
          busy={busy}
          onSetActive={(petId) =>
            setActive.mutate(petId, {
              onSuccess: () => flash(t('Aktives Pet geändert.')),
              onError: (err) => flash((err as Error).message, 'error'),
            })
          }
          onEquipAccessory={(petId, accessory) =>
            equip.mutate(
              { petId, accessory },
              {
                onSuccess: () => flash(accessory ? t('Accessoire angelegt.') : t('Accessoire abgenommen.')),
                onError: (err) => flash((err as Error).message, 'error'),
              },
            )
          }
        />

        <PetCollectionGrid
          ownedMap={ownedMap}
          activePetId={me.settings.activePet}
          selectedPetId={petDef.id}
          onSelectPet={setFocusId}
        />
      </div>

      <Toast message={toast?.msg ?? null} kind={toast?.kind} />
    </Page>
  );
}
