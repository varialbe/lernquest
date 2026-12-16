import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { GraphPathTask } from '../graphlab/index.ts';
import { Icon } from '../../components/icons.tsx';
import { useAuthT } from '../../i18n/features/auth.ts';
import { AuthPageFrame } from './AuthPageFrame.tsx';

function KnowledgePreview() {
  const t = useAuthT();

  return (
    <div className="rounded-[16px] border border-line bg-surface px-4 py-5 sm:px-6 sm:py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-xs font-semibold text-ds-text">{t('DS · Vorlesung 15')}</p>
          <h3 className="mt-1 font-display text-xl font-bold tracking-tight">{t('Distanz im Wissensgraphen')}</h3>
        </div>
        <span className="text-sm text-muted">{t('Verwandte Begriffe')}</span>
      </div>
      <div className="relative mx-auto aspect-[620/270] max-w-[620px]" role="img" aria-label={t('Distanz ist verwandt mit gerichteten Pfaden, Erreichbarkeit und einfachen Pfaden.')}>
        <svg viewBox="0 0 620 270" className="absolute inset-0 h-full w-full text-line-strong" aria-hidden="true">
          <path d="M310 135 L115 55 M310 135 L505 55 M310 135 L310 232" fill="none" stroke="var(--c-border-strong)" strokeWidth="2" />
          <circle cx="310" cy="135" r="4" fill="var(--c-primary)" />
          <circle cx="115" cy="55" r="3" fill="var(--c-border-strong)" />
          <circle cx="505" cy="55" r="3" fill="var(--c-border-strong)" />
          <circle cx="310" cy="232" r="3" fill="var(--c-border-strong)" />
        </svg>
        <div className="absolute left-[3%] top-[2%] flex h-[23%] w-[34%] items-center justify-center rounded-xl border border-line-strong bg-surface-2 px-2 text-center text-[13px] font-semibold leading-tight text-ink sm:text-sm">
          {t('Gerichteter Pfad')}
        </div>
        <div className="absolute right-[3%] top-[2%] flex h-[23%] w-[34%] items-center justify-center rounded-xl border border-line-strong bg-surface-2 px-2 text-center text-[13px] font-semibold leading-tight text-ink sm:text-sm">
          {t('Erreichbarkeit')}
        </div>
        <div className="absolute left-[38%] top-[40%] flex h-[21%] w-[24%] items-center justify-center rounded-xl border border-primary/40 bg-primary-soft px-1 text-center font-display text-sm font-bold text-primary-text sm:text-base">
          {t('Distanz')}
        </div>
        <div className="absolute bottom-[2%] left-[33%] flex h-[23%] w-[34%] items-center justify-center rounded-xl border border-line-strong bg-surface-2 px-2 text-center text-[13px] font-semibold leading-tight text-ink sm:text-sm">
          {t('Einfacher Pfad')}
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted">
        {t('Die Begriffe sind als verwandte Konzepte in der Wissenssammlung zu gerichteten Graphen verknüpft.')}
      </p>
      <Link href="/wissen?q=Distanz" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary-text transition-colors hover:bg-primary-soft focus-visible:outline">
        {t('Distanz im Wissen ansehen')} <Icon name="arrowRight" size={16} />
      </Link>
    </div>
  );
}

function LabLink({ href, icon, title, description }: { href: string; icon: 'graph' | 'code' | 'memory'; title: string; description: string }) {
  return (
    <Link href={href} className="group flex min-h-16 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-primary/40 hover:bg-surface-2 focus-visible:outline">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-primary-text">
        <Icon name={icon} size={19} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-sm text-muted">{description}</span>
      </span>
      <Icon name="arrowRight" size={17} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary-text" />
    </Link>
  );
}

function DemoTask() {
  const t = useAuthT();
  const [attempt, setAttempt] = useState(0);
  const [complete, setComplete] = useState(false);

  return (
    <>
      <GraphPathTask
        key={attempt}
        className="min-w-0 [&>div:first-child]:aspect-[720/500]"
        reveal={complete}
        onAnswer={(path) => {
          if (path.at(-1) === 't') setComplete(true);
        }}
      />
      {complete && (
        <button
          type="button"
          onClick={() => {
            setComplete(false);
            setAttempt((current) => current + 1);
          }}
          className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-primary-text transition-colors hover:bg-primary-soft focus-visible:outline"
        >
          <Icon name="refresh" size={16} /> {t('Nochmal versuchen')}
        </button>
      )}
    </>
  );
}

