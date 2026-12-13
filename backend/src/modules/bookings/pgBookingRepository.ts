import { Pool, PoolClient } from 'pg';
import { withTransaction } from '../../db/transaction';
import { isUuid } from '../../db/uuid';
import {
  BookingRecord,
  BookingRepository,
  BookingStatus,
  BookRequest,
  BookResult,
  CancelRequest,
  CancelResult,
} from './bookingRepository';

/** A booking joined with the event columns shown in "My Bookings". */
interface BookingRow {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  total_price: string; // NUMERIC comes back from pg as a string
  booked_at: Date;
  status: BookingStatus;
  cancelled_at: Date | null;
  event_code: string;
  event_name: string;
  event_venue: string;
  event_category: string;
  event_date: Date;
}

/** Events are joined without a deleted_at filter: bookings must outlive their event's deletion. */
const BOOKING_VIEW_SQL = `
  SELECT b.id, b.user_id, b.event_id, b.tickets, b.total_price, b.booked_at, b.status, b.cancelled_at,
         e.event_code, e.name AS event_name, e.venue AS event_venue,
         e.category AS event_category, e.event_date
  FROM bookings b
  JOIN events e ON e.id = b.event_id`;

/**
 * pg-backed BookingRepository. Rules are decided inside a transaction while holding a row lock,
 * so concurrent requests for the same event (or booking) are processed one after another.
 */
export class PgBookingRepository implements BookingRepository {
  constructor(private readonly pool: Pool) {}

  async book(request: BookRequest): Promise<BookResult> {
    if (!isUuid(request.eventId)) return { outcome: 'event_not_found' };

    return withTransaction(this.pool, async (client) => {
      // The row lock makes concurrent bookings for this event queue up; the checks below
      // therefore always see the seat count left by the previous booking.
      const { rows } = await client.query<{ seats_available: number; started: boolean }>(
        `SELECT seats_available, event_date <= $2 AS started
         FROM events WHERE id = $1 AND deleted_at IS NULL
         FOR UPDATE`,
        [request.eventId, request.now],
      );
      const event = rows[0];
      if (!event) return { outcome: 'event_not_found' };
      if (event.started) return { outcome: 'event_started' };
      if (event.seats_available < request.tickets) {
        return { outcome: 'insufficient_seats', available: event.seats_available };
      }

      await client.query(
        'UPDATE events SET seats_available = seats_available - $2, updated_at = now() WHERE id = $1',
        [request.eventId, request.tickets],
      );
      // The total is computed by the database in exact NUMERIC arithmetic, from the
      // locked row's price: 19.99 x 3 is 59.97, never 59.97000000000001.
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price)
         SELECT $1, id, $3::int, ROUND(ticket_price * $3::int, 2) FROM events WHERE id = $2
         RETURNING id`,
        [request.userId, request.eventId, request.tickets],
      );
      return { outcome: 'booked', booking: await this.loadBooking(client, inserted.rows[0].id) };
    });
  }

  async cancel(request: CancelRequest): Promise<CancelResult> {
    if (!isUuid(request.bookingId)) return { outcome: 'booking_not_found' };

    return withTransaction(this.pool, async (client) => {
      // Locking the booking row means two simultaneous cancels are serialised: the second one
      // wakes up, sees status = 'cancelled' and stops, so tickets are returned exactly once.
      const { rows } = await client.query<{
        user_id: string;
        event_id: string;
        tickets: number;
        status: BookingStatus;
        started: boolean;
      }>(
        `SELECT b.user_id, b.event_id, b.tickets, b.status, e.event_date <= $2 AS started
         FROM bookings b JOIN events e ON e.id = b.event_id
         WHERE b.id = $1
         FOR UPDATE OF b`,
        [request.bookingId, request.now],
      );
      const booking = rows[0];
      if (!booking) return { outcome: 'booking_not_found' };
      if (booking.user_id !== request.userId) return { outcome: 'forbidden' };
      if (booking.status === 'cancelled') return { outcome: 'already_cancelled' };
      if (booking.started) return { outcome: 'event_started' };

      await client.query(
        "UPDATE bookings SET status = 'cancelled', cancelled_at = now() WHERE id = $1",
        [request.bookingId],
      );
      await client.query(
        'UPDATE events SET seats_available = seats_available + $2, updated_at = now() WHERE id = $1',
        [booking.event_id, booking.tickets],
      );
      return { outcome: 'cancelled', booking: await this.loadBooking(client, request.bookingId) };
    });
  }

  async listForUser(userId: string): Promise<BookingRecord[]> {
    if (!isUuid(userId)) return [];
    const { rows } = await this.pool.query<BookingRow>(
      `${BOOKING_VIEW_SQL} WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id`,
      [userId],
    );
    return rows.map(toBookingRecord);
  }

  /** Reads a booking back inside the transaction so the caller sees exactly what was stored. */
  private async loadBooking(client: PoolClient, bookingId: string): Promise<BookingRecord> {
    const { rows } = await client.query<BookingRow>(`${BOOKING_VIEW_SQL} WHERE b.id = $1`, [bookingId]);
    return toBookingRecord(rows[0]);
  }
}

function toBookingRecord(row: BookingRow): BookingRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    totalPrice: Number(row.total_price),
    bookedAt: row.booked_at,
    status: row.status,
    cancelledAt: row.cancelled_at,
    event: {
      id: row.event_id,
      eventCode: row.event_code,
      name: row.event_name,
      venue: row.event_venue,
      category: row.event_category,
      eventDate: row.event_date,
    },
  };
}
