# Mawrid HR (مورد) — Project Context

> Living document. Updated at the end of every milestone.
> Last updated: 2026-12-20 — All 7 milestones done; Android app tested on an emulator, bugs fixed, split APKs

## 1. Product

**Mawrid HR / مورد** is an independent HR management platform: a web admin dashboard,
an Android employee/manager app (Flutter), one REST API and one PostgreSQL database.
The feature set was inspired by the public marketing pages of jisr.net. It has its own
name, colours and UI. No Jisr code, branding or assets are used.

### Reference research (what was actually accessed)
Pages fetched successfully (public marketing pages only, no login):
`/ar`, `/en`, `/en/human-resource-management`, `/en/attendance-management`,
`/en/payroll-management`, `/en/ats-system`, `/en/employee-performance-management`, `/en/pricing`.

Not accessed: the product itself (signin.jisr.net needs an account), the Arabic product
sub-pages, compliance, integrations and feature-list pages, and the Zendesk knowledge base.
The marketing pages show no real screens, approval chains or role matrix. Those parts of the
design below are our own assumptions.

### Feature inventory (from the public pages)
| Module | Features seen on the site | In MVP? |
|---|---|---|
| Core HR | Employee profiles, org chart, departments, multi-entity, custom groups, onboarding/offboarding | Yes (except multi-entity, dynamic groups) |
| Attendance | Mobile punch with geo-fence, biometric devices, shifts and templates, late/early policies, overtime, punch correction | Yes: punch, schedule, late, absence, reports. Later: geofence, shifts, corrections |
| Leave | Leave requests in the app, Saudi leave types (sick, maternity, Hajj…) | Yes |
| Payroll | Pay runs, fixed/variable pay, allowances, deductions, payslips, WPS/Mudad, GOSI, EOS | Yes: components, runs, payslips. Later: GOSI, WPS file, EOS |
| Self-service | Mobile app: punch, leave, payslips, requests, notifications | Yes |
| Workflows | Conditional approval routing | Yes, single level: direct manager, then HR fallback |
| Recruitment (ATS) | Hiring requests, pipeline, CV parsing, career page | Later |
| Performance | Cycles, 360 feedback, calibration | Later |
| Spend | Expenses, travel | Out of scope |
| Gov. integrations | Mudad, GOSI, Muqeem, Qiwa | Out of scope (needs official API access) |

### Assumptions (please confirm or correct)
- Region: Saudi Arabia. Currency SAR, work week Sun–Thu, Arabic primary, English secondary.
- One company (single tenant) for the MVP.
- Leave approval: the employee's direct manager approves. If there is no manager, HR approves.
- Payroll: net = basic + allowances − deductions. No GOSI/tax rules in the MVP.
- File storage for documents: local disk in development, S3-compatible storage later.

## 2. Technology stack
| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js 20+ · TypeScript · Express 5 | One language with the web app, large ecosystem, easy to run on Windows |
| ORM / DB | Prisma 6 · PostgreSQL 16 | Type-safe queries, versioned migrations, relational data with real constraints |
| Validation | Zod | One schema for runtime validation and types |
| Auth | JWT access token (15 min) + rotating refresh token (hashed in DB), bcrypt passwords | Works for both web and mobile, refresh tokens can be revoked |
| Web dashboard | React + Vite + TypeScript, TanStack Query, react-i18next | Fast SPA, simple RTL support (Milestone 4) |
| Mobile | Flutter 3.50 (Android) · material_ui · Dio · Riverpod 3 · go_router · flutter_secure_storage · shared_preferences · intl · geolocator | Native app, RTL built in |
| Tests | Vitest + Supertest against a real Postgres test database | Tests the real SQL, not mocks |
| Dev infra | docker-compose (Postgres) | Same database on Windows, macOS and Linux |

## 3. Architecture
```
 ┌───────────────┐   ┌──────────────────┐
 │ Web dashboard │   │ Android (Flutter)│
 │ React (HR,    │   │ Employee/Manager │
 │ Admin, Mgr)   │   │                  │
 └──────┬────────┘   └────────┬─────────┘
        │  HTTPS JSON /api/v1 │  Bearer JWT
        └──────────┬──────────┘
           ┌───────▼────────┐
           │ Express API    │  auth → RBAC → zod validation → service → Prisma
           │ (modules/*)    │  audit log + notifications created inside services
           └───────┬────────┘
           ┌───────▼────────┐
           │ PostgreSQL 16  │
           └────────────────┘
```

