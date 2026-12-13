import type { EventItem } from '../api/types';

/** An upcoming event with plenty of seats. Override only what a test cares about. */
export function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'event-1',
    eventCode: 'ROCK-2099',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'concert',
    eventDate: '2099-01-20T19:30:00.000Z',
    ticketPrice: 49.5,
    seatsAvailable: 10,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...overrides,
  };
}

export const rockNight = makeEvent();
export const soldOut = makeEvent({
  id: 'event-2', eventCode: 'TECH-2099', name: 'Tech Summit', venue: 'Convention Center',
  category: 'conference', ticketPrice: 200, seatsAvailable: 0, eventDate: '2099-02-15T09:00:00.000Z',
});
export const alreadyStarted = makeEvent({
  id: 'event-3', eventCode: 'OLD-2000', name: 'Old Show', venue: 'Town Hall',
  category: 'theatre', ticketPrice: 30, seatsAvailable: 5, eventDate: '2000-03-01T18:00:00.000Z',
});

import type { BookingItem } from '../api/types';

/** A confirmed booking for a future event, which the backend marks as cancellable. */
export function makeBooking(overrides: Partial<BookingItem> = {}): BookingItem {
  return {
    id: 'booking-1',
    userId: 'u-1',
    eventId: 'event-1',
    tickets: 2,
    totalPrice: 99,
    bookedAt: '2026-12-13T10:00:00.000Z',
    status: 'confirmed',
    cancelledAt: null,
    cancellable: true,
    event: {
      id: 'event-1',
      eventCode: 'ROCK-2099',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      eventDate: '2099-01-20T19:30:00.000Z',
    },
    ...overrides,
  };
}
