# Changelog

All notable changes and integrated modules in Campusly are documented here.

## [0.2.0] - 2026-12-29 (Post-Merge Integration & Release Readiness)

### Newly Integrated Modules (PRs #16–#20)

- **Hostel Management (`hostel`, `outpass`, `hostelcomplaints`, `mess`):** Expanded room allotment, applications, blocks, clearance, CSV export, QR-signed outpass with public parent confirmation (`/outpass/parent-confirm`), complaints with timelines/photo uploads/SLA stats, weekly mess menu/skips/ratings/issues, `SECURITY` role, and `Gender` enum.
- **LMS-Lite (`materials`, `coursehub`, `assignments`):** Course materials repository, Course Hub overview, and extended assignments policy/similarity checks.
- **Peer Academics (`forum`, `studygroups`, `peernotes`):** Q&A Forum with moderation and reputation, Study Groups with real-time Socket.IO room messaging, and Peer Notes sharing/leaderboards/reports; `MODERATOR` role.
- **Sports, Gym & Health (`sports`, `tournaments`, `gym`, `health`):** Sports facility booking/QR check-in/equipment loans, tournaments & leaderboards, gym memberships/live occupancy/workouts, confidential health appointments/visit records/audit logs/QR leave certificates (`/health/verify`); `SPORTS_STAFF` and `DOCTOR` roles.
- **Transport, Visitors & Gate (`transport`, `visitors`, `gate`):** Bus routes/stops/passes/live Socket.IO tracking/incidents, pre-registered & walk-in visitor passes/blacklist/retention anonymization, vehicle registration/parking/inside-campus log/campus alert banner; `TRANSPORT_MANAGER` and `BUS_DRIVER` roles.

### Integration & Release Fixes

- **Navigation & Mobile UX:** Added missing `/materials` and `/coursehub` links to `Sidebar.tsx` (with EN/HI `nav.json` translations) and added `overflow-y-auto` to `<nav>` so all 40+ links scroll cleanly on mobile and short viewports.
- **Scheduled Jobs:** Added idempotency guard to `startSportsMaintenanceCron()` in `sports.service.ts` to prevent duplicate intervals.
- **Security & Privacy Hardening:** Added CSV formula injection neutralization in `visitors.service.ts` (`exportVisitorsCsv`), expanded `chatbot.safety.ts` cross-user guard to cover `health`/`medical`/`diagnosis`/`prescription`/`visitor` queries, and aligned Socket.IO CORS origin parsing in `socket.ts` with the comma-separated `CLIENT_URL` list in `index.ts`.
- **Code Quality & Docs:** Resolved the remaining ESLint `react-hooks/exhaustive-deps` warning in `SportsPage.tsx`, added all 15 seeded role credentials to `README.md`, and added `docs/ARCHITECTURE.md`.

## [0.1.0] - 2026-12-27 (Integration & Release Readiness)

### Release Hardening & Integration Fixes

- **Database & Migrations:** Added `migration_lock.toml`, baseline `20261220000000_init` migration, and `20261227233000_add_library_hostel_and_indexes` migration so all 12 migrations apply linearly from an empty database. Added list-endpoint composite indexes for `User`, `Club`, `CanteenOrder`, `HostelComplaint`, `HostelOutpass`, `HostelRoomChangeRequest`, and `MentorshipRequest`.
- **Seed Coverage:** Added `LIBRARIAN` (`librarian@campusly.local`) and `WARDEN` (`warden@campusly.local`) demo accounts plus Library and Hostel seed data so all 9 `Role` enum roles are seeded idempotently.
- **Auth & Security:** Enabled `/api/v1/users/session` and `/api/v1/auth/login` alias in production mode, enforced `isActive` and `tokenVersion` revocation in `authenticate` middleware, added `helmet`, CORS origin validation, `2mb` JSON body limit, global + endpoint-specific Redis/memory rate limiting, and production secret guards for Digital ID and Fee mock signatures.
- **Module Fixes:** Fixed `library.service.ts` `renewBook` `AppError` 400 status codes, added ownership/staff check on `hostel.service.ts` `addComplaintComment`, added missing Zod validation on hostel query filters and chatbot conversation creation, batched `chat.service.ts` course conversation sync to remove N+1 loop queries, and fixed client ESLint warnings and `/overview-directory` module completeness.
- **Deployment & CI:** Updated `server/Dockerfile`, `client/Dockerfile` (Nginx + SPA + API/WebSocket proxy), `docker-compose.yml` for production mode, enhanced `/health` with DB/Redis readiness, updated CI workflow to execute `npm run check`, and added `docs/DEPLOYMENT.md` and `CHANGELOG.md`.

### Integrated Feature Modules

#### Phase 1 — Core Academics & Administration

