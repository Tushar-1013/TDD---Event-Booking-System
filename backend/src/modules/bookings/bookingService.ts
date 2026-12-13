import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../errors';
import { parseInput } from '../validation';
import { BookingRecord, BookingRepository } from './bookingRepository';
import { BookTicketsInput, bookTicketsSchema } from './bookingSchemas';

/** What the API returns: the stored booking plus whether the caller may still cancel it. */
export type BookingView = BookingRecord & { cancellable: boolean };

interface BookingServiceDependencies {
  bookings: BookingRepository;
  /** Injected so "has the event started?" is deterministic in tests. */
  clock: () => Date;
}

/**
 * Booking use cases. Validates input and translates repository outcomes into domain errors;
 * the seat arithmetic itself happens atomically inside the repository.
 */
export class BookingService {
  constructor(private readonly deps: BookingServiceDependencies) {}

  async book(userId: string, eventId: string, input: BookTicketsInput): Promise<BookingView> {
    const { tickets } = parseInput(bookTicketsSchema, input);

    const result = await this.deps.bookings.book({
      userId,
      eventId,
      tickets,
      now: this.deps.clock(),
    });

    switch (result.outcome) {
      case 'booked':
        return this.toView(result.booking);
      case 'event_not_found':
        throw new NotFoundError('Event not found');
      case 'event_started':
        throw new ConflictError('This event has already started and can no longer be booked');
      case 'insufficient_seats':
        throw new ValidationError('Invalid input', { tickets: describeShortage(result.available) });
    }
  }

  async cancel(userId: string, bookingId: string): Promise<BookingView> {
    const result = await this.deps.bookings.cancel({ userId, bookingId, now: this.deps.clock() });

    switch (result.outcome) {
      case 'cancelled':
        return this.toView(result.booking);
      case 'booking_not_found':
        throw new NotFoundError('Booking not found');
      case 'forbidden':
        throw new ForbiddenError('You can only cancel your own bookings');
      case 'already_cancelled':
        throw new ConflictError('This booking has already been cancelled');
      case 'event_started':
        throw new ConflictError('This event has already started, so the booking can no longer be cancelled');
    }
  }

  async listForUser(userId: string): Promise<BookingView[]> {
    const bookings = await this.deps.bookings.listForUser(userId);
    return bookings.map((booking) => this.toView(booking));
  }

  private toView(booking: BookingRecord): BookingView {
    const cancellable = booking.status === 'confirmed' && booking.event.eventDate > this.deps.clock();
    return { ...booking, cancellable };
  }
}

function describeShortage(available: number): string {
  if (available <= 0) return 'This event is sold out';
  return `Only ${available} seat${available === 1 ? '' : 's'} available`;
}
