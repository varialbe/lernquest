import { useLocation } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { useAuthT } from '../../i18n/features/auth.ts';
import { AuthPageFrame } from './AuthPageFrame.tsx';

function LearningSystemPreview() {
  const t = useAuthT();
  const outputs = [
    { icon: 'sparkle' as const, title: t('Interaktive Übungen'), detail: t('Wissen anwenden') },
    { icon: 'cards' as const, title: t('Karteikarten'), detail: t('Begriffe wiederholen') },
    { icon: 'route' as const, title: t('Lernpfad'), detail: t('Schritt für Schritt lernen') },
  ];

  return (
    <section aria-label={t('So wird dein Stoff zum Lernsystem')} className="relative overflow-hidden rounded-[18px] border border-line bg-surface p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs font-semibold text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          {t('DEIN STOFF')}
        </span>
        <span className="rounded-full border border-primary/20 bg-primary-soft px-3 py-1.5 font-mono text-xs font-semibold text-primary-text">
          {t('KI · OPENAI')}
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,0.9fr)_40px_minmax(0,1.1fr)] sm:items-center">
        <div className="rounded-[14px] border border-line bg-surface-2 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Icon name="book" size={17} className="text-primary-text" />
            {t('Dein Material')}
          </div>
          <div className="mt-4 space-y-2.5" aria-hidden="true">
            <div className="h-2 w-4/5 rounded-full bg-line-strong" />
            <div className="h-2 w-full rounded-full bg-line" />
            <div className="h-2 w-3/4 rounded-full bg-line" />
            <div className="mt-4 rounded-[9px] border border-line bg-surface px-3 py-2 font-mono text-xs text-muted">{t('Thema · Begriffe · Beispiele')}</div>
          </div>
        </div>

        <div className="hidden items-center justify-center text-primary-text sm:flex" aria-hidden="true">
          <Icon name="arrowRight" size={22} />
        </div>

        <div className="grid gap-2">
          {outputs.map((item) => (
            <div key={item.title} className="flex min-h-[62px] items-center gap-3 rounded-[12px] border border-line bg-surface-2 px-3.5 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-primary/20 bg-primary-soft text-primary-text">
                <Icon name={item.icon} size={18} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{item.title}</span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">{item.detail}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-sm leading-6 text-muted">
        <Icon name="info" size={16} className="mt-1 shrink-0 text-primary-text" />
        <span>{t('Dein hochgeladener Stoff wird mit KI (OpenAI) verarbeitet.')}</span>
      </p>
    </section>
  );
}

export function WelcomeLanding() {
  const t = useAuthT();
  const [, navigate] = useLocation();

  return (
    <AuthPageFrame>
      <main className="mx-auto max-w-[1440px] px-5 pb-10 pt-2 sm:px-8 lg:px-12 lg:pb-14">
        <section className="grid items-center gap-6 py-5 lg:min-h-[590px] lg:grid-cols-[0.86fr_1.14fr] lg:gap-12 lg:py-8">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              {t('DEIN STOFF · DEIN LERNWEG')}
            </span>
            <h1 className="mt-4 max-w-[620px] font-display text-[34px] font-bold leading-[1.05] tracking-[-0.04em] sm:mt-5 sm:text-5xl lg:text-[56px]">
              {t('Lade deinen Stoff hoch. LernQuest macht daraus dein Lernsystem.')}
            </h1>
            <p className="mt-3 max-w-[540px] text-base leading-7 text-muted sm:mt-4 sm:text-lg sm:leading-8">
              {t('Aus deinem Stoff werden interaktive Übungen, Karteikarten und Lernpfade. LernQuest verarbeitet deine Inhalte mit KI (OpenAI).')}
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
          </div>

          <LearningSystemPreview />
        </section>

        <section aria-label={t('Dein Lernweg')} className="grid gap-3 border-y border-line py-5 sm:grid-cols-3 sm:gap-6 sm:py-6">
          {[
            { icon: 'book' as const, title: t('Stoff hochladen'), detail: t('Ein eigenes Fach anlegen') },
            { icon: 'sparkle' as const, title: t('Inhalte aufbereiten'), detail: t('Mit KI (OpenAI) verarbeiten') },
            { icon: 'route' as const, title: t('Weiterlernen'), detail: t('Üben, wiederholen, vertiefen') },
          ].map((step) => (
            <div key={step.title} className="flex items-center gap-3 sm:justify-center">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-line bg-surface text-primary-text">
                <Icon name={step.icon} size={19} />
              </span>
              <span>
                <span className="block text-sm font-semibold text-ink">{step.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{step.detail}</span>
              </span>
            </div>
          ))}
        </section>

        <section className="mt-8 flex flex-col items-start justify-between gap-4 rounded-[16px] border border-line bg-surface px-5 py-5 sm:mt-10 sm:flex-row sm:items-center sm:px-7">
          <div>
            <h2 className="font-display text-xl font-bold">{t('Starte mit deinem eigenen Stoff.')}</h2>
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
