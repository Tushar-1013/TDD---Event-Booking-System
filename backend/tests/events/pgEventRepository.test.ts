import { Pool } from 'pg';
import { ConflictError } from '../../src/errors';
import { NewEvent } from '../../src/modules/events/eventRepository';
import { PgEventRepository } from '../../src/modules/events/pgEventRepository';
import { createTestPool, resetDatabase, truncateAll } from '../helpers/db';

const NOW = new Date('2026-12-13T10:00:00.000Z');

const rock: NewEvent = {
  eventCode: 'ROCK-1',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'concert',
  eventDate: new Date('2027-01-20T19:30:00.000Z'),
  ticketPrice: 49.5,
  seatsAvailable: 100,
};
const withCode = (eventCode: string, overrides: Partial<NewEvent> = {}): NewEvent => ({
  ...rock,
  eventCode,
  ...overrides,
});

describe('PgEventRepository', () => {
  let pool: Pool;
  let repo: PgEventRepository;

  beforeAll(async () => {
    pool = createTestPool();
    await resetDatabase(pool);
    repo = new PgEventRepository(pool);
  });
  beforeEach(() => truncateAll(pool));
  afterAll(() => pool.end());

  describe('create / findById', () => {
    it('persists the event and returns it with real numbers and dates', async () => {
      const created = await repo.create(rock);

      expect(created).toMatchObject(rock);
      expect(typeof created.ticketPrice).toBe('number'); // pg returns NUMERIC as string
      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(created.createdAt).toBeInstanceOf(Date);
      await expect(repo.findById(created.id)).resolves.toEqual(created);
    });

    it('rejects a duplicate event code (any case) with ConflictError', async () => {
      await repo.create(rock);

      await expect(repo.create(withCode('rock-1'))).rejects.toThrow(ConflictError);
    });

    it('resolves a simultaneous duplicate create to exactly one winner', async () => {
      const results = await Promise.allSettled([repo.create(rock), repo.create(rock)]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const failure = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(failure.reason).toBeInstanceOf(ConflictError);
    });

    it('allows reusing the code of a soft-deleted event', async () => {
      const first = await repo.create(rock);
      await repo.softDelete(first.id);

      await expect(repo.create(rock)).resolves.toBeDefined();
    });

    it('findById returns null for unknown, malformed and deleted ids (never throws)', async () => {
      const created = await repo.create(rock);
      await repo.softDelete(created.id);

      await expect(repo.findById(created.id)).resolves.toBeNull();
      await expect(repo.findById('00000000-0000-0000-0000-000000000000')).resolves.toBeNull();
      await expect(repo.findById('not-a-uuid')).resolves.toBeNull();
    });
  });

  describe('update', () => {
    it('changes only the supplied fields and refreshes updatedAt', async () => {
      const created = await repo.create(rock);

      const updated = await repo.update(created.id, { venue: 'Grand Hall', ticketPrice: 60 });

      expect(updated).toMatchObject({ ...rock, venue: 'Grand Hall', ticketPrice: 60 });
      expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
    });

    it('rejects another event’s code with ConflictError but allows keeping its own', async () => {
      const first = await repo.create(rock);
      const second = await repo.create(withCode('JAZZ-1'));

      await expect(repo.update(second.id, { eventCode: 'rock-1' })).rejects.toThrow(ConflictError);
      await expect(repo.update(first.id, { eventCode: 'ROCK-1' })).resolves.not.toBeNull();
    });

    it('returns null for unknown, malformed and deleted events', async () => {
      const created = await repo.create(rock);
      await repo.softDelete(created.id);

      await expect(repo.update(created.id, { venue: 'X' })).resolves.toBeNull();
      await expect(repo.update('not-a-uuid', { venue: 'X' })).resolves.toBeNull();
    });
  });

  describe('softDelete', () => {
    it('hides the event but keeps the row for booking history', async () => {
      const created = await repo.create(rock);

      await expect(repo.softDelete(created.id)).resolves.toBe(true);

      const { rows } = await pool.query('SELECT deleted_at FROM events WHERE id = $1', [created.id]);
      expect(rows[0].deleted_at).toBeInstanceOf(Date);
    });

    it('returns false when there is nothing to delete', async () => {
      const created = await repo.create(rock);
      await repo.softDelete(created.id);

      await expect(repo.softDelete(created.id)).resolves.toBe(false);
      await expect(repo.softDelete('not-a-uuid')).resolves.toBe(false);
    });
  });

  describe('addSeats', () => {
    it('increases seats and returns the updated event', async () => {
      const created = await repo.create(rock);

      const updated = await repo.addSeats(created.id, 50);

      expect(updated!.seatsAvailable).toBe(150);
    });

    it('is atomic: concurrent additions are never lost', async () => {
      const created = await repo.create(rock);

      await Promise.all(Array.from({ length: 10 }, () => repo.addSeats(created.id, 5)));

      expect((await repo.findById(created.id))!.seatsAvailable).toBe(150);
    });

    it('returns null for unknown, malformed and deleted events', async () => {
      const created = await repo.create(rock);
      await repo.softDelete(created.id);

      await expect(repo.addSeats(created.id, 5)).resolves.toBeNull();
      await expect(repo.addSeats('not-a-uuid', 5)).resolves.toBeNull();
    });
  });

  describe('listUpcoming', () => {
    it('returns only future, non-deleted events, earliest first', async () => {
      await repo.create(withCode('LATE', { eventDate: new Date('2027-03-01T10:00:00Z') }));
      await repo.create(withCode('SOON', { eventDate: new Date('2026-12-20T10:00:00Z') }));
      await repo.create(withCode('OLD', { eventDate: new Date('2026-12-01T10:00:00Z') }));
      const gone = await repo.create(withCode('GONE', { eventDate: new Date('2027-02-01T10:00:00Z') }));
      await repo.softDelete(gone.id);

      const upcoming = await repo.listUpcoming(NOW);

      expect(upcoming.map((e) => e.eventCode)).toEqual(['SOON', 'LATE']);
    });
  });

  describe('search', () => {
    beforeEach(async () => {
      await repo.create({
        eventCode: 'ROCK-1', name: 'Rock Night', venue: 'City Arena', category: 'concert',
        eventDate: new Date('2027-01-10T19:00:00Z'), ticketPrice: 50, seatsAvailable: 100,
      });
      await repo.create({
        eventCode: 'TECH-1', name: 'Tech Summit', venue: 'Convention Center', category: 'conference',
        eventDate: new Date('2027-02-15T09:00:00Z'), ticketPrice: 200, seatsAvailable: 300,
      });
      await repo.create({
        eventCode: 'HAMLET', name: 'Hamlet', venue: 'City Theatre', category: 'theatre',
        eventDate: new Date('2027-03-20T18:00:00Z'), ticketPrice: 30, seatsAvailable: 80,
      });
      await repo.create({
        eventCode: 'PAST-1', name: 'Old Rock Show', venue: 'City Arena', category: 'concert',
        eventDate: new Date('2026-06-01T19:00:00Z'), ticketPrice: 20, seatsAvailable: 10,
      });
    });

    const codes = async (filters: Parameters<PgEventRepository['search']>[0]) =>
      (await repo.search(filters)).map((e) => e.eventCode);

    it('with no filters returns every live event ordered by date (including started ones)', async () => {
      expect(await codes({})).toEqual(['PAST-1', 'ROCK-1', 'TECH-1', 'HAMLET']);
    });

    it('matches name as a case-insensitive substring', async () => {
      expect(await codes({ name: 'rock' })).toEqual(['PAST-1', 'ROCK-1']);
    });

    it('matches venue as a case-insensitive substring', async () => {
      expect(await codes({ venue: 'CITY' })).toEqual(['PAST-1', 'ROCK-1', 'HAMLET']);
    });

    it('matches category exactly', async () => {
      expect(await codes({ category: 'conference' })).toEqual(['TECH-1']);
      expect(await codes({ category: 'conf' })).toEqual([]);
    });

    it('filters by an inclusive date range, and by either bound alone', async () => {
      expect(
        await codes({ dateFrom: new Date('2027-01-10T19:00:00Z'), dateTo: new Date('2027-02-15T09:00:00Z') }),
      ).toEqual(['ROCK-1', 'TECH-1']);
      expect(await codes({ dateFrom: new Date('2027-03-01T00:00:00Z') })).toEqual(['HAMLET']);
      expect(await codes({ dateTo: new Date('2026-12-31T00:00:00Z') })).toEqual(['PAST-1']);
    });

    it('filters by an inclusive price range, and by either bound alone', async () => {
      expect(await codes({ minPrice: 30, maxPrice: 50 })).toEqual(['ROCK-1', 'HAMLET']);
      expect(await codes({ minPrice: 100 })).toEqual(['TECH-1']);
      expect(await codes({ maxPrice: 20 })).toEqual(['PAST-1']);
    });

    it('combines filters with AND', async () => {
      expect(await codes({ name: 'rock', maxPrice: 40 })).toEqual(['PAST-1']);
      expect(await codes({ category: 'concert', venue: 'arena', minPrice: 40 })).toEqual(['ROCK-1']);
    });

    it('excludes soft-deleted events', async () => {
      const [rockEvent] = await repo.search({ name: 'Rock Night' });
      await repo.softDelete(rockEvent.id);

      expect(await codes({ name: 'rock' })).toEqual(['PAST-1']);
    });

    it('treats % and _ in the search text literally rather than as wildcards', async () => {
      await repo.create(withCode('SALE', { name: '100% Off Sale' }));

      expect(await codes({ name: '%' })).toEqual(['SALE']);
      expect(await codes({ name: '_' })).toEqual([]);
    });

    it('is safe against SQL injection and leaves the table intact', async () => {
      expect(await codes({ name: "'; DROP TABLE events; --" })).toEqual([]);
      expect(await codes({})).toHaveLength(4);
    });
  });
});
