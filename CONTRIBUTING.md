# Contributing to Campusly

Welcome! With 20+ developers working in parallel, following these rules keeps modules isolated and prevents merge conflicts.

## Branching Strategy

- **`main`** — Production-ready releases only. Protected; no direct commits.
- **`develop`** — Integration branch for completed features. All feature PRs target `develop`.
- **`feature/<module>-<short-desc>`** — Feature branches created from `develop` (e.g., `feature/timetable-crud`, `feature/attendance-qr`).
- **`fix/<module>-<short-desc>`** — Bug fixes branched from `develop`.

```bash
git checkout develop
git pull origin develop
git checkout -b feature/<module>-<short-desc>
```

## Commit Message Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<scope>): <short imperative summary>
```

- **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`
- **Scopes:** module or area name (`auth`, `notices`, `timetable`, `attendance`, `client`, `docker`, `deps`)
- **Examples:**
  - `feat(notices): add pinned notice filter`
  - `fix(auth): revoke refresh token on logout`
  - `docs(contributing): assign timetable team`

## Pull Request Rules

1. **Stay in your module:** Only modify files inside your assigned backend module (`server/src/modules/<module>/`) and frontend feature (`client/src/features/<module>/`).
2. **Shared files:** Avoid editing shared files (`schema.prisma`, `modules/index.ts`, `App.tsx`, `Sidebar.tsx`) unless coordinated; keep changes to a single registration line when needed.
3. **Checks must pass:** Before opening a PR, run from root:
   ```bash
   npm run format:check
   npm run lint
   npm run typecheck
   npm run build
   ```
4. **PR Requirements:**
   - Target `develop` (never `main` directly).
   - Keep PRs small and scoped to one module/task.
   - Include a brief summary, test/verification notes, and screenshots for UI changes.
   - Require at least **1 peer review** (and module lead approval for shared-file changes).
   - Squash and merge once CI passes.

## How to Add a Module

Follow [MODULE_TEMPLATE.md](./MODULE_TEMPLATE.md) so every backend module and frontend feature uses the exact same structure.

## Definition of Done for a Module

Before marking a module complete or opening a PR, verify every item below:

- [ ] **Auth & RBAC:** All non-public endpoints use `authenticate` and `requireRole(...)`; `npm run check:endpoints` passes.
- [ ] **Validation:** All inputs (`body`, `query`, `params`) are validated with Zod schemas returning `400` on invalid input.
- [ ] **Unit Tests:** Service business logic is covered in `server/src/modules/<module>/<module>.service.test.ts`.
- [ ] **Integration Tests:** API integration tests cover 401, 403, 400, CRUD, ownership, capacity/concurrency rules, and privacy rules against `campusly_test`.
- [ ] **E2E & Accessibility:** Critical user journeys are covered in `e2e/` with zero critical `axe` accessibility violations.
- [ ] **i18n & Checks:** Both `en` and `hi` locale keys are in sync (`npm run check:i18n`), and `npm run check` passes cleanly.
- [ ] **Documentation:** New routes have OpenAPI JSDoc annotations and `docs/TESTING.md` is updated if new seeded roles/data are added.

## Module Ownership

Fill in your team name in the **Owner Team** column before starting work.

| Module               | Phase   | Backend Path                       | Frontend Path                       | Owner Team             |
| -------------------- | ------- | ---------------------------------- | ----------------------------------- | ---------------------- |
| `auth`               | Phase 1 | `server/src/modules/auth`          | `client/src/features/auth`          |                        |
| `notices`            | Phase 1 | `server/src/modules/notices`       | `client/src/features/notices`       |                        |
| `timetable`          | Phase 1 | `server/src/modules/timetable`     | `client/src/features/timetable`     |                        |
| `attendance`         | Phase 1 | `server/src/modules/attendance`    | `client/src/features/attendance`    |                        |
| `profiles` / `admin` | Phase 1 | `server/src/modules/admin`         | `client/src/features/admin`         |                        |
| `assignments`        | Phase 2 | `server/src/modules/assignments`   | `client/src/features/assignments`   |                        |
| `notes`              | Phase 2 | `server/src/modules/notes`         | `client/src/features/notes`         |                        |
| `doubts` (Forum)     | Phase 2 | `server/src/modules/doubts`        | `client/src/features/doubts`        |                        |
| `exams` (Results)    | Phase 2 | `server/src/modules/exams`         | `client/src/features/exams`         | Exams/Fees/ID          |
| `events` (Clubs)     | Phase 2 | `server/src/modules/events`        | `client/src/features/events`        |                        |
| `lost-found`         | Phase 2 | `server/src/modules/lost-found`    | `client/src/features/lost-found`    |                        |
| `canteen`            | Phase 2 | `server/src/modules/canteen`       | `client/src/features/canteen`       |                        |
| `library`            | Phase 2 | `server/src/modules/library`       | `client/src/features/library`       |                        |
| `chat`               | Phase 2 | `server/src/modules/chat`          | `client/src/features/chat`          |                        |
| `notifications`      | Phase 2 | `server/src/modules/notifications` | `client/src/features/notifications` |                        |
| `hostel`             | Phase 3 | `server/src/modules/hostel`        | `client/src/features/hostel`        |                        |
| `placements`         | Phase 3 | `server/src/modules/placements`    | `client/src/features/placements`    | Placements             |
| `resume`             | Phase 3 | `server/src/modules/resumes`       | `client/src/features/resumes`       | Resume                 |
| `interviews`         | Phase 3 | `server/src/modules/interviews`    | `client/src/features/interviews`    | Rach                   |
| `alumni`             | Phase 3 | `server/src/modules/alumni`        | `client/src/features/alumni`        | Rach                   |
| `marketplace`        | Phase 3 | `server/src/modules/marketplace`   | `client/src/features/marketplace`   | Aditya                 |
| `carpooling`         | Phase 3 | `server/src/modules/carpool`       | `client/src/features/carpool`       | Aditya                 |
| `feedback`           | Phase 3 | `server/src/modules/feedback`      | `client/src/features/feedback`      | Feedback/Wellbeing/Map |
| `counselling`        | Phase 3 | `server/src/modules/counselling`   | `client/src/features/counselling`   | Feedback/Wellbeing/Map |
| `campusmap`          | Phase 3 | `server/src/modules/campusmap`     | `client/src/features/campusmap`     | Feedback/Wellbeing/Map |
| `ai-faq`             | Phase 4 | `server/src/modules/ai-faq`        | `client/src/features/ai-faq`        |                        |
| `analytics`          | Phase 4 | `server/src/modules/analytics`     | `client/src/features/analytics`     |                        |
| `fees`               | Phase 4 | `server/src/modules/fees`          | `client/src/features/fees`          | Exams/Fees/ID          |
| `digital-id`         | Phase 4 | `server/src/modules/idcard`        | `client/src/features/idcard`        | Exams/Fees/ID          |
| `forum`              | Phase 4 | `server/src/modules/forum`         | `client/src/features/forum`         | Study/Forum/Notes      |
| `studygroups`        | Phase 4 | `server/src/modules/studygroups`   | `client/src/features/studygroups`   | Study/Forum/Notes      |
| `peernotes`          | Phase 4 | `server/src/modules/peernotes`     | `client/src/features/peernotes`     | Study/Forum/Notes      |
