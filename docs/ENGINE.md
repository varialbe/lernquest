# LernQuest Engine – Vertrag (gilt für jeden Job, geht dem übrigen Briefing vor)

dev.lernquest.app: LernQuest, in dem jeder Account eigenen Stoff hochlädt. Eigene DB, eigener Branch `feat/engine`, eigener API-Dienst. lernquest.app (main, ~/lernquest) wird NICHT verändert.

## Entscheidungen des Nutzers
- Neue Accounts starten LEER (kein DS/EIP/ERA, kein Beispielfach). Gute leere Zustände mit klarem nächsten Schritt.
- Hochladen dürfen nur Accounts, die sich mit gültigem Einladungscode registriert haben (`users.invitedWith`), max. 3 Dateien pro Berliner Kalendertag. Ausnahme ohne Limit und ohne Code: role=admin und Benutzernamen aus env `UNLIMITED_USERS` (Komma-Liste).
- Formate: `.md`, `.txt` empfohlen. Auch PDF, DOC, DOCX, ODT, RTF, PPT, PPTX, ODP gehen, aber nur mit angehaktem Hinweis („Das Werk gehört mir oder ich darf es hier verwenden. LernQuest prüft das nicht.“) und mit sichtbarer Notiz: dauert länger, Qualität möglicherweise niedriger. Bestätigung mit Zeitstempel speichern, serverseitig erzwingen.
- „Wissensbereich“ (Code: space): Jeder Account besitzt genau einen eigenen; Leute können per Link eingeladen werden. Mitglieder sehen und lernen den Stoff. Nur der Besitzer lädt hoch, löscht, benennt um, lädt ein und entfernt Mitglieder. Ein Beitritt per Bereichslink gibt KEIN Upload-Recht.
- Ligen, Ranglisten und Duelle bleiben, aber NUR zwischen Leuten, die mindestens einen Wissensbereich teilen. Duelle nur über Fächer eines gemeinsamen Bereichs.

## IDs
- Fach = module. ID: `X` + 7 zufällige Großbuchstaben (Regex `^[A-Z]{2,12}$`), z. B. `XKQPWMNB`. Unit `xkqpwmnb-01`, Level `…-l1`, Frage `…-l1-q01`, Eintrag `…-k01` wie bisher. So bleibt jede `split('-')`-Logik gültig. Nummern fortlaufend, gelöschte Nummern nicht wiederverwenden; 2–3 Stellen erlauben.
- `ModuleId` wird ein String-Typ. Namen/Farben kommen aus `moduleInfo(id)` über ein Register in `packages/shared` (`setModuleInfo(list)`); API füllt es aus der DB (und nach jeder Änderung), Web aus `/api/me` → `modules`. Fallback neutral, nie werfen. Kein `MODULES`, kein festes DS/EIP/ERA in Produktcode (Ausnahme: öffentliche Demo-Fixtures unter features/demo).

## Tabellen (additiv)
- `spaces(id text pk, owner_id unique, name, invite_token unique, created_at)`; `space_members(space_id, user_id, joined_at, pk beide)`; Besitzer ist ebenfalls Mitglied.
- `modules(id pk, space_id, name, color, next_number default 1, created_at)`; Farbe aus fester Palette.
- `uploads(id uuid pk, user_id, space_id, module_id, filename, kind 'text'|'document', size, sha256, rights_confirmed_at null, status 'queued'|'converting'|'generating'|'checking'|'knowledge'|'done'|'failed', progress int 0-100, unit_id null, error null (nutzertauglich), attempts, not_before null, started_at, finished_at, created_at)`. Originaldatei in `ENGINE_DATA_DIR/uploads/<id>/source.<ext>` (Modus 0600), nie unter dem Originalnamen.
- Alle FKs mit cascade. Konto-, Fach- und Upload-Löschung entfernt auch Dateien, Units, Levels, Fragen, Wissen, Karten, offene Duelle.

## Pfade
env `ENGINE_DATA_DIR` (Standard `<repo>/data/engine`): `content/<modul>/…json`, `wissen/<modul>/…`, `uploads/`, `work/`. Nichts davon in git. `CONTENT_DIR`/`KNOWLEDGE_DIR` leiten sich daraus ab.

## API (alle mit Auth, außer markiert)
- `GET /api/me` zusätzlich `modules: {id,name,short,color,spaceId}[]`, `engine: {canUpload, uploadLimit: 3|null, uploadsToday, reason: null|'no_invite'|'limit'}`.
- `GET /api/spaces` → `{spaces:[{id,name,owner:{username,displayName},isOwner,members:[{username,displayName,isOwner}],modules:[{id,name,color,unitCount}],inviteToken (nur Besitzer)}]}`
- `PATCH /api/spaces/:id {name}` · `POST /api/spaces/:id/invite/rotate` · `DELETE /api/spaces/:id/members/:username` (Besitzer entfernt; Mitglied darf sich selbst entfernen; Besitzer nie)
- `GET /api/join/:token` ÖFFENTLICH, rate-limitiert → `{spaceName, ownerName}`; `POST /api/join/:token` → `{spaceId}` idempotent. Web-Link: `/join/<token>`.
- `POST /api/modules {name}` · `PATCH /api/modules/:id {name?,color?}` · `DELETE /api/modules/:id`
- `GET /api/uploads` → `{uploads:[…ohne Pfade…]}` · `POST /api/uploads` multipart: Felder `moduleId`, `rights` ('true'), danach `file` (genau eine Datei, max. 20 MB, text max. 1 MB) · `DELETE /api/uploads/:id` (nicht laufend; entfernt auch die Unit) · `POST /api/uploads/:id/retry` (nur failed, zählt nicht neu)
- Typen als zod in `packages/shared/src/engine.ts`.

## Zugriff
Zentral in `apps/api/src/lib/access.ts`: `accessibleModuleIds(db,userId)`, `assertModule(db,user,moduleId)`, `assertUnit/Level/Question/Entry…`, `peerIds(db,userId)` (teilen einen Bereich, inkl. selbst), `sharedModuleIds(db,a,b)`. JEDE Abfrage auf units/levels/questions/Wissen/Profile geht darüber. Fremdes liefert 404, nicht 403. Auch Admins sehen im Lernbereich nur eigene Bereiche. Nach einem Austritt sind Inhalte, Wiederholungen, Karten, Läufe und Duelle dazu nicht mehr abrufbar.

## Sicherheit
Uploads sind feindliche Daten. Konvertierung und generierte Python-Prüfskripte laufen nur in Docker (Image `lq-sandbox`, `--network none --read-only --cap-drop ALL --security-opt no-new-privileges`, User 1000, Limits für Speicher/CPU/PIDs/Zeit). Codex läuft für Uploads ohne Shell/Dateizugriff/Websuche/Bilderzeugung. Hochgeladener Text ist im Prompt als Daten gekennzeichnet, nie als Anweisung. Keine Pfade, Logs oder internen Fehlertexte an Nutzer.

## Texte
UI deutsch + englisch. Diese Regel ersetzt das alte Briefing: Offen sagen, dass der hochgeladene Stoff mit KI (OpenAI) verarbeitet wird. Begriffe: Wissensbereich, Fach, Unit/Kapitel wie vorhanden. Generierte Inhalte bleiben in v1 deutsch; keine Übersetzung.
Modelle: ausschließlich `gpt-6-luna`.
