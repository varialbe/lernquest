import { Icon } from '../../components/icons.tsx';
import { Pill } from '../../components/ui.tsx';
import { useDemoT } from '../../i18n/features/demo.ts';
import { useLocale } from '../../i18n/index.tsx';
import { useDemo } from './DemoProvider.tsx';
import { DEMO_SCENE_COUNT, DEMO_SCENES } from './demoScenes.ts';

export function DemoHeader() {
  const t = useDemoT();
  const { locale, setPreference } = useLocale();
  const {
    scene,
    resetArmed,
    resetNotice,
    resetDemo,
    isFullscreen,
    toggleFullscreen,
    isOnline,
  } = useDemo();

  const currentSpec = DEMO_SCENES[scene - 1] ?? DEMO_SCENES[0]!;

  return (
    <header className="shrink-0 border-b border-line bg-surface/90 px-3 py-2 backdrop-blur-md sm:px-5">
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="font-display text-base font-bold tracking-tight text-ink sm:text-lg">
            LernQuest
          </span>
          <Pill tone="primary" className="shrink-0">
            {t('Demo-Daten')}
          </Pill>
          <span className="hidden truncate text-sm text-muted md:inline">
            {t(currentSpec.shortLabelKey)}
          </span>
          {!isOnline && (
            <Pill tone="warning" className="shrink-0">
              Offline
            </Pill>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {resetArmed && (
            <span
              role="status"
              className="hidden rounded-[8px] border border-warning/40 bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning-text lg:inline-flex"
            >
              {t('Zurücksetzen bestätigen: nochmal R drücken')}
            </span>
          )}
          {!resetArmed && resetNotice && (
            <span
              role="status"
              className="hidden rounded-[8px] border border-success/40 bg-success-soft px-2.5 py-1 text-xs font-medium text-success-text sm:inline-flex"
            >
              {t('Zurückgesetzt')}
            </span>
          )}

          <button
            type="button"
            onClick={() => setPreference(locale === 'de' ? 'en' : 'de')}
            aria-label={locale === 'de' ? 'Switch to English' : 'Auf Deutsch wechseln'}
            className="inline-flex h-8 items-center rounded-[9px] border border-line bg-surface-2 px-2 font-mono text-xs font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            {locale.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={resetDemo}
            aria-label={t('Demo zurücksetzen')}
            title={`${t('Demo zurücksetzen')} (R)`}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-xs font-medium transition-colors ${
              resetArmed
                ? 'border-warning bg-warning-soft text-warning-text'
                : 'border-line bg-surface-2 text-ink hover:border-line-strong'
            }`}
          >
            <Icon name="reset" size={14} />
            <span className="hidden sm:inline">{t('Demo zurücksetzen')}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? t('Vollbild beenden') : t('Vollbild')}
            title={isFullscreen ? t('Vollbild beenden') : t('Vollbild')}
            className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong"
          >
            <Icon name="expand" size={14} />
            <span className="hidden md:inline">
              {isFullscreen ? t('Vollbild beenden') : t('Vollbild')}
            </span>
          </button>
        </div>
      </div>

      {resetArmed && (
        <div
          role="status"
          className="mt-1.5 rounded-[8px] border border-warning/40 bg-warning-soft px-2.5 py-1 text-center text-xs font-medium text-warning-text lg:hidden"
        >
          {t('Zurücksetzen bestätigen: nochmal R drücken')}
        </div>
      )}
    </header>
  );
}

export function DemoSceneBar() {
  const t = useDemoT();
  const { scene, setScene, nextScene, prevScene } = useDemo();

  return (
    <nav
      aria-label={t('Präsentationsmodus')}
      className="shrink-0 border-t border-line bg-surface/95 px-3 py-2 backdrop-blur-md sm:px-5"
    >
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-2">
        <button
          type="button"
          onClick={prevScene}
          disabled={scene <= 1}
          aria-label={t('Vorherige Szene')}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[9px] border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon name="chevronLeft" size={15} />
          <span className="hidden sm:inline">{t('Vorherige Szene')}</span>
        </button>

        {/* Szenenleiste: mobil kompakt als Punkte/Zahlen, am Beamer mit kurzen Titeln */}
        <ol className="flex min-w-0 items-center gap-1 overflow-x-auto no-scrollbar">
          {DEMO_SCENES.map((s) => {
            const active = s.step === scene;
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setScene(s.step)}
                  aria-current={active ? 'step' : undefined}
                  aria-label={t(s.shortLabelKey)}
                  title={t(s.shortLabelKey)}
                  className={`inline-flex h-8 items-center rounded-[9px] border px-2 text-xs font-medium transition-colors ${
                    active
                      ? 'border-primary bg-primary-soft text-primary-text font-semibold'
                      : 'border-transparent text-muted hover:border-line hover:bg-surface-2 hover:text-ink'
                  }`}
                >
                  <span className="font-mono xl:hidden">{s.step}</span>
                  <span className="hidden xl:inline">{t(s.shortLabelKey)}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden font-mono text-xs text-muted lg:inline">
            {t('Szene {current} von {total}', { current: scene, total: DEMO_SCENE_COUNT })}
          </span>
          <button
            type="button"
            onClick={nextScene}
            disabled={scene >= DEMO_SCENE_COUNT}
            aria-label={t('Nächste Szene')}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[9px] border border-primary/40 bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:brightness-105 disabled:cursor-not-allowed disabled:border-line disabled:bg-locked disabled:text-muted"
          >
            <span className="hidden sm:inline">{t('Nächste Szene')}</span>
            <Icon name="chevronRight" size={15} />
          </button>
        </div>
      </div>
    </nav>
  );
}
