# Test report

Generated on 2026-12-13 from a real run of both suites (commands below). Nothing here is hand-edited.

| | Backend | Frontend |
|---|---|---|
| Runner | Jest 30 + ts-jest + supertest | Vitest 5 + Testing Library + MSW |
| Test files | 19 | 11 |
| Tests | 279 passed, 0 failed | 141 passed, 0 failed |
| Statement coverage | 97.57% | 96.10% |
| Branch coverage | 91.30% | 89.56% |
| Function coverage | 100% | 100% |
| Line coverage | 98.29% | 97.47% |

**Environment:** Node v24.19.0, PostgreSQL 16 (real database, no in-memory substitute), Linux.

## How to reproduce

```bash
# Backend (needs PostgreSQL and TEST_DATABASE_URL, see the README)
cd backend && npm run test:coverage

# Frontend
cd frontend && npm run test:coverage
```

The backend suite runs serially (`maxWorkers: 1`) because its suites share one real test database. Before any test runs, a global setup checks that `TEST_DATABASE_URL` is set, reachable, not the same database as `DATABASE_URL`, and named like a test database; otherwise the run stops with one clear message.

## Backend

```
Test Suites: 19 passed, 19 total
Tests:       279 passed, 279 total
Snapshots:   0 total
Time:        10.098 s
```

Test files:

| Test file | Passed | Total |
|---|---|---|
| `tests/app.test.ts` | 2 | 2 |
| `tests/auth/auth.api.test.ts` | 11 | 11 |
| `tests/auth/authService.test.ts` | 14 | 14 |
| `tests/auth/pgUserRepository.test.ts` | 7 | 7 |
| `tests/bookings/bookingService.test.ts` | 23 | 23 |
| `tests/bookings/bookings.api.test.ts` | 29 | 29 |
| `tests/bookings/pgBookingRepository.test.ts` | 22 | 22 |
| `tests/db/schema.test.ts` | 15 | 15 |
| `tests/errorHandling.test.ts` | 3 | 3 |
| `tests/errors.test.ts` | 6 | 6 |
| `tests/events/eventSearch.test.ts` | 15 | 15 |
| `tests/events/eventService.test.ts` | 33 | 33 |
| `tests/events/events.api.test.ts` | 35 | 35 |
| `tests/events/pgEventRepository.test.ts` | 24 | 24 |
| `tests/helpers/testDatabase.test.ts` | 13 | 13 |
| `tests/middleware/authMiddleware.test.ts` | 11 | 11 |
| `tests/security/passwordHasher.test.ts` | 4 | 4 |
| `tests/security/tokenService.test.ts` | 6 | 6 |
| `tests/users/seedAdmin.test.ts` | 6 | 6 |

Coverage:

```
-------------------------|---------|----------|---------|---------|-------------------
File                     | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------------|---------|----------|---------|---------|-------------------
All files                |   97.57 |     91.3 |     100 |   98.29 |                   
 src                     |     100 |    33.33 |     100 |     100 |                   
  app.ts                 |     100 |      100 |     100 |     100 |                   
  compositionRoot.ts     |     100 |      100 |     100 |     100 |                   
  errors.ts              |     100 |    33.33 |     100 |     100 | 27,41             
 src/db                  |   90.47 |      100 |     100 |   89.74 |                   
  migrate.ts             |    93.1 |      100 |     100 |    92.3 | 44-45             
  transaction.ts         |      80 |      100 |     100 |      80 | 19-20             
  uuid.ts                |     100 |      100 |     100 |     100 |                   
 src/middleware          |     100 |      100 |     100 |     100 |                   
  authenticate.ts        |     100 |      100 |     100 |     100 |                   
  errorHandler.ts        |     100 |      100 |     100 |     100 |                   
  requireRole.ts         |     100 |      100 |     100 |     100 |                   
 src/modules             |     100 |      100 |     100 |     100 |                   
  validation.ts          |     100 |      100 |     100 |     100 |                   
 src/modules/auth        |     100 |      100 |     100 |     100 |                   
  authRoutes.ts          |     100 |      100 |     100 |     100 |                   
  authSchemas.ts         |     100 |      100 |     100 |     100 |                   
  authService.ts         |     100 |      100 |     100 |     100 |                   
 src/modules/bookings    |   97.72 |    91.89 |     100 |     100 |                   
  bookingRoutes.ts       |   93.75 |       50 |     100 |     100 | 9                 
  bookingSchemas.ts      |     100 |      100 |     100 |     100 |                   
  bookingService.ts      |     100 |    93.33 |     100 |     100 | 74                
  pgBookingRepository.ts |   97.61 |       95 |     100 |     100 | 119               
 src/modules/events      |   98.15 |    91.89 |     100 |   99.26 |                   
  eventRoutes.ts         |     100 |      100 |     100 |     100 |                   
  eventSchemas.ts        |    97.5 |    91.66 |     100 |     100 | 90,118            
  eventService.ts        |     100 |      100 |     100 |     100 |                   
  pgEventRepository.ts   |   97.33 |    89.47 |     100 |   98.18 | 170               
 src/modules/users       |   96.15 |     87.5 |     100 |      96 |                   
  pgUserRepository.ts    |   92.85 |       75 |     100 |   92.85 | 48                
  seedAdmin.ts           |     100 |      100 |     100 |     100 |                   
 src/security            |   95.23 |       80 |     100 |   95.23 |                   
  passwordHasher.ts      |     100 |        0 |     100 |     100 | 12                
  tokenService.ts        |   93.75 |    88.88 |     100 |   93.75 | 46                
-------------------------|---------|----------|---------|---------|-------------------
```

