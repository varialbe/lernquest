import { useEffect, useState } from 'react';
import { Icon } from '../../../components/icons.tsx';
import { Markdown } from '../../../components/Markdown.tsx';
import { Button, Pill } from '../../../components/ui.tsx';
import { useDemoT } from '../../../i18n/features/demo.ts';
import { useDemo } from '../DemoProvider.tsx';

export function Scene7LiveChallenge() {
  const t = useDemoT();
  const { isOnline, snapshot, resetVersion } = useDemo();
  const [revealHandPoll, setRevealHandPoll] = useState(false);

  useEffect(() => {
    setRevealHandPoll(false);
  }, [resetVersion, isOnline]);

  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
  const liveHostHref = `${base}/live/host`;
  const q = snapshot.quizQuestion;
  const correctOpt = q.options.find((o) => q.correct.includes(o.id));

  if (!isOnline) {
    return (
      <div className="mx-auto w-full max-w-[1120px] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Pill tone="warning">{t('Offline-Modus · Handzeichen-Variante')}</Pill>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
              {t('Frage für den Hörsaal')}
            </h1>
            <p className="mt-0.5 text-sm text-muted">
              {t('Keine Internetverbindung – stelle die Frage direkt per Handzeichen im Hörsaal.')}
            </p>
          </div>
          <Button
            size="md"
            variant={revealHandPoll ? 'secondary' : 'primary'}
            onClick={() => setRevealHandPoll((v) => !v)}
          >
            <Icon name={revealHandPoll ? 'eyeOff' : 'eye'} size={17} />
            {revealHandPoll ? t('Lösung ausblenden') : t('Lösung aufdecken')}
          </Button>
        </div>

        <section className="rounded-[18px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ds-text">
              DS · VO 15
            </span>
            <span className="text-sm text-muted">
              {t('Handzeichen 1–4 abfragen, dann Lösung einblenden.')}
            </span>
          </div>

          <Markdown
            text={q.prompt}
            className="mt-4 font-display text-xl font-bold leading-snug text-ink sm:text-2xl"
          />

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {q.options.map((opt, idx) => {
              const isRight = q.correct.includes(opt.id);
              return (
                <div
                  key={opt.id}
                  className={`flex items-center gap-3.5 rounded-[14px] border p-4 transition-colors ${
                    revealHandPoll && isRight
                      ? 'border-success bg-success-soft'
                      : revealHandPoll
                        ? 'border-line bg-surface-2/40 opacity-60'
                        : 'border-line bg-surface-2'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border font-mono text-base font-bold ${
                      revealHandPoll && isRight
                        ? 'border-success bg-success text-on-success'
                        : 'border-line-strong bg-surface text-ink'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <Markdown
                    inline
                    text={opt.text}
                    className="text-lg font-semibold text-ink [&_p]:my-0"
                  />
                </div>
              );
            })}
          </div>

          {revealHandPoll && (
            <div
              role="status"
              className="mt-4 rounded-[12px] border border-success/40 bg-success-soft px-4 py-3 text-base text-ink"
            >
              <p className="font-semibold text-success-text">
                {t('Richtige Antwort: {answer}', { answer: correctOpt?.text ?? '2' })}
              </p>
              <Markdown text={q.explanation} className="mt-1 text-sm text-ink [&_p]:my-0" />
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Pill tone="primary">
            <Icon name="live" size={13} />
            {t('7 · Live-Challenge')}
          </Pill>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
            {t('Live im Hörsaal')}
          </h1>
          <p className="mt-0.5 text-sm text-muted sm:text-base">
            {t('Alle spielen gleichzeitig auf dem eigenen Gerät mit – per QR-Code oder 6-stelligem Raumcode.')}
          </p>
        </div>

        <a
          href={liveHostHref}
          className="btn3d min-h-[48px] border border-primary-dark/30 bg-primary px-5 text-base text-on-primary hover:brightness-105"
        >
          <Icon name="live" size={18} />
          <span>{t('Live-Host öffnen')}</span>
          <Icon name="arrowRight" size={17} />
        </a>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-[16px] border border-line bg-surface p-5 lg:col-span-7">
          <h2 className="font-display text-lg font-bold text-ink">{t('So läuft eine Live-Runde ab')}</h2>
          <ol className="mt-3 space-y-2.5 text-base text-ink">
            <li className="flex items-start gap-3 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5">
              <Icon name="qr" size={18} className="mt-0.5 shrink-0 text-primary-text" />
              <span>{t('1. Raum erstellen & QR-Code auf dem Beamer zeigen')}</span>
            </li>
            <li className="flex items-start gap-3 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5">
              <Icon name="users" size={18} className="mt-0.5 shrink-0 text-eip-text" />
              <span>{t('2. Studierende steigen ohne App-Installation unter /live ein')}</span>
            </li>
            <li className="flex items-start gap-3 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5">
              <Icon name="trophy" size={18} className="mt-0.5 shrink-0 text-gold-dark" />
              <span>{t('3. Timer, Live-Antwortverteilung & Bestenliste nach jeder Frage')}</span>
            </li>
          </ol>
          <p className="mt-3 text-sm text-muted">
            {t('Öffnet /live/host zum Starten einer echten Hörsaal-Runde (Anmeldung erforderlich).')}
          </p>
        </section>

        <section className="rounded-[16px] border border-line bg-surface p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ds-text">
              DS · VO 15
            </span>
            <Pill tone="neutral">{t('Demo-Daten')}</Pill>
          </div>
          <Markdown text={q.prompt} className="mt-3 font-display text-lg font-bold text-ink" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            {q.options.map((opt, idx) => (
              <div
                key={opt.id}
                className="flex items-center gap-2 rounded-[10px] border border-line bg-surface-2 px-3 py-2.5 text-sm font-semibold text-ink"
              >
                <span className="font-mono text-xs text-muted">{idx + 1}</span>
                <Markdown inline text={opt.text} className="[&_p]:my-0" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
