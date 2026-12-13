import request from 'supertest';
import { Pool } from 'pg';
import { authHeader, createTestApp } from '../helpers/app';
import { createTestPool, resetDatabase, truncateAll } from '../helpers/db';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const eventData = {
  eventCode: 'rock-2099',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'concert',
  eventDate: '2099-01-20T19:30:00.000Z',
  ticketPrice: 49.5,
  seatsAvailable: 10,
};

interface TestUser {
  id: string;
  auth: { Authorization: string };
}

describe('Bookings API', () => {
  let pool: Pool;
  let app: ReturnType<typeof createTestApp>;
  let jane: TestUser;
  let sam: TestUser;

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
    app = createTestApp(pool);
  });
  beforeEach(async () => {
    await truncateAll(pool);
    jane = await registerUser('Jane', 'jane@example.com');
    sam = await registerUser('Sam', 'sam@example.com');
  });
  afterAll(() => pool.end());

  /** Registers through the real endpoint so the user exists in the database (bookings reference it). */
  async function registerUser(name: string, email: string): Promise<TestUser> {
    const res = await request(app).post('/api/auth/register').send({ name, email, password: 'S3cret-pass' });
    expect(res.status).toBe(201);
    return { id: res.body.user.id, auth: { Authorization: `Bearer ${res.body.token}` } };
  }

  async function createEvent(overrides: Record<string, unknown> = {}): Promise<string> {
    const res = await request(app)
      .post('/api/events')
      .set(authHeader('admin'))
      .send({ ...eventData, ...overrides });
    expect(res.status).toBe(201);
    return res.body.id;
  }

  const book = (eventId: string, user: TestUser, body: unknown = { tickets: 2 }) =>
    request(app).post(`/api/events/${eventId}/book`).set(user.auth).send(body as object);

  const seatsOf = async (eventId: string): Promise<number> => {
    const { rows } = await pool.query('SELECT seats_available FROM events WHERE id = $1', [eventId]);
    return rows[0].seats_available;
  };
  const bookingCount = async (): Promise<number> => {
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM bookings');
    return rows[0].n;
  };
  const startEvent = (eventId: string) =>
    pool.query("UPDATE events SET event_date = now() - interval '1 hour' WHERE id = $1", [eventId]);

  describe('access control', () => {
    it.each([
      ['post', `/api/events/${UNKNOWN_ID}/book`],
      ['get', '/api/bookings/me'],
      ['post', `/api/bookings/${UNKNOWN_ID}/cancel`],
    ])('%s %s requires authentication (401)', async (method, path) => {
      const res = await (request(app) as never as Record<string, (p: string) => request.Test>)[method](path);

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/events/:id/book', () => {
    it('books the tickets: 201 with the booking, total price and event details', async () => {
      const eventId = await createEvent();

      const res = await book(eventId, jane, { tickets: 2 });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: expect.any(String),
        userId: jane.id,
        eventId,
        tickets: 2,
        totalPrice: 99,
        status: 'confirmed',
        cancelledAt: null,
        cancellable: true,
        bookedAt: expect.any(String),
        event: { id: eventId, eventCode: 'ROCK-2099', name: 'Rock Night', venue: 'City Arena' },
      });
    });

    it('decreases the seats available by the number of tickets', async () => {
      const eventId = await createEvent();

      await book(eventId, jane, { tickets: 3 });

      expect(await seatsOf(eventId)).toBe(7);
    });

    it('books for the authenticated caller and ignores any userId in the body', async () => {
      const eventId = await createEvent();

      const res = await book(eventId, jane, { tickets: 1, userId: sam.id });

      expect(res.body.userId).toBe(jane.id);
    });

    it('lets an admin book tickets too', async () => {
      const eventId = await createEvent();
      const admin = await registerUser('Root', 'root@example.com');
      await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [admin.id]);

      expect((await book(eventId, admin)).status).toBe(201);
    });

    it.each([[0], [-1], [1.5], ['2'], [null], [undefined]])(
      'returns 400 for tickets=%j and changes nothing',
      async (tickets) => {
        const eventId = await createEvent();

        const res = await book(eventId, jane, { tickets });

        expect(res.status).toBe(400);
        expect(res.body.details).toHaveProperty('tickets');
        expect(await seatsOf(eventId)).toBe(10);
        expect(await bookingCount()).toBe(0);
      },
    );

    it('returns 400 for a missing body', async () => {
      const eventId = await createEvent();

      const res = await request(app).post(`/api/events/${eventId}/book`).set(jane.auth);

      expect(res.status).toBe(400);
    });

    it('returns 400 saying how many seats are left when asking for too many, and changes nothing', async () => {
      const eventId = await createEvent({ seatsAvailable: 3 });

      const res = await book(eventId, jane, { tickets: 5 });

      expect(res.status).toBe(400);
      expect(res.body.details.tickets).toMatch(/only 3 seats available/i);
      expect(await seatsOf(eventId)).toBe(3);
      expect(await bookingCount()).toBe(0);
    });

    it('returns 400 "sold out" when no seats remain', async () => {
      const eventId = await createEvent({ seatsAvailable: 0 });

      const res = await book(eventId, jane, { tickets: 1 });

      expect(res.status).toBe(400);
      expect(res.body.details.tickets).toMatch(/sold out/i);
    });

    it('returns 409 for an event that has already started and changes nothing', async () => {
      const eventId = await createEvent();
      await startEvent(eventId);

      const res = await book(eventId, jane, { tickets: 1 });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already started/i);
      expect(await seatsOf(eventId)).toBe(10);
    });

    it('returns 404 with a specific message for an unknown, malformed or deleted event', async () => {
      const deleted = await createEvent({ eventCode: 'GONE' });
      await request(app).delete(`/api/events/${deleted}`).set(authHeader('admin'));

      for (const id of [UNKNOWN_ID, 'not-a-uuid', deleted]) {
        const res = await book(id, jane, { tickets: 1 });
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: 'Event not found' });
      }
    });

    it('never oversells under load: 6 simultaneous requests for 3 seats give 3 bookings', async () => {
      const eventId = await createEvent({ seatsAvailable: 3 });

      const responses = await Promise.all(
        Array.from({ length: 6 }, (_, i) => book(eventId, i % 2 ? jane : sam, { tickets: 1 })),
      );

      expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
      expect(responses.filter((r) => r.status === 400)).toHaveLength(3);
      expect(await seatsOf(eventId)).toBe(0);
      expect(await bookingCount()).toBe(3);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns an empty array when the user has no bookings', async () => {
      const res = await request(app).get('/api/bookings/me').set(jane.auth);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('returns only the caller’s bookings, newest first, with event details and a cancellable flag', async () => {
      const first = await createEvent({ eventCode: 'FIRST', name: 'First Show' });
      const second = await createEvent({ eventCode: 'SECOND', name: 'Second Show' });
      const olderId = (await book(first, jane, { tickets: 1 })).body.id;
      const newerId = (await book(second, jane, { tickets: 2 })).body.id;
      await book(first, sam, { tickets: 1 });
      await pool.query("UPDATE bookings SET booked_at = now() - interval '1 day' WHERE id = $1", [olderId]);

      const res = await request(app).get('/api/bookings/me').set(jane.auth);

      expect(res.status).toBe(200);
      expect(res.body.map((b: { id: string }) => b.id)).toEqual([newerId, olderId]);
      expect(res.body[0]).toMatchObject({
        userId: jane.id,
        tickets: 2,
        status: 'confirmed',
        cancellable: true,
        event: { eventCode: 'SECOND', name: 'Second Show' },
      });
    });

    it('shows cancelled bookings as cancelled and not cancellable', async () => {
      const eventId = await createEvent();
      const { id } = (await book(eventId, jane)).body;
      await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

      const res = await request(app).get('/api/bookings/me').set(jane.auth);

      expect(res.body[0]).toMatchObject({ id, status: 'cancelled', cancellable: false });
      expect(res.body[0].cancelledAt).toEqual(expect.any(String));
    });

    it('marks bookings for events that have started as not cancellable', async () => {
      const eventId = await createEvent();
      await book(eventId, jane);
      await startEvent(eventId);

      const res = await request(app).get('/api/bookings/me').set(jane.auth);

      expect(res.body[0]).toMatchObject({ status: 'confirmed', cancellable: false });
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('cancels the caller’s booking: 200, status cancelled, tickets returned', async () => {
      const eventId = await createEvent();
      const { id } = (await book(eventId, jane, { tickets: 4 })).body;
      expect(await seatsOf(eventId)).toBe(6);

      const res = await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id,
        status: 'cancelled',
        cancelledAt: expect.any(String),
        cancellable: false,
      });
      expect(await seatsOf(eventId)).toBe(10);
    });

    it('returns 403 when another user tries to cancel it, and changes nothing', async () => {
      const eventId = await createEvent();
      const { id } = (await book(eventId, jane, { tickets: 4 })).body;

      const res = await request(app).post(`/api/bookings/${id}/cancel`).set(sam.auth);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'You can only cancel your own bookings' });
      expect(await seatsOf(eventId)).toBe(6);
      const { rows } = await pool.query('SELECT status FROM bookings WHERE id = $1', [id]);
      expect(rows[0].status).toBe('confirmed');
    });

    it('returns 409 when cancelled a second time and does not return the tickets twice', async () => {
      const eventId = await createEvent();
      const { id } = (await book(eventId, jane, { tickets: 4 })).body;
      await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

      const res = await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already been cancelled/i);
      expect(await seatsOf(eventId)).toBe(10);
    });

    it('returns 409 once the event has started and keeps the booking confirmed', async () => {
      const eventId = await createEvent();
      const { id } = (await book(eventId, jane, { tickets: 4 })).body;
      await startEvent(eventId);

      const res = await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already started/i);
      expect(await seatsOf(eventId)).toBe(6);
    });

    it('returns 404 with a specific message for an unknown or malformed booking id', async () => {
      for (const id of [UNKNOWN_ID, 'not-a-uuid']) {
        const res = await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: 'Booking not found' });
      }
    });

    it('frees the seats for others: a sold-out event can be booked again after a cancellation', async () => {
      const eventId = await createEvent({ seatsAvailable: 2 });
      const { id } = (await book(eventId, jane, { tickets: 2 })).body;
      expect((await book(eventId, sam, { tickets: 1 })).status).toBe(400);

      await request(app).post(`/api/bookings/${id}/cancel`).set(jane.auth);

      expect((await book(eventId, sam, { tickets: 2 })).status).toBe(201);
    });
  });
});
