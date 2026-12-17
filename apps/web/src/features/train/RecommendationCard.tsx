import { useLocation } from 'wouter';
import { moduleInfo, type TrainingNextResponse } from '@lernquest/shared';
import { useTrainT } from '../../i18n/features/train.ts';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button, Pill, Skeleton } from '../../components/ui.tsx';
import { moduleColor, moduleTextColor } from '../../lib/theme.ts';

function recommendationCopy(rec: TrainingNextResponse, t: ReturnType<typeof useTrainT>) {
  const modLabel = moduleInfo(rec.module ?? '').short;
  switch (rec.kind) {
    case 'review':
      return {
        headline: t('Fällige Fragen wiederholen'),
        reason:
          rec.count === 1
            ? t('1 Frage steht heute zur Wiederholung an.')
            : t('{count} Fragen stehen heute zur Wiederholung an.', { count: rec.count ?? 0 }),
      };
    case 'weak':
      return {
        headline: rec.concept ?? t('Wissenslücken'),
        reason: rec.evidence
          ? t('{correct} von {answered} richtig — gezielt nachschärfen', {
              correct: rec.evidence.correct,
              answered: rec.evidence.answered,
            })
          : t('Als unsicheres Konzept erkannt'),
      };
    case 'cards':
      return {
        headline: t('Karteikarten auffrischen'),
        reason:
          rec.count === 1
            ? t('1 Karte ist in {module} fällig.', { module: modLabel })
            : t('{count} Karten sind in {module} fällig.', { count: rec.count ?? 0, module: modLabel }),
      };
    case 'continue':
      return {
        headline: rec.title ?? modLabel,
        reason: t('Nächstes offenes Level im Lernpfad ({count} Fragen)', { count: rec.count ?? 0 }),
      };
    case 'explore':
      if (rec.title) {
        return {
          headline: rec.title,
          reason: t('Offenes Praxis-Level ({count} Fragen)', { count: rec.count ?? 0 }),
        };
      }
      if (rec.count) {
        return {
          headline: t('Neue Karteikarten'),
          reason: t('{count} neue Karteikarten in {module} entdecken', { count: rec.count, module: modLabel }),
        };
      }
      return {
        headline: t('Wissenssammlung öffnen'),
        reason: t('Begriffe und Zusammenhänge in {module} nachschlagen', { module: modLabel }),
      };
  }
}

export function RecommendationCard({ data, isLoading }: { data?: TrainingNextResponse; isLoading: boolean }) {
  const t = useTrainT();
  const [, navigate] = useLocation();

  if (isLoading && !data) {
    return (
      <section aria-label={t('Empfehlung')} className="rounded-[16px] border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Skeleton width={120} height={18} />
            <Skeleton width={260} height={26} />
            <Skeleton width={220} height={18} />
          </div>
          <Skeleton width={132} height={46} />
        </div>
      </section>
    );
  }

  if (!data || !data.module) return null;

  const { headline, reason } = recommendationCopy(data, t);
  const accent = moduleColor(data.module);
  const textAccent = moduleTextColor(data.module);

  return (
    <section
      aria-label={t('Empfehlung')}
      className="relative overflow-hidden rounded-[16px] border border-line bg-surface p-4 md:px-5 md:py-4"
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: accent }}
      />
      <div className="flex flex-col gap-3 pl-2 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary-text">
              <Icon name="bolt" size={14} />
              {t('Empfehlung')}
            </span>
            <Pill className="border border-line bg-surface-2 font-mono text-[12px]" >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} aria-hidden />
              <span style={{ color: textAccent }}>{moduleInfo(data.module).short}</span>
            </Pill>
            <span className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-muted">
              <Icon name="clock" size={14} />
              {t('~{min} Min.', { min: data.estimateMin })}
            </span>
          </div>

          <h2 className="mt-1.5 font-display text-xl font-bold leading-snug text-ink md:text-[22px]">
            <MathText text={headline} />
          </h2>
          <p className="mt-0.5 text-base text-muted">
            <MathText text={reason} />
          </p>
        </div>

        <div className="shrink-0">
          <Button
            variant="primary"
            size="md"
            className="w-full md:w-auto md:min-w-[144px]"
            onClick={() => navigate(data.href)}
          >
            <span>{t('Starten')}</span>
            <Icon name="arrowRight" size={18} />
          </Button>
        </div>
      </div>
    </section>
  );
}
