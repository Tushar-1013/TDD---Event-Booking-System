import { PasswordHasher } from '../../src/security/passwordHasher';
import { TokenPayload, TokenService } from '../../src/security/tokenService';
import { AuthService } from '../../src/modules/auth/authService';
import { AppServices } from '../../src/compositionRoot';
import { BookingService } from '../../src/modules/bookings/bookingService';
import { EventService } from '../../src/modules/events/eventService';
import { ConflictError } from '../../src/errors';
import {
  Event,
  EventChanges,
  EventRepository,
  EventSearchFilters,
  NewEvent,
} from '../../src/modules/events/eventRepository';
import { NewUser, User, UserRepository } from '../../src/modules/users/userRepository';

/** In-memory UserRepository: lets service tests run without a database. */
export class InMemoryUserRepository implements UserRepository {
  readonly users: User[] = [];
  private nextId = 1;

  async findByEmail(email: string): Promise<User | null> {
    return this.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async create(newUser: NewUser): Promise<User> {
    const user: User = { id: `user-${this.nextId++}`, createdAt: new Date(), ...newUser };
    this.users.push(user);
    return user;
  }
}

/** Predictable, non-cryptographic hasher for unit tests. */
export class FakePasswordHasher implements PasswordHasher {
  async hash(plainText: string): Promise<string> {
    return `hashed:${plainText}`;
  }
  async compare(plainText: string, hash: string): Promise<boolean> {
    return hash === `hashed:${plainText}`;
  }
}

/** Token service whose tokens are readable strings: `token:<userId>:<role>`. */
export class FakeTokenService implements TokenService {
  sign({ userId, role }: TokenPayload): string {
    return `token:${userId}:${role}`;
  }
  verify(token: string): TokenPayload {
    const [, userId, role] = token.split(':');
    return { userId, role: role as TokenPayload['role'] };
  }
}

/** Fully in-memory services for HTTP tests that must not touch a database. */
export function buildFakeServices(overrides: Partial<AppServices> = {}): AppServices {
  const tokenService = new FakeTokenService();
  return {
    tokenService,
    // HTTP tests that use these fakes never reach the booking routes, so a stub repository suffices.
    bookingService: new BookingService({
      bookings: { book: jest.fn(), cancel: jest.fn(), listForUser: jest.fn() },
      clock: () => new Date(),
    }),
    eventService: new EventService({
      events: new InMemoryEventRepository(),
      clock: () => new Date(),
    }),
    authService: new AuthService({
      users: new InMemoryUserRepository(),
      hasher: new FakePasswordHasher(),
      tokens: tokenService,
    }),
    ...overrides,
  };
}

/** In-memory EventRepository mirroring the SQL rules: unique live codes, soft delete. */
export class InMemoryEventRepository implements EventRepository {
  readonly events: Array<Event & { deletedAt: Date | null }> = [];
  private nextId = 1;

  private live() {
    return this.events.filter((e) => e.deletedAt === null);
  }

  private assertCodeFree(code: string, exceptId?: string): void {
    const taken = this.live().some(
      (e) => e.id !== exceptId && e.eventCode.toUpperCase() === code.toUpperCase(),
    );
    if (taken) throw new ConflictError(`Event code ${code} is already in use`);
  }

  async create(newEvent: NewEvent): Promise<Event> {
    this.assertCodeFree(newEvent.eventCode);
    const now = new Date();
    const event = { id: `event-${this.nextId++}`, createdAt: now, updatedAt: now, deletedAt: null, ...newEvent };
    this.events.push(event);
    return event;
  }

  async findById(id: string): Promise<Event | null> {
    return this.live().find((e) => e.id === id) ?? null;
  }

  async update(id: string, changes: EventChanges): Promise<Event | null> {
    const event = this.live().find((e) => e.id === id);
    if (!event) return null;
    if (changes.eventCode) this.assertCodeFree(changes.eventCode, id);
    Object.assign(event, changes, { updatedAt: new Date() });
    return event;
  }

  async softDelete(id: string): Promise<boolean> {
    const event = this.live().find((e) => e.id === id);
    if (!event) return false;
    event.deletedAt = new Date();
    return true;
  }

  async addSeats(id: string, seats: number): Promise<Event | null> {
    const event = this.live().find((e) => e.id === id);
    if (!event) return null;
    event.seatsAvailable += seats;
    return event;
  }

  async listUpcoming(from: Date): Promise<Event[]> {
    return this.live()
      .filter((e) => e.eventDate > from)
      .sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime());
  }

  /** Same semantics as the SQL search: AND of filters, inclusive ranges, substring matching. */
  async search(f: EventSearchFilters): Promise<Event[]> {
    const contains = (text: string, part: string) => text.toLowerCase().includes(part.toLowerCase());
    return this.live()
      .filter(
        (e) =>
          (f.name === undefined || contains(e.name, f.name)) &&
          (f.venue === undefined || contains(e.venue, f.venue)) &&
          (f.category === undefined || e.category === f.category.toLowerCase()) &&
          (f.dateFrom === undefined || e.eventDate >= f.dateFrom) &&
          (f.dateTo === undefined || e.eventDate <= f.dateTo) &&
          (f.minPrice === undefined || e.ticketPrice >= f.minPrice) &&
          (f.maxPrice === undefined || e.ticketPrice <= f.maxPrice),
      )
      .sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime());
  }
}
