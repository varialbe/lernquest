import { lazy, Suspense, useMemo } from 'react';
import { Spinner } from '../../../components/ui.tsx';
import { parseMermaidGraph } from '../../../features/graphlab/graph.ts';
import { LECTURE_GRAPH } from '../../../features/graphlab/presets.ts';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useDemo } from '../DemoProvider.tsx';

const GraphPlayground = lazy(() =>
  import('../../../features/graphlab/GraphPlayground.tsx').then((m) => ({
    default: m.GraphPlayground,
  })),
);

export function Scene5Playground() {
  const t = useDemoT();
  const { snapshot, resetVersion } = useDemo();

  const initialGraph = useMemo(() => {
    const ctx = snapshot.quizQuestion.context;
    if (ctx?.type === 'mermaid' && ctx.content) {
      return parseMermaidGraph(ctx.content, { startId: 's', targetId: 't' });
    }
    return LECTURE_GRAPH;
  }, [snapshot.quizQuestion.context]);

  return (
    <div className="mx-auto w-full max-w-[1320px]">
      <div className="mb-2.5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.65rem]">
          {t('Selbst ausprobieren im Graph Playground')}
        </h1>
        <p className="mt-0.5 text-sm text-muted">
          {t('Der Graph aus der Aufgabe – Kanten ändern, BFS Schritt für Schritt durchlaufen und Distanzen live beobachten.')}
        </p>
      </div>

      <Suspense
        fallback={
          <div className="flex h-[480px] items-center justify-center rounded-[16px] border border-line bg-surface">
            <Spinner />
          </div>
        }
      >
        <GraphPlayground
          key={`demo-playground-${resetVersion}`}
          initial={initialGraph}
          mode="explore"
        />
      </Suspense>
    </div>
  );
}