### Roles and permissions (RBAC)
| Permission | ADMIN | HR | MANAGER | EMPLOYEE |
|---|---|---|---|---|
| Manage users & roles | ✔ | | | |
| Manage departments/positions | ✔ | ✔ | | |
| Read all employees / write employees | ✔ | ✔ | team only (read) | self only (read) |
| Attendance: own punch | ✔ | ✔ | ✔ | ✔ |
| Attendance: view all / configure | ✔ | ✔ | team (view) | |
| Leave: request own | ✔ | ✔ | ✔ | ✔ |
| Leave: approve | ✔ | ✔ | direct reports | |
| Leave types/policies | ✔ | ✔ | | |
| Payroll: run/approve | ✔ | ✔ | | |
| Payslips: own | ✔ | ✔ | ✔ | ✔ |
| Reports | ✔ | ✔ | team | |

Permissions live in `backend/src/auth/rbac.ts`. "Team" and "self" scoping is done in the services.

### API (base `/api/v1`)
| Area | Endpoints | Status |
|---|---|---|
| Health | `GET /health` | ✅ M1 |
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password` | ✅ M1 |
| Departments | `GET/POST /departments`, `GET/PATCH/DELETE /departments/:id` | ✅ M1 |
| Positions | `GET/POST /positions`, `PATCH/DELETE /positions/:id` | ✅ M1 |
| Employees | `GET /employees` (search, filter, paging), `POST /employees`, `GET/PATCH /employees/:id`, `POST /employees/:id/status`, `GET /employees/:id/team` | ✅ M1 |
| Users | `GET /users`, `POST /users`, `PATCH /users/:id` (role, active) | ✅ M1 |
| Attendance | `GET /attendance/today`, `POST /attendance/check-in`, `POST /attendance/check-out`, `GET /attendance/me`, `GET /attendance`, `GET /attendance/report`, `PUT /attendance/records`, `GET/POST /attendance/schedules`, `PATCH /attendance/schedules/:id` | ✅ M2 |
| Leave | `GET/POST /leave/types`, `PATCH /leave/types/:id`, `GET /leave/balances/me`, `GET/PUT /leave/balances/:employeeId`, `POST /leave/requests`, `GET /leave/requests?scope=mine\|approvals\|all`, `GET /leave/requests/:id`, `POST /leave/requests/:id/approve\|reject\|cancel` | ✅ M2 |
| Payroll | `GET /payroll/salaries`, `GET/PUT /payroll/salary/:employeeId`, `GET/POST /payroll/runs`, `GET/DELETE /payroll/runs/:id`, `POST /payroll/runs/:id/regenerate\|approve\|mark-paid`, `GET /payslips/me`, `GET /payslips/:id` | ✅ M3 |
| Notifications | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` | ✅ M2 |
| Dashboard | `GET /dashboard/hr`, `GET /dashboard/manager`, `GET /dashboard/me` | ✅ M3 |

### Database
Full schema: `backend/prisma/schema.prisma`. Tables: `User`, `RefreshToken`, `Department`,
`Position`, `Employee`, `EmployeeDocument`, `WorkSchedule`, `AttendanceRecord`, `LeaveType`,
`LeaveBalance`, `LeaveRequest`, `SalaryStructure`, `SalaryComponent`, `PayrollRun`, `Payslip`,
`Notification`, `AuditLog`. The whole MVP schema is created in Milestone 1 so later milestones
add logic without breaking the data model.

## 4. Folder structure
```
mawrid-hr/
├── PROJECT_CONTEXT.md
├── docker-compose.yml          # Postgres for development
├── backend/                    # Express + Prisma API
│   ├── prisma/  schema.prisma, migrations/, seed.ts
│   ├── src/
│   │   ├── config/env.ts       # env validation (zod)
│   │   ├── lib/                # prisma client, errors, jwt, password, audit
│   │   ├── auth/rbac.ts        # roles → permissions
│   │   ├── middleware/         # authenticate, authorize, validate, errors
│   │   ├── modules/<area>/     # routes.ts (+ service.ts / schemas.ts)
│   │   ├── app.ts              # express app (no listen)
│   │   └── server.ts           # entry point
│   └── tests/                  # vitest + supertest
├── web/                        # React + Vite dashboard
│   └── src/ lib/ (api, auth, types, format), i18n/ (ar, en), components/, pages/
└── mobile/                     # Flutter app (Android, com.mawrid.hr)
    ├── lib/ core/ (api client, storage, providers), l10n/, ui/, screens/, router.dart, main.dart
    ├── test/                   # refresh logic, RTL home, leave form
    └── android/                # manifest, network security config, signing (key.properties)
```

