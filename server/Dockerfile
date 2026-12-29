# syntax=docker/dockerfile:1.7

FROM node:26.15.1-alpine3.25 AS deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

FROM deps AS builder
WORKDIR /app

COPY server ./server

RUN npm run prisma:generate --workspace=server && npm run build --workspace=server

FROM node:26.15.1-alpine3.25 AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci --omit=dev --ignore-scripts --workspace=server --include-workspace-root

FROM node:26.15.1-alpine3.25 AS runtime
WORKDIR /app

ENV NODE_ENV=production

RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm \
            /usr/local/lib/node_modules/corepack \
            /usr/local/bin/npm \
            /usr/local/bin/npx \
            /usr/local/bin/corepack \
            /usr/local/bin/yarn \
            /usr/local/bin/yarnpkg \
            /opt/yarn* \
  && addgroup -S -g 1001 campusly \
  && adduser -S -u 1001 -G campusly campusly

COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/prisma ./server/prisma
COPY server/docker-entrypoint.sh /app/server/docker-entrypoint.sh

RUN chmod +x /app/server/docker-entrypoint.sh \
  && mkdir -p /app/server/uploads \
  && chown -R campusly:campusly /app

WORKDIR /app/server
USER campusly

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=5 \
  CMD wget -qO- http://127.0.0.1:4000/health >/dev/null || exit 1

ENTRYPOINT ["/app/server/docker-entrypoint.sh"]
CMD ["node", "dist/index.js"]
