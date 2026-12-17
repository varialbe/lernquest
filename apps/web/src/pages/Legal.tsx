import type { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { useLocale } from '../i18n/index.tsx';
import { useLegalT } from '../i18n/features/legal.ts';

const OWNER = { name: 'Mateen Batt', street: 'Neustifter Straße 37', city: '80807 München', email: 'varialbe@varialbe.xyz' };
const UPDATED = '17. Dezember 2026';

/** © unten auf Login, Profil und den Rechtsseiten */
export function Copyright({ className = '' }: { className?: string }) {
  const { locale } = useLocale();
  const t = useLegalT();
  return (
    <p className={`text-center text-xs font-bold text-muted ${className}`}>
      © {Math.max(2026, new Date().getFullYear())} {OWNER.name} ·{' '}
      <Link href="/agb" className="hover:underline">
        {t('AGB')}
      </Link>
      {' · '}
      <Link href="/impressum" className="hover:underline">
        {locale === 'en' ? 'Legal notice' : 'Impressum'}
      </Link>
      {' · '}
      <Link href="/datenschutz" className="hover:underline">
        {locale === 'en' ? 'Privacy' : 'Datenschutz'}
      </Link>
    </p>
  );
}

function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  const [, navigate] = useLocation();
  const { locale } = useLocale();
  return (
    <div className="min-h-dvh bg-bg">
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-3">
          <button onClick={() => (history.length > 1 ? history.back() : navigate('/'))} aria-label={locale === 'en' ? 'Back' : 'Zurück'} className="rounded-xl p-1.5 text-muted hover:bg-surface-2">
            <Icon name="chevronLeft" size={26} weight={2.8} />
          </button>
          <h1 className="text-lg font-black">{title}</h1>
        </div>
      </header>
      <main className="legal mx-auto max-w-xl px-5 pb-16 pt-4 text-base font-semibold leading-relaxed text-ink/90">
        {children}
        <Copyright className="mt-10" />
      </main>
    </div>
  );
}

const H = ({ children }: { children: ReactNode }) => <h2 className="mb-1.5 mt-6 text-lg font-black text-ink">{children}</h2>;
const Mail = () => (
  <a href={`mailto:${OWNER.email}`} className="font-bold text-primary underline">
    {OWNER.email}
  </a>
);
const Address = () => (
  <p>
    {OWNER.name}
    <br />
    {OWNER.street}
    <br />
    {OWNER.city}
    <br />
    E-Mail: <Mail />
  </p>
);

