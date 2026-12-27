# Campusly Production Deployment Guide

This guide covers deploying Campusly (`/client` React PWA + `/server` Express/Prisma/Socket.IO API) to production using Docker or Node.js.

---

## 1. Production Environment Variables

Configure all secrets before starting the application. Never use local development defaults in production.

### Required Variables

| Variable                  | Description                                   | Example / Notes                                                                 |
| ------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| `NODE_ENV`                | Runtime environment                           | `production`                                                                    |
| `PORT`                    | API HTTP port                                 | `4000`                                                                          |
| `CLIENT_URL`              | Allowed CORS origin(s), comma-separated       | `https://campusly.example.edu`                                                  |
| `DATABASE_URL`            | PostgreSQL 16+ connection URI                 | `postgresql://user:pass@db-host:5432/campusly_db?schema=public`                 |
| `REDIS_URL`               | Redis 7+ URI (presence & rate limiting)       | `redis://redis-host:6379`                                                       |
| `JWT_ACCESS_SECRET`       | 32+ char random secret for JWT signing        | `openssl rand -hex 32`                                                          |
| `ID_CARD_TOKEN_SECRET`    | 32+ char HMAC secret for Digital ID QR tokens | Required in production (or falls back to `JWT_ACCESS_SECRET`)                   |
| `FEE_MOCK_PAYMENT_SECRET` | Secret for test-mode mock fee provider        | Required in production when `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are unset |

### Optional Integration Variables

- **Cloud Uploads (Recommended in Production):** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (if unset, files are written to local `server/uploads/` — mount a persistent volume).
- **Web Push Notifications:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:...`).
- **Fee Gateway (Test Mode):** `RAZORPAY_KEY_ID` (`rzp_test_*`), `RAZORPAY_KEY_SECRET`. Live Razorpay keys are blocked by design in this release.
- **AI Assistant:** `LLM_PROVIDER` (`openai`, `gemini`, or `mock`), `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL`, `CHATBOT_DAILY_LIMIT`, `CHATBOT_RATE_LIMIT_PER_MINUTE`.
- **Client Build Args:** `VITE_API_URL` (e.g. `/api/v1` behind same-origin Nginx or `https://api.campusly.example.edu/api/v1`), `VITE_SOCKET_URL` (empty for same-origin or `https://api.campusly.example.edu`).

---

## 2. Build Commands

### Monorepo (Bare Metal / VM)

```bash
npm ci
npm run prisma:generate --workspace=server
npm run build
```

- Server compiled output: `server/dist/index.js`
- Client static bundle + PWA service worker: `client/dist/`

### Docker Compose (Production)

```bash
cp .env.example .env
# Edit .env with strong production secrets & domain CLIENT_URL
docker compose up --build -d
```

- `server/Dockerfile` builds TypeScript, generates Prisma Client, runs `npx prisma migrate deploy`, and starts `node dist/index.js` with `NODE_ENV=production`.
- `client/Dockerfile` builds the Vite PWA bundle and serves it via `nginx:1.27-alpine`, proxying `/api/` and `/socket.io/` to `server:4000`.

---

## 3. Database Migrations in Production

Always apply existing versioned migrations with **`prisma migrate deploy`** — never run `prisma migrate dev` or `prisma migrate reset` against a production database:

```bash
cd server
npx prisma migrate deploy
```

To verify migration state:

```bash
cd server
npx prisma migrate status
```

To seed initial demo/reference data on a fresh environment only (note: seeds demo accounts with `SEED_DEFAULT_PASSWORD` — change or disable demo passwords before public exposure):

```bash
npm run prisma:seed --workspace=server
```

---

## 4. HTTPS & Reverse Proxy

PWAs, Web Push (`navigator.serviceWorker`), and camera QR scanning (`navigator.mediaDevices.getUserMedia`) require **HTTPS** in production browsers (`localhost` is exempt for local testing).

Terminate TLS at your reverse proxy (Nginx, Caddy, Traefik, or Cloud Load Balancer) in front of the `client` container (port `80`) or `server` (port `4000`):

- Forward `Host`, `X-Real-IP`, `X-Forwarded-For`, and `X-Forwarded-Proto: https`.
- Enable WebSocket upgrade headers (`Upgrade` and `Connection "upgrade"`) for `/socket.io/`.
- Set `CLIENT_URL` on the API server to the exact HTTPS origin(s) (e.g., `https://campusly.example.edu`).
- Express is configured with `trust proxy = 1` and `helmet` security headers.

---

## 5. Backups & Persistence

Persist both PostgreSQL data and local file uploads (`uploads_data` volume or Cloudinary):

### Automated Daily PostgreSQL Backup

```bash
# Example cron job (2:00 AM daily)
0 2 * * * pg_dump "$DATABASE_URL" --format=custom --compress=9 --file="/backups/campusly_$(date +\%F).dump"
```

Via Docker:

```bash
docker exec campusly-postgres pg_dump -U campusly -d campusly_db -F c > campusly_$(date +%F).dump
```

### Restore Verification

```bash
pg_restore --clean --if-exists -d "$TARGET_DATABASE_URL" campusly_YYYY-MM-DD.dump
```

---

## 6. Health Check Endpoint

- **Endpoint:** `GET /health` (proxied at `/health` on both API port `4000` and Nginx port `80`)
- **Healthy Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Campusly API is running",
    "data": {
      "status": "ok",
      "database": "connected",
      "redis": "connected",
      "uptimeSeconds": 120
    }
  }
  ```
- **Degraded Response (`503 Service Unavailable`):** Returned if the PostgreSQL connectivity check (`SELECT 1`) fails.
- Both `server/Dockerfile` and `client/Dockerfile` include built-in Docker `HEALTHCHECK` probes.
