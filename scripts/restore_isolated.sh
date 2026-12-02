#!/usr/bin/env bash
set -euo pipefail
: "${BACKUP_FILE:?Encrypted backup path required}"
: "${AGE_IDENTITY_FILE:?Off-host age identity file required}"
: "${ISOLATED_RESTORE_URL:?Provide a NEW isolated restore database URL}"
: "${RESTORE_CONFIRM:?Set RESTORE_CONFIRM=isolated-new-database}"
[ "$RESTORE_CONFIRM" = "isolated-new-database" ] || exit 2
# No --clean: this intentionally fails if schema objects already exist.
age -d -i "$AGE_IDENTITY_FILE" "$BACKUP_FILE" | pg_restore --exit-on-error --no-owner --dbname="$ISOLATED_RESTORE_URL"
printf '%s\n' "Restore command completed. Verify row counts, receipts and tenant isolation before acceptance."
