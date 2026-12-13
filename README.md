# Evently: Event Ticket Booking System

A full-stack event ticket booking app built test-first for the Incubyte "TDD Kata: Event Ticket Booking System" assessment.

People can browse upcoming events, search and filter them, book a chosen number of tickets and cancel bookings. Admins can create, edit and delete events and add seats.

- **Backend:** Node.js, TypeScript, Express 5, PostgreSQL, JWT authentication
- **Frontend:** React 19, TypeScript, Tailwind CSS 4, React Router, Vite
- **Tests:** 420 automated tests (279 backend, 141 frontend), about 97% statement coverage. See the [test report](docs/test-report.md).

## Contents

1. [Screenshots](#screenshots)
2. [Features](#features)
3. [Getting started](#getting-started)
4. [Running the tests](#running-the-tests)
5. [API reference](#api-reference)
6. [Business rules and where they are enforced](#business-rules-and-where-they-are-enforced)
7. [Architecture and design decisions](#architecture-and-design-decisions)
8. [Security notes and known limitations](#security-notes-and-known-limitations)
9. [Test report](#test-report)
10. [How this was built (TDD and Git)](#how-this-was-built-tdd-and-git)
11. [My AI Usage](#my-ai-usage)

## Screenshots

| | |
|---|---|
| ![Sign in](docs/screenshots/sign-in.png) **Sign in** | ![Register](docs/screenshots/register.png) **Create an account** |
| ![Events dashboard](docs/screenshots/events.png) 

| ![Booking dialog](docs/screenshots/book.png) **Booking dialog** | ![My bookings](docs/screenshots/my-bookings.png) **My bookings** |
| ![Admin](docs/screenshots/admin.png) **Admin: manage events** | ![Mobile](docs/screenshots/mobile.png) **Mobile layout** |

## Features

**For everyone who signs in**
- Register and sign in; the session survives a page refresh and expires with the token.
- Dashboard of upcoming events shown as tickets (date, venue, category, price, seats left).
- Search by name, venue, category, date range and price range.
- Book any number of tickets up to the seats available, with a live total. The Book button is disabled when an event is sold out or has started.
- "My bookings" lists every booking, newest first. Cancel is offered only while the event has not started, after a confirmation.

**For admins**
- Table of all events, including ones that have already started.
- Create and edit events (edits send only what changed, so a started event can still be corrected).
- Add seats, and delete events (a soft delete: bookings are kept).

## Getting started

### Prerequisites

- **Node.js**: developed and tested on Node 24.19. Other recent LTS versions are expected to work but have not been tested.
- **npm**
- **PostgreSQL**: developed and tested on PostgreSQL 16. The schema uses `gen_random_uuid()`, which is built in from PostgreSQL 13. A real database is required; there is no in-memory mode.

### 1. Create two databases

One for development and one dedicated to the test suite.

```bash
createdb event_booking
createdb event_booking_test
```

> **Warning:** the test suite drops and recreates the `public` schema of the database in `TEST_DATABASE_URL` before it runs. Never point `TEST_DATABASE_URL` at a database that holds data you care about.
>
> As a safeguard, the run refuses to start unless `TEST_DATABASE_URL` is set, reachable, **not** the same database as `DATABASE_URL`, and has a name containing "test". If it is misconfigured you get one clear message instead of a wall of failures.

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
```

Edit `.env` and fill in real values. `.env` is git-ignored; never commit it.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Development database, e.g. `postgres://USER:PASSWORD@localhost:5432/event_booking` |
| `TEST_DATABASE_URL` | for tests | Dedicated test database (wiped by the tests) |
| `JWT_SECRET` | yes | At least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `PORT` | no | Default `3000` |
| `JWT_EXPIRES_IN_SECONDS` | no | Token lifetime, default `3600` |
| `BCRYPT_COST` | no | Password hashing cost, default `10` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | Used only by `npm run seed:admin` |
| `ADMIN_NAME` | no | Default `Administrator` |

### 3. Install, migrate and create the first admin

```bash
npm install
npm run migrate        # applies migrations/*.sql
npm run seed:admin     # reads ADMIN_EMAIL / ADMIN_PASSWORD from .env
```

Registration can never create an admin, by design. `seed:admin` is the only way to get one. It is idempotent, never overwrites an existing password and never promotes an existing regular user.

### 4. Run the backend

```bash
npm run dev            # http://localhost:3000, restarts on change
```

For a production-style run: `npm run build && npm start`.

### 5. Run the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

The Vite dev server proxies `/api` to `http://localhost:3000`, so the browser sees a single origin and the backend needs no CORS configuration in development.

Frontend settings (optional, build-time):

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API origin if the frontend is not served from the same origin as the API. The backend would then need CORS enabled. |
| `VITE_CURRENCY` | ISO 4217 code used to format prices. Default `USD`. |

Open http://localhost:5173, create an account, or sign in with the admin you seeded to see the **Admin** area.

## Running the tests

```bash
# Backend: needs PostgreSQL and TEST_DATABASE_URL
cd backend
npm test                  # 279 tests
npm run test:coverage

# Frontend
cd frontend
npm test                  # 141 tests
npm run test:coverage
npm run typecheck
```

The backend suites share one real database, so they run serially (`maxWorkers: 1`). The frontend tests mock the network with MSW; unmocked requests fail the test.

## API reference

All endpoints are under `/api`. Request and response bodies are JSON. Errors have the shape `{ "error": "message" }`, plus `"details": { "field": "message" }` for validation errors (HTTP 400).

Protected endpoints need `Authorization: Bearer <token>`.

| Method and path | Access | Description |
|---|---|---|
| `POST /api/auth/register` | public | `{ name, email, password }` creates a regular user. Returns `201 { token, user }`. |
| `POST /api/auth/login` | public | `{ email, password }`. Returns `200 { token, user }`. |
| `GET /api/events` | signed in | Upcoming (not yet started) events, earliest first. |
| `GET /api/events/search` | signed in | Query: `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`. Includes events that have started. |
| `POST /api/events` | admin | Create an event. `201`. |
| `PUT /api/events/:id` | admin | Partial update. Seats cannot be changed here. |
| `DELETE /api/events/:id` | admin | Soft delete. `204`. |
| `POST /api/events/:id/add-seats` | admin | `{ "seats": 50 }` |
| `POST /api/events/:id/book` | signed in | `{ "tickets": 2 }`. `201` with the booking. |
| `GET /api/bookings/me` | signed in | The caller's bookings, newest first, each with a server-computed `cancellable` flag. |
| `POST /api/bookings/:id/cancel` | owner | Cancels the booking and returns its tickets to the event. |

Status codes used: `400` validation, `401` missing or invalid token, `403` forbidden, `404` not found, `409` conflict (duplicate event code or email, event already started, already cancelled).

Event fields: `id`, `eventCode`, `name`, `venue`, `category`, `eventDate` (ISO 8601), `ticketPrice`, `seatsAvailable`.

## Business rules and where they are enforced

| Rule from the brief | Enforcement |
|---|---|
| Unique event code | Case-insensitive partial unique index in PostgreSQL (live events only), mapped to `409` |
| Ticket count: whole number, at least 1, not above seats available | Input validation (zod), then re-checked inside the booking transaction under a row lock; rejected requests change nothing |
| No booking of past events | Checked inside the booking transaction: an event whose start time is at or before the current time is rejected with `409` |
| Booking record: user, event, tickets, total price (price at the time x tickets), booked at, status | `bookings` table; the total is computed in exact `NUMERIC` arithmetic in SQL |
| Cancellation: owner only, before the event starts, not twice, tickets returned | Transaction with a row lock on the booking; tickets are returned exactly once even if two cancellations race |
| Seats never negative | `CHECK (seats_available >= 0)` as a last line of defence |

## Architecture and design decisions

```
backend/
  migrations/            plain SQL, applied in order by a small transactional runner
  src/
    app.ts               builds the Express app (no listener, so tests can drive it)
    compositionRoot.ts   the one place where concrete classes are wired together
    modules/
      auth/  users/  events/  bookings/
        *Routes.ts       thin HTTP handlers
        *Service.ts      use cases and validation; depends only on interfaces
        *Repository.ts   persistence interface
        Pg*Repository.ts PostgreSQL implementation (bind parameters only)
    middleware/          authenticate, requireRole, central error handler
    security/            password hashing and JWT behind interfaces
    db/                  pool, migrations, transactions
frontend/
  src/
    api/                 typed fetch client (token, errors, auto sign-out on 401)
    auth/                session storage and AuthProvider
    components/          Ticket, Modal, dialogs, cards, form fields
    pages/               one file per screen
    routes/              route guards (protected, admin, guest)
```

Key decisions:

- **Layers and SOLID.** Routes call services, services call repository interfaces. Concrete classes are chosen in one composition root, so services are unit-tested with fakes and repositories are tested against the real database.
- **Rules are decided where they can be atomic.** Booking and cancelling run in a transaction that holds a row lock, so two people booking the last seat cannot both succeed. This is tested with simultaneous requests against PostgreSQL.
- **Money is never a float.** Prices are `NUMERIC(10,2)` and totals are computed in SQL.
- **Soft delete for events.** Deleting hides an event but keeps bookings and history intact, and frees its code for reuse. Foreign keys use `RESTRICT`, so bookings can never vanish.
- **Registration cannot create admins.** A client-supplied role is ignored; the first admin comes from `npm run seed:admin`.
- **Bearer token in `localStorage`.** Chosen for simplicity and because it matches the brief's "token-based authentication". See the trade-off below.
- **The server decides `cancellable`.** The frontend never recomputes whether a booking can be cancelled, so the browser's clock cannot disagree with the server's.
- **Pages never trust the UI for access.** The admin area is hidden from non-admins, but every admin endpoint also enforces the role on the server.
- **Design.** The visual idea comes from the subject: events are rendered as perforated tickets. Palette (ultraviolet and marigold on cool paper) and type (Bricolage Grotesque and Figtree, self-hosted) are defined as Tailwind tokens in `frontend/src/index.css`.

## Security notes and known limitations

- **`localStorage` token.** A script injected through cross-site scripting could read the token. React escapes output by default and the app never renders raw HTML. Tokens expire after one hour by default. An `httpOnly` cookie would remove this exposure but needs a logout endpoint, CSRF protection and CORS changes, which was out of scope.
- **Tokens are not checked against the user table.** A token stays valid until it expires even if the account were deleted. There is no feature to delete users today, so this is not reachable yet.
- **Login timing.** An unknown email returns slightly faster than a wrong password because no hash comparison runs. The messages are identical.
- **No rate limiting** on login or registration.
- **No CORS** in the backend. In development the Vite proxy makes it unnecessary; in production serve both behind one origin (for example one reverse proxy) or add CORS.
- **Not deployed.** The app has only been run locally. When deploying, use a staging environment first.
- Dependencies: `npm audit` reports moderate findings in development-only tooling (Jest's `minimatch`). They do not ship in the runtime build.
- Prices have no currency in the API; the frontend formats them in `VITE_CURRENCY`.
- The UI was verified with automated tests and a production build; cross-browser visual QA is manual.

## Test report

See [docs/test-report.md](docs/test-report.md) for the full results with per-file test counts and coverage tables.

| | Backend | Frontend |
|---|---|---|
| Tests | 279 passed | 141 passed |
| Statement coverage | 97.57% | 96.10% |

## How this was built (TDD and Git)

Every behaviour was built red, green, refactor:

1. A commit that adds **failing tests** (`test: ...`), run to confirm they fail for the right reason.
2. A commit with the **minimum code to make them pass** (`feat: ...`).
3. **Refactors** in their own commits (`refactor: ...`), with the suite green before and after.

```bash
git log --oneline            # read the story from the bottom up
git log --oneline --grep '^test:'
```

The order was: project scaffold, database schema and migrations, errors, password hashing and JWT, authentication, middleware, events (service, repository, search, routes), bookings (service, repository, routes), admin seeding, then the frontend (API client, auth state, routing, events dashboard, bookings, admin).

## My AI Usage

> **Draft for the author to review and edit.** This section is required to be accurate and in my own words. The facts below describe how the work was done; the reflection must be replaced with my own.

### Tools used

- **Claude Code** (Anthropic's coding agent, running in the VS Code extension) with the model **Claude Sonnet 5.5**. It was the only AI tool used for the code in this repository.

### How I used it

- **Planning and design:** reading the brief, choosing the stack, designing the database schema and the layering (routes, services, repositories) before any code.
- **Writing tests first:** each module started with a request for failing tests, which were run to confirm the failure before any implementation was written.
- **Implementation:** minimal code to pass each set of tests, then refactors.
- **Review and debugging:** it caught several of its own mistakes during the work, for example an `async` method that threw synchronously, a library option that was renamed in a newer major version (found by the type checker), and a bug where a rejected search filter wiped the displayed list (found by re-reading the code, then pinned with a failing test).
- **Verification:** contract checks of the real API against the frontend types, concurrency tests against real PostgreSQL, and coverage and test reports generated from real runs.
- **Documentation:** this README and the test report were drafted with it.

### How I worked with it

- Work arrived in small red and green steps. I reviewed each change and made every commit myself.
- Commits made with AI help carry a `Co-Authored-By` trailer for the assistant.
- The complete AI chat history is in the [`prompts/`](prompts/) folder, unedited.

### Reflection

<!-- Replace this block with your own reflection. Questions worth answering honestly:
     - What did the AI do well, and where did you have to correct or overrule it?
     - What decisions did you make yourself (for example the localStorage token, soft delete)?
     - What did you learn about TDD, concurrency or the stack by reviewing its work?
     - What would you do differently, and what are you not fully confident about? -->

_To be written by the author._