## 5. Milestones
| # | Milestone | Status |
|---|---|---|
| 1 | Backend foundation: project, DB schema, auth, RBAC, departments, positions, employees, users, seed, tests | ✅ Done |
| 2 | Attendance, leave, notifications and approvals APIs | ✅ Done |
| 3 | Payroll and payslips, dashboard/report endpoints | ✅ Done |
| 4 | Web dashboard (React): login, HR dashboard, employees, attendance, leave, payroll, settings, AR/EN | ✅ Done |
| 5 | Flutter Android app: login, home, punch, leave, profile, payslips, notifications, manager approvals | ✅ Done |
| 6 | End-to-end testing, RTL checks, bug fixes | ✅ Done |
| 7 | APK: app ID, signing, debug + release builds, install guide | ✅ Done |

## 6. Completed work log
### Milestone 1 — 2026-12-20
- Backend project (TypeScript, Express 5, Prisma 6), env validation, security middleware
  (helmet, CORS allow-list, rate limit on login), central error handler.
- Full MVP Prisma schema and first migration.
- Auth: login, refresh-token rotation, logout, me, change-password.
- RBAC with 4 roles, plus self/team scoping in the employees service.
- CRUD for departments, positions, employees (with status changes for onboarding/offboarding), users.
- Audit log on write actions.
- Seed script with demo company data (passwords come from `SEED_DEFAULT_PASSWORD`).
- Integration tests (Vitest + Supertest) against a separate test database.

### Milestones 2–3 — 2026-12-20
- Attendance (punch, lateness vs schedule in `COMPANY_TZ`, reports with absence detection, HR corrections, schedules).
- Leave (types, yearly balances created on demand, working-day counting, overlap/balance checks,
  manager or HR approval, no self-approval, cancellation with refund).
- Notifications for late arrival, leave requested/approved/rejected and payslip release.
- Payroll (salary + components, monthly runs prorated for joiners/leavers, unpaid-leave deduction
  at (basic+allowances)/30 per day, draft → approved → paid), self-service payslips, dashboards.
- 52 integration tests passing (`npm test` in `backend/`). A pinned test clock (`src/lib/clock.ts`) makes time-based tests deterministic.

### Milestone 4 — 2026-12-20
- React 19 + Vite + TanStack Query + i18next. Arabic (RTL, default) and English (LTR), switched live.
- Pages: login, role-based dashboard (HR / manager / employee), employees list + create/edit + detail
  (profile, team, leave balances, salary, status changes), my attendance with punch, team attendance
  (daily + summary report with CSV export), my leave + request form, approvals inbox, payroll runs
  + run detail + salaries editor, payslip view (printable), organization (departments/positions),
  settings (leave types, work schedules), users & roles, notifications, profile (password, language).
- Navigation and routes are filtered by the permissions returned from `/auth/me`.
- Checked in the browser: HR login, dashboard and employee list render in Arabic RTL with live data, no console errors.

### Milestone 5 — 2026-12-20
- Flutter app in `mobile/` (Flutter 3.50.3, Dart 3.14). Application ID `com.mawrid.hr`, label "Mawrid" / "مورد".
- Screens: login (with language toggle and "Server address" sheet), home (`/dashboard/me` with punch card,
  annual balance, last payslip, unread count, pending requests), my attendance (summary + records),
  leave (balances, request form, my requests with cancel), payslips list + detail, notifications
  (mark one / all read), profile (info, language, change password, server address, logout),
  and for managers/HR: approvals inbox (approve, reject with reason) and team today (`/dashboard/manager`).
- Every data screen has loading, error-with-retry and empty states, plus pull-to-refresh.
- Auth: tokens in `flutter_secure_storage`. On a 401 the Dio client refreshes once (single flight for
  concurrent requests), stores the rotated pair and retries; if refresh fails the user is signed out.
