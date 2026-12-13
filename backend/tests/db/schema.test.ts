import { Pool } from 'pg';
import { runMigrations } from '../../src/db/migrate';
import { createTestPool, insertEvent, insertUser, resetDatabase, truncateAll } from '../helpers/db';

/** Asserts that a query is rejected by the database with the given SQLSTATE. */
async function expectDbError(promise: Promise<unknown>, code: string): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const FK_VIOLATION = '23503';

describe('database schema', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
  });
  beforeEach(() => truncateAll(pool));
  afterAll(() => pool.end());

  describe('migrations', () => {
    it('can be run repeatedly without error (idempotent)', async () => {
      await expect(runMigrations(pool)).resolves.not.toThrow();
    });
  });

  describe('users', () => {
    it('defaults the role to "user"', async () => {
      const id = await insertUser(pool);
      const { rows } = await pool.query('SELECT role FROM users WHERE id = $1', [id]);
      expect(rows[0].role).toBe('user');
    });

    it('rejects an unknown role', async () => {
      await expectDbError(insertUser(pool, { role: 'superuser' }), CHECK_VIOLATION);
    });

    it('rejects a duplicate email regardless of case', async () => {
      await insertUser(pool, { email: 'jane@example.com' });
      await expectDbError(insertUser(pool, { email: 'JANE@example.com' }), UNIQUE_VIOLATION);
    });
  });

  describe('events', () => {
    it('rejects a duplicate event code regardless of case', async () => {
      await insertEvent(pool, { code: 'ROCK-1' });
      await expectDbError(insertEvent(pool, { code: 'rock-1' }), UNIQUE_VIOLATION);
    });

    it('allows reusing the code of a soft-deleted event', async () => {
      const id = await insertEvent(pool, { code: 'ROCK-1' });
      await pool.query('UPDATE events SET deleted_at = now() WHERE id = $1', [id]);
      await expect(insertEvent(pool, { code: 'ROCK-1' })).resolves.toBeDefined();
    });

    it('rejects a negative ticket price', async () => {
      await expectDbError(insertEvent(pool, { price: -1 }), CHECK_VIOLATION);
    });

    it('rejects negative seats available (overselling guard)', async () => {
      await expectDbError(insertEvent(pool, { seats: -1 }), CHECK_VIOLATION);
    });
  });

  describe('bookings', () => {
    let userId: string;
    let eventId: string;

    beforeEach(async () => {
      userId = await insertUser(pool);
      eventId = await insertEvent(pool);
    });

    const insertBooking = (
      tickets: number,
      overrides: { status?: string; cancelledAt?: Date | null } = {},
    ) =>
      pool.query(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price, status, cancelled_at)
         VALUES ($1, $2, $3, $3 * 50, COALESCE($4, 'confirmed'), $5) RETURNING *`,
        [userId, eventId, tickets, overrides.status ?? null, overrides.cancelledAt ?? null],
      );

    it('stores a confirmed booking with a booking timestamp by default', async () => {
      const { rows } = await insertBooking(2);
      expect(rows[0]).toMatchObject({ status: 'confirmed', tickets: 2, cancelled_at: null });
      expect(rows[0].booked_at).toBeInstanceOf(Date);
      expect(Number(rows[0].total_price)).toBe(100);
    });

    it('rejects fewer than one ticket', async () => {
      await expectDbError(insertBooking(0), CHECK_VIOLATION);
    });

    it('rejects an unknown status', async () => {
      await expectDbError(insertBooking(1, { status: 'pending' }), CHECK_VIOLATION);
    });

    it('rejects a cancelled booking without a cancellation timestamp', async () => {
      await expectDbError(insertBooking(1, { status: 'cancelled' }), CHECK_VIOLATION);
    });

    it('rejects a confirmed booking that has a cancellation timestamp', async () => {
      await expectDbError(insertBooking(1, { cancelledAt: new Date() }), CHECK_VIOLATION);
    });

    it('rejects a booking for a user that does not exist', async () => {
      await expectDbError(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price)
           VALUES (gen_random_uuid(), $1, 1, 50)`,
          [eventId],
        ),
        FK_VIOLATION,
      );
    });

    it('prevents hard-deleting an event that has bookings (history is preserved)', async () => {
      await insertBooking(1);
      await expectDbError(pool.query('DELETE FROM events WHERE id = $1', [eventId]), FK_VIOLATION);
    });
  });
});
