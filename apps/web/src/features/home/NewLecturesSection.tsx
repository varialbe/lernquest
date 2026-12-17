import { moduleInfo } from '@lernquest/shared';
import { Link } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Pill, SectionTitle } from '../../components/ui.tsx';
import { useHomeT } from '../../i18n/features/home.ts';
import { moduleColor } from '../../lib/theme.ts';
import type { LatestUnitItem } from './homeModel.ts';

export function NewLecturesSection({ items }: { items: LatestUnitItem[] }) {
  const t = useHomeT();
  if (!items.length) return null;

  return (
    <section aria-label={t('Neu aus deinen Vorlesungen')}>
      <SectionTitle className="mt-6">{t('Neu aus deinen Vorlesungen')}</SectionTitle>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {items.map((item) => (
          <article
            key={item.unit.id}
            className="flex flex-col justify-between gap-3 rounded-[16px] border border-line bg-surface p-4"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Pill className="border border-line bg-surface-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: moduleColor(item.module) }} aria-hidden="true" />
                  <span style={{ color: moduleColor(item.module) }}>{moduleInfo(item.module).short}</span>
                </Pill>
                <span className="font-mono text-[13px] font-medium text-muted">
                  {t('Vorlesung {number}', { number: item.unit.number })}
                </span>
                {item.unit.isNew && <Pill tone="primary">{t('Neu')}</Pill>}
              </div>

              <h3 className="mt-2 font-display text-base font-bold leading-snug text-ink">
                <MathText text={item.unit.title} />
              </h3>

              <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">
                <MathText text={item.unit.summary} />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {item.practiceLevelId && (
                <Link
                  href={`/free/${item.practiceLevelId}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-surface-2 px-3 text-[13px] font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <Icon name="play" size={14} />
                  <span>{t('Frei üben')}</span>
                </Link>
              )}
              <Link
                href={`/wissen?m=${item.module}&u=${item.unit.id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold text-primary-text transition-colors hover:border-primary/40 hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary"
              >
                <Icon name="book" size={14} />
                <span>{t('Begriffe')}</span>
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
