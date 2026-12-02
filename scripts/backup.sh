#!/usr/bin/env bash
set -euo pipefail
: "${BACKUP_RECIPIENT:?Set an age public recipient; private identity stays off host}"
command -v age >/dev/null
mkdir -p backups
stamp=$(date -u +%Y%m%dT%H%M%SZ)
docker compose exec -T db sh -c 'pg_dump -U postgres -d brenna -Fc' | age -r "$BACKUP_RECIPIENT" > "backups/brenna-$stamp.dump.age"
sha256sum "backups/brenna-$stamp.dump.age" > "backups/brenna-$stamp.dump.age.sha256"
printf '%s\n' "Encrypted backup created. Copy off-host and run a separate isolated restore drill."
