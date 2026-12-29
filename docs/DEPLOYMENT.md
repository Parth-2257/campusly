# Campusly Production Deployment Guide

This guide covers deploying Campusly (`/client` React PWA + `/server` Express/Prisma/Socket.IO API) to a production Linux VPS with Docker Compose and Caddy, as well as notes for managed platforms.

---

## 1. VPS Prerequisites & Firewall Basics

Provision an Ubuntu 24.04 LTS (or Debian 12) VPS with at least **2 vCPU / 4 GB RAM / 40 GB SSD**, Docker Engine + Docker Compose v2, and a DNS `A` record pointing your domain (e.g. `campusly.example.edu`) to the server's public IP.

Configure the firewall (`ufw`) to allow only SSH, HTTP, and HTTPS:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

PostgreSQL (`5432`), Redis (`6379`), Express (`4000`), Prometheus (`9090`), and Grafana (`3001`) are bound to the internal Docker network or `127.0.0.1` only — never expose database or metrics ports directly to the public internet.

---

## 2. Environment Setup

Clone the repository into `/opt/campusly` (or deploy prebuilt GHCR images) and create `.env` from `.env.example`:

```bash
cd /opt/campusly
cp .env.example .env
chmod 600 .env
```

Generate cryptographically strong secrets (`openssl rand -hex 32`) and update `.env`:

| Variable                                                                                                                                                        | Requirement                    | Notes                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                                                                                      | `production`                   | Enforces strict Zod startup validation                                            |
| `SITE_ADDRESS`                                                                                                                                                  | `campusly.example.edu`         | Enables automatic Let's Encrypt HTTPS in Caddy (use `:80` for local HTTP testing) |
| `CLIENT_URL`                                                                                                                                                    | `https://campusly.example.edu` | Exact HTTPS origin(s) for CORS & Socket.IO                                        |
| `POSTGRES_PASSWORD`                                                                                                                                             | Strong random password         | Used by Postgres & `DATABASE_URL`                                                 |
| `JWT_ACCESS_SECRET`                                                                                                                                             | 32+ random chars               | Must not start with `replace_with_`                                               |
| `JWT_REFRESH_SECRET`                                                                                                                                            | 32+ random chars               | Must not start with `replace_with_`                                               |
| `ID_CARD_TOKEN_SECRET`                                                                                                                                          | 32+ random chars               | Required in production for QR ID verification                                     |
| `FEE_MOCK_PAYMENT_SECRET`                                                                                                                                       | 32+ random chars               | Required in production if `RAZORPAY_KEY_ID` is unset                              |
| `OUTPASS_TOKEN_SECRET`, `OUTPASS_PARENT_CONFIRM_SECRET`, `SPORTS_QR_SECRET`, `HEALTH_CERT_SECRET`, `TRANSPORT_QR_SECRET`, `VISITOR_QR_SECRET`, `GATE_QR_SECRET` | 16–32+ random chars            | Module signing secrets (cannot use placeholder defaults in production)            |

Optional integrations:

- **Object Storage:** Set `STORAGE_DRIVER=s3` with `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` (or `STORAGE_DRIVER=cloudinary` with Cloudinary credentials). Defaults to `local` (`uploads_data` Docker volume).
- **Error Tracking:** Set `SENTRY_DSN` to enable Sentry capture with automatic PII scrubbing.
- **Metrics:** Set `METRICS_TOKEN` if scraping `/metrics` outside the Docker internal network.

Validate your `.env` schema parity in CI or locally:

```bash
npm run env:check
```

---

## 3. Starting the Production Stack & HTTPS

Start the core production stack (`postgres`, `redis`, `server`, `client`, `proxy` Caddy):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Optional Compose profiles:

- **Local S3-compatible object storage (MinIO):** `--profile s3`
- **Monitoring stack (Prometheus + Grafana on `127.0.0.1:9090` / `127.0.0.1:3001`):** `--profile observability`

Caddy automatically obtains and renews Let's Encrypt TLS certificates when `SITE_ADDRESS` is set to your public domain and ports `80`/`443` are reachable. HTTPS is mandatory in production for the PWA service worker, Web Push, and camera QR scanning.

---

## 4. First-Time Migration & Admin Seeding

The server container entrypoint (`server/docker-entrypoint.sh`) automatically runs:

```sh
prisma migrate deploy --schema=/app/server/prisma/schema.prisma
```

Never run `prisma migrate dev` or `prisma migrate reset` in production.

To verify migration status:

```bash
docker compose -f docker-compose.prod.yml exec server /app/node_modules/.bin/prisma migrate status --schema=/app/server/prisma/schema.prisma
```

To seed initial departments and the initial admin/demo users on a brand-new database only (change `SEED_DEFAULT_PASSWORD` first, and rotate or deactivate unused demo accounts immediately afterward):

```bash
docker compose -f docker-compose.prod.yml exec server npm run prisma:seed
```

Verify the stack is healthy and ready:

```bash
curl -fsS https://campusly.example.edu/health
curl -fsS https://campusly.example.edu/ready
```

---

## 5. Updating & Rollbacks

### Rolling Update (GHCR images)

```bash
export IMAGE_TAG=v1.2.0
docker compose -f docker-compose.prod.yml pull server client
docker compose -f docker-compose.prod.yml up -d --remove-orphans
```

Or rebuild from source on the VPS:

```bash
git pull origin main
docker compose -f docker-compose.prod.yml up -d --build
```

### Rollback Procedure

1. **Before risky migrations**, take a backup with `./scripts/backup-db.sh --env-file .env`.
2. **Application rollback** (pin previous known-good image tag):

   ```bash
   export IMAGE_TAG=<previous-healthy-tag>
   docker compose -f docker-compose.prod.yml pull server client
   docker compose -f docker-compose.prod.yml up -d --remove-orphans
   ```

3. **Database rollback** (only if a schema migration must be reverted): restore the pre-deploy `.dump` into a clean database using `./scripts/restore-db.sh` (see [OPERATIONS.md](./OPERATIONS.md)).

---

## 6. Managed Platform Alternative (Railway / Render / Fly.io)

If deploying without managing a VPS:

1. Provision managed **PostgreSQL 16** and **Redis 7** services.
2. Deploy `server/Dockerfile` as a Web Service:
   - Health check path: `/ready`
   - Entrypoint automatically executes `prisma migrate deploy` before starting `node dist/index.js`.
   - Attach persistent disk to `/app/server/uploads` or configure `STORAGE_DRIVER=s3` (Cloudflare R2 / AWS S3).
   - If scaling to >1 server instance, `@socket.io/redis-adapter` and Redis cron locks are active automatically; optionally set `RUN_CRON_JOBS=false` on secondary replicas.
3. Deploy `client/Dockerfile` (or static `client/dist` on Cloudflare Pages / Vercel / Netlify) with `VITE_API_URL=https://<api-domain>/api/v1` and `VITE_SOCKET_URL=https://<api-domain>`, and set `CLIENT_URL=https://<app-domain>` on the API service.
