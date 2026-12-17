import { moduleInfo } from '@lernquest/shared';
import { Link, useLocation } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { MathText } from '../../components/MathText.tsx';
import { Button, Pill, Skeleton } from '../../components/ui.tsx';
import { moduleName } from '../../i18n/catalog.ts';
import { useHomeT } from '../../i18n/features/home.ts';
import { useLocale } from '../../i18n/index.tsx';
import { moduleColor } from '../../lib/theme.ts';
import { ContentEmptyState } from '../content/ContentEmptyState.tsx';
import { useContentT } from '../../i18n/features/content.ts';
import type { EngineStatus } from '@lernquest/shared';
import { estimateLevelMinutes, type ContinueTarget } from './homeModel.ts';
import { ModuleIllustration } from './ModuleIllustration.tsx';

export function ContinueHero({
  target,
  loading,
  hasModules = false,
  hasUnits = false,
  engine,
  pathError,
}: {
  target: ContinueTarget | null;
  loading: boolean;
  hasModules?: boolean;
  hasUnits?: boolean;
  engine?: EngineStatus;
  pathError?: boolean;
}) {
  const t = useHomeT();
  const contentT = useContentT();
  const { locale } = useLocale();
  const [, navigate] = useLocation();

  if (loading && !target) {
    return (
      <section className="rounded-[18px] border border-line bg-surface p-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_216px] sm:items-center">
          <div className="space-y-3">
            <Skeleton width={130} height={22} />
            <Skeleton width="75%" height={28} />
            <Skeleton width="55%" height={18} />
            <Skeleton width={168} height={48} />
          </div>
          <Skeleton height={132} className="hidden sm:block" />
        </div>
      </section>
    );
  }

  if (!target) {
    if (pathError) {
      return (
        <section className="rounded-[18px] border border-line bg-surface p-5">
          <h2 className="font-display text-xl font-bold text-ink">{t('Lernpfad nicht verfügbar')}</h2>
          <p className="mt-1.5 text-base text-muted">{t('Der Lernpfad konnte gerade nicht geladen werden.')}</p>
          <Link href="/lernpfad" className="mt-4 inline-flex h-11 items-center gap-2 rounded-[12px] border border-line bg-surface-2 px-4 text-[15px] font-semibold text-ink transition-colors hover:border-line-strong">
            {t('Zum Lernpfad')} <Icon name="arrowRight" size={17} />
          </Link>
        </section>
      );
    }
    if (!hasModules) {
      return (
        <ContentEmptyState
          className="rounded-[18px] py-7"
          icon={<Icon name="book" size={24} />}
          title={contentT('Noch kein Fach vorhanden')}
          description={contentT('Dein Wissensbereich ist leer. Lege ein Fach an, damit hier Lerninhalte erscheinen.')}
          engine={engine}
        />
      );
    }
    if (!hasUnits) {
      return (
        <ContentEmptyState
          className="rounded-[18px] py-7"
          icon={<Icon name="route" size={24} />}
          title={contentT('Noch keine Units in diesem Fach')}
          description={contentT('Sobald Inhalte für dieses Fach bereitstehen, erscheinen hier deine Lerninhalte.')}
          engine={engine}
        />
      );
    }
    return (
      <section className="rounded-[18px] border border-line bg-surface p-5">
        <h2 className="font-display text-xl font-bold text-ink">{t('Kein offenes Level')}</h2>
        <p className="mt-1.5 text-base text-muted">{t('Öffne den Lernpfad, um deine Units und deinen Fortschritt anzusehen.')}</p>
        <div className="mt-4">
          <Link
            href="/wissen"
            className="inline-flex h-11 items-center gap-2 rounded-[12px] border border-line bg-surface-2 px-4 text-[15px] font-semibold text-ink transition-colors hover:border-line-strong"
          >
            {t('Wissensgraph')}
            <Icon name="arrowRight" size={17} />
          </Link>
        </div>
      </section>
    );
  }

  const minutes = estimateLevelMinutes(target.level.questionCount);
  const accent = moduleColor(target.module);

  const openPath = () => {
    try {
      localStorage.setItem('lq.module', target.module);
    } catch {
      /* ignorieren */
    }
    navigate('/lernpfad');
  };

  return (
    <section
      aria-label={t('Weiterlernen')}
      className="relative rounded-[18px] border border-line bg-surface p-4 sm:p-5"
    >
      <span
        className="pointer-events-none absolute inset-x-5 top-0 h-[2px] rounded-full opacity-85"
        style={{ background: accent }}
        aria-hidden="true"
      />

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_216px] sm:items-center sm:gap-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Pill className="border border-line bg-surface-2" >
                <span className="h-2 w-2 rounded-full" style={{ background: accent }} aria-hidden="true" />
                <span style={{ color: accent }}>{moduleInfo(target.module).short}</span>
              </Pill>
              <span className="text-[13px] font-medium text-muted">
                {target.isReplay ? t('Wiederholen') : t('Nächstes Level')}
              </span>
            </div>
            <button
              type="button"
              onClick={openPath}
              className="inline-flex items-center gap-1 rounded-[8px] px-1.5 py-0.5 text-[13px] font-medium text-primary-text hover:bg-primary-soft"
            >
              <span>{t('Zum Lernpfad')}</span>
              <Icon name="chevronRight" size={14} />
            </button>
          </div>

          <p className="mt-2.5 text-[13px] text-muted sm:text-sm">
            {moduleName(target.module, locale)} · {t('Kapitel {number}', { number: target.unit.number })}
          </p>

          <h2 className="mt-1 font-display text-xl font-bold leading-snug text-ink sm:text-[1.45rem]">
            <MathText text={target.unit.title} /> — {target.level.title}
          </h2>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[13px] tabular-nums text-muted sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="target" size={15} />
              {t('{count} Fragen', { count: target.level.questionCount })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="clock" size={15} />
              {t('ca. {minutes} Min', { minutes })}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={() => {
                try {
                  localStorage.setItem('lq.module', target.module);
                } catch {
                  /* ignorieren */
                }
                navigate(`/level/${target.level.id}`);
              }}
              className="w-full sm:w-auto sm:min-w-[196px]"
            >
              <span>{target.isReplay ? t('Nochmal spielen') : t('Weiterlernen')}</span>
              <Icon name="arrowRight" size={18} />
            </Button>
          </div>
        </div>

        {/* Kompakte fachliche Vorschau auf Handy, volle Größe ab sm */}
        <div className="mx-auto w-full max-w-[240px] sm:hidden">
          <ModuleIllustration module={target.module} />
        </div>
        <div className="hidden sm:block">
          <ModuleIllustration module={target.module} />
        </div>
      </div>
    </section>
  );
}
