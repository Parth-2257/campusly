# Campusly

A modular, Progressive Web App (PWA) campus super app built for students, faculty, staff, and administrators.

## Tech Stack

- **Frontend:** React 19 (Vite + TypeScript), Tailwind CSS v4, React Router, Axios, TanStack React Query, Socket.IO Client, i18next (English & Hindi), Vite PWA
- **Backend:** Node.js 22, Express, TypeScript, Prisma ORM, PostgreSQL 16, Redis 7, Socket.IO, Zod, Helmet, Swagger (`/api/docs`)
- **Tooling:** npm workspaces, Vitest, ESLint, Prettier, Docker Compose, GitHub Actions CI

---

## Quick Start (Local Development)

### Prerequisites

- **Node.js** `>= 22` and **npm** `>= 10`
- **Docker & Docker Compose** (or local PostgreSQL `16+` and Redis `7+`)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Update secrets and ports in `.env` / `server/.env` if needed. Never commit `.env` files.

### 3. Start PostgreSQL & Redis

```bash
docker compose up -d postgres redis
```

### 4. Run database migrations & seed demo data

```bash
npm run prisma:generate --workspace=server
npx prisma migrate deploy --schema=server/prisma/schema.prisma
npm run prisma:seed --workspace=server
```

_(For a full clean reset during development, run `npx prisma migrate reset --force` inside `server/`.)_

### 5. Run the app

```bash
npm run dev
```

- **Client:** http://localhost:5173
- **Server API:** http://localhost:4000/api/v1
- **Health Check:** http://localhost:4000/health
- **Swagger API Docs:** http://localhost:4000/api/docs

### 6. Run checks & tests

```bash
npm run check
```

Runs Prettier check, i18n key parity (`check:i18n`), ESLint, TypeScript typecheck across workspaces, Vitest unit tests (`npm test --workspace=server`), and production builds.

---

## Quick Start (Docker Production Mode)

```bash
cp .env.example .env
# Update JWT secrets, module signing secrets, POSTGRES_PASSWORD, CLIENT_URL, and SITE_ADDRESS
docker compose -f docker-compose.prod.yml up --build -d
```

Starts PostgreSQL (`postgres:16.8-alpine`), Redis (`redis:7.4-alpine`), the multi-stage non-root Express API (`4000`, running `prisma migrate deploy` on boot via `server/docker-entrypoint.sh`), Nginx serving the production Vite PWA bundle (`8080`), and Caddy (`80`/`443`) as the reverse proxy with WebSocket support and automatic HTTPS.

Optional Compose profiles on `docker-compose.prod.yml`:

- `--profile s3`: adds local MinIO S3-compatible object storage (`9000` / console `9001`)
- `--profile observability`: adds Prometheus (`127.0.0.1:9090`) and Grafana (`127.0.0.1:3001`) with a starter dashboard

### Operations & Deployment Docs

- [Production Deployment Guide](./docs/DEPLOYMENT.md) — VPS setup, Caddy/Let's Encrypt HTTPS, firewall, migrations, updates, rollbacks, and managed platform notes
- [Operations & Disaster Recovery Runbook](./docs/OPERATIONS.md) — Structured logging, `/health` & `/ready` & `/metrics`, Prometheus/Grafana, backups & restores, secret rotation, and DR checklist
- [Scheduled Jobs & Socket.IO Scaling](./docs/JOBS.md) — Inventory of all 8 background jobs, Redis distributed locks, and multi-instance WebSocket scaling

### Production Checklist

- [ ] Copy `.env.example` to `.env` and replace all `replace_with_*` / `change_me_*` secrets (`openssl rand -hex 32`)
- [ ] Run `npm run env:check` and `npm run check` with zero errors
- [ ] Set `NODE_ENV=production`, exact HTTPS `CLIENT_URL`, and `SITE_ADDRESS` (domain)
- [ ] Configure persistent uploads (`uploads_data` volume, `STORAGE_DRIVER=s3`, or Cloudinary)
- [ ] Enable automated off-site PostgreSQL backups (`scripts/backup-db.sh`) and test `scripts/restore-db.sh`
- [ ] Set `SENTRY_DSN` and configure GitHub repository secrets (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`) if using automated deploys

Optional Compose profiles on `docker-compose.prod.yml`:

- `--profile s3`: adds local MinIO S3-compatible object storage (`9000` / console `9001`)
- `--profile observability`: adds Prometheus (`127.0.0.1:9090`) and Grafana (`127.0.0.1:3001`) with a starter dashboard

### Operations & Deployment Docs

- [Production Deployment Guide](./docs/DEPLOYMENT.md) — VPS setup, Caddy/Let's Encrypt HTTPS, firewall, migrations, updates, rollbacks, and managed platform notes
- [Operations & Disaster Recovery Runbook](./docs/OPERATIONS.md) — Structured logging, `/health` & `/ready` & `/metrics`, Prometheus/Grafana, backups & restores, secret rotation, and DR checklist
- [Scheduled Jobs & Socket.IO Scaling](./docs/JOBS.md) — Inventory of all 8 background jobs, Redis distributed locks, and multi-instance WebSocket scaling

### Production Checklist

- [ ] Copy `.env.example` to `.env` and replace all `replace_with_*` / `change_me_*` secrets (`openssl rand -hex 32`)
- [ ] Run `npm run env:check` and `npm run check` with zero errors
- [ ] Set `NODE_ENV=production`, exact HTTPS `CLIENT_URL`, and `SITE_ADDRESS` (domain)
- [ ] Configure persistent uploads (`uploads_data` volume, `STORAGE_DRIVER=s3`, or Cloudinary)
- [ ] Enable automated off-site PostgreSQL backups (`scripts/backup-db.sh`) and test `scripts/restore-db.sh`
- [ ] Set `SENTRY_DSN` and configure GitHub repository secrets (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`) if using automated deploys

