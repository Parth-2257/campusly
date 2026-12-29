# PR: Add Automated QA, API Integration, Security, Load & Playwright E2E Test Suite

## Summary

Adds a comprehensive automated regression-protection suite for Campusly across all 45 backend modules and critical frontend journeys, without changing product features:

- **Test Database & Safeguard:** Added `postgres-test` Docker Compose profile (`port 5433`), `server/src/test/dbGuard.ts` (refuses destructive resets on `NODE_ENV=production`, non-`*_test` DBs, or remote hosts), `server/scripts/reset-test-db.ts`, and `server/src/app.ts` (`createApp()` without listening).
- **API Integration & Security Tests (94 tests across 7 files):**
  - `auth-and-rbac-all-modules.test.ts` (69 tests): 401 unauthenticated, 403 RBAC across all restricted roles, Zod 400 validation across all 45 modules.
  - `academics.integration.test.ts`, `campus-life.integration.test.ts`, `hostel-and-ops.integration.test.ts`, `community-and-career.integration.test.ts`, `wellbeing-and-privacy.integration.test.ts`: CRUD, ownership, capacity limits, no double booking, one-vote-per-user, status transitions, idempotent fee payment, and privacy isolation (anonymous feedback, confidential counselling, health records, visitors).
  - `security.test.ts` (4 tests): Helmet headers, CORS origin blocking, login rate limiting, oversized/wrong-type upload rejection, SQLi/XSS input safety.
- **Endpoint Auth Coverage Script:** `server/scripts/check-endpoint-coverage.ts` inspects all 667 registered Express routes (659 authenticated, 8 allow-listed public).
- **Playwright E2E & Accessibility (11 specs across 3 files):** Covers login/logout/expiry, dashboard/timetable/notes, counselling booking/cancel, test-mode fee payment & receipt, forum Q&A + study group create/join, assignment create/submit/grade, warden outpass approval, EN/HI language switch, offline banner & cached navigation, mobile viewport (`390x844`), and `axe-core` critical a11y audit.
- **Load Smoke Test:** `server/scripts/load-test.ts` (`autocannon` smoke profile with p95 < 500ms, > 20 rps, 0 errors).
- **CI & Docs:** Updated `.github/workflows/ci.yml` (verify, `api-integration`, and `e2e` jobs with PR `@smoke` + nightly full E2E + artifact upload on failure), added `docs/TESTING.md` and "Definition of done for a module" in `CONTRIBUTING.md`.

## Verification

- `npm run check`: PASS (Prettier, i18n, ESLint, TypeScript, 43/43 unit test files / 228 tests, client & server build)
- `npm run test:api`: PASS (7/7 integration & security files / 94 tests, 667/667 endpoint auth coverage)
- `npm run test:load`: PASS (all 5 smoke targets within thresholds)
- `npx playwright test`: PASS (11/11 specs across 3 consecutive runs: 24.6s, 25.0s, 25.8s)
