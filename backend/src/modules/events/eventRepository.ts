/** A persisted event. Prices are plain numbers with at most two decimals. */
export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDate: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Fields needed to create an event; id and timestamps are assigned by the store. */
export type NewEvent = Omit<Event, 'id' | 'createdAt' | 'updatedAt'>;

/** Fields an admin may change on an existing event (seats change only via addSeats/bookings). */
export type EventChanges = Partial<Omit<NewEvent, 'seatsAvailable'>>;

/** Optional search criteria; every supplied filter must match (AND). Ranges are inclusive. */
export interface EventSearchFilters {
  /** Case-insensitive substring of the event name. */
  name?: string;
  /** Case-insensitive substring of the venue. */
  venue?: string;
  /** Exact category (case-insensitive). */
  category?: string;
  dateFrom?: Date;
  dateTo?: Date;
  minPrice?: number;
  maxPrice?: number;
}

/**
 * Persistence boundary for events. Deleted events are invisible to every method:
 * they are kept for booking history but behave as if they do not exist.
 */
export interface EventRepository {
  /** @throws ConflictError when another live event already uses the code. */
  create(newEvent: NewEvent): Promise<Event>;
  findById(id: string): Promise<Event | null>;
  /** @throws ConflictError on a code clash. Resolves to null when the event does not exist. */
  update(id: string, changes: EventChanges): Promise<Event | null>;
  /** Soft delete. Resolves to false when the event does not exist. */
  softDelete(id: string): Promise<boolean>;
  /** Atomically increases seats. Resolves to null when the event does not exist. */
  addSeats(id: string, seats: number): Promise<Event | null>;
  /** Events starting after `from`, earliest first. */
  listUpcoming(from: Date): Promise<Event[]>;
  /** Live events (past ones included) matching every filter, earliest first. */
  search(filters: EventSearchFilters): Promise<Event[]>;
}
