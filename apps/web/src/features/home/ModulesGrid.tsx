import { moduleInfo, type ModuleId } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Pill, ProgressBar, SectionTitle } from '../../components/ui.tsx';
import { moduleName } from '../../i18n/catalog.ts';
import { useHomeT } from '../../i18n/features/home.ts';
import { useLocale } from '../../i18n/index.tsx';
import { moduleColor } from '../../lib/theme.ts';
import type { ModuleOverview } from './homeModel.ts';

export function ModulesGrid({
  modules,
  activeModule,
}: {
  modules: ModuleOverview[];
  activeModule: ModuleId | null;
}) {
  const t = useHomeT();
  const { locale } = useLocale();
  if (!modules.length) return null;

  const selectModule = (mod: ModuleId) => {
    try {
      localStorage.setItem('lq.module', mod);
    } catch {
      /* ignorieren */
    }
  };

  return (
    <section aria-label={t('Meine Module')}>
      <SectionTitle
        className="mt-5"
        action={
          <Link
            href="/lernpfad"
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary-text hover:underline"
          >
            {t('Lernpfad öffnen')}
            <Icon name="chevronRight" size={14} />
          </Link>
        }
      >
        {t('Meine Module')}
      </SectionTitle>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {modules.map((m) => {
          const pct = Math.round(m.progress * 100);
          const color = moduleColor(m.id);
          const isCurrent = m.id === activeModule;
          return (
            <Link
              key={m.id}
              href="/lernpfad"
              onClick={() => selectModule(m.id)}
              className={`group flex flex-col justify-between rounded-[16px] border bg-surface p-4 transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary ${
                isCurrent ? 'border-line-strong' : 'border-line'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Pill className="border border-line bg-surface-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />
                      <span style={{ color }}>{moduleInfo(m.id).short}</span>
                    </Pill>
                    {isCurrent && (
                      <span className="text-[11px] font-semibold text-muted">{t('Aktuell')}</span>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-ink">{pct} %</span>
                </div>

                <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-ink group-hover:text-primary-text sm:text-base">
                  {moduleName(m.id, locale)}
                </h3>
              </div>

              <div className="mt-3">
                <ProgressBar value={m.progress} height={6} color={color} />
                <div className="mt-2 flex items-center justify-between gap-2 text-[13px] text-muted">
                  <span className="min-w-0 truncate">
                    {m.currentUnit ? (
                      <>
                        {t('Vorlesung {number}', { number: m.currentUnit.number })}:{' '}
                        <MathText text={m.currentUnit.title} />
                      </>
                    ) : (
                      t('Noch keine Vorlesungen')
                    )}
                  </span>
                  <Icon name="chevronRight" size={15} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
