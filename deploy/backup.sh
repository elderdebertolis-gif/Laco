#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
compose=(docker compose --env-file "${ENV_FILE:-.env.production}" -f compose.production.yml)
destination="${BACKUP_DIR:-$HOME/laco-backups}"
mkdir -p "$destination"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
folder="$destination/$stamp"
mkdir "$folder"
# Pause writes while database metadata and document files are captured.
restart_api() { "${compose[@]}" start api >/dev/null; }
"${compose[@]}" stop api
trap restart_api EXIT
"${compose[@]}" exec -T db pg_dump -U laco -d laco -Fc > "$folder/database.dump"
# Use a one-off container with the same volume while the API is stopped.
"${compose[@]}" run --rm --no-deps -T --entrypoint tar api -C /data -czf - documents > "$folder/documents.tar.gz"
(
  cd "$folder"
  sha256sum database.dump documents.tar.gz > SHA256SUMS
)
touch "$folder/COMPLETE"
echo "Backup concluído em $folder. Copie esta pasta para outro local seguro."
