import { ConflictError, NotFoundError, ValidationError } from '../../src/errors';
import { EventService } from '../../src/modules/events/eventService';
import { InMemoryEventRepository } from '../helpers/fakes';

const NOW = new Date('2026-12-13T10:00:00.000Z');

const validEvent = {
  eventCode: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'concert',
  eventDate: '2027-01-20T19:30:00.000Z',
  ticketPrice: 49.5,
  seatsAvailable: 100,
};

function build() {
  const events = new InMemoryEventRepository();
  const service = new EventService({ events, clock: () => NOW });
  return { events, service };
}

describe('EventService.create', () => {
  it('stores the event and returns it with a generated id', async () => {
    const { service } = build();

    const event = await service.create(validEvent);

    expect(event).toMatchObject({
      id: expect.any(String),
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      eventDate: new Date('2027-01-20T19:30:00.000Z'),
      ticketPrice: 49.5,
      seatsAvailable: 100,
    });
  });

  it('normalises the code (trimmed, upper-case) and category (trimmed, lower-case)', async () => {
    const { service } = build();

    const event = await service.create({ ...validEvent, eventCode: ' rock-2027 ', category: ' Concert ' });

    expect(event.eventCode).toBe('ROCK-2027');
    expect(event.category).toBe('concert');
  });

  it('allows free events (price 0) and sold-out events (0 seats)', async () => {
    const { service } = build();

    await expect(service.create({ ...validEvent, ticketPrice: 0, seatsAvailable: 0 })).resolves.toBeDefined();
  });

  it('rejects a duplicate event code regardless of case with a clear ConflictError', async () => {
    const { service } = build();
    await service.create(validEvent);

    await expect(service.create({ ...validEvent, eventCode: 'rock-2027' })).rejects.toThrow(ConflictError);
  });

  it('rejects an event dated in the past', async () => {
    const { service } = build();

    const attempt = service.create({ ...validEvent, eventDate: '2026-12-01T19:00:00.000Z' });

    await expect(attempt).rejects.toThrow(ValidationError);
    await expect(attempt).rejects.toMatchObject({ details: { eventDate: expect.any(String) } });
  });

  it.each([
    ['eventCode', { eventCode: '  ' }],
    ['name', { name: '' }],
    ['venue', { venue: '' }],
    ['category', { category: ' ' }],
    ['eventDate', { eventDate: 'next friday' }],
    ['ticketPrice', { ticketPrice: -5 }],
    ['ticketPrice', { ticketPrice: 10.999 }],
    ['ticketPrice', { ticketPrice: '10' }],
    ['seatsAvailable', { seatsAvailable: -1 }],
    ['seatsAvailable', { seatsAvailable: 1.5 }],
  ])('rejects invalid %s (%j) with a field-level message and stores nothing', async (field, bad) => {
    const { service, events } = build();

    const attempt = service.create({ ...validEvent, ...bad } as never);

    await expect(attempt).rejects.toMatchObject({ details: { [field]: expect.any(String) } });
    expect(events.events).toHaveLength(0);
  });
});

