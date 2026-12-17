import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { type DiscoverResponse, type ModuleId } from '@lernquest/shared';
import { Page } from '../components/Shell.tsx';
import { api } from '../lib/api.ts';
import { savedModule, useMe } from '../lib/queries.ts';
import { LabExperimentCard } from '../features/labs/LabExperimentCard.tsx';
import { PracticeSection } from '../features/labs/PracticeSection.tsx';
import { useLabsHubT } from '../i18n/features/labsHub.ts';

export default function Labs() {
  const t = useLabsHubT();
  const { data: me } = useMe();
  const modules = me?.modules ?? [];
  const [selectedModule, setSelectedModule] = useState<ModuleId | null>(() => savedModule(modules));
  const activeModule = selectedModule && modules.some((m) => m.id === selectedModule)
    ? selectedModule
    : (modules[0]?.id ?? null);
  const discover = useQuery({
    queryKey: ['discover'],
    queryFn: () => api<DiscoverResponse>('/api/discover'),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (window.location.hash === '#praxis') {
      requestAnimationFrame(() => document.getElementById('praxis')?.scrollIntoView({ block: 'start' }));
    }
  }, []);

  const items = activeModule ? (discover.data?.modules.find((module) => module.id === activeModule)?.items ?? []) : [];

  return (
    <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Labs')}</h1>}>
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-mono text-xs font-semibold tracking-wide text-primary-text">{t('INTERAKTIVE EXPERIMENTE')}</p>
        <p className="max-w-[35rem] text-sm leading-6 text-muted sm:text-base">
          <span className="sm:hidden">{t('Probiere Wege, Code und Cache direkt aus.')}</span>
          <span className="hidden sm:inline">{t('Teste Ideen direkt: Wege finden, Code verfolgen und Speicherzugriffe verstehen.')}</span>
        </p>
      </header>

      <section aria-label={t('Experimente')} className="grid gap-3 md:grid-cols-[1.14fr_0.86fr]">
        <LabExperimentCard experiment="graph" size="large" />
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 md:grid-rows-2">
          <LabExperimentCard experiment="java" />
          <LabExperimentCard experiment="cache" />
        </div>
      </section>

      {modules.length > 0 && (
        <PracticeSection
          modules={modules}
          selectedModule={activeModule}
          onSelectModule={(module) => {
            setSelectedModule(module);
            try {
              localStorage.setItem('lq.module', module);
            } catch {
              // Modulfilter bleibt auch ohne lokalen Speicher nutzbar.
            }
          }}
          items={items}
          isLoading={discover.isLoading}
          isError={discover.isError}
          onRetry={() => void discover.refetch()}
        />
      )}
    </Page>
  );
}
