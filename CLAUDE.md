# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

"Evently", an event ticket booking system built test-first for a TDD kata. Two independent npm projects, each with its own `package.json` (there is no root `package.json`):

- `backend/`: Node + TypeScript, Express 5, PostgreSQL (`pg`, no ORM), JWT auth, zod validation, Jest + supertest.
- `frontend/`: React 19, Tailwind CSS 4, React Router 7, Vite, Vitest + Testing Library + MSW.

[README.md](README.md) has the API reference, the business-rules-to-enforcement table and security notes; read it before changing booking, cancellation or auth behaviour.

## Commands

Run from `backend/` or `frontend/` respectively.

```bash
# backend
npm run dev                # tsx watch src/server.ts (port 3000)
npm run build              # tsc -> dist/
npm run migrate            # apply migrations/*.sql
npm run seed:admin         # create first admin from ADMIN_EMAIL / ADMIN_PASSWORD (registration can never create admins)
npm test                   # jest --runInBand
npx jest tests/bookings/bookingService.test.ts      # one file
npx jest -t "partial test name"                      # one test by name
npm run test:coverage

# frontend
npm run dev                # Vite on 5173, proxies /api -> localhost:3000
npm test                   # vitest run
npx vitest run src/pages/AdminPage.test.tsx          # one file
npm run test:watch
npm run typecheck          # tsc --noEmit (also part of `npm run build`)
```

No linter is configured in either project.

## Test environment gotchas

- Backend tests need a real PostgreSQL. Set `TEST_DATABASE_URL` in `backend/.env` (copy `.env.example`); `DATABASE_URL` and `JWT_SECRET` are needed to run the app itself.
- The suite **drops and recreates the `public` schema** of the test DB. [backend/tests/helpers/testDatabase.ts](backend/tests/helpers/testDatabase.ts) (`assertSafeTestDatabaseUrl`, used by `globalSetup.ts` and `helpers/db.ts`) refuses to run unless the URL is set, differs from `DATABASE_URL`, and has "test" in the database name. Never bypass it.
- Backend suites share one DB, so Jest runs serially (`maxWorkers: 1` / `--runInBand`). Don't enable parallelism.
- Frontend tests force `TZ=UTC` in `src/test/setup.ts` and mock the network with MSW; unmocked requests fail the test. `src/test/render.tsx` (`renderApp`) renders the real providers + routes in a MemoryRouter and can pre-seed a signed-in session.

## Backend architecture

Layered per feature module under `src/modules/{auth,users,events,bookings}`:

`*Routes.ts` (thin HTTP handlers) → `*Service.ts` (use cases, zod validation, business rules; depends only on interfaces) → `*Repository.ts` (interface) ← `Pg*Repository.ts` (PostgreSQL implementation).

- [backend/src/compositionRoot.ts](backend/src/compositionRoot.ts) is the only place concrete classes are wired (`createServices`). A new feature's service must be added to `AppServices` there and mounted in [backend/src/app.ts](backend/src/app.ts). `createApp(services)` returns the Express app without listening, so tests drive it through supertest; `server.ts` is the only file that listens.
- Services take injected deps (including a `clock` function), so unit tests use the fakes in `tests/helpers/fakes.ts`; repositories and API tests run against the real DB (`tests/helpers/app.ts` `createTestApp`, `authHeader(role)` signs tokens without a user lookup).
- Express 5 forwards rejected promises from async handlers to the central error handler (`middleware/errorHandler.ts`); handlers don't use try/catch or `next`. Errors are typed classes in `src/errors.ts` that map to `{ error, details? }` JSON.
- Concurrency-sensitive rules (booking the last seat, cancelling, no booking past events) are enforced **inside a transaction with a row lock** via `db/transaction.ts` `withTransaction`, in the Pg repositories, not in the service. Totals are computed in SQL with `NUMERIC`; never use floats for money.
- Events are soft-deleted (event code uniqueness is a case-insensitive partial unique index over live rows); FKs are `RESTRICT`. Schema lives in plain SQL in `migrations/`, applied by a small transactional runner (`db/migrate.ts`).
- In `eventRoutes.ts`, `/search` must stay registered before `/:id` routes.
- Role checks always happen server-side (`authenticate` then `requireRole('admin')`), regardless of what the UI hides.

## Frontend architecture

- `src/api/client.ts` is a typed fetch wrapper (Bearer token read at send time, normalized `ApiError` with status/details, status 0 for network failure, calls `onUnauthorized` on a 401 that carried a token). `src/api/types.ts` mirrors the backend response shapes.
- `src/auth/` holds the `AuthProvider` and `localStorage` session handling; `src/routes/guards.tsx` implements protected/admin/guest route guards; `AppRoutes.tsx` defines routes separately from `App.tsx` so tests can mount routes in a MemoryRouter.
- The server decides whether a booking is `cancellable`; the UI must not recompute it from the browser clock.
- Prices are formatted in `VITE_CURRENCY` (default USD); `VITE_API_BASE_URL` is only for non-same-origin deployments.
- Design tokens (palette, fonts) are Tailwind theme tokens in `src/index.css`.

## Workflow conventions

- The project is developed strictly red/green/refactor. Commits are split: `test:` (failing tests, confirmed failing), then `feat:` (minimum code to pass), then `refactor:` (suite green before and after). Follow that history style.
- Commits made with AI help carry a `Co-Authored-By` trailer. The `prompts/` folder is for the unedited AI chat history referenced by the README.

## Current state worth knowing

- `backend/src/app.ts` now has `app.use(cors())` (uncommitted), while the README still says the backend has no CORS. Reconcile the README if that change stays.
- The README's test counts (279 backend / 141 frontend) and `docs/test-report.md` are point-in-time figures and may drift.
