import 'dotenv/config';
import { Pool } from 'pg';
import { runMigrations } from '../../src/db/migrate';
import { assertSafeTestDatabaseUrl } from './testDatabase';

/** Pool for the dedicated test database. Never points at the dev database. */
export function createTestPool(): Pool {
  const connectionString = assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
  return new Pool({ connectionString });
}

/** Drops everything and re-applies all migrations so each suite starts clean. */
export async function resetDatabase(pool: Pool): Promise<void> {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await runMigrations(pool);
}

/** Wipes row data between tests while keeping the schema. */
export async function truncateAll(pool: Pool): Promise<void> {
  await pool.query('TRUNCATE bookings, events, users RESTART IDENTITY CASCADE');
}

export async function insertUser(
  pool: Pool,
  overrides: { email?: string; role?: string } = {},
): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ('Test User', $1, 'hash', COALESCE($2, 'user')) RETURNING id`,
    [overrides.email ?? 'user@example.com', overrides.role ?? null],
  );
  return rows[0].id;
}

export async function insertEvent(
  pool: Pool,
  overrides: { code?: string; price?: number; seats?: number } = {},
): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price, seats_available)
     VALUES ($1, 'Rock Night', 'Arena', 'concert', now() + interval '7 days', $2, $3) RETURNING id`,
    [overrides.code ?? 'EVT-001', overrides.price ?? 50, overrides.seats ?? 100],
  );
  return rows[0].id;
}
