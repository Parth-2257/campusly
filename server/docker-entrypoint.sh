#!/bin/sh
set -eu

if [ "${SKIP_MIGRATIONS:-false}" != "true" ]; then
  echo "[entrypoint] Running Prisma production migrations (prisma migrate deploy)..."
  if [ -x /app/node_modules/.bin/prisma ]; then
    /app/node_modules/.bin/prisma migrate deploy --schema=/app/server/prisma/schema.prisma
  else
    npx prisma migrate deploy --schema=/app/server/prisma/schema.prisma
  fi
fi

exec "$@"
