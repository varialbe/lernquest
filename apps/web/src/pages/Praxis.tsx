import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { type DiscoverResponse, type ModuleId } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { EmptyState, Spinner } from '../components/ui.tsx';
import { ContentEmptyState } from '../features/content/ContentEmptyState.tsx';
import { PracticeSection } from '../features/labs/PracticeSection.tsx';
import { useContentT } from '../i18n/features/content.ts';
import { useLabsHubT } from '../i18n/features/labsHub.ts';
import { api } from '../lib/api.ts';
import { savedModule, useMe } from '../lib/queries.ts';

export default function Praxis() {
  const t = useLabsHubT();
  const contentT = useContentT();
  const { data: me } = useMe();
  const modules = me?.modules ?? [];
  const [selectedModule, setSelectedModule] = useState<ModuleId | null>(() => savedModule(modules));
  const activeModule = selectedModule && modules.some((module) => module.id === selectedModule)
    ? selectedModule
    : (modules[0]?.id ?? null);
  const discover = useQuery({
    queryKey: ['discover'],
    queryFn: () => api<DiscoverResponse>('/api/discover'),
    enabled: modules.length > 0,
    staleTime: 30_000,
  });
  const items = useMemo(
    () => activeModule ? discover.data?.modules.find((module) => module.id === activeModule)?.items ?? [] : [],
    [activeModule, discover.data],
  );

  if (me && modules.length === 0) {
    return (
      <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Praxis-Level')}</h1>}>
        <ContentEmptyState
          icon={<Icon name="sparkle" size={23} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={me.engine}
        />
      </Page>
    );
  }

  return (
    <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Praxis-Level')}</h1>}>
      {!me && <Spinner />}
      {discover.isLoading && <Spinner label={t('Praxislevel werden geladen.')} />}
      {discover.isError && (
        <EmptyState
          icon={<Icon name="alert" size={22} />}
          title={t('Die Praxislevel konnten nicht geladen werden.')}
          action={(
            <button type="button" onClick={() => void discover.refetch()} className="rounded-[10px] border border-line bg-surface-2 px-4 py-2 text-sm font-semibold text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary">
              {t('Erneut versuchen')}
            </button>
          )}
        />
      )}
      {!discover.isLoading && !discover.isError && activeModule && (
        <PracticeSection
          modules={modules}
          selectedModule={activeModule}
          onSelectModule={(module) => {
            setSelectedModule(module);
            try {
              localStorage.setItem('lq.module', module);
            } catch {
              // Auswahl bleibt auch ohne lokalen Speicher nutzbar.
            }
          }}
          items={items}
          isLoading={discover.isLoading}
          isError={discover.isError}
          onRetry={() => void discover.refetch()}
          engine={me?.engine}
        />
      )}
    </Page>
  );
}
