import { useMemo } from 'react';
import { Link, useSearch } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { PublicPage } from '../components/PublicPage.tsx';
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
    <div className="w-full">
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
            className="rounded-[7px] px-2 py-0.5 font-mono text-xs font-bold text-on-primary"
            style={{ backgroundColor: dsColor }}
          >
            DS
          </span>
          {publicPage && (
            <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
              {t('DS Graph-Labor')}
            </h1>
          )}
          <span className={publicPage ? 'hidden text-sm text-muted xl:inline' : 'text-sm text-muted'}>
            {publicPage ? '— ' : ''}{t('Kürzeste Wege, Breitensuche und Adjazenzmatrix interaktiv erkunden.')}
          </span>
        </div>
        {publicPage && (
          <Link
            href="/login"
            className="rounded-[9px] border border-line bg-surface-2 px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary-text"
          >
            {t('Anmelden')}
          </Link>
        )}
      </div>

      <GraphPlayground initial={initialGraph} mode="explore" />
    </div>
  );

  if (publicPage) {
    return <PublicPage width="full">{body}</PublicPage>;
  }

  return (
    <Page width="full" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('DS Graph-Labor')}</h1>}>
      {body}
    </Page>
  );
}
