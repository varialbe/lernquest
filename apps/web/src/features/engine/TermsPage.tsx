import { Link, useLocation } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { useLocale } from '../../i18n/index.tsx';
import { Copyright } from '../../pages/Legal.tsx';

export default function TermsPage() {
  const t = useEngineT();
  const [, navigate] = useLocation();
  const { locale } = useLocale();

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-3">
          <button
            type="button"
            onClick={() => (history.length > 1 ? history.back() : navigate('/'))}
            aria-label={t('Zurück')}
            className="rounded-xl p-1.5 text-muted hover:bg-surface-2"
          >
            <Icon name="chevronLeft" size={26} weight={2.8} />
          </button>
          <h1 className="font-display text-lg font-bold">{t('Nutzungsbedingungen')}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-5 px-5 pb-16 pt-5 text-[0.95rem] leading-relaxed text-ink/90">
        {locale === 'en' && (
          <section className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="mb-1.5 font-display text-base font-bold text-ink">English summary</h2>
            <p className="text-sm text-muted">
              You may only upload study materials that you own or are permitted to use here. LernQuest does not review copyright permissions. Uploaded materials are processed with AI (OpenAI) to generate exercises, learning paths and knowledge entries; accuracy is not guaranteed. Only share your knowledge space link with people you want to study with. The German version is binding.
            </p>
          </section>
        )}

        <section>
          <h2 className="mb-1.5 font-display text-lg font-bold text-ink">1. Eigene Inhalte und Nutzungsrechte</h2>
          <p>
            Wenn du eigene Dateien (Textdateien oder Dokumente) in LernQuest hochlädst, bestätigst du vorab, dass dir das Werk gehört oder du zur Verwendung und Verarbeitung im Rahmen deines privaten Lernens berechtigt bist. LernQuest prüft Urheber- oder Nutzungsrechte nicht.
          </p>
        </section>

        <section>
          <h2 className="mb-1.5 font-display text-lg font-bold text-ink">2. Verarbeitung mit KI (OpenAI)</h2>
          <p>
            Hochgeladene Dateien werden mit KI (OpenAI) verarbeitet, um daraus Kapitel, Fragen, Lernpfade und Wissenseinträge zu erzeugen. Trotz Qualitätsprüfungen können Fehler oder Ungenauigkeiten auftreten. Die erzeugten Inhalte ersetzen keine Vorlesung und keine offizielle Prüfungsvorbereitung.
          </p>
        </section>

        <section>
          <h2 className="mb-1.5 font-display text-lg font-bold text-ink">3. Wissensbereiche und Einladungen</h2>
          <p>
            In deinem eigenen Wissensbereich kannst du andere Personen per Einladungslink einladen. Mitglieder können deine Fächer und Fragen einsehen und lernen, jedoch keine eigenen Inhalte in deinem Bereich hochladen oder verändern. Du kannst Mitglieder jederzeit entfernen oder den Einladungslink erneuern.
          </p>
        </section>

        <section>
          <h2 className="mb-1.5 font-display text-lg font-bold text-ink">4. Kontingent und Löschung</h2>
          <p>
            Für reguläre Konten mit Einladungscode gilt ein Tageskontingent von bis zu 3 Dateien pro Kalendertag. Du kannst einzelne Uploads sowie ganze Fächer jederzeit selbst löschen; dabei werden auch die erzeugten Kapitel, Fragen und Wissenseinträge entfernt.
          </p>
        </section>

        <p className="pt-2 text-sm text-muted">
          Weitere Hinweise zum Umgang mit deinen Daten findest du in der{' '}
          <Link href="/datenschutz" className="font-semibold text-primary-text underline">
            Datenschutzerklärung
          </Link>{' '}
          und im{' '}
          <Link href="/impressum" className="font-semibold text-primary-text underline">
            Impressum
          </Link>
          .
        </p>

        <Copyright className="mt-10" />
      </main>
    </div>
  );
}
