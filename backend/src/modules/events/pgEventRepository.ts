import { Pool } from 'pg';
import { ConflictError } from '../../errors';
import {
  Event,
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from './eventRepository';

/** PostgreSQL SQLSTATE for unique_violation. */
const UNIQUE_VIOLATION = '23505';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed id can never match a row; checking first avoids Postgres raising a cast error. */
const isUuid = (value: string): boolean => UUID_PATTERN.test(value);

/** Shape of a row in the `events` table. */
interface EventRow {
  id: string;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  event_date: Date;
  ticket_price: string; // NUMERIC comes back from pg as a string
  seats_available: number;
  created_at: Date;
  updated_at: Date;
}

const EVENT_COLUMNS =
  'id, event_code, name, venue, category, event_date, ticket_price, seats_available, created_at, updated_at';

/** Whitelist mapping API field -> column, so no caller-supplied text ever becomes SQL. */
const UPDATABLE_COLUMNS: Record<keyof EventChanges, string> = {
  eventCode: 'event_code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  eventDate: 'event_date',
  ticketPrice: 'ticket_price',
};

/** Escapes LIKE wildcards so user text is matched literally. */
const escapeLike = (text: string): string => text.replace(/[\\%_]/g, '\\$&');

/** pg-backed EventRepository. Every value is a bind parameter; deleted rows are always excluded. */
export class PgEventRepository implements EventRepository {
  constructor(private readonly pool: Pool) {}

  async create(newEvent: NewEvent): Promise<Event> {
    try {
      const { rows } = await this.pool.query<EventRow>(
        `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price, seats_available)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${EVENT_COLUMNS}`,
        [
          newEvent.eventCode,
          newEvent.name,
          newEvent.venue,
          newEvent.category,
          newEvent.eventDate,
          newEvent.ticketPrice,
          newEvent.seatsAvailable,
        ],
      );
      return toEvent(rows[0]);
    } catch (error) {
      throw translateError(error, newEvent.eventCode);
    }
  }

  async findById(id: string): Promise<Event | null> {
    if (!isUuid(id)) return null;
    const { rows } = await this.pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    return rows[0] ? toEvent(rows[0]) : null;
  }

  async update(id: string, changes: EventChanges): Promise<Event | null> {
    if (!isUuid(id)) return null;

    const assignments: string[] = [];
    const values: unknown[] = [];
    for (const [field, column] of Object.entries(UPDATABLE_COLUMNS)) {
      const value = changes[field as keyof EventChanges];
      if (value !== undefined) {
        values.push(value);
        assignments.push(`${column} = $${values.length}`);
      }
    }
    if (assignments.length === 0) return this.findById(id);

    values.push(id);
    try {
      const { rows } = await this.pool.query<EventRow>(
        `UPDATE events SET ${assignments.join(', ')}, updated_at = now()
         WHERE id = $${values.length} AND deleted_at IS NULL
         RETURNING ${EVENT_COLUMNS}`,
        values,
      );
      return rows[0] ? toEvent(rows[0]) : null;
    } catch (error) {
      throw translateError(error, changes.eventCode);
    }
  }

  async softDelete(id: string): Promise<boolean> {
    if (!isUuid(id)) return false;
    const result = await this.pool.query(
      'UPDATE events SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL',
      [id],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async addSeats(id: string, seats: number): Promise<Event | null> {
    if (!isUuid(id)) return null;
    // Increment inside SQL so concurrent additions cannot overwrite each other.
    const { rows } = await this.pool.query<EventRow>(
      `UPDATE events SET seats_available = seats_available + $2, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING ${EVENT_COLUMNS}`,
      [id, seats],
    );
    return rows[0] ? toEvent(rows[0]) : null;
  }

  async listUpcoming(from: Date): Promise<Event[]> {
    const { rows } = await this.pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE deleted_at IS NULL AND event_date > $1
       ORDER BY event_date, event_code`,
      [from],
    );
    return rows.map(toEvent);
  }

  async search(filters: EventSearchFilters): Promise<Event[]> {
    const conditions = ['deleted_at IS NULL'];
    const values: unknown[] = [];
    const add = (condition: (placeholder: string) => string, value: unknown) => {
      values.push(value);
      conditions.push(condition(`$${values.length}`));
    };

    if (filters.name !== undefined) add((p) => `name ILIKE ${p}`, `%${escapeLike(filters.name)}%`);
    if (filters.venue !== undefined) add((p) => `venue ILIKE ${p}`, `%${escapeLike(filters.venue)}%`);
    if (filters.category !== undefined) add((p) => `category = ${p}`, filters.category.toLowerCase());
    if (filters.dateFrom !== undefined) add((p) => `event_date >= ${p}`, filters.dateFrom);
    if (filters.dateTo !== undefined) add((p) => `event_date <= ${p}`, filters.dateTo);
    if (filters.minPrice !== undefined) add((p) => `ticket_price >= ${p}`, filters.minPrice);
    if (filters.maxPrice !== undefined) add((p) => `ticket_price <= ${p}`, filters.maxPrice);

    const { rows } = await this.pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE ${conditions.join(' AND ')}
       ORDER BY event_date, event_code`,
      values,
    );
    return rows.map(toEvent);
  }
}

/** Maps a unique-index violation to a domain ConflictError; other errors pass through. */
function translateError(error: unknown, eventCode?: string): unknown {
  if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
    return new ConflictError(`Event code ${eventCode ?? 'supplied'} is already in use`);
  }
  return error;
}

function toEvent(row: EventRow): Event {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    eventDate: row.event_date,
    ticketPrice: Number(row.ticket_price),
    seatsAvailable: row.seats_available,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