export function Agb() {
  const { locale } = useLocale();
  const t = useLegalT();
  return (
    <LegalLayout title={t('Nutzungsbedingungen')}>
      {locale === 'en' && (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <H>{t('English summary')}</H>
          <p>
            LernQuest is a free development version, with no promise of continuous availability. You need an account and a valid invitation code used at registration to upload up to three files per Berlin calendar day. Upload only material you own or are allowed to use. LernQuest does not check your rights; you remain responsible for the material. Do not upload unlawful material, other people’s personal data, or confidential documents. You grant LernQuest only the non-exclusive right needed to process the material and show it in the selected knowledge space; that right ends when the material is deleted. Uploaded content is processed with AI services from OpenAI. AI results may be wrong, and documents other than Markdown or plain text may take longer and produce lower-quality results. People who join a knowledge space through its invitation link can see and learn its content; only its owner manages uploads, names, invitations, and membership. Report rights concerns to the email address in the legal notice. The German terms are legally binding. Nothing here excludes liability where the law does not allow it.
          </p>
        </section>
      )}

      <H>1. Anbieter und Geltung</H>
      <p>
        LernQuest ist ein kostenloses Lernangebot in Entwicklung. Anbieter ist die im <Link href="/impressum" className="font-bold text-primary underline">Impressum</Link> genannte Person. Mit deiner Registrierung nimmst du diese Bedingungen an.
      </p>

      <H>2. Angebot</H>
      <p>
        Funktionen und Inhalte können sich während der Entwicklung ändern oder eingestellt werden. Eine bestimmte Verfügbarkeit oder ein ununterbrochener Betrieb wird nicht zugesagt. Für die Nutzung fallen keine Gebühren an.
      </p>

      <H>3. Konto, Uploads und Wissensbereiche</H>
      <p>
        Mach bei der Registrierung richtige Angaben und halte den Zugang zu deinem Konto sicher. Für Uploads brauchst du ein Konto, das mit einem gültigen Einladungscode registriert wurde. Pro Berliner Kalendertag kannst du höchstens drei Dateien hochladen. Jeder Account hat einen eigenen Wissensbereich. Einladungslinks ermöglichen anderen, diesem Bereich beizutreten und die dortigen Inhalte zu sehen und zu lernen; ein Beitritt gibt kein Upload-Recht. Nur der Besitzer kann Inhalte hochladen oder löschen, den Bereich oder seine Fächer umbenennen, Einladungen verwalten und Mitglieder entfernen.
      </p>

      <H>4. Deine Inhalte und Nutzungsrechte</H>
      <p>
        Du darfst nur Inhalte hochladen, die dir gehören oder für deren Nutzung du die nötigen Rechte hast. LernQuest prüft das nicht. Du bist für deine Uploads und die Rechtmäßigkeit ihrer Nutzung verantwortlich. Verboten sind rechtswidrige Inhalte, personenbezogene Daten anderer Menschen und vertrauliche Unterlagen.
      </p>
      <p className="mt-2">
        Du räumst LernQuest an deinen Inhalten nur das einfache, nicht ausschließliche Recht ein, sie mit KI-Unterstützung zu verarbeiten und die dabei entstehenden Lerninhalte in deinem Wissensbereich anzuzeigen. Das Nutzungsrecht endet, wenn du den Upload oder den zugehörigen Wissensbereich löschen lässt.
      </p>
      <p className="mt-2">
        Vor dem Upload einer Datei musst du bestätigen: „Das Werk gehört mir oder ich darf es hier verwenden. LernQuest prüft das nicht.“ Für PDF, DOC, DOCX, ODT, RTF, PPT, PPTX und ODP kann die Verarbeitung länger dauern und die Qualität niedriger sein. Markdown-Dateien (.md) und reine Textdateien (.txt) eignen sich am besten.
      </p>

      <H>5. KI-Ergebnisse und Teilen</H>
      <p>
        Hochgeladene Inhalte werden an OpenAI übermittelt, damit LernQuest daraus interaktive Übungen, Karteikarten und Lernpfade erstellen kann. KI-Ergebnisse können falsch oder unvollständig sein. Prüfe sie selbst; sie ersetzen keine verlässliche Fachquelle. Du entscheidest, mit wem du einen Wissensbereich teilst. Personen mit einem gültigen Einladungslink sehen vor dem Beitritt den Namen des Bereichs und den Anzeigenamen des Besitzers.
      </p>

      <H>6. Hinweise, Sperrung und Löschung</H>
      <p>
        Hinweise auf Rechtsverletzungen kannst du an die E-Mail-Adresse im Impressum senden. Bei einem nachvollziehbaren Hinweis entfernen wir betroffene Inhalte zeitnah. Bei Rechtsverstößen, Sicherheitsrisiken oder missbräuchlicher Nutzung können wir Uploads oder Konten beschränken, sperren oder löschen. Du kannst dein Konto und deine Inhalte löschen lassen, indem du uns kontaktierst; Einzelheiten stehen in der Datenschutzerklärung.
      </p>

      <H>7. Haftung</H>
      <p>
        Es gelten die gesetzlichen Haftungsregeln. Diese Bedingungen schließen eine Haftung nicht aus, soweit das Gesetz einen Ausschluss nicht erlaubt.
      </p>
      <p className="mt-8 text-sm text-muted">Stand: {UPDATED}</p>
    </LegalLayout>
  );
}

export function Impressum() {
  const { locale } = useLocale();
  return (
    <LegalLayout title="Impressum">
      {locale === 'en' && (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <H>English summary</H>
          <p>LernQuest is a private, non-commercial learning project for students. The operator and responsible person is {OWNER.name}, {OWNER.street}, {OWNER.city}. Email: <Mail />. The German version is legally binding.</p>
        </section>
      )}
      <H>Angaben gemäß § 5 DDG</H>
      <Address />
      <H>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</H>
      <p>
        {OWNER.name}, {OWNER.street}, {OWNER.city}
      </p>
      <H>Über LernQuest</H>
      <p>LernQuest ist ein privates, nicht-kommerzielles Lernprojekt für Studierende. Es gibt keine Werbung und keine kostenpflichtigen Angebote.</p>
      <H>Haftung für Inhalte</H>
      <p>
        Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade mit KI-Unterstützung erstellt und fachlich wie technisch geprüft. Trotz Sorgfalt können Fehler enthalten sein. Die Inhalte ersetzen keine Vorlesung, kein Skript und keine offizielle Prüfungsvorbereitung. Fehlerhafte Fragen
        kannst du in der App melden.
      </p>
      <H>Haftung für Links</H>
      <p>Für Inhalte verlinkter externer Seiten sind ausschließlich deren Betreiber verantwortlich. Bei Bekanntwerden von Rechtsverletzungen werden entsprechende Links umgehend entfernt.</p>
      <p className="mt-8 text-sm text-muted">
        Siehe auch die{' '}
        <Link href="/datenschutz" className="font-bold text-primary underline">
          Datenschutzerklärung
        </Link>
        .
      </p>
    </LegalLayout>
  );
}

