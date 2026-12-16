import { lazy, Suspense } from 'react';
import { Spinner } from '../../../components/ui.tsx';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useDemo } from '../DemoProvider.tsx';

const FoundationGraph = lazy(() =>
  import('../../../features/knowledge/FoundationGraph.tsx').then((m) => ({
    default: m.FoundationGraph,
  })),
);

export function Scene4KnowledgeGraph() {
  const t = useDemoT();
  const { graphEntryId, openGraphForEntry, resetVersion } = useDemo();

  return (
    <div className="mx-auto w-full max-w-[1320px]">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.55rem]">
            {t('Grundlagen entfalten: Warum hakt „Distanz“?')}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {t('Jeder Begriff zeigt seine Voraussetzungen bis zurück zur ersten Vorlesung – inklusive eigenem Lernstand.')}
          </p>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="flex h-[480px] items-center justify-center rounded-[16px] border border-line bg-surface">
            <Spinner />
          </div>
        }
      >
        <FoundationGraph
          key={`demo-graph-${resetVersion}`}
          module="DS"
          entryId={graphEntryId}
          compact
          onSelectEntryId={(id) => openGraphForEntry(id)}
        />
      </Suspense>
    </div>
  );
}
