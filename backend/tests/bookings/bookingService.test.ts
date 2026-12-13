import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/errors';
import { BookingRecord, BookingRepository } from '../../src/modules/bookings/bookingRepository';
import { BookingService } from '../../src/modules/bookings/bookingService';

const NOW = new Date('2026-12-13T10:00:00.000Z');
const FUTURE = new Date('2027-01-20T19:30:00.000Z');
const PAST = new Date('2026-12-01T19:30:00.000Z');

const USER_ID = 'user-1';
const EVENT_ID = 'event-1';

/** Builds a repository record; the event date decides whether it is still cancellable. */
function booking(overrides: Partial<BookingRecord> = {}, eventDate = FUTURE): BookingRecord {
  return {
    id: 'booking-1',
    userId: USER_ID,
    eventId: EVENT_ID,
    tickets: 2,
    totalPrice: 99,
    bookedAt: NOW,
    status: 'confirmed',
    cancelledAt: null,
    event: {
      id: EVENT_ID,
      eventCode: 'ROCK-1',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      eventDate,
    },
    ...overrides,
  };
}

/** Repository double: each test scripts only the outcome it cares about. */
function build() {
  const bookings: jest.Mocked<BookingRepository> = {
    book: jest.fn(),
    cancel: jest.fn(),
    listForUser: jest.fn(),
  };
  const service = new BookingService({ bookings, clock: () => NOW });
  return { bookings, service };
}

describe('BookingService.book', () => {
  it('asks the repository to book, passing the caller, event, ticket count and current time', async () => {
    const { bookings, service } = build();
    bookings.book.mockResolvedValue({ outcome: 'booked', booking: booking() });

    const result = await service.book(USER_ID, EVENT_ID, { tickets: 2 });

    expect(bookings.book).toHaveBeenCalledWith({
      userId: USER_ID,
      eventId: EVENT_ID,
      tickets: 2,
      now: NOW,
    });
    expect(result).toMatchObject({ id: 'booking-1', tickets: 2, totalPrice: 99, status: 'confirmed' });
  });

  it('marks a fresh booking for a future event as cancellable', async () => {
    const { bookings, service } = build();
    bookings.book.mockResolvedValue({ outcome: 'booked', booking: booking() });

    await expect(service.book(USER_ID, EVENT_ID, { tickets: 2 })).resolves.toMatchObject({
      cancellable: true,
    });
  });

  it.each([[0], [-1], [1.5], ['2'], [null], [undefined], [2 ** 31]])(
    'rejects tickets=%j with a field-level message without touching the repository',
    async (tickets) => {
      const { bookings, service } = build();

      const attempt = service.book(USER_ID, EVENT_ID, { tickets } as never);

      await expect(attempt).rejects.toThrow(ValidationError);
      await expect(attempt).rejects.toMatchObject({ details: { tickets: expect.any(String) } });
      expect(bookings.book).not.toHaveBeenCalled();
    },
  );

  it('rejects a missing request body', async () => {
    const { bookings, service } = build();

    await expect(service.book(USER_ID, EVENT_ID, undefined as never)).rejects.toThrow(ValidationError);
    expect(bookings.book).not.toHaveBeenCalled();
  });

  it('reports an unknown event as NotFoundError', async () => {
    const { bookings, service } = build();
    bookings.book.mockResolvedValue({ outcome: 'event_not_found' });

    await expect(service.book(USER_ID, EVENT_ID, { tickets: 1 })).rejects.toThrow(
      new NotFoundError('Event not found'),
    );
  });

  it('refuses an event that has already started with a ConflictError', async () => {
    const { bookings, service } = build();
    bookings.book.mockResolvedValue({ outcome: 'event_started' });

    await expect(service.book(USER_ID, EVENT_ID, { tickets: 1 })).rejects.toThrow(
      new ConflictError('This event has already started and can no longer be booked'),
    );
  });

  it('tells the caller how many seats are left when they ask for too many', async () => {
    const { bookings, service } = build();
    bookings.book.mockResolvedValue({ outcome: 'insufficient_seats', available: 3 });

    const attempt = service.book(USER_ID, EVENT_ID, { tickets: 5 });

    await expect(attempt).rejects.toThrow(ValidationError);
    await expect(attempt).rejects.toMatchObject({
      details: { tickets: expect.stringMatching(/only 3 seats? available/i) },
    });
  });

  it('says the event is sold out when no seats are left', async () => {
    const { bookings, service } = build();
    bookings.book.mockResolvedValue({ outcome: 'insufficient_seats', available: 0 });

    await expect(service.book(USER_ID, EVENT_ID, { tickets: 1 })).rejects.toMatchObject({
      details: { tickets: expect.stringMatching(/sold out/i) },
    });
  });
});

