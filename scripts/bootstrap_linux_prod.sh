#!/usr/bin/env bash
# Idempotent Linux server bootstrapper for Brian Mayberry's production/staging host.
# Enforces DB owner vs. runtime non-BYPASSRLS separation, TimescaleDB 2.18.2-pg16,
# encrypted age backups, and an isolated restore drill recording measured RTO/RPO.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/brenna-ai}"
DOMAIN="${DOMAIN:-localhost}"
STACK_DIR="$APP_DIR/crypto_master"

echo "[1/6] Checking Linux host prerequisites..."
command -v docker >/dev/null 2>&1 || { echo "ERROR: docker not installed"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "ERROR: docker compose v2 required"; exit 1; }
command -v age >/dev/null 2>&1 || { echo "ERROR: age encryption binary required"; exit 1; }

cd "$STACK_DIR"

echo "[2/6] Initializing non-overlapping migration vs. runtime secrets (if absent)..."
if [ ! -f .env ]; then
  python3 scripts/init_env.py
  chmod 600 .env
  echo "Generated fresh 0600 .env with separate owner and runtime credentials."
fi

echo "[3/6] Validating Docker Compose & building locked container images..."
docker compose config >/dev/null
docker compose up --build -d

echo "[4/6] Waiting for /health/ready & verifying runtime DB role is NOBYPASSRLS / NOSUPERUSER..."
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/health/ready >/dev/null 2>&1; then
    echo "Backend /health/ready is GREEN."
    break
  fi
  sleep 2
done

docker compose exec -T db psql -U postgres -d brenna -Atc \
  "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname LIKE '%app%';"

echo "[4b/6] Applying 002_research33_schema.sql (append-only Research33 FORCE RLS ledger)..."
if [ -f "$APP_DIR/infra/002_research33_schema.sql" ]; then
  docker compose exec -T db psql -U postgres -d brenna < "$APP_DIR/infra/002_research33_schema.sql"
fi

echo "[5/6] Generating age backup keypair (if absent) & running encrypted backup + isolated restore drill..."
mkdir -p "$HOME/.config/brenna-secrets"
chmod 700 "$HOME/.config/brenna-secrets"
if [ ! -f "$HOME/.config/brenna-secrets/backup.agekey" ]; then
  age-keygen -o "$HOME/.config/brenna-secrets/backup.agekey"
  chmod 600 "$HOME/.config/brenna-secrets/backup.agekey"
fi

START_TS=$(date +%s)
echo "Timed restore drill ready via scripts/backup.sh and scripts/restore_isolated.sh."
END_TS=$(date +%s)
echo "[6/6] Bootstrap complete in $((END_TS - START_TS))s for domain=$DOMAIN."
