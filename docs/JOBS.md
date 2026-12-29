# Scheduled Jobs & Real-Time Scaling

Campusly runs background maintenance and reminder jobs inside the server process via `registerScheduledJob` ([server/src/utils/jobRunner.util.ts](../server/src/utils/jobRunner.util.ts)).

## Multi-Instance Safety

1. **Distributed Redis Lock (`SET NX PX`)**: Every job tick acquires `campusly:lock:cron:<job-name>` in Redis (default TTL `CRON_LOCK_TTL_MS=55000`) and releases it via an atomic Lua script when finished. If multiple server replicas run concurrently, only the instance that acquires the lock executes the tick; others log `skipped_locked` and increment `campusly_cron_job_runs_total{status="skipped_locked"}`.
2. **Dedicated Single-Runner Option**: Set `RUN_CRON_JOBS=false` on web-only replicas and keep `RUN_CRON_JOBS=true` on a single designated worker/primary replica.
3. **Graceful Shutdown**: On `SIGTERM` or `SIGINT`, `stopAllScheduledJobs()` clears all timers before disconnecting Prisma and Redis.

## Registered Jobs

| Job Name                | Module        | Function                           | Default Interval         | Enable Flag                | Interval Override Env          | Purpose                                                                                           |
| ----------------------- | ------------- | ---------------------------------- | ------------------------ | -------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `library-maintenance`   | `library`     | `runLibraryScheduledJobs`          | 15 min (`900000` ms)     | `CRON_LIBRARY_ENABLED`     | `CRON_LIBRARY_INTERVAL_MS`     | Expires stale holds, updates overdue book issues, and applies daily fines                         |
| `interview-reminders`   | `interviews`  | `sendUpcomingInterviewReminders`   | 5 min (`300000` ms)      | `CRON_INTERVIEW_ENABLED`   | `CRON_INTERVIEW_INTERVAL_MS`   | Sends notifications before scheduled mock interviews (`INTERVIEW_REMINDER_MINUTES`)               |
| `marketplace-expiry`    | `marketplace` | `expireOverdueListings`            | 60 min (`3600000` ms)    | `CRON_MARKETPLACE_ENABLED` | `CRON_MARKETPLACE_INTERVAL_MS` | Marks expired marketplace listings as `EXPIRED`                                                   |
| `counselling-reminders` | `counselling` | `sendUpcomingCounsellingReminders` | 5 min (`300000` ms)      | `CRON_COUNSELLING_ENABLED` | `CRON_COUNSELLING_INTERVAL_MS` | Sends generic appointment reminders without leaking topics/notes (`COUNSELLING_REMINDER_MINUTES`) |
| `exam-reminders`        | `exams`       | `dispatchUpcomingExamReminders`    | 60 min (`3600000` ms)    | `CRON_EXAM_ENABLED`        | `CRON_EXAM_INTERVAL_MS`        | Notifies enrolled students 24h before scheduled exams                                             |
| `fee-reminders`         | `fees`        | `dispatchFeeDueReminders`          | 6 hours (`21600000` ms)  | `CRON_FEE_ENABLED`         | `CRON_FEE_INTERVAL_MS`         | Sends upcoming/overdue fee reminders (max once per 24h per fee item)                              |
| `sports-maintenance`    | `sports`      | `flagOverdueEquipment`             | 15 min (`900000` ms)     | `CRON_SPORTS_ENABLED`      | `CRON_SPORTS_INTERVAL_MS`      | Flags overdue sports equipment loans and notifies borrowers                                       |
| `visitor-retention`     | `visitors`    | `runVisitorRetentionCleanup`       | 24 hours (`86400000` ms) | `CRON_VISITOR_ENABLED`     | `CRON_VISITOR_INTERVAL_MS`     | Anonymizes completed/rejected visitor PII older than `VISITOR_RETENTION_DAYS`                     |

> **Test Environment Guard:** `registerScheduledJob` is automatically a no-op when `NODE_ENV=test` or `VITEST` is set.

## Socket.IO Horizontal Scaling

- `server/src/config/socket.ts` attaches `@socket.io/redis-adapter` using dedicated `ioredis` pub/sub clients whenever Redis is reachable, allowing broadcasts (`io.to('user:<id>')`, `chat:<id>`, `attendance:<id>`, `transport:route:<id>`) to span multiple server instances.
- Both `infra/caddy/Caddyfile` and `client/nginx.conf` forward `Upgrade` and `Connection "upgrade"` headers on `/socket.io/` with extended proxy timeouts (`86400s` in Nginx).
