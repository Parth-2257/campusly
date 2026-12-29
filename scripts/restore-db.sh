#!/usr/bin/env bash
set -euo pipefail

# Campusly PostgreSQL restore script
# Usage:
#   ./scripts/restore-db.sh --file ./backups/campusly_20261229T000000Z.dump --target-url "postgresql://..." [--yes]

DUMP_FILE=""
TARGET_URL="${TARGET_DATABASE_URL:-}"
AUTO_YES="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --file)
      DUMP_FILE="$2"
      shift 2
      ;;
    --target-url)
      TARGET_URL="$2"
      shift 2
      ;;
    --yes)
      AUTO_YES="true"
      shift
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

if [[ -z "$DUMP_FILE" || ! -f "$DUMP_FILE" ]]; then
  echo "ERROR: Valid --file <path-to.dump> is required." >&2
  exit 1
fi

if [[ -z "$TARGET_URL" ]]; then
  echo "ERROR: --target-url <postgresql://...> (or TARGET_DATABASE_URL) is required." >&2
  exit 1
fi

if ! command -v pg_restore >/dev/null 2>&1 || ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: pg_restore and psql must be installed on PATH." >&2
  exit 1
fi

if [[ -f "${DUMP_FILE}.sha256" ]]; then
  echo "[restore] Verifying checksum ${DUMP_FILE}.sha256"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "${DUMP_FILE}.sha256"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -c "${DUMP_FILE}.sha256"
  fi
fi

CLEAN_TARGET_URL="${TARGET_URL%%\?*}"
SAFE_DISPLAY="$(echo "$CLEAN_TARGET_URL" | sed -E 's|:[^:@]+@|:***@|')"

if [[ "$AUTO_YES" != "true" ]]; then
  echo "WARNING: This will overwrite objects in target database: ${SAFE_DISPLAY}"
  read -r -p "Type 'RESTORE' to continue: " CONFIRM
  if [[ "$CONFIRM" != "RESTORE" ]]; then
    echo "Restore aborted."
    exit 1
  fi
fi

echo "[restore] Restoring ${DUMP_FILE} into ${SAFE_DISPLAY}"
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-acl \
  --exit-on-error \
  --dbname="$CLEAN_TARGET_URL" \
  "$DUMP_FILE"

echo "[restore] Running post-restore verification query"
psql "$CLEAN_TARGET_URL" -c "\dt" >/dev/null
MIGRATION_COUNT="$(psql "$CLEAN_TARGET_URL" -tAc "SELECT COUNT(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL;")"
USER_COUNT="$(psql "$CLEAN_TARGET_URL" -tAc "SELECT COUNT(*) FROM \"User\";" 2>/dev/null || echo "0")"
echo "[restore] Verified applied_migrations=${MIGRATION_COUNT}, users=${USER_COUNT}"
