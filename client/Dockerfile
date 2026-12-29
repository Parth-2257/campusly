# syntax=docker/dockerfile:1.7

FROM node:22.24.0-alpine3.25 AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/
COPY server/package.json ./server/

RUN npm ci --workspace=client --include-workspace-root

COPY client ./client

ARG VITE_API_URL=/api/v1
ARG VITE_SOCKET_URL=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_SOCKET_URL=${VITE_SOCKET_URL}

RUN npm run build --workspace=client

FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24 AS runtime

USER 0
RUN apk upgrade --no-cache

COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder --chown=101:101 /app/client/dist /usr/share/nginx/html

USER 101
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
