#!/usr/bin/env bash
set -euo pipefail

# Campusly PostgreSQL backup script
# Usage:
#   DATABASE_URL="postgresql://..." ./scripts/backup-db.sh
#   OR load from .env:
#   ./scripts/backup-db.sh [--env-file .env] [--output-dir ./backups] [--retention-days 14]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

ENV_FILE="${ENV_FILE:-}"
OUTPUT_DIR="${BACKUP_DIR:-${ROOT_DIR}/backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env-file)
      ENV_FILE="$2"
      shift 2
      ;;
    --output-dir)
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --retention-days)
      RETENTION_DAYS="$2"
      shift 2
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

if [[ -n "$ENV_FILE" ]]; then
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Env file not found: $ENV_FILE" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set. Export DATABASE_URL or pass --env-file .env." >&2
  exit 1
fi

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "ERROR: pg_dump is not installed on PATH." >&2
  exit 1
fi

# Strip Prisma-specific ?schema= query parameter which libpq/pg_dump rejects
CLEAN_DB_URL="${DATABASE_URL%%\?*}"

mkdir -p "$OUTPUT_DIR"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DUMP_FILE="${OUTPUT_DIR}/campusly_${TIMESTAMP}.dump"
TMP_FILE="${DUMP_FILE}.tmp"

echo "[backup] Starting PostgreSQL backup -> ${DUMP_FILE}"
pg_dump "$CLEAN_DB_URL" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-acl \
  --file="$TMP_FILE"

if [[ ! -s "$TMP_FILE" ]]; then
  rm -f "$TMP_FILE"
  echo "ERROR: Backup produced an empty dump file." >&2
  exit 1
fi

mv "$TMP_FILE" "$DUMP_FILE"

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$DUMP_FILE" > "${DUMP_FILE}.sha256"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$DUMP_FILE" > "${DUMP_FILE}.sha256"
fi

if [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] && [[ "$RETENTION_DAYS" -gt 0 ]]; then
  echo "[backup] Pruning backups older than ${RETENTION_DAYS} days in ${OUTPUT_DIR}"
  find "$OUTPUT_DIR" -maxdepth 1 -type f \( -name 'campusly_*.dump' -o -name 'campusly_*.dump.sha256' \) -mtime +"$RETENTION_DAYS" -delete
fi

SIZE_BYTES="$(wc -c < "$DUMP_FILE" | tr -d ' ')"
echo "[backup] Completed successfully: ${DUMP_FILE} (${SIZE_BYTES} bytes)"
