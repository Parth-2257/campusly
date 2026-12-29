# Campusly Operations & Disaster Recovery Runbook

## 1. Health & Readiness Checks

| Endpoint       | Purpose                                              | Public?                      | Expected Healthy Status                                                            |
| -------------- | ---------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------- |
| `GET /health`  | Liveness probe (Node HTTP process up)                | Yes                          | `200 OK` (`status: "ok"`)                                                          |
| `GET /ready`   | Readiness probe (Postgres `SELECT 1` + Redis `PING`) | Yes                          | `200 OK` (`status: "ready"`); `503` if DB down, Redis required & down, or draining |
| `GET /metrics` | Prometheus metrics (`prom-client`)                   | Internal / Bearer token only | `200 OK` (`403` through Caddy/Nginx)                                               |

Quick check commands:

```bash
curl -fsS http://127.0.0.1/health | jq
curl -fsS http://127.0.0.1/ready | jq
docker compose -f docker-compose.prod.yml ps
```

---

## 2. Structured Logs & Request Tracing

The server emits structured JSON logs via **Pino** (`server/src/config/logger.ts`), with automatic redaction of authorization headers, cookies, passwords, JWTs, clinical health/counselling notes, and anonymous author IDs.

Every response includes an `X-Request-Id` header so user bug reports can be correlated directly with server logs:

```bash
# Tail live server logs
docker compose -f docker-compose.prod.yml logs -f --tail=200 server

# Filter errors or a specific requestId with jq
docker compose -f docker-compose.prod.yml logs --no-color server | grep '"requestId":"<id>"'
docker compose -f docker-compose.prod.yml logs --no-color server | grep '"level":"error"'
```

---

## 3. Metrics, Prometheus & Grafana

Start the optional observability stack:

```bash
docker compose -f docker-compose.prod.yml --profile observability up -d
```

- **Prometheus:** `http://127.0.0.1:9090` (scrapes `server:4000/metrics` over the internal Docker bridge).
- **Grafana:** `http://127.0.0.1:3001` (pre-provisioned with the **Campusly API & Runtime Overview** dashboard; use an SSH tunnel `ssh -L 3001:127.0.0.1:3001 user@vps` to view safely without exposing Grafana publicly).

Key metrics exported:

- `campusly_http_requests_total`
- `campusly_http_request_duration_seconds`
- `campusly_active_websocket_connections`
- `campusly_cron_job_runs_total`

---

## 4. PostgreSQL Backups & Restores

### Create a Backup

`scripts/backup-db.sh` creates a compressed custom-format dump (`pg_dump -Fc -Z9`), writes a `.sha256` checksum, verifies the dump is non-empty, and prunes backups older than `BACKUP_RETENTION_DAYS` (default `14`):

```bash
# Direct DATABASE_URL or --env-file
./scripts/backup-db.sh --env-file .env --output-dir ./backups --retention-days 14
```

Inside a VPS running `docker-compose.prod.yml` (where `postgres` is only on the internal network):

```bash
mkdir -p ./backups
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-campusly}" -d "${POSTGRES_DB:-campusly_db}" --format=custom --compress=9 --no-owner --no-acl \
  > "./backups/campusly_$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Recommended cron entry on the host (`crontab -e`, daily at 02:15 UTC):

```cron
15 2 * * * cd /opt/campusly && ./scripts/backup-db.sh --env-file .env >> /var/log/campusly-backup.log 2>&1
```

### Restore & Verify on a Fresh Database

```bash
./scripts/restore-db.sh \
  --file ./backups/campusly_20261229T020000Z.dump \
  --target-url "postgresql://campusly:<password>@127.0.0.1:5432/campusly_restore_test" \
  --yes
```

`restore-db.sh` verifies the `.sha256` checksum (if present), restores with `pg_restore --clean --if-exists --no-owner --no-acl --exit-on-error`, and verifies `_prisma_migrations` and `"User"` table counts.

---

## 5. Secret Rotation

1. **JWT Secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`):**
   - Generate new 64-hex secrets with `openssl rand -hex 32`.
   - Update `.env` and restart `server` (`docker compose -f docker-compose.prod.yml up -d server`).
   - Note: rotating `JWT_ACCESS_SECRET` invalidates active access tokens (users will re-authenticate).
2. **Module QR / HMAC Secrets (`ID_CARD_TOKEN_SECRET`, `OUTPASS_*`, `SPORTS_QR_SECRET`, `HEALTH_CERT_SECRET`, `TRANSPORT_QR_SECRET`, `VISITOR_QR_SECRET`, `GATE_QR_SECRET`):**
   - Rotate during a scheduled maintenance window; previously issued signed QR tokens signed with the old secret will require users to refresh/re-generate their pass.
3. **Database / S3 / SMTP / LLM Keys:**
   - Create new credential in provider, update `.env`, restart `server`, verify `/ready`, then revoke old credential.

---

## 6. Common Incidents

| Symptom                                           | Likely Cause                                             | Immediate Check & Mitigation                                                                                                        |
| ------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/ready` returns `503` (`database: disconnected`) | Postgres down, full disk, or wrong `DATABASE_URL`        | `docker compose -f docker-compose.prod.yml logs postgres`; check `df -h`; verify `.env` `POSTGRES_PASSWORD`                         |
| `/ready` returns `503` (`redis: disconnected`)    | Redis OOM or restarting                                  | `docker compose -f docker-compose.prod.yml logs redis`; check `redis_data` disk space                                               |
| WebSockets fail (`400`/`502` on `/socket.io/`)    | Missing `Upgrade` headers or `CLIENT_URL` CORS mismatch  | Confirm `CLIENT_URL` matches exact browser origin (`https://...`); verify `proxy` logs                                              |
| Users see stale UI after deploy                   | Service worker cached `index.html`                       | Verify `Cache-Control: no-cache, no-store, must-revalidate` on `/index.html`, `/sw.js`, and `/registerSW.js` in `client/nginx.conf` |
| Duplicate cron notifications                      | Redis lock disabled or Redis unreachable across replicas | Verify Redis is healthy and `RUN_CRON_JOBS=false` on extra replicas if desired                                                      |

---

## 7. Disaster Recovery Checklist

- [ ] **Provision replacement host** with Docker Engine, Docker Compose v2, and firewall (`80`, `443`, `22` only).
- [ ] **Restore `.env` secrets** from your team password manager / secrets vault (never from git).
- [ ] **Download latest off-site PostgreSQL `.dump` + `.sha256`** and verify checksum (`sha256sum -c`).
- [ ] **Download uploaded files backup** (`uploads_data` volume archive or verify S3/Cloudinary bucket access).
- [ ] **Start database & Redis first**: `docker compose -f docker-compose.prod.yml up -d postgres redis`.
- [ ] **Restore database** into target database using `scripts/restore-db.sh` (or `pg_restore` inside the Postgres container).
- [ ] **Start application stack**: `docker compose -f docker-compose.prod.yml up -d`.
- [ ] **Verify `/health`, `/ready`, login, WebSocket chat/notifications, and a file download** before pointing production DNS to the new host.
- [ ] **Update DNS `A`/`AAAA` records** (low TTL recommended) and confirm Caddy issues TLS certificate cleanly.
