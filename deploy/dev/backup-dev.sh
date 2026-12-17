#!/usr/bin/env bash
# Lokales Backup der dev-Instanz (DB + Uploads + erzeugte Inhalte), 14 Tage Rotation. Nie außer Haus.
set -euo pipefail
umask 077
DEST="$HOME/lernquest-dev-backups"
mkdir -p "$DEST"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
sqlite3 "$DATABASE_PATH" ".backup '$TMP/lernquest.db'"
sqlite3 "$TMP/lernquest.db" "pragma integrity_check" | grep -qx ok
OUT="$DEST/lernquest-dev-$(date +%Y%m%d-%H%M%S).tar.gz"
tar -czf "$OUT" -C "$TMP" lernquest.db -C "$ENGINE_DATA_DIR" content wissen uploads
# +12 = älter als 13 Tage: weg, bevor 14 Tage um sind (Zusage in der Datenschutzerklärung)
find "$DEST" -name 'lernquest-dev-*.tar.gz' -mtime +12 -delete
echo "Backup: $OUT ($(du -h "$OUT" | cut -f1))"