describe('EventService.update', () => {
  it('changes only the supplied fields', async () => {
    const { service } = build();
    const created = await service.create(validEvent);

    const updated = await service.update(created.id, { venue: 'Grand Hall', ticketPrice: 60 });

    expect(updated).toMatchObject({ venue: 'Grand Hall', ticketPrice: 60, name: 'Rock Night' });
  });

  it('normalises an updated event code', async () => {
    const { service } = build();
    const created = await service.create(validEvent);

    const updated = await service.update(created.id, { eventCode: ' new-code ' });

    expect(updated.eventCode).toBe('NEW-CODE');
  });

  it('rejects an unknown event with NotFoundError', async () => {
    const { service } = build();

    await expect(service.update('missing', { venue: 'X' })).rejects.toThrow(NotFoundError);
  });

  it('rejects a code that belongs to another event, but allows keeping its own code', async () => {
    const { service } = build();
    const first = await service.create(validEvent);
    const second = await service.create({ ...validEvent, eventCode: 'JAZZ-1' });

    await expect(service.update(second.id, { eventCode: 'rock-2027' })).rejects.toThrow(ConflictError);
    await expect(service.update(first.id, { eventCode: 'ROCK-2027' })).resolves.toBeDefined();
  });

  it('rejects moving the event into the past', async () => {
    const { service } = build();
    const created = await service.create(validEvent);

    await expect(
      service.update(created.id, { eventDate: '2026-12-01T19:00:00.000Z' }),
    ).rejects.toThrow(ValidationError);
  });

  it('still lets an admin fix details of an event that has already started', async () => {
    const { service, events } = build();
    const past = await events.create({
      ...validEvent,
      eventDate: new Date('2026-12-01T19:00:00.000Z'),
    });

    await expect(service.update(past.id, { venue: 'Corrected Venue' })).resolves.toMatchObject({
      venue: 'Corrected Venue',
    });
  });

  it('rejects an empty update', async () => {
    const { service } = build();
    const created = await service.create(validEvent);

    await expect(service.update(created.id, {})).rejects.toThrow(ValidationError);
  });

  it('cannot change seats through update (seats only change via add-seats and bookings)', async () => {
    const { service } = build();
    const created = await service.create(validEvent);

    const updated = await service.update(created.id, { venue: 'Hall', seatsAvailable: 9999 } as never);

    expect(updated.seatsAvailable).toBe(100);
  });
});

describe('EventService.delete', () => {
  it('soft-deletes the event so it no longer appears in listings', async () => {
    const { service, events } = build();
    const created = await service.create(validEvent);

    await service.delete(created.id);

    await expect(service.listUpcoming()).resolves.toEqual([]);
    expect(events.events[0].deletedAt).toEqual(expect.any(Date)); // kept for history
  });

  it('rejects an unknown or already-deleted event with NotFoundError', async () => {
    const { service } = build();
    const created = await service.create(validEvent);
    await service.delete(created.id);

    await expect(service.delete(created.id)).rejects.toThrow(NotFoundError);
    await expect(service.delete('missing')).rejects.toThrow(NotFoundError);
  });
});

describe('EventService.addSeats', () => {
  it('increases the seats available by the given amount', async () => {
    const { service } = build();
    const created = await service.create(validEvent);

    const updated = await service.addSeats(created.id, { seats: 50 });

    expect(updated.seatsAvailable).toBe(150);
  });

  it.each([[0], [-5], [1.5], ['50'], [undefined]])(
    'rejects seats=%j and leaves the seat count unchanged',
    async (seats) => {
      const { service, events } = build();
      const created = await service.create(validEvent);

      await expect(service.addSeats(created.id, { seats } as never)).rejects.toThrow(ValidationError);
      expect(events.events[0].seatsAvailable).toBe(100);
    },
  );

  it('rejects an unknown event with NotFoundError', async () => {
    const { service } = build();

    await expect(service.addSeats('missing', { seats: 5 })).rejects.toThrow(NotFoundError);
  });
});

describe('EventService.listUpcoming', () => {
  it('returns only future, non-deleted events ordered by date', async () => {
    const { service, events } = build();
    await service.create({ ...validEvent, eventCode: 'LATE', eventDate: '2027-03-01T10:00:00.000Z' });
    await service.create({ ...validEvent, eventCode: 'SOON', eventDate: '2026-12-20T10:00:00.000Z' });
    const removed = await service.create({ ...validEvent, eventCode: 'GONE' });
    await service.delete(removed.id);
    await events.create({ ...validEvent, eventCode: 'OLD', eventDate: new Date('2026-12-01T10:00:00Z') });

    const upcoming = await service.listUpcoming();

    expect(upcoming.map((e) => e.eventCode)).toEqual(['SOON', 'LATE']);
  });
});
