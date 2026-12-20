# Mawrid HR · مورد

An open HR management platform: employee records, attendance, leave, payroll, and
self-service. It has a web dashboard for HR/admins and an Android app (Flutter) for
employees and managers. Both use one REST API and one PostgreSQL database.

> Status: **Milestones 1–4 of 7 done** (backend + web dashboard). See [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)
> for the architecture, database design, API list and roadmap.

| Part | Folder | Status |
|---|---|---|
| REST API (Node.js, TypeScript, Express, Prisma) | `backend/` | ✅ Auth, RBAC, employees, attendance, leave, payroll, notifications, dashboards |
| Web dashboard (React) | `web/` | ✅ All HR / manager / employee screens, Arabic + English |
| Android app (Flutter) | `mobile/` | Milestone 5 |

## Run the backend locally

Requirements: **Node.js 20+** and **Docker Desktop** (for PostgreSQL), or your own PostgreSQL 16.

```bash
# 1. Start PostgreSQL on port 5433
docker compose up -d

# 2. Install and configure
cd backend
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Edit `backend/.env`:
- Set `JWT_ACCESS_SECRET` to a long random value. Generate one with
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- Set `SEED_DEFAULT_PASSWORD` (the password for the demo users).

```bash
# 3. Create tables, load demo data, start the API
npx prisma migrate deploy
npm run db:seed
npm run dev                 # → http://localhost:4000/api/v1/health
```

Demo logins (password = your `SEED_DEFAULT_PASSWORD`):

| Role | Email |
|---|---|
| Admin | admin@mawrid.local |
| HR | hr@mawrid.local |
| Manager | manager@mawrid.local |
| Employee | employee@mawrid.local |

## Run the web dashboard

```bash
cd web
npm install
npm run dev                 # → http://localhost:5173 (proxies /api to localhost:4000)
```

For a production build: `npm run build`, then serve `web/dist/`. Set `VITE_API_URL` to the
API origin, and add that web origin to the API's `CORS_ORIGINS`.

### Tests

```bash
cd backend
npm test
```

The tests use the separate database in `TEST_DATABASE_URL`. Its name must end in `_test`,
because the suite empties every table in it.

### Try the API

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"hr@mawrid.local","password":"<SEED_DEFAULT_PASSWORD>"}'
# then: curl http://localhost:4000/api/v1/employees -H "Authorization: Bearer <accessToken>"
```

## Security notes
- Secrets come only from environment variables. `.env` is git-ignored.
- Passwords are hashed with bcrypt. Refresh tokens are stored hashed and rotate on each use,
  and a reused token revokes the whole session.
- Role-based permissions live in `backend/src/auth/rbac.ts`. Managers only see their direct
  reports, and employees only see themselves.

## Disclaimer
This is an independent project. Its feature set was inspired by public descriptions of HR
platforms used in Saudi Arabia. It is not affiliated with any vendor and contains no
third-party code or branding.