## Frontend

```
Test Files  11 passed (11)
Tests  141 passed (141)
Duration  7.93s (tests 52%, environment 31%, import 7%, setup 7%, worker 2%, transform 1%)
```

Test files:

| Test file | Passed | Total |
|---|---|---|
| `src/App.test.tsx` | 1 | 1 |
| `src/api/client.test.ts` | 13 | 13 |
| `src/auth/AuthContext.test.tsx` | 13 | 13 |
| `src/auth/session.test.ts` | 9 | 9 |
| `src/lib/format.test.ts` | 7 | 7 |
| `src/pages/AdminPage.test.tsx` | 30 | 30 |
| `src/pages/EventsPage.test.tsx` | 27 | 27 |
| `src/pages/LoginPage.test.tsx` | 6 | 6 |
| `src/pages/MyBookingsPage.test.tsx` | 15 | 15 |
| `src/pages/RegisterPage.test.tsx` | 6 | 6 |
| `src/routes.test.tsx` | 14 | 14 |

Coverage:

```
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
-------------------|---------|----------|---------|---------|-------------------
All files          |    96.1 |    89.56 |     100 |   97.47 |                   
 src               |   91.66 |     87.5 |     100 |    90.9 |                   
  forms.ts         |      90 |     87.5 |     100 |   88.88 | 23                
 src/api           |     100 |    96.15 |     100 |     100 |                   
  client.ts        |     100 |    96.15 |     100 |     100 | 89                
 src/auth          |   98.07 |    96.77 |     100 |   97.77 |                   
  session.ts       |   96.15 |    94.44 |     100 |   95.83 | 34                
 src/components    |   92.47 |    87.41 |     100 |   93.97 |                   
  ...atsDialog.tsx |     100 |     87.5 |     100 |     100 | 54                
  ...ingDialog.tsx |     100 |     92.3 |     100 |     100 | 51                
  ...irmDialog.tsx |     100 |       75 |     100 |     100 | 45                
  ...ormDialog.tsx |   96.29 |    94.59 |     100 |     100 | 76,78             
  Modal.tsx        |      52 |    38.09 |     100 |      50 | 34-43             
 src/pages         |   97.94 |    88.49 |     100 |     100 |                   
  AdminPage.tsx    |   97.91 |    91.42 |     100 |     100 | 44-49             
  EventsPage.tsx   |   96.87 |     90.9 |     100 |     100 | 51-58,62-67       
  ...kingsPage.tsx |    97.5 |       80 |     100 |     100 | 30-35,57-58,128   
 src/routes        |   94.44 |    83.33 |     100 |     100 |                   
  guards.tsx       |   94.44 |    83.33 |     100 |     100 | 23,38             
-------------------|---------|----------|---------|---------|-------------------
```

## Reading the numbers

- Backend lines that are not covered are defensive paths: the rollback branch in the transaction helper and the migration runner, the default-message constructors of the error classes, and an unreachable 401 guard in the booking routes.
- The frontend's uncovered branches are mostly fallback messages for unexpected non-API errors.
- Concurrency behaviour (no overselling, tickets returned exactly once) is tested against the real database with simultaneous requests, not mocked.