---

## Demo Credentials

All seeded demo accounts use the password **`Campusly@123`** (configurable via `SEED_DEFAULT_PASSWORD`).

| Role                | Name               | Email                         | Password       |
| ------------------- | ------------------ | ----------------------------- | -------------- |
| `ADMIN`             | Campus Admin       | `admin@campusly.local`        | `Campusly@123` |
| `TEACHER`           | Dr. Anita Sharma   | `anita.sharma@campusly.local` | `Campusly@123` |
| `TEACHER`           | Prof. Rajesh Verma | `rajesh.verma@campusly.local` | `Campusly@123` |
| `STUDENT`           | Aarav Patel        | `aarav.patel@campusly.local`  | `Campusly@123` |
| `STUDENT`           | Meera Nair         | `meera.nair@campusly.local`   | `Campusly@123` |
| `CANTEEN_STAFF`     | Ramesh Kulkarni    | `canteen@campusly.local`      | `Campusly@123` |
| `LIBRARIAN`         | Suresh Kulkarni    | `librarian@campusly.local`    | `Campusly@123` |
| `WARDEN`            | Col. Arvind Menon  | `warden@campusly.local`       | `Campusly@123` |
| `PLACEMENT_OFFICER` | Vikram Deshmukh    | `placement@campusly.local`    | `Campusly@123` |
| `ALUMNI`            | Rohan Kapoor       | `rohan.kapoor@campusly.local` | `Campusly@123` |
| `COUNSELLOR`        | Dr. Meera Nair     | `counsellor@campusly.local`   | `Campusly@123` |
| `MODERATOR`         | Forum Moderator    | `moderator@campusly.local`    | `Campusly@123` |
| `SECURITY`          | Campus Security    | `security@campusly.local`     | `Campusly@123` |
| `SPORTS_STAFF`      | Coach Vikram Rao   | `sports.staff@campusly.local` | `Campusly@123` |
| `DOCTOR`            | Dr. Kavita Sharma  | `dr.sharma@campusly.local`    | `Campusly@123` |
| `TRANSPORT_MANAGER` | Transport Manager  | `transport@campusly.local`    | `Campusly@123` |
| `BUS_DRIVER`        | Bus Driver         | `driver@campusly.local`       | `Campusly@123` |

---

## Modules & Ownership

