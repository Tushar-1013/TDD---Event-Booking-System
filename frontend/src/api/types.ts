export type Role = 'user' | 'admin';

/** The public user returned by the auth endpoints (never includes a password or hash). */
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** Response of POST /api/auth/register and /api/auth/login. */
export interface AuthResponse {
  token: string;
  user: User;
}

/** An event as returned by GET /api/events and /api/events/search. Dates are ISO 8601 strings. */
export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDate: string;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = 'confirmed' | 'cancelled';

/** The slice of an event shown on a booking. */
export interface BookingEvent {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDate: string;
}

/** A booking as returned by GET /api/bookings/me and the book and cancel endpoints. */
export interface BookingItem {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  /** Ticket price at the time of booking x tickets. */
  totalPrice: number;
  bookedAt: string;
  status: BookingStatus;
  cancelledAt: string | null;
  /** Decided by the server clock: the booking is confirmed and the event has not started. */
  cancellable: boolean;
  event: BookingEvent;
}
