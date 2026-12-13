import { NotFoundError, ValidationError } from '../../errors';
import { parseInput } from '../validation';
import {
  AddSeatsInput,
  addSeatsSchema,
  CreateEventInput,
  createEventSchema,
  UpdateEventInput,
  updateEventSchema,
} from './eventSchemas';
import { Event, EventRepository } from './eventRepository';

interface EventServiceDependencies {
  events: EventRepository;
  /** Injected so "is this in the past?" is deterministic in tests. */
  clock: () => Date;
}

/** Event management use cases. Knows nothing about HTTP or SQL. */
export class EventService {
  constructor(private readonly deps: EventServiceDependencies) {}

  async create(input: CreateEventInput): Promise<Event> {
    const newEvent = parseInput(createEventSchema, input);
    this.assertInFuture(newEvent.eventDate);
    return this.deps.events.create(newEvent);
  }

  async update(id: string, input: UpdateEventInput): Promise<Event> {
    const changes = parseInput(updateEventSchema, input);
    // Only a *change* of date must be in the future; other edits are fine on a started event.
    if (changes.eventDate) this.assertInFuture(changes.eventDate);

    const updated = await this.deps.events.update(id, changes);
    if (!updated) throw new NotFoundError('Event not found');
    return updated;
  }

  async delete(id: string): Promise<void> {
    if (!(await this.deps.events.softDelete(id))) throw new NotFoundError('Event not found');
  }

  async addSeats(id: string, input: AddSeatsInput): Promise<Event> {
    const { seats } = parseInput(addSeatsSchema, input);
    const updated = await this.deps.events.addSeats(id, seats);
    if (!updated) throw new NotFoundError('Event not found');
    return updated;
  }

  listUpcoming(): Promise<Event[]> {
    return this.deps.events.listUpcoming(this.deps.clock());
  }

  private assertInFuture(eventDate: Date): void {
    if (eventDate <= this.deps.clock()) {
      throw new ValidationError('Invalid input', { eventDate: 'Event date must be in the future' });
    }
  }
}