- `timetable`: Weekly schedule grid, today/upcoming views, room/teacher conflict detection (`server/src/modules/timetable`, `client/src/features/timetable`).
- `attendance`: Live QR/code sessions, geofencing support, Socket.IO roster updates, <75% warnings, CSV export (`server/src/modules/attendance`, `client/src/features/attendance`).
- `users` / `profile`: Profile editing, role-specific fields, password change, logout-all revocation, public campus directory (`server/src/modules/users`, `client/src/features/profile`).
- `admin`: User CRUD, bulk CSV import, department/course/enrollment management, audit logs (`server/src/modules/admin`, `client/src/features/admin`).

#### Phase 2 — Academics Core, Campus Life & Real-Time Communication

- `assignments`: Creation, attachments, late-submission policy, student submissions, grading (`server/src/modules/assignments`, `client/src/features/assignments`).
- `notes`: Study note uploads, course/semester filters, ratings, bookmarks, moderation reports (`server/src/modules/notes`, `client/src/features/notes`).
- `doubts`: Q&A forum, upvotes, threaded comments, teacher verification, real-time notifications (`server/src/modules/doubts`, `client/src/features/doubts`).
- `clubs`: Student clubs, memberships, club leader management, announcements (`server/src/modules/clubs`, `client/src/features/clubs`).
- `events`: List/calendar views, capacity & auto-waitlist promotion, check-ins, CSV export (`server/src/modules/events`, `client/src/features/events`).
- `lostfound`: Lost/found item reports with multi-photo upload, private claims, moderation, expiry (`server/src/modules/lostfound`, `client/src/features/lostfound`).
- `canteen`: Daily menu, pickup slots, stock limits, live order queue, sales summary (`server/src/modules/canteen`, `client/src/features/canteen`).
- `notifications`: Centralized `notify()` dispatcher, in-app bell + toasts, per-type preferences, Web Push VAPID support (`server/src/modules/notifications`, `client/src/features/notifications`).
- `chat`: Direct, group, and auto-synced course chats, Redis online presence, typing indicators, attachments (`server/src/modules/chat`, `client/src/features/chat`).

#### Phase 3 — Student Services & Community

- `library`: Book catalogue, reservations, waitlists, book issue/return/renewal, overdue fine tracking, CSV export (`server/src/modules/library`, `client/src/features/library`).
- `hostel`: Hostels, floors/rooms/beds, student allocation, room changes, complaints, outpasses, visitors, mess menu (`server/src/modules/hostel`, `client/src/features/hostel`).
- `placements`: Company directory, eligible job/internship drives, applications, bookmarks, officer console, CSV export (`server/src/modules/placements`, `client/src/features/placements`).
- `resumes`: Multi-template ATS resume builder, live completeness score, duplication, print/PDF export (`server/src/modules/resumes`, `client/src/features/resumes`).
- `interviews`: Mentor availability slots, student booking/rescheduling, structured feedback & progress tracking (`server/src/modules/interviews`, `client/src/features/interviews`).
- `alumni`: Verified alumni directory, mentorship requests with auto-chat creation, referral & career tips feed (`server/src/modules/alumni`, `client/src/features/alumni`).
- `marketplace`: Student buy/sell/giveaway listings, photos, wishlist, seller ratings, moderation & bans (`server/src/modules/marketplace`, `client/src/features/marketplace`).
- `carpool`: Campus ride sharing, seat requests, women-only filter, block/report safety controls, ratings (`server/src/modules/carpool`, `client/src/features/carpool`).
- `feedback`: Anonymous complaints with random tracking codes, committee triage, harassment isolation, anonymous course evaluations (`server/src/modules/feedback`, `client/src/features/feedback`).
- `counselling`: Confidential counsellor booking, private session notes, weekly mood check-ins, crisis helplines (`server/src/modules/counselling`, `client/src/features/counselling`).
- `campusmap`: Interactive Leaflet/OpenStreetMap campus map, category filters, distance & directions (`server/src/modules/campusmap`, `client/src/features/campusmap`).

#### Phase 4 — Exams, Finance, Digital ID & Cross-Cutting Intelligence

- `exams`: Clash-free exam scheduling, marks entry & bulk CSV upload, SGPA/CGPA, PDF marksheets, re-evaluation workflow (`server/src/modules/exams`, `client/src/features/exams`).
- `fees`: Fee structures (integer paise), late fines, test-mode payments, idempotent verification, PDF receipts, defaulter CSV (`server/src/modules/fees`, `client/src/features/fees`).
- `idcard`: Offline-cached digital campus ID, signed HMAC QR tokens, camera scanner, public `/id-verify`, PDF/PNG export (`server/src/modules/idcard`, `client/src/features/idcard`).
- `chatbot`: Bilingual EN/HI campus AI assistant, FAQ knowledge base, grounded tool context, rate/daily limits (`server/src/modules/chatbot`, `client/src/features/chatbot`).
- `analytics`: Privacy-preserving institutional metrics with minimum group threshold (`>= 5`) and CSV exports (`server/src/modules/analytics`, `client/src/features/analytics`).
- `dashboard`: Personalised drag/reorderable role widgets, global debounced search, EN/HI i18n, offline PWA caching & queue (`server/src/modules/dashboard`, `client/src/features/dashboard`).
