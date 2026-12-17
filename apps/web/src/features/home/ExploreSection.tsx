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
      <circle cx="34" cy="32" r="4" fill="var(--c-surface)" stroke="var(--c-primary)" strokeWidth="1.5" />
    </svg>
  );
}

export function ExploreSection({ activeModule }: { activeModule: ModuleId | null }) {
  const t = useHomeT();

  return (
    <section aria-label={t('Ausprobieren')}>
      <SectionTitle className="mt-6">{t('Ausprobieren')}</SectionTitle>

      <div className="grid grid-cols-1 gap-3">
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

      </div>
    </section>
  );
}
