# Testing Guide — Campusly

This guide explains how to run every test suite locally, how to add tests when building a new module, what test accounts and data are seeded, and how to debug Playwright failures using traces.

---

## 1. Test Database Setup & Safeguard

All integration and E2E tests run against a **dedicated test database** (`campusly_test`), never your development database (`campusly_db`).

### Environment Variable

Set `TEST_DATABASE_URL` in your shell or `.env.test` (ignored by Git):

```bash
TEST_DATABASE_URL=postgresql://campusly:change_me_local_dev@localhost:5432/campusly_test?schema=public
```

If you use Docker Compose, you can spin up an isolated ephemeral Postgres test container on port `5433`:

```bash
docker compose --profile test up -d postgres-test
export TEST_DATABASE_URL=postgresql://campusly:change_me_local_dev@localhost:5433/campusly_test?schema=public
```

### Reset & Seed

```bash
npm run test:db:reset
```

> [!CAUTION]
> `server/scripts/reset-test-db.ts` and `server/src/test/dbGuard.ts` enforce a strict safeguard: destructive resets **refuse to run** if `NODE_ENV=production`, if the database name does not end with `_test` or `-test`, or if the host is not local.

---

## 2. Running the Suites Locally

| Suite                             | Command                       | What it runs                                                                                                          |
| --------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Full static + unit check          | `npm run check`               | Prettier, i18n check, ESLint, TypeScript typecheck, server unit tests, production build                               |
| Server unit tests (mocked DB)     | `npm test --workspace=server` | `server/src/modules/**/*.test.ts` (43 files)                                                                          |
| Server API integration + security | `npm run test:api`            | Resets & seeds test DB, runs `server/src/test/{integration,security}/**/*.test.ts`, runs endpoint auth coverage check |
| Endpoint auth coverage check      | `npm run check:endpoints`     | Inspects all Express routes and fails if any non-allowlisted route lacks `authenticate` middleware                    |
| Playwright E2E (full)             | `npm run test:e2e`            | Starts test server (`:4001`) + Vite client (`:5173`) against `campusly_test` and runs all specs in `e2e/`             |
| Playwright E2E (PR smoke)         | `npm run test:e2e:smoke`      | Runs `@smoke`-tagged E2E tests (auth, dashboard, i18n, mobile, axe a11y)                                              |
| Smoke load test                   | `npm run test:load`           | Runs `autocannon` against `/health`, `/auth/login`, `/dashboard/summary`, `/timetable`, `/notes`                      |
| Everything                        | `npm run test:all`            | Runs unit, API integration, full E2E, and load smoke sequentially                                                     |

---

## 3. Seeded Test Accounts

All seeded accounts share the password `Campusly@123` (or `SEED_DEFAULT_PASSWORD` if overridden).

| Role                | Email                         | Notes                                       |
| ------------------- | ----------------------------- | ------------------------------------------- |
| `ADMIN`             | `admin@campusly.local`        | Full administrative access                  |
| `TEACHER`           | `anita.sharma@campusly.local` | CSE faculty                                 |
| `TEACHER`           | `rajesh.verma@campusly.local` | Second teacher for cross-user tests         |
| `STUDENT`           | `aarav.patel@campusly.local`  | Primary seeded student                      |
| `STUDENT`           | `meera.nair@campusly.local`   | Second student for ownership/capacity tests |
| `STUDENT`           | `rohan.das@campusly.local`    | Third student for capacity limits           |
| `MODERATOR`         | `moderator@campusly.local`    | Forum & peer-notes moderation               |
| `WARDEN`            | `warden@campusly.local`       | Hostel & outpass approvals                  |
| `COUNSELLOR`        | `counsellor@campusly.local`   | Confidential counselling slots & notes      |
| `DOCTOR`            | `dr.sharma@campusly.local`    | Health centre appointments & certificates   |
| `LIBRARIAN`         | `librarian@campusly.local`    | Library catalog & issues                    |
| `CANTEEN_STAFF`     | `canteen@campusly.local`      | Canteen menu & orders                       |
| `PLACEMENT_OFFICER` | `placement@campusly.local`    | Placements & drives                         |
| `ALUMNI`            | `rohan.kapoor@campusly.local` | Alumni directory & mentorship               |
| `SECURITY`          | `security@campusly.local`     | Visitors & gate logs                        |
| `SPORTS_STAFF`      | `sports.staff@campusly.local` | Sports facilities & gym memberships         |
| `TRANSPORT_MANAGER` | `transport@campusly.local`    | Bus routes, drivers & passes                |
| `BUS_DRIVER`        | `driver@campusly.local`       | Driver shift & location updates             |

---

## 4. Adding Tests for a New Module

### API Integration Test Template

Create `server/src/test/integration/<module>.integration.test.ts` (or add to the appropriate domain suite):

```ts
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getTestApp, loginAs, uniqueSuffix } from '../helpers.js';

const app = getTestApp();

describe('<Module> Integration', () => {
  it('enforces 401 without token and 403 for wrong role', async () => {
    const unauth = await request(app).get('/api/v1/<module>');
    expect(unauth.status).toBe(401);

    const student = await loginAs('STUDENT', app);
    const forbidden = await request(app)
      .post('/api/v1/<module>/admin-only')
      .set('Authorization', student.authHeader);
    expect(forbidden.status).toBe(403);
  });

  it('supports happy-path CRUD, Zod 400 validation, and ownership rules', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const bad = await request(app)
      .post('/api/v1/<module>')
      .set('Authorization', student1.authHeader)
      .send({});
    expect(bad.status).toBe(400);

    const created = await request(app)
      .post('/api/v1/<module>')
      .set('Authorization', student1.authHeader)
      .send({ title: `Item ${uniqueSuffix()}` });
    expect(created.status).toBe(201);

    const forbiddenEdit = await request(app)
      .delete(`/api/v1/<module>/${created.body.data.id}`)
      .set('Authorization', student2.authHeader);
    expect([403, 404]).toContain(forbiddenEdit.status);
  });
});
```

### New Module Test Checklist

- [ ] Register routes in `server/src/modules/index.ts` and verify `npm run check:endpoints` passes (add intentionally public routes to `PUBLIC_ROUTES_ALLOWLIST` in `server/scripts/check-endpoint-coverage.ts` only if required).
- [ ] Add unit tests in `server/src/modules/<module>/<module>.service.test.ts`.
- [ ] Add integration tests covering 401, 403, Zod 400, CRUD, ownership, and module-specific business/privacy rules.
- [ ] Add an E2E spec (or `@smoke` assertion) in `e2e/` if the module introduces a critical user journey.

---

## 5. Debugging E2E Failures with Traces

Playwright is configured with `trace: 'retain-on-failure'` and `screenshot: 'only-on-failure'`.

When a test fails locally or in CI:

1. Download the `playwright-artifacts` zip from the GitHub Actions run (or open `test-results/` locally).
2. Inspect the trace interactively:
   ```bash
   npx playwright show-trace test-results/<test-folder>/trace.zip
   ```
3. Or open the HTML report:
   ```bash
   npx playwright show-report
   ```
