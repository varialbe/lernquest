import { useMemo } from 'react';
import { Link, useSearch } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { GraphPlayground, parseMermaidGraph } from '../features/graphlab/index.ts';
import { useLabGraphT } from '../i18n/features/labGraph.ts';
import { moduleColor } from '../lib/theme.ts';

export default function LabGraph({ publicPage = false }: { publicPage?: boolean }) {
  const t = useLabGraphT();
  const dsColor = moduleColor('DS');
  const search = useSearch();

  const initialGraph = useMemo(() => {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const mermaid = params.get('mermaid');
    if (!mermaid) return 'lecture' as const;
    const parsed = parseMermaidGraph(mermaid, {
      startId: params.get('start') ?? undefined,
      targetId: params.get('target') ?? undefined,
    });
    return parsed.nodes.length >= 2 ? parsed : ('lecture' as const);
  }, [search]);

  const body = (
    <div className="w-full [[class~=max-w-xl]>&]:relative [[class~=max-w-xl]>&]:left-1/2 [[class~=max-w-xl]>&]:w-[min(calc(100vw-2rem),1360px)] [[class~=max-w-xl]>&]:-translate-x-1/2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {!publicPage && (
            <Link
              href="/labs"
              aria-label={t('Zurück zu LernQuest')}
              className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-line bg-surface text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <Icon name="chevronLeft" size={18} />
            </Link>
          )}
          <span
            className="rounded-[7px] px-2 py-0.5 font-mono text-xs font-bold text-white"
            style={{ backgroundColor: dsColor }}
          >
            DS
          </span>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
            {t('DS Graph-Labor')}
          </h1>
          <span className="hidden text-sm text-muted xl:inline">
            — {t('Kürzeste Wege, Breitensuche und Adjazenzmatrix interaktiv erkunden.')}
          </span>
        </div>
      </div>

      <GraphPlayground initial={initialGraph} mode="explore" />
    </div>
  );

  if (publicPage) {
    return (
      <div className="min-h-dvh bg-bg text-ink">
        <header className="border-b border-line bg-surface/90 backdrop-blur-md">
          <div className="mx-auto flex h-13 max-w-[1360px] items-center justify-between px-4 md:px-6">
            <Link href="/" className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: dsColor }}
                aria-hidden
              />
              <span>LernQuest</span>
              <span className="text-muted">/</span>
              <span>{t('Graph-Labor')}</span>
            </Link>
            <Link
              href="/login"
              className="rounded-[9px] border border-line bg-surface-2 px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary"
            >
              {t('Anmelden')}
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1360px] px-4 py-4 md:px-6">{body}</main>
      </div>
    );
  }

  return (
    <Page width="full" title={t('DS Graph-Labor')}>
      {body}
    </Page>
  );
}