export function Datenschutz() {
  const { locale } = useLocale();
  const t = useLegalT();
  return (
    <LegalLayout title={t('Datenschutz')}>
      {locale === 'en' && (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <H>English summary</H>
          <p>LernQuest processes account details, learning activity, settings, uploaded files and generated learning materials. Uploaded content is sent to OpenAI to create exercises; processing in the United States may occur. The request does not include your LernQuest account name or email address, but it contains the file content, including anything written in it. Do not upload sensitive or confidential information. File name, size, checksum and the time of your rights confirmation are stored. Learning content and progress are visible only to people who share a knowledge space with you. Anyone who opens an active invitation link can see the space name and its owner’s display name. Uploads and related content remain until deleted; failed-run working files are removed within seven days and backups of dev.lernquest.app within 14 days. For the optional Live Challenge, temporary room data, generated aliases and round answers are kept only in server memory and deleted shortly after the round. The server is in Germany. Data is not sold; there are no ads, analytics or cookies. Your language preference and detected device language are stored, and a running study timer is saved locally until finished or discarded. The German version is legally binding.</p>
        </section>
      )}
      <p>Diese Erklärung beschreibt, welche personenbezogenen Daten LernQuest unter dev.lernquest.app, lernquest.app, lern.varialbe.xyz und mateenbatt.de/lernen sowie in der iOS-App verarbeitet. Die Upload- und Wissensbereichs-Funktionen dieser Erklärung betreffen dev.lernquest.app.</p>

      <H>1. Verantwortlicher</H>
      <Address />

      <H>2. Das Wichtigste in Kürze</H>
      <ul className="list-disc pl-5">
        <li>Keine Werbung, kein Tracking, keine Analyse-Dienste, keine Cookies.</li>
        <li>Daten werden nicht verkauft und nur dort weitergegeben, wo es unten ausdrücklich steht.</li>
        <li>Schriftarten und App-Inhalte werden von LernQuest bereitgestellt.</li>
      </ul>

      <H>3. Hosting</H>
      <p>
        Die App wird auf Infrastruktur der Contabo GmbH, Aschauer Straße 32a, 81549 München, betrieben. Rechtsgrundlage für den Betrieb des Kontos ist Art. 6 Abs. 1 lit. b DSGVO; für die sichere Bereitstellung Art. 6 Abs. 1 lit. f DSGVO.
      </p>

      <H>4. Technische Zugriffsprotokolle</H>
      <p>
        Beim Aufruf werden IP-Adresse, Datum und Uhrzeit, aufgerufene Adresse, Statuscode, übertragene Datenmenge, Referrer und Browser-/App-Kennung in technischen Zugriffsprotokollen erfasst. Zweck: sicherer und stabiler Betrieb sowie Abwehr von Angriffen. Rechtsgrundlage: Art. 6 Abs. 1 lit. f
        DSGVO. Die Protokolle werden nach 14 Tagen gelöscht.
      </p>

      <H>5. Benutzerkonto</H>
      <p>
        Für die Nutzung brauchst du ein Konto. Gespeichert werden Benutzername, Anzeigename, deine E-Mail-Adresse, das Passwort ausschließlich als Argon2id-Hash (nie im Klartext), der Zeitpunkt, zu dem du diese Datenschutzerklärung bestätigt hast, und deine Einstellungen (Tagesziel,
        Farbschema, Ton, Profilrahmen, aktives Pet sowie die Sprachwahl: Automatisch, Deutsch oder English). Bei „Automatisch“ speichern wir zusätzlich die erkannte Gerätesprache, damit Push-Mitteilungen und E-Mails in der passenden Sprache erstellt werden können. Gibst du freiwillig einen Einladungscode an, speichern wir ihn, damit der Betreiber sieht, über wen du gekommen bist. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (Bereitstellung der App).
      </p>
      <p className="mt-2">
        Für jede Anmeldung wird eine Sitzung angelegt: ein zufälliger Schlüssel (in der Datenbank nur als Hash), die Browser-/App-Kennung und Zeitpunkte von Anmeldung und letzter Nutzung. Abgelaufene oder abgemeldete Sitzungen werden gelöscht.
      </p>

      <H>5a. E-Mail-Adresse und Sicherheit</H>
      <p>
        Deine E-Mail-Adresse nutzen wir, um sie zu bestätigen, für Links zum Zurücksetzen des Passworts und – nur mit deiner Einwilligung – für den Newsletter. In der Datenbank liegt sie ausschließlich verschlüsselt (AES-256); gesucht wird über einen
        geschlüsselten Hash. Links aus E-Mails (Bestätigen, Passwort zurücksetzen) speichern wir nur als Hash, sie sind zeitlich begrenzt und nur einmal gültig. Die Mails versenden wir über unsere eigene Mail-Infrastruktur (Absender
        lernquest.reset@varialbe.xyz und news.quest@varialbe.xyz).
      </p>

      <H>5b. Anmeldung mit Google</H>
      <p>
        Wenn du „Mit Google anmelden/registrieren“ wählst, leitet dich die App zu Google (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland) weiter. Nach deiner Zustimmung übermittelt Google uns deine Google-Kennung, deine E-Mail-Adresse, ob sie
        bestätigt ist, und deinen Namen. Wir speichern die Kennung und die E-Mail-Adresse (verschlüsselt), um dich wiederzuerkennen. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO; die Nutzung von Google ist freiwillig, du kannst dich auch mit Benutzername/E-Mail und
        Passwort registrieren. Für die Verarbeitung bei Google gilt dessen Datenschutzerklärung (policies.google.com/privacy). Die Verknüpfung kannst du im Profil trennen.
      </p>

      <H>6. Newsletter (freiwillig)</H>
      <p>
        Nur wenn du bei der Registrierung oder im Profil „Newsletter abonnieren“ wählst, schicken wir dir gelegentlich Neuigkeiten zu LernQuest. Wir nutzen das Double-Opt-in-Verfahren: Erst nachdem du den Link in unserer Bestätigungs-Mail angeklickt hast, bekommst du
        den Newsletter. Zum Nachweis speichern wir die Zeitpunkte von Anmeldung und Bestätigung. Rechtsgrundlage: deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Abbestellen kannst du jederzeit per Link in jeder Mail, im Profil oder per E-Mail. Für den Versand
        speichern wir keine Öffnungs- oder Klickstatistiken.
      </p>

      <H>6a. Passkeys</H>
      <p>
        Wenn du einen Passkey anlegst, speichern wir nur den öffentlichen Schlüssel, die Kennung des Passkeys, den von dir sichtbaren Namen und Zeitstempel. Der private Schlüssel und deine biometrischen Daten (Face ID, Touch ID) verlassen dein Gerät nie. Passkeys kannst
        du im Profil jederzeit entfernen.
      </p>

      <H>7. Lernfortschritt und Spielfunktionen</H>
      <p>
        Gespeichert werden deine Antworten, Level-Fortschritt, Wiederholungsplan, Karteikarten-Fortschritt (welche Karte in welcher Box liegt und wann sie wieder fällig ist), XP, Coins, Streak, Pets, Shop-Käufe, Tagesaufgaben, selbst eingetragene Lernblöcke (Fach und Tag, an dem du einen 90-Minuten-Block eingetragen hast, sowie abgeholte Wochenbelohnungen), Klausur-Checks, Duelle und Ligaplatzierungen sowie Meldungen zu Fragen inklusive deines optionalen Kommentars. Rechtsgrundlage: Art. 6 Abs. 1 lit.
        b DSGVO.
      </p>
      <p className="mt-2">
        <strong>Für andere Mitglieder sichtbar</strong> sind dein Anzeigename, dein Pet/Avatar und Profilrahmen, XP, Streak, Ligaplatzierung, freigeschaltete Abzeichen sowie Ergebnisse von Duellen mit dir. Diese Angaben und Lerninhalte sehen nur Personen, mit denen du mindestens einen Wissensbereich teilst.
      </p>

      <H>7a. Live-Challenge (Hörsaal-Modus)</H>
      <p>
        Bei einer Live-Challenge können Gäste ohne Anmeldung über einen 6-stelligen Raumcode teilnehmen. Für die Dauer der Session liegen ausschließlich im flüchtigen Arbeitsspeicher: der Raumcode, ein zufälliger Steuerungsschlüssel der Gastgeberin bzw. des Gastgebers (als SHA-256-Hash), der für jeden Gast zufällig erzeugte Alias, ein zufälliger Wiedereintrittsschlüssel (als SHA-256-Hash), die abgegebenen Antworten, daraus berechnete Rundenpunkte sowie offene Live-Verbindungen. Diese Daten werden nicht in der Datenbank gespeichert.
      </p>
      <p className="mt-2">
        <strong>Speicherdauer:</strong> Spätestens 15 Minuten nach Abschluss der letzten Runde oder nach dem Schließen des Raums werden alle Raum-, Alias- und Antwortdaten vollständig aus dem Arbeitsspeicher gelöscht – unabhängig davon spätestens 2 Stunden nach Erstellung des Raums oder bei einem Neustart der Anwendung. Im Browser speichert die Seite Alias, Wiedereintrittsschlüssel und die eigene Rundenauswahl nur im flüchtigen <code className="font-mono text-xs">sessionStorage</code>, damit ein Neuladen während der Runde funktioniert (§ 25 Abs. 2 Nr. 2 TDDDG); beim Schließen des Tabs werden sie gelöscht. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO.
      </p>

      <H>8. Benachrichtigungen</H>
      <p>
        <strong>Web-App:</strong> Nur wenn du Erinnerungen aktivierst, speichern wir die Push-Adresse deines Browsers. Die Nachrichten werden über den Push-Dienst deines Geräteherstellers zugestellt (bei iPhone/Safari: Apple). Dieser erfährt dabei die Push-Adresse und den
        Nachrichteninhalt (z. B. Streak-Erinnerung, neue Lektion, Duell, Wochenrückblick). Rechtsgrundlage: deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du in den Einstellungen jederzeit widerrufen kannst.
      </p>
      <p className="mt-2">
        <strong>iOS-App:</strong> Erinnerungen werden lokal auf dem Gerät geplant. Dafür werden keine Daten an uns oder Dritte übertragen.
      </p>
      <p className="mt-2">
        <strong>Wochenrückblick:</strong> Wenn Mitteilungen aktiv sind, bekommst du sonntags um 18 Uhr eine Zusammenfassung deiner Woche: gesammelte XP (mit Vergleich zur Vorwoche), Anzahl beantworteter Fragen und Trefferquote, deine Streak, bis zu zwei Konzepte mit
        niedriger Trefferquote und die Zahl fälliger Wiederholungen und Karteikarten. Der Rückblick wird aus deinen ohnehin gespeicherten Lerndaten (Abschnitt 7) berechnet, es werden dafür keine zusätzlichen Daten erhoben. In der Web-App läuft er über den oben genannten
        Push-Dienst, der damit auch diese Zahlen sieht; in der iOS-App wird er lokal geplant. Du kannst den Wochenrückblick im Profil getrennt ausschalten, ohne die übrigen Mitteilungen abzustellen. Rechtsgrundlage: deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO).
      </p>

      <H>9. Lokaler Speicher auf deinem Gerät</H>
      <p>
        Die App speichert im lokalen Speicher deines Browsers bzw. der App: den Anmeldeschlüssel, ob auf dem Gerät schon ein Konto benutzt wurde (damit die Anmeldung statt der Begrüßung erscheint), Ton- und Farbeinstellungen, die Sprachwahl, das zuletzt gewählte Modul, ob Mitteilungen in der iOS-App aktiv sind, offline beantwortete Level, bis sie übertragen sind, und zwischengespeicherte Lerninhalte (z. B. die Wissenssammlung) für die Offline-Nutzung. Das ist für die Funktion technisch erforderlich (§ 25 Abs. 2 Nr. 2
        TDDDG). Ein laufender Lernblock-Timer speichert Fach, Dauer und Laufzeit lokal, damit er nach dem Neuladen fortgesetzt werden kann. Nach Abschluss oder Verwerfen wird dieser Timer gelöscht. Es werden keine Cookies gesetzt.
      </p>

      <H>10. iOS-App: Updates und Fehlerberichte</H>
      <p>
        Die iOS-App lädt neue Versionen von LernQuest. Schlägt ein Update oder die Haptik fehl, sendet sie die App-Version und eine kurze technische Fehlermeldung an LernQuest, um den Fehler beheben zu können (Art. 6 Abs. 1 lit. f DSGVO). Es gibt keine
        Telemetrie an Dritte.
      </p>

      <H>11. Backups</H>
      <p>
        Die Datenbank wird nachts gesichert. Lokale Sicherungen auf dem Server werden nach 14 Tagen gelöscht. Für dev.lernquest.app, einschließlich aller Uploads, gibt es nur diese lokalen Sicherungen. Bei lernquest.app wird zusätzlich eine Sicherung auf dem Server mit <em>age</em> verschlüsselt und erst dann in einem privaten Repository bei GitHub Inc. (USA) abgelegt. GitHub erhält nur verschlüsselte Daten und kann sie nicht lesen. Ältere Versionen bleiben dort verschlüsselt gespeichert. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (Schutz vor Datenverlust).
      </p>

      <H>12. Erstellung von Lerninhalten</H>
      <p>
        Aus Vorlesungsmitschriften und den dazugehörigen Folien werden interaktive Übungen, Karteikarten und Lernpfade mit KI-Unterstützung erstellt und fachlich wie technisch geprüft.
      </p>

      <H>12a. Uploads und KI-Verarbeitung</H>
      <p>
        Wenn du eine Datei in einem Wissensbereich hochlädst, speichern wir die Datei, ihren Dateinamen, ihre Größe, ihre SHA-256-Prüfsumme, den Zeitpunkt deiner Rechtebestätigung sowie Angaben zum Upload und seinem Verarbeitungsstand. Auch die daraus erstellten Units, Fragen und Wissenseinträge werden im Wissensbereich gespeichert. Markdown-Dateien (.md) und reine Textdateien (.txt) eignen sich am besten. PDF, DOC, DOCX, ODT, RTF, PPT, PPTX und ODP können länger dauern und zu Ergebnissen geringerer Qualität führen.
      </p>
      <p className="mt-2">
        Der Dateiinhalt wird an OpenAI übermittelt, um daraus interaktive Übungen, Karteikarten und Lernpfade zu erstellen. Eine Verarbeitung in den USA kann dabei stattfinden. Die Anfrage enthält nicht den Benutzernamen oder die E-Mail-Adresse deines LernQuest-Kontos. Sie enthält aber den Inhalt der Datei, einschließlich aller Namen, E-Mail-Adressen oder sonstigen Angaben, die darin stehen. Lade deshalb keine sensiblen Daten oder vertraulichen Unterlagen hoch. Wir machen hier keine Zusage dazu, ob Inhalte beim Anbieter zum Training verwendet werden.
      </p>
      <p className="mt-2">
        Einladungslinks zu Wissensbereichen zeigen den Namen des Bereichs und den Anzeigenamen des Besitzers. Inhalte eines Bereichs und die oben genannten Profil- und Lernangaben sind nur für Mitglieder sichtbar, die mit dir mindestens einen Wissensbereich teilen.
      </p>

      <H>13. Speicherdauer und Löschung</H>
      <p>Kontodaten und Lernfortschritt bleiben gespeichert, solange dein Konto besteht. Hochgeladene Dateien und die daraus erzeugten Inhalte bleiben gespeichert, bis der Besitzer den Upload, das Fach, den Wissensbereich oder das Konto löschen lässt. Beim Verlassen eines geteilten Wissensbereichs endet dein Zugriff; die Inhalte werden dadurch nicht gelöscht. Arbeitsdateien fehlgeschlagener Verarbeitungsläufe werden spätestens nach sieben Tagen gelöscht. Sicherungskopien werden spätestens 14 Tage nach Erstellung gelöscht. Wenn du dein Konto löschen lassen möchtest, schreib eine E-Mail an <Mail />. Zugehörige Dateien und erzeugte Inhalte werden mit dem Konto gelöscht.</p>

      <H>14. Deine Rechte</H>
      <p>
        Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen Verarbeitungen auf Grundlage von Art. 6 Abs. 1 lit. f (Art. 21). Eine
        Einwilligung kannst du jederzeit mit Wirkung für die Zukunft widerrufen. Eine formlose E-Mail an <Mail /> genügt.
      </p>
      <p className="mt-2">
        Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Bayerischen Landesamt für Datenschutzaufsicht (BayLDA), Promenade 18, 91522 Ansbach.
      </p>

      <p className="mt-8 text-sm text-muted">Stand: {UPDATED}</p>
    </LegalLayout>
  );
}
