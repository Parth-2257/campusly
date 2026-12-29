# Campusly Architecture Overview

Campusly is a full-stack Progressive Web App (PWA) monorepo organized with npm workspaces:

- `/client`: React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack React Query, Axios, Socket.IO Client, i18next (English & Hindi), `vite-plugin-pwa`.
- `/server`: Node.js 22, Express, TypeScript, Prisma ORM, PostgreSQL 16, Redis 7, Socket.IO, Zod, Helmet, Swagger UI (`/api/docs`).

## 1. High-Level Request & Data Flow

```mermaid
flowchart LR
  Client["Client PWA (React + Vite)"] -->|"HTTPS / REST + Bearer JWT"| API["Express API (/api/v1)"]
  Client <-->|"WebSocket (JWT handshake)"| Socket["Socket.IO Server"]
  API -->|"Middleware: helmet, cors, rateLimit, authenticate, requireRole, validate(Zod)"| Modules["Feature Modules"]
  Modules --> Prisma["Prisma ORM"]
  Prisma --> PG["PostgreSQL 16"]
  Modules --> Redis["Redis 7 (presence, rate limits; in-memory fallback)"]
  Modules --> Notify["Shared Notification Service"]
  Notify --> PG
  Notify --> Socket
  Notify --> WebPush["Web Push (VAPID, optional)"]
```

## 2. Module Layout

Every feature follows the same vertical slice pattern:

- **Backend (`server/src/modules/<module>/`)**:
  - `<module>.routes.ts` — Express router mounting `authenticate`, `requireRole(...)`, `validate(...)` (Zod), and OpenAPI annotations.
  - `<module>.controller.ts` — HTTP request/response handling using `sendSuccess` / `sendError`.
  - `<module>.service.ts` — Business logic, Prisma queries, `AppError` handling, and calls to `notify()`.
  - `<module>.validation.ts` — Zod schemas for `body`, `query`, and `params`.
  - `<module>.service.test.ts` — Vitest unit tests.
- **Frontend (`client/src/features/<module>/`)**:
  - `api.ts` / `<module>.api.ts` — Typed Axios calls.
  - `<Module>Page.tsx` — React page using TanStack Query and shared UI components.

All API routers are mounted under `/api/v1` in `server/src/modules/index.ts`. All client pages are registered in `client/src/App.tsx` and linked from `client/src/components/layout/Sidebar.tsx`.

## 3. Authentication & Roles

- **Login & Tokens:** `/api/v1/auth/login` (alias of `/api/v1/users/session`) verifies credentials with hashed passwords and issues signed JWT access tokens. Token revocation is enforced via `tokenVersion` and `isActive` checks inside `authenticate`.
- **Role-Based Access Control (RBAC):** 15 roles in Prisma `enum Role`:
  `STUDENT`, `TEACHER`, `MODERATOR`, `ADMIN`, `CANTEEN_STAFF`, `LIBRARIAN`, `WARDEN`, `PLACEMENT_OFFICER`, `ALUMNI`, `COUNSELLOR`, `SECURITY`, `SPORTS_STAFF`, `DOCTOR`, `TRANSPORT_MANAGER`, `BUS_DRIVER`.
- **Intentional Public Endpoints:**
  - `GET /health` (database & Redis readiness check)
  - `POST /api/v1/auth/login` / `POST /api/v1/users/session` (rate-limited)
  - `GET /api/v1/idcard/verify` (signed QR verification — no private fields)
  - `GET /api/v1/health/certificates/verify` (signed QR verification — no diagnosis)
  - `GET /api/v1/health/emergency-contacts`
  - `POST /api/v1/outpass/parent-confirm` (rate-limited signed token confirmation)

## 4. Real-Time Communication (Socket.IO)

- Every socket connection is authenticated during handshake via JWT (`authenticateSocket` in `server/src/config/socket.ts`).
- Room authorization is enforced server-side before joining:
  - `user:<userId>` — personal notifications
  - `canteen:staff` — `CANTEEN_STAFF`, `ADMIN`
  - `attendance:<sessionId>` — `TEACHER`, `ADMIN`
  - `chat:<conversationId>` — verified `ConversationMember`
  - `studygroup:<groupId>` — verified `StudyGroupMember`
  - `transport:route:<routeId>` — verified via `canUserTrackRoute()`
- CORS origins match the comma-separated `CLIENT_URL` environment variable.

## 5. Notifications & Scheduled Jobs

- **Shared Notification Service:** Modules dispatch notifications through `server/src/modules/notifications/notifications.service.ts`, persisting records in PostgreSQL, emitting real-time Socket.IO events to `user:<id>`, honoring per-type preferences, and optionally sending Web Push alerts.
- **Privacy Guarantee:** Sensitive modules (`health`, `counselling`, `feedback`) never include medical content or anonymous submitter identities in notifications, analytics, or chatbot context.
- **Scheduled Jobs:** Started once in `server/src/index.ts` with idempotent interval guards:
  - Library overdue/reminders (`startLibraryCron`)
  - Mock interview reminders (`startInterviewReminderCron`)
  - Marketplace listing expiry (`startMarketplaceExpiryCron`)
  - Counselling session reminders (`startCounsellingReminderCron`)
  - Exam reminders (`startExamReminderCron`)
  - Fee reminders (`startFeeReminderCron`)
  - Sports overdue equipment flagging (`startSportsMaintenanceCron`)
  - Visitor record anonymization/retention (`startVisitorRetentionCron`)

## 6. Privacy Boundaries

- **Anonymous Feedback:** Random tracking codes decouple submitter identity; analytics returns aggregate counts only (suppressed when count `< 5`).
- **Counselling:** Private notes scoped to the counsellor and student; analytics returns suppressed aggregate counts only.
- **Health Centre:** Visit records (`diagnosis`, `prescription`) restricted to treating doctor and patient, audit-logged via `MedicalRecordAuditLog`; leave certificates disclose no diagnosis.
- **Visitors:** Pass lists and CSV exports are role-scoped and omit sensitive ID proofs; expired records are anonymized by the retention job.
- **AI Assistant:** `chatbot.safety.ts` blocks prompt injection and cross-user queries (including health, counselling, feedback, and visitor data).
