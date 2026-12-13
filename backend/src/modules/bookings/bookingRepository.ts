export type BookingStatus = 'confirmed' | 'cancelled';

/** The slice of an event a booking needs to show: enough to render "My Bookings". */
export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDate: Date;
}

/** A stored booking together with a summary of its event. */
export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  /** Ticket price at the time of booking x tickets; later price edits never change it. */
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
  event: BookingEventSummary;
}

export interface BookRequest {
  userId: string;
  eventId: string;
  tickets: number;
  /** "Now" as seen by the caller, so the started-event rule is testable. */
  now: Date;
}

export interface CancelRequest {
  userId: string;
  bookingId: string;
  now: Date;
}

/**
 * Outcomes are values, not exceptions, because the rules must be decided atomically
 * inside one transaction (two people booking the last seat cannot both succeed).
 */
export type BookResult =
  | { outcome: 'booked'; booking: BookingRecord }
  | { outcome: 'event_not_found' }
  | { outcome: 'event_started' }
  | { outcome: 'insufficient_seats'; available: number };

export type CancelResult =
  | { outcome: 'cancelled'; booking: BookingRecord }
  | { outcome: 'booking_not_found' }
  | { outcome: 'forbidden' }
  | { outcome: 'already_cancelled' }
  | { outcome: 'event_started' };

/** Persistence boundary for bookings. Seat changes happen in the same transaction as the booking. */
export interface BookingRepository {
  /** Decrements the event's seats and stores the booking, or explains why it cannot. */
  book(request: BookRequest): Promise<BookResult>;
  /** Marks the booking cancelled and returns its tickets to the event, or explains why it cannot. */
  cancel(request: CancelRequest): Promise<CancelResult>;
  /** The user's bookings, newest first. */
  listForUser(userId: string): Promise<BookingRecord[]>;
}