export function WelcomeLanding() {
  const t = useAuthT();
  const [, navigate] = useLocation();

  return (
    <AuthPageFrame>
      <main className="mx-auto max-w-[1440px] px-5 pb-10 pt-2 sm:px-8 lg:px-12 lg:pb-14">
        <section className="grid items-center gap-5 lg:min-h-[570px] lg:grid-cols-[0.86fr_1.14fr] lg:gap-12">
          <div className="py-2 lg:py-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              {t('DS · EIP · ERA')}
            </span>
            <h1 className="mt-4 max-w-[620px] font-display text-[34px] font-bold leading-[1.05] tracking-[-0.04em] sm:mt-5 sm:text-5xl lg:text-[56px]">
              {t('Aus Vorlesungen werden spielbare Lernwelten.')}
            </h1>
            <p className="mt-3 max-w-[540px] text-base leading-7 text-muted sm:mt-4 sm:text-lg sm:leading-8">
              {t('Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade.')}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5 sm:mt-6 sm:flex-nowrap">
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-xl border border-primary bg-primary px-4 text-[15px] font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 active:translate-y-px focus-visible:outline sm:px-5 sm:text-base"
              >
                {t('Kostenlos starten')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-xl border border-line-strong bg-surface px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-surface-2 focus-visible:outline sm:px-5 sm:text-base"
              >
                {t('Ich habe schon ein Konto')}
              </button>
            </div>
            <p className="mt-4 hidden text-sm text-muted sm:block">{t('Lerne in kurzen Einheiten und probiere Konzepte direkt aus.')}</p>
          </div>

          <section aria-labelledby="sample-task-title" className="min-w-0 rounded-[18px] border border-line bg-surface p-3 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 sm:mb-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-ds-soft px-2.5 py-1 text-xs font-semibold text-ds-text">
                <Icon name="graph" size={15} /> {t('Diskrete Strukturen')}
              </span>
              <span className="font-mono text-xs text-muted">{t('Interaktive Aufgabe')}</span>
            </div>
            <h2 id="sample-task-title" className="mb-1 px-1 font-display text-lg font-bold sm:text-xl">{t('Wie groß ist die Distanz von s nach t?')}</h2>
            <p className="mb-2 px-1 text-sm leading-5 text-muted">{t('Markiere einen kürzesten Weg. Die Distanz zählt die Kanten.')}</p>
            <DemoTask />
          </section>
        </section>

        <section aria-label={t('Umfang')} className="grid gap-3 border-y border-line py-5 sm:grid-cols-3 sm:gap-6 sm:py-6">
          <p className="text-sm font-semibold text-muted sm:text-center"><span className="font-display text-xl font-bold text-ink">{t('über 3.000')}</span><span className="ml-2">{t('Fragen')}</span></p>
          <p className="text-sm font-semibold text-muted sm:text-center"><span className="font-display text-xl font-bold text-ink">{t('über 1.500')}</span><span className="ml-2">{t('Wissenseinträge')}</span></p>
          <p className="text-sm font-semibold text-muted sm:text-center"><span className="font-display text-xl font-bold text-ink">3</span><span className="ml-2">{t('Module')}</span></p>
        </section>

        <section className="grid gap-6 py-9 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:py-12">
          <div>
            <p className="font-mono text-xs font-semibold text-primary-text">{t('Vom Fehlversuch zum Verständnis')}</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">{t('Eine Lücke wird zum nächsten Lernschritt.')}</h2>
            <p className="mt-3 max-w-xl text-base leading-7 text-muted">{t('Finde Grundlagen im Wissensgraphen und teste deine Idee anschließend selbst in einem Lab.')}</p>
            <div className="mt-5 grid gap-3">
              <LabLink href="/labs/graph" icon="graph" title={t('Graphen erkunden')} description={t('Wege und Distanzen direkt ausprobieren')} />
              <LabLink href="/labs/java" icon="code" title={t('Java ausführen')} description={t('Code Schritt für Schritt verfolgen')} />
              <LabLink href="/labs/cache" icon="memory" title={t('Cache testen')} description={t('Speicherzugriffe im Experiment verstehen')} />
            </div>
          </div>
          <KnowledgePreview />
        </section>

        <section className="flex flex-col items-start justify-between gap-4 rounded-[16px] border border-line bg-surface px-5 py-5 sm:flex-row sm:items-center sm:px-7">
          <div>
            <h2 className="font-display text-xl font-bold">{t('Starte mit einer Frage, die du selbst lösen kannst.')}</h2>
            <p className="mt-1 text-sm text-muted">{t('Ein Konto ist kostenlos.')}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-primary bg-primary px-5 font-semibold text-on-primary transition-[transform,filter] hover:brightness-105 active:translate-y-px focus-visible:outline sm:w-auto"
          >
            {t('Kostenlos starten')}
          </button>
        </section>
      </main>
    </AuthPageFrame>
  );
}
