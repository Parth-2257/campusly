FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm ci

COPY server ./server

RUN npm run prisma:generate --workspace=server && npm run build --workspace=server

WORKDIR /app/server
ENV NODE_ENV=production

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=5 \
  CMD wget -qO- http://127.0.0.1:4000/health >/dev/null || exit 1

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
