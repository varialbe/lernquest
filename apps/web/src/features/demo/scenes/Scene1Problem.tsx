import { Icon } from '../../../components/icons.tsx';
import { Markdown } from '../../../components/Markdown.tsx';
import { MathText } from '../../../components/MathText.tsx';
import { Button } from '../../../components/ui.tsx';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useDemo } from '../DemoProvider.tsx';

export function Scene1Problem() {
  const t = useDemoT();
  const { snapshot, nextScene } = useDemo();

  const entries = snapshot.scriptEntries;
  const headingKeys = [
    'Definition 15.1 — Gerichteter Graph (Digraph)',
    'Definition 15.2 — Gerichteter Pfad',
    'Definition 15.3 — Distanz',
    'Definition 15.4 — Erreichbarkeit & Zyklus',
  ] as const;

  return (
    <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-ds-text">
            {t('Vorlesungsmitschrift · Diskrete Strukturen (VO 15)')}
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.6rem]">
            {t('Dichte Definitionen ohne Rückmeldung')}
          </h1>
        </div>
      </div>

      {/* Selbst gesetzte, dichte mathematische Beispielseite (kein Foliennachbau) */}
      <article className="lq-demo-sheet rounded-[16px] p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-3.5">
          {entries.map((entry, idx) => {
            const defTitle = headingKeys[idx];
            return (
              <section
                key={entry.id}
                className="rounded-[12px] border border-line bg-surface-2/55 p-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-line pb-1">
                  <h2 className="font-display text-sm font-bold text-ink sm:text-[15px]">
                    {defTitle ? t(defTitle) : <MathText text={entry.term} />}
                  </h2>
                  <span className="font-mono text-[11px] text-muted">§ 15.{idx + 1}</span>
                </div>
                <div className="mt-1.5 space-y-1 text-[14px] leading-snug text-ink">
                  <Markdown text={entry.short} className="[&_p]:my-0 font-medium" />
                  <Markdown text={entry.explanation} className="text-[13px] leading-snug text-muted [&_p]:my-0" />
                </div>
                {entry.example && (
                  <div className="mt-1.5 border-l-2 border-ds/50 pl-2.5 text-[13px] text-muted">
                    <Markdown inline text={entry.example} />
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="mt-3 flex flex-col gap-2.5 rounded-[12px] border border-warning/30 bg-warning-soft/70 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Icon name="info" size={18} className="mt-0.5 shrink-0 text-warning-text" />
            <div className="text-sm text-ink">
              <p className="font-semibold text-warning-text">{t('Typische Hürde beim Nachlesen')}</p>
              <Markdown
                inline
                text={t(
                  'Alle Symbole stehen auf dem Blatt – aber ob man $d(s,t)$ am konkreten Graphen sicher bestimmt und welche Vorlesungsgrundlage noch wackelt, bleibt offen.',
                )}
              />
            </div>
          </div>
          <Button size="sm" variant="primary" onClick={nextScene} className="shrink-0">
            {t('So geht es mit LernQuest weiter')}
            <Icon name="arrowRight" size={15} />
          </Button>
        </div>
      </article>
    </div>
  );
}
