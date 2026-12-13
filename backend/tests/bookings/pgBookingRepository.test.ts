import { Pool } from 'pg';
import { BookingRecord } from '../../src/modules/bookings/bookingRepository';
import { PgBookingRepository } from '../../src/modules/bookings/pgBookingRepository';
import { createTestPool, insertEvent, insertUser, resetDatabase, truncateAll } from '../helpers/db';

describe('PgBookingRepository', () => {
  let pool: Pool;
  let repo: PgBookingRepository;
  let userId: string;
  let otherUserId: string;
  let eventId: string;

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
    repo = new PgBookingRepository(pool);
  });
  beforeEach(async () => {
    await truncateAll(pool);
    userId = await insertUser(pool, { email: 'jane@example.com' });
    otherUserId = await insertUser(pool, { email: 'sam@example.com' });
    // 10 seats at 19.99, seven days from now (the helper's default date).
    eventId = await insertEvent(pool, { code: 'E1', price: 19.99, seats: 10 });
  });
  afterAll(() => pool.end());

  const now = () => new Date();

  const seatsOf = async (id = eventId): Promise<number> => {
    const { rows } = await pool.query('SELECT seats_available FROM events WHERE id = $1', [id]);
    return rows[0].seats_available;
  };
  const bookingCount = async (): Promise<number> => {
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM bookings');
    return rows[0].n;
  };
  const setEventDate = (date: Date, id = eventId) =>
    pool.query('UPDATE events SET event_date = $1 WHERE id = $2', [date, id]);

  /** Books successfully or fails the test, returning the stored booking. */
  async function bookOk(tickets: number, user = userId, id = eventId): Promise<BookingRecord> {
    const result = await repo.book({ userId: user, eventId: id, tickets, now: now() });
    if (result.outcome !== 'booked') throw new Error(`expected a booking, got ${result.outcome}`);
    return result.booking;
  }

  describe('book', () => {
    it('stores a confirmed booking with its event summary and decrements the seats', async () => {
      const booking = await bookOk(3);

      expect(booking).toMatchObject({
        id: expect.any(String),
        userId,
        eventId,
        tickets: 3,
        status: 'confirmed',
        cancelledAt: null,
        event: {
          id: eventId,
          eventCode: 'E1',
          name: 'Rock Night',
          venue: 'Arena',
          category: 'concert',
          eventDate: expect.any(Date),
        },
      });
      expect(booking.bookedAt).toBeInstanceOf(Date);
      expect(await seatsOf()).toBe(7);
    });

    it('computes the total in exact decimal arithmetic (19.99 x 3 = 59.97)', async () => {
      const booking = await bookOk(3);

      expect(booking.totalPrice).toBe(59.97); // floating point would give 59.97000000000001
    });

    it('snapshots the price: later price changes do not alter an existing booking', async () => {
      await bookOk(3);
      await pool.query('UPDATE events SET ticket_price = 99 WHERE id = $1', [eventId]);

      const [booking] = await repo.listForUser(userId);

      expect(booking.totalPrice).toBe(59.97);
    });

    it('refuses more tickets than seats available and changes nothing', async () => {
      const result = await repo.book({ userId, eventId, tickets: 11, now: now() });

      expect(result).toEqual({ outcome: 'insufficient_seats', available: 10 });
      expect(await seatsOf()).toBe(10);
      expect(await bookingCount()).toBe(0);
    });

    it('allows booking every remaining seat, then reports the event as sold out', async () => {
      await bookOk(10);

      expect(await seatsOf()).toBe(0);
      await expect(repo.book({ userId, eventId, tickets: 1, now: now() })).resolves.toEqual({
        outcome: 'insufficient_seats',
        available: 0,
      });
    });

    it('refuses an event that has already started and changes nothing', async () => {
      await setEventDate(new Date(Date.now() - 60_000));

      const result = await repo.book({ userId, eventId, tickets: 1, now: now() });

      expect(result).toEqual({ outcome: 'event_started' });
      expect(await seatsOf()).toBe(10);
      expect(await bookingCount()).toBe(0);
    });

    it('treats an event starting exactly now as started, but one millisecond later as open', async () => {
      const start = new Date('2030-05-05T18:00:00.000Z');
      await setEventDate(start);

      await expect(repo.book({ userId, eventId, tickets: 1, now: start })).resolves.toEqual({
        outcome: 'event_started',
      });
      await expect(
        repo.book({ userId, eventId, tickets: 1, now: new Date(start.getTime() - 1) }),
      ).resolves.toMatchObject({ outcome: 'booked' });
    });

    it('reports unknown, malformed and soft-deleted events as not found', async () => {
      await pool.query('UPDATE events SET deleted_at = now() WHERE id = $1', [eventId]);

      for (const id of [eventId, '00000000-0000-4000-8000-000000000000', 'not-a-uuid']) {
        await expect(repo.book({ userId, eventId: id, tickets: 1, now: now() })).resolves.toEqual({
          outcome: 'event_not_found',
        });
      }
    });

    it('never oversells: 10 simultaneous single-ticket bookings for 5 seats yield exactly 5', async () => {
      await pool.query('UPDATE events SET seats_available = 5 WHERE id = $1', [eventId]);

      const results = await Promise.all(
        Array.from({ length: 10 }, () => repo.book({ userId, eventId, tickets: 1, now: now() })),
      );

      expect(results.filter((r) => r.outcome === 'booked')).toHaveLength(5);
      expect(results.filter((r) => r.outcome === 'insufficient_seats')).toHaveLength(5);
      expect(await seatsOf()).toBe(0);
      expect(await bookingCount()).toBe(5);
    });

    it('never oversells with mixed sizes: two simultaneous bookings of 3 for 5 seats, one wins', async () => {
      await pool.query('UPDATE events SET seats_available = 5 WHERE id = $1', [eventId]);

      const results = await Promise.all([
        repo.book({ userId, eventId, tickets: 3, now: now() }),
        repo.book({ userId: otherUserId, eventId, tickets: 3, now: now() }),
      ]);

      expect(results.map((r) => r.outcome).sort()).toEqual(['booked', 'insufficient_seats']);
      expect(await seatsOf()).toBe(2);
    });
  });

  describe('cancel', () => {
    it('marks the booking cancelled, stamps the time and returns the tickets to the event', async () => {
      const { id } = await bookOk(3);
      expect(await seatsOf()).toBe(7);

      const result = await repo.cancel({ userId, bookingId: id, now: now() });

      expect(result).toMatchObject({
        outcome: 'cancelled',
        booking: { id, status: 'cancelled', cancelledAt: expect.any(Date), tickets: 3 },
      });
      expect(await seatsOf()).toBe(10);
    });

    it('cannot cancel twice and does not return the tickets a second time', async () => {
      const { id } = await bookOk(3);
      await repo.cancel({ userId, bookingId: id, now: now() });

      await expect(repo.cancel({ userId, bookingId: id, now: now() })).resolves.toEqual({
        outcome: 'already_cancelled',
      });
      expect(await seatsOf()).toBe(10);
    });

    it('refuses another user’s booking and changes nothing', async () => {
      const { id } = await bookOk(3);

      await expect(repo.cancel({ userId: otherUserId, bookingId: id, now: now() })).resolves.toEqual({
        outcome: 'forbidden',
      });
      expect(await seatsOf()).toBe(7);
      const { rows } = await pool.query('SELECT status FROM bookings WHERE id = $1', [id]);
      expect(rows[0].status).toBe('confirmed');
    });

    it('refuses once the event has started and changes nothing', async () => {
      const { id } = await bookOk(3);
      await setEventDate(new Date(Date.now() - 60_000));

      await expect(repo.cancel({ userId, bookingId: id, now: now() })).resolves.toEqual({
        outcome: 'event_started',
      });
      expect(await seatsOf()).toBe(7);
      const { rows } = await pool.query('SELECT status FROM bookings WHERE id = $1', [id]);
      expect(rows[0].status).toBe('confirmed');
    });

    it('treats an event starting exactly now as started, but one millisecond later as open', async () => {
      const { id } = await bookOk(1);
      const start = new Date('2030-05-05T18:00:00.000Z');
      await setEventDate(start);

      await expect(repo.cancel({ userId, bookingId: id, now: start })).resolves.toEqual({
        outcome: 'event_started',
      });
      await expect(
        repo.cancel({ userId, bookingId: id, now: new Date(start.getTime() - 1) }),
      ).resolves.toMatchObject({ outcome: 'cancelled' });
    });

    it('reports unknown and malformed booking ids as not found', async () => {
      for (const bookingId of ['00000000-0000-4000-8000-000000000000', 'not-a-uuid']) {
        await expect(repo.cancel({ userId, bookingId, now: now() })).resolves.toEqual({
          outcome: 'booking_not_found',
        });
      }
    });

    it('returns the tickets only once when two cancellations race', async () => {
      const { id } = await bookOk(4);

      const results = await Promise.all([
        repo.cancel({ userId, bookingId: id, now: now() }),
        repo.cancel({ userId, bookingId: id, now: now() }),
      ]);

      expect(results.map((r) => r.outcome).sort()).toEqual(['already_cancelled', 'cancelled']);
      expect(await seatsOf()).toBe(10); // 10 - 4 + 4, not 14
    });

    it('still lets a user cancel a booking whose event was later soft-deleted', async () => {
      const { id } = await bookOk(2);
      await pool.query('UPDATE events SET deleted_at = now() WHERE id = $1', [eventId]);

      await expect(repo.cancel({ userId, bookingId: id, now: now() })).resolves.toMatchObject({
        outcome: 'cancelled',
      });
    });
  });

  describe('listForUser', () => {
    it('returns only the user’s own bookings, newest first, with event summaries', async () => {
      const older = await bookOk(1);
      const newer = await bookOk(2);
      await bookOk(1, otherUserId);
      await pool.query("UPDATE bookings SET booked_at = now() - interval '1 day' WHERE id = $1", [older.id]);

      const list = await repo.listForUser(userId);

      expect(list.map((b) => b.id)).toEqual([newer.id, older.id]);
      expect(list[0].event).toMatchObject({ eventCode: 'E1', name: 'Rock Night' });
      expect(list.every((b) => b.userId === userId)).toBe(true);
    });

    it('includes cancelled bookings so the history is complete', async () => {
      const { id } = await bookOk(1);
      await repo.cancel({ userId, bookingId: id, now: now() });

      const [booking] = await repo.listForUser(userId);

      expect(booking).toMatchObject({ id, status: 'cancelled', cancelledAt: expect.any(Date) });
    });

    it('still lists bookings for events that were soft-deleted', async () => {
      await bookOk(1);
      await pool.query('UPDATE events SET deleted_at = now() WHERE id = $1', [eventId]);

      const list = await repo.listForUser(userId);

      expect(list).toHaveLength(1);
      expect(list[0].event.eventCode).toBe('E1');
    });

    it('returns an empty list for a user with no bookings', async () => {
      await expect(repo.listForUser(userId)).resolves.toEqual([]);
    });
  });
});
