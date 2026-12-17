#!/usr/bin/env bash
# Spielt den Branch feat/engine nach dev.lernquest.app aus. Berührt ~/lernquest und /var/www/lernquest nie.
set -euo pipefail
APP="$HOME/lernquest-dev"
REF="${1:-feat/engine}"
WWW=/var/www/lernquest-dev
cd "$APP"
git checkout -q --detach "$REF"
pnpm install --frozen-lockfile >/dev/null
export VITE_APP_VERSION="$(git rev-parse --short=10 HEAD)"
(cd apps/web && env -u VITE_API_BASE -u VITE_BASE nice -n 10 npx vite build >/dev/null)
if [ -f "$HOME/lernquest-dev-data/lernquest.db" ]; then (set -a; . "$APP/.env"; set +a; "$APP/deploy/dev/backup-dev.sh"); fi
rsync -a --delete-after apps/web/dist/ "$WWW/"
sudo -n systemctl restart lernquest-dev-api lernquest-dev-worker
for _ in $(seq 30); do curl -fsS -m 3 http://127.0.0.1:3470/api/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS -m 5 http://127.0.0.1:3470/api/health; echo
echo "dev deployt: $VITE_APP_VERSION"
