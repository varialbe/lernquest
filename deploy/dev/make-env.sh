#!/usr/bin/env bash
# Erzeugt einmalig die .env der dev-Instanz mit eigenen Schlüsseln. Gibt keine Werte aus.
set -euo pipefail
umask 077
APP="$HOME/lernquest-dev"; D="$HOME/lernquest-dev-data"; OUT="$APP/.env"
[ -e "$OUT" ] && { echo ".env existiert schon"; exit 0; }
r() { openssl rand -hex 32; }
get() { grep -m1 "^$1=" "$HOME/lernquest/.env" || true; }
read -r PUB PRIV < <(cd "$APP/apps/api" && node -e 'const k=require("web-push").generateVAPIDKeys();console.log(k.publicKey,k.privateKey)')
{
cat <<E
NODE_ENV=production
TZ=Europe/Berlin
DATABASE_PATH=$D/lernquest.db
ENGINE_DATA_DIR=$D/engine
ENGINE_WORK_DIR=/var/lib/lernquest-dev/work
UNLIMITED_USERS=mateen
API_HOST=127.0.0.1
API_PORT=3470
WEB_ORIGIN=https://dev.lernquest.app
INTERNAL_TOKEN=$(r)
VAPID_PUBLIC_KEY=$PUB
VAPID_PRIVATE_KEY=$PRIV
PIPELINE_HOST=127.0.0.1
PIPELINE_PORT=3471
GIT_PUSH=false
CODEX_MODEL=gpt-6-luna
LQ_SANDBOX_IMAGE=lq-sandbox:latest
DATA_KEY=$(r)
EMAIL_HASH_KEY=$(r)
E
get VAPID_SUBJECT; get REMINDER_HOUR; get CODEX_BIN
get GOOGLE_CLIENT_ID; get GOOGLE_CLIENT_SECRET; get MAIL_FROM_ACCOUNT; get MAIL_FROM_NEWS
} > "$OUT"
chmod 600 "$OUT"; sed 's/=.*/=…/' "$OUT" | tr '\n' ' '
