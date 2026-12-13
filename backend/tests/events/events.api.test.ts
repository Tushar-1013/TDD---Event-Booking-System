import request from 'supertest';
import { Pool } from 'pg';
import { authHeader, createTestApp } from '../helpers/app';
import { createTestPool, resetDatabase, truncateAll } from '../helpers/db';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** Distinguishes "no such event" from the router's generic "Route not found" 404. */
const expectEventNotFound = (res: { status: number; body: unknown }) => {
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Event not found' });
};

const validEvent = {
  eventCode: 'rock-2099',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'Concert',
  eventDate: '2099-01-20T19:30:00.000Z',
  ticketPrice: 49.5,
  seatsAvailable: 100,
};

describe('Events API', () => {
  let pool: Pool;
  let app: ReturnType<typeof createTestApp>;
  const admin = authHeader('admin');
  const user = authHeader('user');

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
    app = createTestApp(pool);
  });
  beforeEach(() => truncateAll(pool));
  afterAll(() => pool.end());

  /** Creates an event through the API as an admin and returns its body. */
  async function createEvent(overrides: Record<string, unknown> = {}) {
    const res = await request(app)
      .post('/api/events')
      .set(admin)
      .send({ ...validEvent, ...overrides });
    expect(res.status).toBe(201);
    return res.body as { id: string; seatsAvailable: number };
  }

  describe('access control', () => {
    const endpoints: Array<[string, string]> = [
      ['get', '/api/events'],
      ['get', '/api/events/search'],
      ['post', '/api/events'],
      ['put', `/api/events/${UNKNOWN_ID}`],
      ['delete', `/api/events/${UNKNOWN_ID}`],
      ['post', `/api/events/${UNKNOWN_ID}/add-seats`],
    ];

    it.each(endpoints)('%s %s requires authentication (401)', async (method, path) => {
      const res = await (request(app) as never as Record<string, (p: string) => request.Test>)[method](path);

      expect(res.status).toBe(401);
    });

    it.each(endpoints.filter(([method]) => method !== 'get'))(
      '%s %s is admin only (403 for a regular user)',
      async (method, path) => {
        const res = await (request(app) as never as Record<string, (p: string) => request.Test>)
          [method](path)
          .set(user)
          .send({});

        expect(res.status).toBe(403);
      },
    );

    it('lets a regular user list and search events', async () => {
      expect((await request(app).get('/api/events').set(user)).status).toBe(200);
      expect((await request(app).get('/api/events/search').set(user)).status).toBe(200);
    });

    it('does not create anything when a regular user tries', async () => {
      const res = await request(app).post('/api/events').set(user).send(validEvent);

      expect(res.status).toBe(403);
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM events');
      expect(rows[0].n).toBe(0);
    });
  });

  describe('POST /api/events', () => {
    it('creates the event and returns 201 with its normalised data', async () => {
      const res = await request(app).post('/api/events').set(admin).send(validEvent);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: expect.any(String),
        eventCode: 'ROCK-2099',
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'concert',
        eventDate: '2099-01-20T19:30:00.000Z',
        ticketPrice: 49.5,
        seatsAvailable: 100,
      });
      expect(res.body).not.toHaveProperty('deletedAt');
    });

    it('returns 409 with a clear message for a duplicate event code (any case)', async () => {
      await createEvent();

      const res = await request(app)
        .post('/api/events')
        .set(admin)
        .send({ ...validEvent, eventCode: 'ROCK-2099' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/event code/i);
      expect(res.body.error).toMatch(/already in use/i);
    });

    it('returns 400 with field details for invalid input and creates nothing', async () => {
      const res = await request(app)
        .post('/api/events')
        .set(admin)
        .send({ ...validEvent, name: '', ticketPrice: -1, seatsAvailable: 1.5 });

      expect(res.status).toBe(400);
      expect(res.body.details).toEqual({
        name: expect.any(String),
        ticketPrice: expect.any(String),
        seatsAvailable: expect.any(String),
      });
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM events');
      expect(rows[0].n).toBe(0);
    });

    it('returns 400 for an event dated in the past', async () => {
      const res = await request(app)
        .post('/api/events')
        .set(admin)
        .send({ ...validEvent, eventDate: '2000-01-01T00:00:00.000Z' });

      expect(res.status).toBe(400);
      expect(res.body.details).toHaveProperty('eventDate');
    });
  });

  describe('GET /api/events', () => {
    it('lists only upcoming, non-deleted events, earliest first, as a JSON array', async () => {
      await createEvent({ eventCode: 'LATE', eventDate: '2099-06-01T10:00:00.000Z' });
      await createEvent({ eventCode: 'SOON', eventDate: '2099-02-01T10:00:00.000Z' });
      const removed = await createEvent({ eventCode: 'GONE' });
      await request(app).delete(`/api/events/${removed.id}`).set(admin);
      await pool.query(
        `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price, seats_available)
         VALUES ('OLD', 'Old', 'Hall', 'concert', '2000-01-01T00:00:00Z', 10, 5)`,
      );

      const res = await request(app).get('/api/events').set(user);

      expect(res.status).toBe(200);
      expect(res.body.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SOON', 'LATE']);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await createEvent({ eventCode: 'ROCK', name: 'Rock Night', ticketPrice: 50 });
      await createEvent({
        eventCode: 'TECH', name: 'Tech Summit', venue: 'Convention Center',
        category: 'conference', ticketPrice: 200, eventDate: '2099-03-15T09:00:00.000Z',
      });
    });

    const searchCodes = async (query: string) => {
      const res = await request(app).get(`/api/events/search${query}`).set(user);
      expect(res.status).toBe(200);
      return res.body.map((e: { eventCode: string }) => e.eventCode);
    };

    it('is not mistaken for an event id and returns everything without filters', async () => {
      expect(await searchCodes('')).toEqual(['ROCK', 'TECH']);
    });

    it('filters by name, venue and category', async () => {
      expect(await searchCodes('?name=rock')).toEqual(['ROCK']);
      expect(await searchCodes('?venue=convention')).toEqual(['TECH']);
      expect(await searchCodes('?category=conference')).toEqual(['TECH']);
    });

    it('filters by price range and date range', async () => {
      expect(await searchCodes('?minPrice=100&maxPrice=300')).toEqual(['TECH']);
      expect(await searchCodes('?dateFrom=2099-03-01&dateTo=2099-03-31')).toEqual(['TECH']);
    });

    it('returns 400 with details for invalid filters', async () => {
      const res = await request(app).get('/api/events/search?minPrice=abc').set(user);

      expect(res.status).toBe(400);
      expect(res.body.details).toHaveProperty('minPrice');
    });
  });

  describe('PUT /api/events/:id', () => {
    it('updates only the supplied fields and returns the event', async () => {
      const { id } = await createEvent();

      const res = await request(app)
        .put(`/api/events/${id}`)
        .set(admin)
        .send({ venue: 'Grand Hall', ticketPrice: 60 });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id, venue: 'Grand Hall', ticketPrice: 60, name: 'Rock Night' });
    });

    it('returns 409 when the new code belongs to another event', async () => {
      await createEvent({ eventCode: 'FIRST' });
      const second = await createEvent({ eventCode: 'SECOND' });

      const res = await request(app).put(`/api/events/${second.id}`).set(admin).send({ eventCode: 'first' });

      expect(res.status).toBe(409);
    });

    it('returns 400 for an empty update, invalid data or a past date', async () => {
      const { id } = await createEvent();

      expect((await request(app).put(`/api/events/${id}`).set(admin).send({})).status).toBe(400);
      expect((await request(app).put(`/api/events/${id}`).set(admin).send({ ticketPrice: -5 })).status).toBe(400);
      expect(
        (await request(app).put(`/api/events/${id}`).set(admin).send({ eventDate: '2000-01-01T00:00:00Z' })).status,
      ).toBe(400);
    });

    it('ignores seatsAvailable (seats change only via add-seats and bookings)', async () => {
      const { id } = await createEvent();

      const res = await request(app).put(`/api/events/${id}`).set(admin).send({ venue: 'Hall', seatsAvailable: 9999 });

      expect(res.body.seatsAvailable).toBe(100);
    });

    it('returns 404 for an unknown or malformed id', async () => {
      expectEventNotFound(await request(app).put(`/api/events/${UNKNOWN_ID}`).set(admin).send({ venue: 'X' }));
      expectEventNotFound(await request(app).put('/api/events/not-a-uuid').set(admin).send({ venue: 'X' }));
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('soft-deletes the event: 204, gone from listings, row kept for history', async () => {
      const { id } = await createEvent();

      const res = await request(app).delete(`/api/events/${id}`).set(admin);

      expect(res.status).toBe(204);
      expect((await request(app).get('/api/events').set(user)).body).toEqual([]);
      const { rows } = await pool.query('SELECT deleted_at FROM events WHERE id = $1', [id]);
      expect(rows[0].deleted_at).not.toBeNull();
    });

    it('returns 404 when deleted twice, or for an unknown or malformed id', async () => {
      const { id } = await createEvent();
      await request(app).delete(`/api/events/${id}`).set(admin);

      expectEventNotFound(await request(app).delete(`/api/events/${id}`).set(admin));
      expectEventNotFound(await request(app).delete(`/api/events/${UNKNOWN_ID}`).set(admin));
      expectEventNotFound(await request(app).delete('/api/events/not-a-uuid').set(admin));
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('adds the seats and returns the updated event', async () => {
      const { id } = await createEvent();

      const res = await request(app).post(`/api/events/${id}/add-seats`).set(admin).send({ seats: 50 });

      expect(res.status).toBe(200);
      expect(res.body.seatsAvailable).toBe(150);
    });

    it.each([[0], [-5], [1.5], ['50'], [undefined]])(
      'returns 400 for seats=%j and leaves the seat count unchanged',
      async (seats) => {
        const { id } = await createEvent();

        const res = await request(app).post(`/api/events/${id}/add-seats`).set(admin).send({ seats });

        expect(res.status).toBe(400);
        const { rows } = await pool.query('SELECT seats_available FROM events WHERE id = $1', [id]);
        expect(rows[0].seats_available).toBe(100);
      },
    );

    it('returns 404 for an unknown or malformed id', async () => {
      expectEventNotFound(await request(app).post(`/api/events/${UNKNOWN_ID}/add-seats`).set(admin).send({ seats: 5 }));
      expectEventNotFound(await request(app).post('/api/events/not-a-uuid/add-seats').set(admin).send({ seats: 5 }));
    });
  });
});
