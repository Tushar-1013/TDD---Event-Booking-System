import { Pool } from 'pg';
import { AuthService } from './modules/auth/authService';
import { BookingService } from './modules/bookings/bookingService';
import { PgBookingRepository } from './modules/bookings/pgBookingRepository';
import { PgEventRepository } from './modules/events/pgEventRepository';
import { EventService } from './modules/events/eventService';
import { PgUserRepository } from './modules/users/pgUserRepository';
import { BcryptPasswordHasher } from './security/passwordHasher';
import { JwtTokenService, TokenService } from './security/tokenService';

export interface ServiceOptions {
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  bcryptCost: number;
}

/** Everything the HTTP layer needs. Each feature module adds its service here. */
export interface AppServices {
  authService: AuthService;
  bookingService: BookingService;
  eventService: EventService;
  tokenService: TokenService;
}

/**
 * Composition root: the one place where concrete implementations are chosen and wired together.
 * Keeping it here lets every other class depend only on interfaces.
 */
export function createServices(pool: Pool, options: ServiceOptions): AppServices {
  const tokenService = new JwtTokenService(options.jwtSecret, options.jwtExpiresInSeconds);
  const authService = new AuthService({
    users: new PgUserRepository(pool),
    hasher: new BcryptPasswordHasher(options.bcryptCost),
    tokens: tokenService,
  });
  const eventService = new EventService({
    events: new PgEventRepository(pool),
    clock: () => new Date(),
  });
  const bookingService = new BookingService({
    bookings: new PgBookingRepository(pool),
    clock: () => new Date(),
  });
  return { authService, bookingService, eventService, tokenService };
}
