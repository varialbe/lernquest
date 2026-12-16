import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { type DiscoverResponse, type ModuleId } from '@lernquest/shared';
import { Page } from '../components/Shell.tsx';
import { api } from '../lib/api.ts';
import { LabExperimentCard } from '../features/labs/LabExperimentCard.tsx';
import { PracticeSection } from '../features/labs/PracticeSection.tsx';
import { useLabsHubT } from '../i18n/features/labsHub.ts';

const modules: ModuleId[] = ['DS', 'EIP', 'ERA'];

export default function Labs() {
  const t = useLabsHubT();
  const [selectedModule, setSelectedModule] = useState<ModuleId>(() => {
    try {
      const saved = localStorage.getItem('lq.module');
      return modules.includes(saved as ModuleId) ? saved as ModuleId : 'DS';
    } catch {
      return 'DS';
    }
  });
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

  const items = discover.data?.modules.find((module) => module.id === selectedModule)?.items ?? [];

  return (
    <Page width="wide" title={t('Labs')}>
      <header className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="mb-1 font-mono text-xs font-semibold tracking-wide text-primary-text">{t('INTERAKTIVE EXPERIMENTE')}</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">{t('Labs')}</h1>
        </div>
        <p className="max-w-[35rem] pb-1 text-sm leading-6 text-muted sm:text-base">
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

      <PracticeSection
        selectedModule={selectedModule}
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
    </Page>
  );
}
