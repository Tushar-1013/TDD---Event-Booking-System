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