describe('BookingService.cancel', () => {
  it('asks the repository to cancel for this caller at the current time', async () => {
    const { bookings, service } = build();
    bookings.cancel.mockResolvedValue({
      outcome: 'cancelled',
      booking: booking({ status: 'cancelled', cancelledAt: NOW }),
    });

    const result = await service.cancel(USER_ID, 'booking-1');

    expect(bookings.cancel).toHaveBeenCalledWith({ userId: USER_ID, bookingId: 'booking-1', now: NOW });
    expect(result).toMatchObject({ status: 'cancelled', cancelledAt: NOW, cancellable: false });
  });

  it('reports an unknown booking as NotFoundError', async () => {
    const { bookings, service } = build();
    bookings.cancel.mockResolvedValue({ outcome: 'booking_not_found' });

    await expect(service.cancel(USER_ID, 'nope')).rejects.toThrow(new NotFoundError('Booking not found'));
  });

  it('refuses to cancel someone else’s booking with a ForbiddenError', async () => {
    const { bookings, service } = build();
    bookings.cancel.mockResolvedValue({ outcome: 'forbidden' });

    await expect(service.cancel(USER_ID, 'booking-1')).rejects.toThrow(
      new ForbiddenError('You can only cancel your own bookings'),
    );
  });

  it('refuses to cancel a booking twice with a ConflictError', async () => {
    const { bookings, service } = build();
    bookings.cancel.mockResolvedValue({ outcome: 'already_cancelled' });

    await expect(service.cancel(USER_ID, 'booking-1')).rejects.toThrow(
      new ConflictError('This booking has already been cancelled'),
    );
  });

  it('refuses to cancel once the event has started with a ConflictError', async () => {
    const { bookings, service } = build();
    bookings.cancel.mockResolvedValue({ outcome: 'event_started' });

    await expect(service.cancel(USER_ID, 'booking-1')).rejects.toThrow(
      new ConflictError('This event has already started, so the booking can no longer be cancelled'),
    );
  });
});

describe('BookingService.listForUser', () => {
  it('returns the caller’s bookings from the repository', async () => {
    const { bookings, service } = build();
    bookings.listForUser.mockResolvedValue([booking()]);

    const result = await service.listForUser(USER_ID);

    expect(bookings.listForUser).toHaveBeenCalledWith(USER_ID);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'booking-1', event: { eventCode: 'ROCK-1' } });
  });

  it('flags only confirmed bookings for events that have not started as cancellable', async () => {
    const { bookings, service } = build();
    bookings.listForUser.mockResolvedValue([
      booking({ id: 'upcoming' }, FUTURE),
      booking({ id: 'started' }, PAST),
      booking({ id: 'cancelled', status: 'cancelled', cancelledAt: NOW }, FUTURE),
    ]);

    const result = await service.listForUser(USER_ID);

    expect(Object.fromEntries(result.map((b) => [b.id, b.cancellable]))).toEqual({
      upcoming: true,
      started: false,
      cancelled: false,
    });
  });

  it('treats an event starting exactly now as started', async () => {
    const { bookings, service } = build();
    bookings.listForUser.mockResolvedValue([booking({ id: 'now' }, NOW)]);

    const [result] = await service.listForUser(USER_ID);

    expect(result.cancellable).toBe(false);
  });

  it('returns an empty list when the user has no bookings', async () => {
    const { bookings, service } = build();
    bookings.listForUser.mockResolvedValue([]);

    await expect(service.listForUser(USER_ID)).resolves.toEqual([]);
  });
});