- Language: Arabic RTL default, English LTR. Saved on the device and sent to `PATCH /auth/me`.
  On login the account's `preferredLocale` is applied.
- Server address: default from `--dart-define=API_URL=...` (fallback `http://10.0.2.2:4000`), changeable
  in the app (login screen and profile), with a connection test against `/health`.
- Punch sends `source: MOBILE`; location (geolocator) is attached only when the user allows it.
- Cleartext HTTP allowed via `network_security_config.xml` for local testing (production must use HTTPS).

### Milestone 6 — 2026-12-20 (testing)
- `flutter analyze`: no issues. `flutter test`: 16 tests pass —
  API client (bearer token, refresh on 401 + retry, one shared refresh for concurrent 401s,
  refresh failure → tokens cleared + signed out, login 401 does not trigger refresh, network errors),
  home screen RTL in Arabic / LTR in English + error-with-retry, leave form validation (unit + widget),
  server address normalising.
- Bug found by the tests and fixed: Arabic needed Cupertino localizations too
  (`GlobalMaterialLocalizations.delegates`).
- Backend: `npm test` 52/52 pass (no backend changes).
- End-to-end against the running local API (26 checks, all pass): employee login, refresh rotation and
  reuse rejection, `PATCH /auth/me` locale, check-in (`source: MOBILE`, with location) / duplicate
  refused / check-out, attendance history, leave request, manager sees the LEAVE_REQUESTED
  notification and the request in the approvals inbox, team today, self-approval refused (403),
  manager approves, double decision refused (409), employee gets LEAVE_APPROVED, mark read / read all,
  balance updated, cancel of the future approved leave, payslip access rules.
- On-device testing was done later the same day (see "On-device test" below).

### Milestone 7 — 2026-12-20 (APK)
- Android SDK: platform-tools, platforms;android-36 (Gradle also added android-35), build-tools 36.0.0,
  NDK 28.2.13676358, CMake 3.22.1. Licenses accepted with the product owner's explicit consent.
- `flutter build apk --debug` → `mobile/build/app/outputs/flutter-apk/app-debug.apk` (174.6 MB, all ABIs + JIT).
- `flutter build apk --release` → `mobile/build/app/outputs/flutter-apk/app-release.apk` (56.8 MB).
  Verified: package `com.mawrid.hr`, version 1.0.0 (1), label "Mawrid" / "مورد", compile/target SDK 36,
  permissions INTERNET + location. Signed with the **debug key** because `android/key.properties`
  does not exist yet (see README "Release signing").
- APKs are build outputs and are not committed to git.

### On-device test — 2026-12-20 (Android emulator)
- Emulator: Android 16 (API 36, `google_apis` x86_64 image, Pixel 6 profile, AVD `mawrid_api36`),
  emulator 37.3.10, windowed with `-gpu host` (Intel UHD 630). The universal `app-release.apk` and the
  `app-x86_64-release.apk` split were installed with `adb`, against the real local API at `http://10.0.2.2:4000`.
  Driven with `adb shell input`, checked with `adb exec-out screencap` screenshots (each one read for RTL
  layout, clipped text and overflow) and `adb logcat`. No crashes in logcat.
- Walked through as **employee**: login (Arabic RTL), home dashboard, check-in with location **denied**,
  check-out with location **allowed** (lat/lng stored in the database after the fix below), my attendance,
  leave request (type, date pickers, reason) + cancel, payslip list + detail, notifications (mark one / all
  read, badge clears), profile (Arabic ↔ English switch, server address sheet: test OK, wrong port shows
  the error), logout. As **manager**: home links, approvals inbox (approved one request, rejected one with
  a reason — the employee then saw both and the reason), team today, notifications.
- Emulator problem (not an app bug): on this Linux machine the headless and software-GPU modes
  (`-no-window`, `-gpu swiftshader_indirect`, `-gpu guest`) crashed the emulator in
  `libgfxstream_backend.so` (SIGILL/SIGSEGV) when Flutter drew its first frame. The windowed `-gpu host`
  mode works. Documented in the README.