| Module              | Phase   | Backend Path                          | Frontend Path                          | Owner / Team           |
| ------------------- | ------- | ------------------------------------- | -------------------------------------- | ---------------------- |
| `timetable`         | Phase 1 | `server/src/modules/timetable`        | `client/src/features/timetable`        | Core Academics         |
| `attendance`        | Phase 1 | `server/src/modules/attendance`       | `client/src/features/attendance`       | Core Academics         |
| `users` / `profile` | Phase 1 | `server/src/modules/users`            | `client/src/features/profile`          | Profile & Admin        |
| `admin`             | Phase 1 | `server/src/modules/admin`            | `client/src/features/admin`            | Profile & Admin        |
| `assignments`       | Phase 2 | `server/src/modules/assignments`      | `client/src/features/assignments`      | Academics Core         |
| `notes`             | Phase 2 | `server/src/modules/notes`            | `client/src/features/notes`            | Academics Core         |
| `doubts`            | Phase 2 | `server/src/modules/doubts`           | `client/src/features/doubts`           | Academics Core         |
| `clubs`             | Phase 2 | `server/src/modules/clubs`            | `client/src/features/clubs`            | Campus Life            |
| `events`            | Phase 2 | `server/src/modules/events`           | `client/src/features/events`           | Campus Life            |
| `lostfound`         | Phase 2 | `server/src/modules/lostfound`        | `client/src/features/lostfound`        | Campus Life            |
| `canteen`           | Phase 2 | `server/src/modules/canteen`          | `client/src/features/canteen`          | Campus Life            |
| `chat`              | Phase 2 | `server/src/modules/chat`             | `client/src/features/chat`             | Chat & Notifications   |
| `notifications`     | Phase 2 | `server/src/modules/notifications`    | `client/src/features/notifications`    | Chat & Notifications   |
| `library`           | Phase 3 | `server/src/modules/library`          | `client/src/features/library`          | Library & Hostel       |
| `hostel`            | Phase 3 | `server/src/modules/hostel`           | `client/src/features/hostel`           | Library & Hostel       |
| `outpass`           | Phase 3 | `server/src/modules/outpass`          | `client/src/features/outpass`          | Hostel Management      |
| `hostelcomplaints`  | Phase 3 | `server/src/modules/hostelcomplaints` | `client/src/features/hostelcomplaints` | Hostel Management      |
| `mess`              | Phase 3 | `server/src/modules/mess`             | `client/src/features/mess`             | Hostel Management      |
| `placements`        | Phase 3 | `server/src/modules/placements`       | `client/src/features/placements`       | Placements             |
| `resumes`           | Phase 3 | `server/src/modules/resumes`          | `client/src/features/resumes`          | Resume                 |
| `interviews`        | Phase 3 | `server/src/modules/interviews`       | `client/src/features/interviews`       | Rach                   |
| `alumni`            | Phase 3 | `server/src/modules/alumni`           | `client/src/features/alumni`           | Rach                   |
| `marketplace`       | Phase 3 | `server/src/modules/marketplace`      | `client/src/features/marketplace`      | Aditya                 |
| `carpool`           | Phase 3 | `server/src/modules/carpool`          | `client/src/features/carpool`          | Aditya                 |
| `feedback`          | Phase 3 | `server/src/modules/feedback`         | `client/src/features/feedback`         | Feedback/Wellbeing/Map |
| `counselling`       | Phase 3 | `server/src/modules/counselling`      | `client/src/features/counselling`      | Feedback/Wellbeing/Map |
| `campusmap`         | Phase 3 | `server/src/modules/campusmap`        | `client/src/features/campusmap`        | Feedback/Wellbeing/Map |
| `exams`             | Phase 4 | `server/src/modules/exams`            | `client/src/features/exams`            | Exams/Fees/ID          |
| `fees`              | Phase 4 | `server/src/modules/fees`             | `client/src/features/fees`             | Exams/Fees/ID          |
| `idcard`            | Phase 4 | `server/src/modules/idcard`           | `client/src/features/idcard`           | Exams/Fees/ID          |
| `chatbot`           | Phase 4 | `server/src/modules/chatbot`          | `client/src/features/chatbot`          | AI/Analytics/i18n      |
| `analytics`         | Phase 4 | `server/src/modules/analytics`        | `client/src/features/analytics`        | AI/Analytics/i18n      |
| `dashboard`         | Phase 4 | `server/src/modules/dashboard`        | `client/src/features/dashboard`        | AI/Analytics/i18n      |
| `forum`             | Phase 4 | `server/src/modules/forum`            | `client/src/features/forum`            | Study/Forum/Notes      |
| `studygroups`       | Phase 4 | `server/src/modules/studygroups`      | `client/src/features/studygroups`      | Study/Forum/Notes      |
| `peernotes`         | Phase 4 | `server/src/modules/peernotes`        | `client/src/features/peernotes`        | Study/Forum/Notes      |
| `transport`         | Phase 4 | `server/src/modules/transport`        | `client/src/features/transport`        | Transport & Gate       |
| `visitors`          | Phase 4 | `server/src/modules/visitors`         | `client/src/features/visitors`         | Transport & Gate       |
| `gate`              | Phase 4 | `server/src/modules/gate`             | `client/src/features/gate`             | Transport & Gate       |

> **Note:** Standalone `auth` and `notices` modules listed in early planning docs are not yet merged on `main`; session login is handled via `/api/v1/auth/login` (aliased to `/api/v1/users/session`) and campus announcements appear via Clubs/Hostel announcements.

---

## Root Scripts

| Command                | Description                                                            |
| ---------------------- | ---------------------------------------------------------------------- |
| `npm run dev`          | Run both `/server` and `/client` concurrently                          |
| `npm run build`        | Typecheck and build all workspaces                                     |
| `npm run typecheck`    | Run TypeScript typechecking across workspaces                          |
| `npm run lint`         | Run ESLint across the monorepo                                         |
| `npm run format`       | Format code with Prettier                                              |
| `npm run format:check` | Check Prettier formatting                                              |
| `npm run check:i18n`   | Verify English & Hindi locale parity                                   |
| `npm run env:check`    | Verify all code env vars are documented in `.env.example` files        |
| `npm run check`        | Run all checks: format, i18n, lint, typecheck, server tests, and build |

---

## Project Structure

```text
campusly/
├── client/                 # React + Vite PWA frontend
├── server/                 # Express + Prisma modular API
├── docs/                   # Deployment & I18N documentation
├── scripts/                # Monorepo verification scripts
├── .github/workflows/      # CI pipeline
├── docker-compose.yml      # Production Postgres, Redis, server, client
├── CHANGELOG.md            # Release & module changelog
├── CONTRIBUTING.md         # Git flow, PR rules, module ownership
└── MODULE_TEMPLATE.md      # Step-by-step guide to add a new module
```
