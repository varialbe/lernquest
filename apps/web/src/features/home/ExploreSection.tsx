import type { ModuleId } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { SectionTitle } from '../../components/ui.tsx';
import { useHomeT } from '../../i18n/features/home.ts';

function GraphMiniPreview() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0 rounded-[10px] border border-line bg-surface-2" aria-hidden="true">
      <line x1="14" y1="32" x2="24" y2="14" stroke="var(--c-border-strong)" strokeWidth="1.75" />
      <line x1="34" y1="32" x2="24" y2="14" stroke="var(--c-primary)" strokeWidth="1.75" />
      <line x1="14" y1="32" x2="34" y2="32" stroke="var(--c-border-strong)" strokeWidth="1.5" />
      <circle cx="24" cy="14" r="4.5" fill="var(--c-primary-soft)" stroke="var(--c-primary)" strokeWidth="1.5" />
      <circle cx="14" cy="32" r="4" fill="var(--c-surface)" stroke="var(--c-border-strong)" strokeWidth="1.5" />
      <circle cx="34" cy="32" r="4" fill="var(--c-surface)" stroke="var(--c-ds)" strokeWidth="1.5" />
    </svg>
  );
}

function LabMiniPreview() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0 rounded-[10px] border border-line bg-surface-2" aria-hidden="true">
      <rect x="8" y="10" width="14" height="11" rx="3" fill="var(--c-surface)" stroke="var(--c-eip)" strokeWidth="1.5" />
      <rect x="26" y="10" width="14" height="11" rx="3" fill="var(--c-surface)" stroke="var(--c-era)" strokeWidth="1.5" />
      <rect x="8" y="27" width="32" height="11" rx="3" fill="var(--c-ds-soft)" stroke="var(--c-ds)" strokeWidth="1.5" />
      <line x1="15" y1="21" x2="15" y2="27" stroke="var(--c-border-strong)" strokeWidth="1.5" />
      <line x1="33" y1="21" x2="33" y2="27" stroke="var(--c-border-strong)" strokeWidth="1.5" />
    </svg>
  );
}

export function ExploreSection({ activeModule }: { activeModule: ModuleId | null }) {
  const t = useHomeT();

  return (
    <section aria-label={t('Ausprobieren')}>
      <SectionTitle className="mt-6">{t('Ausprobieren')}</SectionTitle>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          href={activeModule ? `/wissen?m=${activeModule}&view=graph` : '/wissen?view=graph'}
          className="group flex items-center gap-3.5 rounded-[16px] border border-line bg-surface p-3.5 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary"
        >
          <GraphMiniPreview />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-ink group-hover:text-primary-text">{t('Wissensgraph')}</h3>
              <Icon name="chevronRight" size={16} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </div>
            <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">
              {t('Zusammenhänge und Voraussetzungen interaktiv erkunden.')}
            </p>
          </div>
        </Link>

        <div className="flex items-start gap-3.5 rounded-[16px] border border-line bg-surface p-3.5">
          <LabMiniPreview />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/labs"
                className="text-[15px] font-semibold text-ink hover:text-primary-text focus-visible:outline-2 focus-visible:outline-primary"
              >
                {t('Interaktive Labs')}
              </Link>
              <Link
                href="/labs"
                aria-label={t('Alle Labs')}
                className="text-muted hover:text-ink"
              >
                <Icon name="chevronRight" size={16} />
              </Link>
            </div>
            <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">
              {t('Algorithmen, Java-Ausführung und Caches Schritt für Schritt testen.')}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Link
                href="/labs/graph"
                className="inline-flex items-center gap-1 rounded-[8px] border border-ds/25 bg-ds-soft px-2 py-0.5 text-xs font-semibold text-ds-text hover:brightness-95"
              >
                <span>{t('Graph')}</span>
              </Link>
              <Link
                href="/labs/java"
                className="inline-flex items-center gap-1 rounded-[8px] border border-eip/25 bg-eip-soft px-2 py-0.5 text-xs font-semibold text-eip-text hover:brightness-95"
              >
                <span>{t('Java')}</span>
              </Link>
              <Link
                href="/labs/cache"
                className="inline-flex items-center gap-1 rounded-[8px] border border-era/25 bg-era-soft px-2 py-0.5 text-xs font-semibold text-era-text hover:brightness-95"
              >
                <span>{t('Cache')}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