- **Bugs found and fixed** (`flutter analyze` clean, `flutter test` 22 tests pass, 6 new):
  1. Punch never carried a location: Google's fused provider opened its "Location Accuracy" dialog on
     every punch and the 8 s fix timed out behind it. Now uses the platform LocationManager
     (`forceLocationManager`) with a last-known-position fallback (`lib/core/location.dart`, test added).
  2. Tabs showed stale data forever (they stay alive in an IndexedStack): a released payslip did not
     appear until the app was restarted. Each tab now reloads its data when selected (`router.dart`, test).
  3. Empty and error states could not be pulled to refresh and sat in the top corner instead of the
     centre. `AsyncBody` now takes `onRefresh` and centres them (`ui/widgets.dart`, test).
  4. Login screen: "Server address: http://…" was forced LTR, so in Arabic the label and URL swapped
     sides. Now only the URL is isolated as LTR. The same fix for the "use default" button in the sheet.
  5. Profile: email, employee number and server URL were left-aligned on the Arabic screen.
  6. Server sheet kept showing "Connected" after the address was edited (stale test result).
  7. "1 days" in English; Arabic day counts now use يوم / يومان / أيام / يومًا (`Fmt.days`, test).
  8. One-day leave showed "24 Dec – 24 Dec"; now one date (`Fmt.dateRange`, test).
  9. Check-in button almost invisible while busy (default disabled colours on the teal card).
  10. Reject dialog: the reason field now gets focus; team-today rows put punch times on their own line.
- Dev database left tidy: test leave requests cancelled (one stays REJECTED — the API has no way to
  remove a decided request), the temporary Nov 2026 payroll run used to test payslips was deleted with
  its notifications, and the test punches were removed. Leave notifications from the test remain.

### APKs after the fixes — 2026-12-20
`flutter build apk --release --split-per-abi` (sizes as Flutter reports them, 1 MB = 10^6 bytes):
`app-armeabi-v7a-release.apk` 17.9 MB, `app-arm64-v8a-release.apk` 20.0 MB, `app-x86_64-release.apk`
21.3 MB (version codes 1001 / 2001 / 4001). Universal `app-release.apk` 56.9 MB. All in
`mobile/build/app/outputs/flutter-apk/`, all still signed with the **debug key** (the product owner chose
not to create a release keystore yet). `app-debug.apk` there is from before these fixes.

## 7. Decisions
- Money uses `Decimal(12,2)`, never floats.
- Dates for attendance/leave are stored as `DATE` (no time zone); punches are `timestamptz`.
  Company time zone comes from env `COMPANY_TZ` (default `Asia/Riyadh`).
- Refresh tokens are random 48-byte strings. Only their SHA-256 hash is stored. They rotate on each use.
- Bilingual data fields (`nameEn`/`nameAr`) for lookups. UI strings live in the clients.
- Web keeps the access token in memory and the refresh token in localStorage (simple for the MVP).
  Hardening option for production: move the refresh token to an httpOnly cookie.
- Payroll does not yet include GOSI, end-of-service or overtime. Those are listed as future work.
- Mobile uses `package:material_ui` instead of the deprecated `package:flutter/material.dart` (Flutter 3.47+).
- Mobile UI strings live in `mobile/lib/l10n/strings.dart` (a small map, same wording as the web) instead
  of ARB code generation, to keep the build simple.
- Riverpod's automatic retry is turned off: each screen shows its own retry button.
- After a password change the app signs out, because the API revokes every refresh token.

## 8. Remaining work / open questions
- On-device test on a **real phone** (done on an emulator only). Worth checking there: GPS fix time
  indoors, the location permission flow, and small screens (tested on a 1080×2400 Pixel 6 profile).
- Create a real release keystore (`keytool`) and `android/key.properties` before distributing outside
  testing — the product owner decided not to create it yet (2026-12-20). Steps are in the README.
- Production: HTTPS for the API, disable cleartext in the app, `--dart-define=API_URL=https://...`.
- App Bundle for Google Play (`flutter build appbundle --release`) once there is a release key.
  Split APKs per CPU type are done (see §6).
- Small things seen on the device and left as they are: approving a leave has no confirmation dialog;
  the date picker header uses Arabic-Indic digits while the rest of the app uses Latin digits;
  notification texts come from the API as fixed strings (e.g. ISO dates).
- Later features: geofenced punch, shifts, punch corrections, push notifications (FCM), document uploads,
  GOSI / WPS / end-of-service in payroll, ATS and performance modules.
- Need from the product owner: confirm the assumptions in §1, and screenshots of real HR
  screens if you want closer workflows.
