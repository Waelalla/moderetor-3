# Modeditor — نظام المدريتور

## Overview

A standalone Arabic RTL management system for moderators. Tracks employees, sessions, tasks, assignments, mistakes, leaderboards, and monthly reports. Features JWT-based auth, push notifications, and a full admin panel.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **API framework**: Express 5
- **Database**: PostgreSQL (raw `pg` pool — all tables prefixed `mod_`)
- **Auth**: JWT (`MOD_JWT_SECRET`)
- **Push Notifications**: web-push (VAPID)
- **Build**: esbuild (ESM bundle)
- **Frontend**: React + Vite + Tailwind CSS

## Workspace Packages

| Package | Path | Purpose |
|---|---|---|
| `@workspace/api-server` | `artifacts/api-server` | Express API + static file server |
| `@workspace/modeditor` | `artifacts/modeditor` | React/Vite frontend |
| `@workspace/db` | `lib/db` | PostgreSQL pool (`pg`) |

## Workflows

- **API Server** — `PORT=8080 pnpm --filter @workspace/api-server run dev`
- **Modeditor** — `PORT=5000 BASE_PATH=/ pnpm --filter @workspace/modeditor run dev`

## Database Tables (auto-created on startup)

All tables are created by `initModeditorTables()` in `artifacts/api-server/src/routes/modeditor.ts`:

- `mod_users` — system users (admin / employee roles)
- `mod_employees` — employee records (JSONB)
- `mod_sessions` — work sessions per employee/date
- `mod_reports` — daily reports
- `mod_monthly_reports` — monthly aggregated reports
- `mod_assignments` — task assignments per employee/date
- `mod_task_templates` — reusable task types
- `mod_mistakes` — recorded mistakes per employee
- `mod_attendance` — clock-in/out records
- `mod_comment_sessions` — comment session tracking
- `mod_push_subscriptions` — web push subscriptions
- `mod_settings` — global system settings (JSONB)
- `mod_employee_of_month` — monthly recognition records

## API Routes

All routes under `/api/modeditor/` — defined in `artifacts/api-server/src/routes/modeditor.ts`.

## Default Credentials

- Admin: `admin` / `123`

## Key Commands

- `pnpm --filter @workspace/api-server run build` — build API server
- `pnpm --filter @workspace/api-server run dev` — run API server (dev)
- `pnpm --filter @workspace/modeditor run build` — build frontend

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string (auto-provisioned by Replit)
- `MOD_JWT_SECRET` — JWT secret for modeditor auth
- `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` — for push notifications
- `PORT` — server port (default 8080)

## Architecture Notes

- The API server serves the modeditor frontend static files from `artifacts/modeditor/dist/public/` at root `/`
- `__dirname` is injected via esbuild banner in `artifacts/api-server/build.mjs`
- Frontend path resolved as `path.resolve(__dirname, "../../modeditor/dist/public")`
- All modeditor DB tables use raw `pool.query()` — no Drizzle ORM needed

## User Preferences

- All UI is in Arabic with RTL layout
- Keep everything minimal — only modeditor code, no other sub-systems
